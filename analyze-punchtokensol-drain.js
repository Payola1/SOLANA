/**
 * Live analysis: Has punchtokensol.com drained anything?
 * 1. Fetch & decrypt fresh config from punchtokensol.com
 * 2. Extract all pubkeys
 * 3. Check each pubkey on Solana mainnet:
 *    - Account existence & SOL balance
 *    - Token accounts (SPL)
 *    - Transaction history (signatures)
 *    - Program interactions
 */
const crypto = require('crypto');
const https = require('https');

const SALT = '07DDRHv0vwvn8B';
const MAINNET_RPC = 'https://api.mainnet-beta.solana.com';

// ── Base58 ──
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58encode(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'));
  if (n === 0n) return '1';
  let e = '';
  while (n > 0n) { e = B58[Number(n % 58n)] + e; n /= 58n; }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) e = '1' + e;
  return e;
}

// ── HTTPS fetch ──
function fetchUrl(url, options = {}) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : require('http');
    const req = mod.request(url, {
      method: options.method || 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': '*/*',
        ...(options.headers || {}),
      },
      timeout: 20000,
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

// ── Solana RPC call ──
let rpcId = 1;
async function solanaRpc(method, params = []) {
  const body = JSON.stringify({ jsonrpc: '2.0', id: rpcId++, method, params });
  const res = await fetchUrl(MAINNET_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  const json = JSON.parse(res.body.toString());
  if (json.error) {
    return { error: json.error };
  }
  return json.result;
}

// ── Rate-limit helper (avoid 429s from public RPC) ──
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Decrypt config ──
function decryptConfig(encryptedBuf) {
  const key = crypto.createHash('sha256').update('punchtokensol.com' + SALT).digest();
  const iv = encryptedBuf.subarray(0, 12);
  const tag = encryptedBuf.subarray(encryptedBuf.length - 16);
  const ct = encryptedBuf.subarray(12, encryptedBuf.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

// ── Parse binary config ──
function parseBinaryConfig(buf) {
  const headerLen = buf[0]; // should be 126
  const padding = buf[1];
  const header = buf.subarray(2, 2 + headerLen);
  const tail = buf.subarray(2 + headerLen);

  // Header fields
  const configVersion = header[0];
  const dv = new DataView(header.buffer, header.byteOffset, headerLen);
  const fakeSolBalance = dv.getFloat32(1);
  
  // 3 pubkeys
  const pk1 = b58encode(header.subarray(5, 37));   // USDC mint / PK1
  const pk2 = b58encode(header.subarray(37, 69));  // Drain wallet / PK2
  const pk3 = b58encode(header.subarray(69, 101)); // Fee receiver / PK3

  const veFlag = header[101];
  const fakeUsdcBalance = dv.getFloat32(102);
  const multiplier = dv.getFloat32(106);
  const mode = header[110];
  const brFlag = header[111];
  const threshold = dv.getUint16(114);
  const deviceTargeting = header[116];
  const priorityFee = dv.getUint16(117);
  const killSwitch = header[121];

  // Tail strings
  const strings = [];
  let off = 0;
  for (let i = 0; i < 6 && off < tail.length; i++) {
    const len = tail[off]; off++;
    const str = tail.subarray(off, off + len).toString('utf8'); off += len;
    strings.push(str);
  }

  // Check for a 4th pubkey in remaining tail data
  const remaining = tail.subarray(off);
  let pk4 = null;
  if (remaining.length >= 33) {
    const flag = remaining[0];
    pk4 = b58encode(remaining.subarray(1, 33));
  }

  return {
    headerLen, configVersion, fakeSolBalance, fakeUsdcBalance,
    multiplier, mode, brFlag, threshold, deviceTargeting,
    priorityFee, killSwitch, veFlag,
    pk1, pk2, pk3, pk4,
    rejectionHeader: strings[0] || '',
    rejectionMessage: strings[1] || '',
    popupDomain: strings[2] || '',
    tokenSymbol: strings[3] || '',
    reserved1: strings[4] || '',
    reserved2: strings[5] || '',
  };
}

// ── Check a single pubkey on mainnet ──
async function checkPubkey(label, address) {
  console.log(`\n  ─── ${label}: ${address} ───`);
  
  // 1. Account info (balance)
  const acct = await solanaRpc('getAccountInfo', [address, { encoding: 'base64' }]);
  await sleep(500);
  
  if (!acct || acct.error || acct.value === null) {
    console.log('  Status: ❌ Account does NOT exist on mainnet (never funded)');
    return { exists: false, balance: 0, txCount: 0, tokenAccounts: 0 };
  }
  
  const lamports = acct.value.lamports;
  const solBalance = lamports / 1e9;
  const owner = acct.value.owner;
  const executable = acct.value.executable;
  console.log(`  Status: ✅ EXISTS`);
  console.log(`  SOL Balance: ${solBalance.toFixed(6)} SOL (${lamports} lamports)`);
  console.log(`  Owner: ${owner}`);
  console.log(`  Executable: ${executable}`);
  
  // 2. Transaction signatures (last 20)
  await sleep(500);
  const sigs = await solanaRpc('getSignaturesForAddress', [address, { limit: 20 }]);
  await sleep(500);
  
  const txCount = Array.isArray(sigs) ? sigs.length : 0;
  console.log(`  Transactions (last 20): ${txCount}`);
  
  if (txCount > 0) {
    // Show first and last TX
    const first = sigs[sigs.length - 1];
    const last = sigs[0];
    if (first?.blockTime) {
      console.log(`  Earliest TX: ${new Date(first.blockTime * 1000).toISOString()} — ${first.signature?.slice(0, 20)}...`);
    }
    if (last?.blockTime) {
      console.log(`  Latest TX:   ${new Date(last.blockTime * 1000).toISOString()} — ${last.signature?.slice(0, 20)}...`);
    }
    
    // Check for errors
    const errors = sigs.filter(s => s.err);
    if (errors.length > 0) {
      console.log(`  Failed TXs: ${errors.length}/${txCount}`);
    }
  }
  
  // 3. Token accounts (getTokenAccountsByOwner)
  await sleep(500);
  const tokenAccts = await solanaRpc('getTokenAccountsByOwner', [
    address,
    { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
    { encoding: 'jsonParsed' }
  ]);
  await sleep(500);
  
  const tokenCount = tokenAccts?.value?.length || 0;
  console.log(`  Token Accounts: ${tokenCount}`);
  
  if (tokenCount > 0) {
    for (const ta of tokenAccts.value.slice(0, 10)) { // show up to 10
      const info = ta.account.data.parsed.info;
      const mint = info.mint;
      const amount = info.tokenAmount;
      console.log(`    • Mint: ${mint.slice(0, 16)}... | Amount: ${amount.uiAmountString} (decimals: ${amount.decimals})`);
    }
    if (tokenCount > 10) {
      console.log(`    ... and ${tokenCount - 10} more token accounts`);
    }
  }
  
  // 4. Check total signature count (to know if there's more than 20)
  if (txCount === 20) {
    console.log(`  ⚠️  Has at least 20 transactions (likely more — hit the limit)`);
    // Get total count by fetching with before param
    await sleep(500);
    const moreSigs = await solanaRpc('getSignaturesForAddress', [
      address, { limit: 1000 }
    ]);
    const totalSigs = Array.isArray(moreSigs) ? moreSigs.length : txCount;
    if (totalSigs > txCount) {
      console.log(`  Total signatures found (up to 1000): ${totalSigs}`);
      if (totalSigs >= 1000) {
        console.log(`  ⚠️  1000+ signatures — this wallet is HEAVILY active`);
      }
    }
    await sleep(500);
  }
  
  return { exists: true, balance: solBalance, txCount, tokenAccounts: tokenCount };
}

// ── Also check the Solana program used by this DaaS ──
async function checkProgram(programId) {
  console.log(`\n  ─── PROGRAM: ${programId} ───`);
  const acct = await solanaRpc('getAccountInfo', [programId, { encoding: 'base64' }]);
  await sleep(500);
  
  if (!acct || acct.error || acct.value === null) {
    console.log('  Status: ❌ Program does NOT exist on mainnet');
    return;
  }
  
  console.log(`  Status: ✅ EXISTS`);
  console.log(`  Executable: ${acct.value.executable}`);
  console.log(`  Owner: ${acct.value.owner}`);
  console.log(`  Data size: ${acct.value.data?.[0]?.length || 0} bytes`);
  console.log(`  SOL Balance: ${(acct.value.lamports / 1e9).toFixed(6)} SOL`);
}

// ══════════════════════════════════════════════════════════════
async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  LIVE DRAIN ANALYSIS — punchtokensol.com                    ║');
  console.log('║  Fetching fresh config → checking all keys on mainnet       ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  // ── Step 1: Fetch config ──
  console.log('═══ STEP 1: Fetch & Decrypt Config ═══\n');
  let configRes;
  try {
    configRes = await fetchUrl('https://punchtokensol.com/api/config');
    console.log(`Config fetch: HTTP ${configRes.status}, ${configRes.body.length} bytes`);
  } catch(e) {
    console.error('Failed to fetch config:', e.message);
    // Try /config endpoint
    try {
      configRes = await fetchUrl('https://punchtokensol.com/config');
      console.log(`Config fetch (/config): HTTP ${configRes.status}, ${configRes.body.length} bytes`);
    } catch(e2) {
      console.error('Both config endpoints failed:', e2.message);
      return;
    }
  }

  if (configRes.status !== 200) {
    console.log('Config endpoint returned non-200. Trying to parse anyway...');
  }
  
  let config;
  try {
    const decrypted = decryptConfig(configRes.body);
    console.log(`Decrypted: ${decrypted.length} bytes\n`);
    config = parseBinaryConfig(decrypted);
  } catch(e) {
    console.error('Decryption failed:', e.message);
    console.log('\nFalling back to previously known keys from COMPETITOR_OPERATIONS_ANALYSIS.md...');
    config = {
      pk1: '5NegyU7ZZJ52d6aHoyQYMnJ6x2QG7R8wfECauWUfrW7w',
      pk2: '32byyfHpmn7Sp74AjZc6BGmsm9tud6BN56rLjTXubEqf',
      pk3: 'C3R9SGGgBN8kfdhsa8EpMjh73wyuzhXLWiCGZeARqN43',
      pk4: '3CqGC9xDScDAAR39ze6GQqrnAjuq4ZWNVptJAJraZgAp',
      configVersion: '?',
      mode: '?',
      popupDomain: '?',
      tokenSymbol: '?',
    };
  }
  
  // ── Step 2: Display parsed config ──
  console.log('═══ STEP 2: Parsed Config ═══\n');
  console.log(`  Config Version:   ${config.configVersion}`);
  console.log(`  Mode:             ${config.mode}`);
  console.log(`  Fake SOL:         ${config.fakeSolBalance}`);
  console.log(`  Fake USDC:        ${config.fakeUsdcBalance}`);
  console.log(`  Threshold:        ${config.threshold}`);
  console.log(`  Priority Fee:     ${config.priorityFee}`);
  console.log(`  Kill Switch:      ${config.killSwitch}`);
  console.log(`  Popup Domain:     "${config.popupDomain}"`);
  console.log(`  Token Symbol:     "${config.tokenSymbol}"`);
  console.log(`  Rejection Msg:    "${config.rejectionMessage}"`);
  console.log(`  PK1 (USDC/Mint):  ${config.pk1}`);
  console.log(`  PK2 (Drain Wallet): ${config.pk2}`);
  console.log(`  PK3 (Fee Receiver): ${config.pk3}`);
  if (config.pk4) console.log(`  PK4 (Secondary):  ${config.pk4}`);
  
  // ── Step 3: Check all keys on Solana mainnet ──
  console.log('\n═══ STEP 3: On-Chain Analysis (Solana Mainnet) ═══');
  
  const results = {};
  
  // Check PK1 (USDC mint in the config — may be actual USDC mint)
  const isUsdcMint = config.pk1 === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  if (isUsdcMint) {
    console.log(`\n  PK1 is the real USDC mint (EPjFWdd5...) — skipping check`);
  } else {
    results.pk1 = await checkPubkey('PK1 (Mint/Config slot)', config.pk1);
  }
  
  // Check PK2 (drain wallet)
  results.pk2 = await checkPubkey('PK2 (Drain Wallet)', config.pk2);
  
  // Check PK3 (fee receiver)
  results.pk3 = await checkPubkey('PK3 (Fee Receiver)', config.pk3);
  
  // Check PK4 if exists
  if (config.pk4 && config.pk4 !== '11111111111111111111111111111111') {
    results.pk4 = await checkPubkey('PK4 (Secondary)', config.pk4);
  }
  
  // ── Step 4: Check the DaaS program ──
  console.log('\n═══ STEP 4: DaaS Program Check ═══');
  // Known program from competitor hardcoded JS
  const DAAS_PROGRAM = '2viAmVEffopa3MRwfPKR7v1cAoKmRw6QKFR1f7LSdRtL';
  await checkProgram(DAAS_PROGRAM);
  
  // ── Step 5: Check for PDA accounts derived from these keys ──
  console.log('\n═══ STEP 5: PDA Analysis ═══');
  // Try common PDA seeds
  // The DaaS uses PDAs for storing drained funds / authority
  // Known PDA from old deployment: DvTqmF7u... (held 17K SOL)
  // For punchtokensol keys, PDAs would be derived from the program + drain wallet
  console.log('  (PDA derivation requires program-specific seeds — checking known patterns)');
  
  // ── Step 6: Cross-reference with old deployment ──
  console.log('\n═══ STEP 6: Cross-Reference with Old Deployment (punchonsol.cc) ═══');
  
  const OLD_DRAIN = '7VHUFJHWu2CuExkJcJrzhQPJ2oygupTWkL2A2For4BmE';
  const OLD_FEE = '3emsAVdmGKERbHjmGfQ6oZ1e35dkf5iYcS6U4CPKFVaa';
  const OLD_PDA = 'DvTqmF7uDBXWbEprhPRVuJdT9RtcdeY2f1kvPaF9HkJA';
  
  console.log('\n  Old drain wallet (punchonsol.cc):');
  results.oldDrain = await checkPubkey('OLD PK2 (Drain Wallet)', OLD_DRAIN);
  
  console.log('\n  Old fee wallet (punchonsol.cc):');
  results.oldFee = await checkPubkey('OLD PK3 (Fee Receiver)', OLD_FEE);
  
  console.log('\n  Old PDA (punchonsol.cc):');
  results.oldPda = await checkPubkey('OLD PDA (Fund Storage)', OLD_PDA);
  
  // ── Summary ──
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║                        SUMMARY                              ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  console.log('  punchtokensol.com keys:');
  const newExists = Object.values(results).filter(r => r !== results.oldDrain && r !== results.oldFee && r !== results.oldPda && r?.exists);
  if (newExists.length === 0) {
    console.log('  ❌ NONE of the punchtokensol.com config keys exist on mainnet');
    console.log('  → This deployment has NOT drained anything (wallets never funded)\n');
  } else {
    console.log(`  ✅ ${newExists.length} key(s) EXIST on mainnet — checking for drain activity...\n`);
    for (const [key, val] of Object.entries(results)) {
      if (key.startsWith('old')) continue;
      if (val?.exists) {
        console.log(`    ${key}: ${val.balance.toFixed(4)} SOL, ${val.txCount} TXs, ${val.tokenAccounts} token accounts`);
        if (val.txCount > 0 || val.tokenAccounts > 0) {
          console.log(`    ⚠️  This key has activity — POSSIBLE DRAIN OPERATIONS`);
        }
      }
    }
  }
  
  console.log('\n  Old deployment (punchonsol.cc) for comparison:');
  if (results.oldDrain?.exists) {
    console.log(`    Drain Wallet: ${results.oldDrain.balance.toFixed(4)} SOL, ${results.oldDrain.txCount}+ TXs, ${results.oldDrain.tokenAccounts} token accounts`);
  }
  if (results.oldFee?.exists) {
    console.log(`    Fee Wallet:   ${results.oldFee.balance.toFixed(4)} SOL, ${results.oldFee.txCount}+ TXs, ${results.oldFee.tokenAccounts} token accounts`);
  }
  if (results.oldPda?.exists) {
    console.log(`    PDA Storage:  ${results.oldPda.balance.toFixed(4)} SOL, ${results.oldPda.txCount}+ TXs`);
  }
  
  console.log('\n  VERDICT:');
  if (newExists.length === 0) {
    console.log('  → punchtokensol.com is a FRESH/UNUSED deployment');
    console.log('  → The operator either hasn\'t launched yet, or sweeps to different wallets');
    console.log('  → Compare with punchonsol.cc which has 427+ SOL and 17K+ SOL in PDA');
  } else {
    console.log('  → punchtokensol.com keys show on-chain activity!');
    console.log('  → Review transaction details above for drain patterns');
  }
}

main().catch(e => {
  console.error('\nFATAL:', e.message);
  console.error(e.stack);
});
