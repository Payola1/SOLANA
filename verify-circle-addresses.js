/**
 * Verify what 7VHUF... and 3emsA... actually are
 * User says they appear related to Circle USDC minting on Twitter
 * Need to check: account data, owner, mint info, if token account → what mint/owner
 */
const https = require('https');

const MAINNET_RPC = 'https://api.mainnet-beta.solana.com';
let rpcId = 1;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function rpcCall(method, params = []) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: rpcId++, method, params });
    const req = https.request(MAINNET_RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      timeout: 20000,
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
        catch(e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58encode(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'));
  if (n === 0n) return '1';
  let e = '';
  while (n > 0n) { e = B58[Number(n % 58n)] + e; n /= 58n; }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) e = '1' + e;
  return e;
}

// Known program IDs
const KNOWN = {
  '11111111111111111111111111111111': 'System Program',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': 'SPL Token Program',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb': 'Token-2022 Program',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC Mint',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': 'USDT Mint',
  'BPFLoaderUpgradeab1e11111111111111111111111': 'BPF Loader Upgradeable',
};

async function analyzeAccount(label, address) {
  console.log(`\n${'═'.repeat(70)}`);
  console.log(`  ${label}: ${address}`);
  console.log('═'.repeat(70));
  
  // 1. Get account info with full data
  const acctRes = await rpcCall('getAccountInfo', [address, { encoding: 'base64' }]);
  await sleep(600);
  
  if (acctRes.error) {
    console.log(`  RPC Error: ${JSON.stringify(acctRes.error)}`);
    return;
  }
  
  const acct = acctRes.result?.value;
  if (!acct) {
    console.log('  ❌ Account does NOT exist');
    return;
  }
  
  const owner = acct.owner;
  const lamports = acct.lamports;
  const dataLen = acct.data[0] ? Buffer.from(acct.data[0], 'base64').length : 0;
  
  console.log(`  Owner:      ${owner} ${KNOWN[owner] ? `(${KNOWN[owner]})` : ''}`);
  console.log(`  SOL:        ${(lamports / 1e9).toFixed(6)} SOL`);
  console.log(`  Executable: ${acct.executable}`);
  console.log(`  Data size:  ${dataLen} bytes`);
  console.log(`  Rent epoch: ${acct.rentEpoch}`);
  
  // 2. If owned by Token Program → it's a TOKEN ACCOUNT, parse its data
  if (owner === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') {
    console.log('\n  ⚠️  THIS IS A TOKEN ACCOUNT (SPL Token), not a wallet!');
    
    // Token account data layout (165 bytes):
    // [0:32]   mint
    // [32:64]  owner  
    // [64:72]  amount (u64 LE)
    // [72:76]  delegateOption (u32)
    // [76:108] delegate
    // [108]    state (0=uninitialized, 1=initialized, 2=frozen)
    // [109:113] isNativeOption
    // [113:121] isNative
    // [121:129] delegatedAmount
    // [129:133] closeAuthorityOption
    // [133:165] closeAuthority
    
    const data = Buffer.from(acct.data[0], 'base64');
    if (data.length >= 72) {
      const mint = b58encode(data.subarray(0, 32));
      const tokenOwner = b58encode(data.subarray(32, 64));
      const amount = data.readBigUInt64LE(64);
      const state = data.length > 108 ? data[108] : -1;
      
      console.log(`  Token Mint:   ${mint} ${KNOWN[mint] ? `(${KNOWN[mint]})` : ''}`);
      console.log(`  Token Owner:  ${tokenOwner}`);
      console.log(`  Amount:       ${amount.toString()}`);
      console.log(`  State:        ${state === 1 ? 'Initialized' : state === 2 ? 'Frozen' : state === 0 ? 'Uninitialized' : 'Unknown'}`);
      
      if (data.length >= 133) {
        const hasDelegate = data.readUInt32LE(72) === 1;
        if (hasDelegate) {
          const delegate = b58encode(data.subarray(76, 108));
          const delegatedAmt = data.readBigUInt64LE(121);
          console.log(`  Delegate:     ${delegate}`);
          console.log(`  Delegated:    ${delegatedAmt.toString()}`);
        }
        const hasCloseAuth = data.readUInt32LE(129) === 1;
        if (hasCloseAuth) {
          const closeAuth = b58encode(data.subarray(133, 165));
          console.log(`  Close Auth:   ${closeAuth}`);
        }
      }
      
      // If mint is USDC, check if this is a known Circle account
      if (mint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') {
        console.log('\n  ✅ This is a USDC TOKEN ACCOUNT');
        console.log(`  Owner wallet: ${tokenOwner}`);
        console.log('  → Could be a Circle USDC reserve/operational account');
      }
    }
  }
  
  // 3. If owned by System Program → it's a regular wallet
  if (owner === '11111111111111111111111111111111') {
    console.log('\n  This is a regular SOL WALLET (System Program owned)');
    
    // Check recent transactions for context
    await sleep(600);
    const sigsRes = await rpcCall('getSignaturesForAddress', [address, { limit: 5 }]);
    const sigs = sigsRes.result || [];
    
    if (sigs.length > 0) {
      console.log(`\n  Last ${sigs.length} transactions:`);
      for (const sig of sigs) {
        const time = sig.blockTime ? new Date(sig.blockTime * 1000).toISOString() : 'unknown';
        const err = sig.err ? ' ❌ FAILED' : ' ✅';
        console.log(`    ${time} | ${sig.signature.slice(0, 30)}...${err}`);
      }
      
      // Get details of the most recent TX to see what programs it interacts with
      await sleep(600);
      const txRes = await rpcCall('getTransaction', [sigs[0].signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
      
      if (txRes.result) {
        const tx = txRes.result;
        const msg = tx.transaction.message;
        
        // Extract program IDs from instructions
        const programs = new Set();
        if (msg.instructions) {
          for (const ix of msg.instructions) {
            if (ix.programId) programs.add(ix.programId);
            if (ix.program) programs.add(ix.program);
          }
        }
        if (msg.innerInstructions || tx.meta?.innerInstructions) {
          for (const inner of (tx.meta?.innerInstructions || [])) {
            for (const ix of inner.instructions) {
              if (ix.programId) programs.add(ix.programId);
            }
          }
        }
        
        console.log(`\n  Programs in most recent TX:`);
        for (const p of programs) {
          console.log(`    ${p} ${KNOWN[p] ? `(${KNOWN[p]})` : ''}`);
        }
        
        // Check if it's a USDC mint/transfer operation
        if (msg.instructions) {
          for (const ix of msg.instructions) {
            if (ix.parsed) {
              console.log(`\n  Parsed instruction: ${ix.parsed.type || JSON.stringify(ix.parsed).slice(0, 100)}`);
              if (ix.parsed.info) {
                const info = ix.parsed.info;
                if (info.mint) console.log(`    Mint: ${info.mint}`);
                if (info.source) console.log(`    Source: ${info.source?.toString().slice(0, 20)}...`);
                if (info.destination) console.log(`    Dest: ${info.destination?.toString().slice(0, 20)}...`);
                if (info.amount) console.log(`    Amount: ${info.amount}`);
                if (info.authority) console.log(`    Authority: ${info.authority}`);
                if (info.mintAuthority) console.log(`    MintAuthority: ${info.mintAuthority}`);
              }
            }
          }
        }
      }
    }
    
    // Check token accounts to see what tokens this wallet holds
    await sleep(600);
    const tokenRes = await rpcCall('getTokenAccountsByOwner', [
      address,
      { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
      { encoding: 'jsonParsed' }
    ]);
    
    const tokenAccts = tokenRes.result?.value || [];
    console.log(`\n  Token accounts owned: ${tokenAccts.length}`);
    
    // Check for USDC specifically
    const usdcAcct = tokenAccts.find(ta => 
      ta.account.data.parsed.info.mint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
    );
    if (usdcAcct) {
      const usdcAmt = usdcAcct.account.data.parsed.info.tokenAmount;
      console.log(`  USDC balance: ${usdcAmt.uiAmountString} USDC`);
    }
    
    // Show top 5 by token amount
    if (tokenAccts.length > 0) {
      console.log(`\n  Top token holdings (by raw amount):`);
      const sorted = tokenAccts
        .map(ta => ({
          mint: ta.account.data.parsed.info.mint,
          amount: ta.account.data.parsed.info.tokenAmount.uiAmountString,
          decimals: ta.account.data.parsed.info.tokenAmount.decimals,
        }))
        .slice(0, 5);
      for (const t of sorted) {
        console.log(`    Mint: ${t.mint.slice(0, 20)}... | Amount: ${t.amount} | Dec: ${t.decimals}`);
      }
    }
  }
  
  // 4. Check if this address is a known USDC-related address
  // Circle's USDC on Solana uses specific authority addresses
  console.log('\n  ── Cross-reference with known USDC infrastructure ──');
  
  // Known Circle/USDC addresses on Solana:
  const CIRCLE_ADDRESSES = {
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC Mint',
    '2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2kPdENDq': 'USDC Freeze Authority',
    'BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZc56hc3UMEcKEi': 'Circle USDC Mint Authority (known)',
    '7VHUFJHWu2CuExkJcJrzhQPJ2oygupTWkL2A2For4BmE': '⚠️ THIS IS THE ADDRESS WE ARE CHECKING',
    '3emsAVdmGKERbHjmGfQ6oZ1e35dkf5iYcS6U4CPKFVaa': '⚠️ THIS IS THE ADDRESS WE ARE CHECKING',
  };
  
  if (CIRCLE_ADDRESSES[address]) {
    console.log(`  Known as: ${CIRCLE_ADDRESSES[address]}`);
  }
  
  // Check USDC mint to see its authorities
  if (address === '7VHUFJHWu2CuExkJcJrzhQPJ2oygupTWkL2A2For4BmE' || 
      address === '3emsAVdmGKERbHjmGfQ6oZ1e35dkf5iYcS6U4CPKFVaa') {
    await sleep(600);
    console.log('\n  ── Checking USDC Mint authorities ──');
    const mintRes = await rpcCall('getAccountInfo', [
      'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 
      { encoding: 'jsonParsed' }
    ]);
    if (mintRes.result?.value) {
      const mintInfo = mintRes.result.value.data.parsed.info;
      console.log(`  USDC Mint Authority:   ${mintInfo.mintAuthority || 'none'}`);
      console.log(`  USDC Freeze Authority: ${mintInfo.freezeAuthority || 'none'}`);
      console.log(`  USDC Supply:           ${mintInfo.supply}`);
      console.log(`  USDC Decimals:         ${mintInfo.decimals}`);
      
      // Check if our addresses match any USDC authority
      if (mintInfo.mintAuthority === address) {
        console.log(`\n  🔴 THIS ADDRESS IS THE USDC MINT AUTHORITY (Circle)`);
      }
      if (mintInfo.freezeAuthority === address) {
        console.log(`\n  🔴 THIS ADDRESS IS THE USDC FREEZE AUTHORITY (Circle)`);
      }
    }
  }
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║  VERIFY: Are these Circle/USDC addresses?              ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  
  await analyzeAccount(
    'ADDRESS 1 (claimed "drain wallet")',
    '7VHUFJHWu2CuExkJcJrzhQPJ2oygupTWkL2A2For4BmE'
  );
  
  await analyzeAccount(
    'ADDRESS 2 (claimed "fee receiver")',
    '3emsAVdmGKERbHjmGfQ6oZ1e35dkf5iYcS6U4CPKFVaa'
  );
  
  // Summary
  console.log('\n' + '═'.repeat(70));
  console.log('  CONCLUSION');
  console.log('═'.repeat(70));
  console.log('  If these are Circle USDC infrastructure addresses,');
  console.log('  then my earlier binary config parsing was WRONG.');
  console.log('  The bytes at PK2/PK3 offsets may not be drain wallets.');
  console.log('  The config format may differ from what I assumed.');
}

main().catch(e => console.error('FATAL:', e));
