const https = require('https');

function fetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const opts = {
      hostname: u.hostname,
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json',
        'Origin': 'https://punchtokensol.com',
        'Referer': 'https://punchtokensol.com/',
        ...(options.headers || {})
      },
      timeout: 15000,
    };
    const req = https.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', e => resolve({ status: 0, error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    if (options.body) req.write(options.body);
    req.end();
  });
}

function rpc(method, params) {
  return fetch('https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }).then(r => JSON.parse(r.body));
}

(async () => {
  // ===== Part 1: Probe punchtokensol.com handler with different payloads =====
  console.log('=== PROBING punchtokensol.com /api/handler ===\n');
  
  const payloads = [
    { label: 'scan with wallet+chain', data: { action: 'scan', wallet: 'DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV', chain: 'solana' } },
    { label: 'scan with address', data: { action: 'scan', address: 'DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV' } },
    { label: 'confirm', data: { action: 'confirm', wallet: 'test', tx: 'test' } },
    { label: 'connect', data: { action: 'connect', wallet: 'DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV' } },
    { label: 'empty object', data: {} },
    { label: 'with chain=SOL', data: { a: 'scan', w: 'DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV', c: 'SOL' } },
  ];

  for (const p of payloads) {
    const res = await fetch('https://punchtokensol.com/api/handler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(p.data),
    });
    console.log(`[${p.label}] Status: ${res.status} -> ${res.body?.substring(0, 300)}`);
  }

  // ===== Part 2: Try etherdinner.com with ports/subdomains =====
  console.log('\n=== TRYING etherdinner.com with paths ===\n');
  const etherPaths = ['/d', '/s', '/c', '/b', '/api', '/v1', '/api/v1/handler', '/ws'];
  for (const p of etherPaths) {
    const res = await fetch('https://etherdinner.com' + p);
    console.log(`etherdinner.com${p} -> ${res.status} ${res.body?.substring(0, 100)}`);
  }

  // ===== Part 3: Check PDA authority on-chain for token holdings and recent TXs =====
  console.log('\n=== PDA AUTHORITY ON-CHAIN ANALYSIS ===\n');
  const pdaAuth = 'DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV';
  
  // Get token accounts
  const tokenAccts = await rpc('getTokenAccountsByOwner', [pdaAuth, { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' }, { encoding: 'jsonParsed' }]);
  const tokenList = tokenAccts.result?.value || [];
  console.log(`Token accounts (SPL): ${tokenList.length}`);
  for (const t of tokenList.slice(0, 10)) {
    const info = t.account?.data?.parsed?.info;
    console.log(`  Mint: ${info?.mint} | Balance: ${info?.tokenAmount?.uiAmountString} | Decimals: ${info?.tokenAmount?.decimals}`);
  }
  
  // Token-2022 accounts
  const token22Accts = await rpc('getTokenAccountsByOwner', [pdaAuth, { programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' }, { encoding: 'jsonParsed' }]);
  const token22List = token22Accts.result?.value || [];
  console.log(`\nToken-2022 accounts: ${token22List.length}`);
  for (const t of token22List.slice(0, 10)) {
    const info = t.account?.data?.parsed?.info;
    console.log(`  Mint: ${info?.mint} | Balance: ${info?.tokenAmount?.uiAmountString}`);
  }

  // Recent TX signatures
  const sigs = await rpc('getSignaturesForAddress', [pdaAuth, { limit: 5 }]);
  console.log(`\nRecent TXs for PDA authority:`);
  for (const s of (sigs.result || [])) {
    console.log(`  ${s.signature} | slot: ${s.slot} | err: ${s.err ? JSON.stringify(s.err) : 'none'}`);
  }

  // ===== Part 4: Check drain authority (FeeZ57...) for recent TXs =====
  console.log('\n=== DRAIN AUTHORITY (FeeZ57bG...) RECENT TXS ===\n');
  const drainAuth = 'FeeZ57bG4oNRefumrLtLr3Z4V9tpXrKKBJn2A4KQNuu3';
  const drainSigs = await rpc('getSignaturesForAddress', [drainAuth, { limit: 5 }]);
  for (const s of (drainSigs.result || [])) {
    console.log(`  ${s.signature} | slot: ${s.slot} | err: ${s.err ? JSON.stringify(s.err) : 'none'}`);
  }

  // ===== Part 5: Check the competitor program's recent TXs =====
  console.log('\n=== COMPETITOR PROGRAM RECENT TXS ===\n');
  const progSigs = await rpc('getSignaturesForAddress', ['2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV', { limit: 5 }]);
  for (const s of (progSigs.result || [])) {
    console.log(`  ${s.signature} | slot: ${s.slot} | err: ${s.err ? JSON.stringify(s.err) : 'none'}`);
  }
})();
