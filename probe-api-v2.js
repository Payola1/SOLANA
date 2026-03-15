const https = require('https');

function post(url, body, timeout = 10000) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const data = typeof body === 'string' ? body : JSON.stringify(body);
    const opts = {
      hostname: u.hostname, path: u.pathname + u.search, method: 'POST',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Content-Type': typeof body === 'string' ? 'application/json' : 'application/octet-stream',
        'Content-Length': Buffer.byteLength(data),
        'Origin': 'https://punchtokensol.com',
        'Referer': 'https://punchtokensol.com/',
      },
      timeout,
    };
    const req = https.request(opts, res => {
      let d = Buffer.alloc(0);
      res.on('data', c => d = Buffer.concat([d, c]));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: d }));
    });
    req.on('error', e => resolve({ status: 0, error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    req.write(data);
    req.end();
  });
}

function get(url, timeout = 10000) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const opts = {
      hostname: u.hostname, path: u.pathname + u.search, method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0',
        'Origin': 'https://punchtokensol.com',
      },
      timeout,
    };
    const req = https.request(opts, res => {
      let d = Buffer.alloc(0);
      res.on('data', c => d = Buffer.concat([d, c]));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: d }));
    });
    req.on('error', e => resolve({ status: 0, error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    req.end();
  });
}

(async () => {
  // From deobfuscated code: API URL = "https://" + config.Ee + "/api" + path
  // Deobfuscated API endpoints:
  //   GET  /locales?lang=XX
  //   GET  /is-banned
  //   POST /process           (wallet scan data)
  //   POST /c/i               (initial config/instructions)
  //   POST /c/c/{X}/{Y}       (confirm drain)
  //   POST /c/f/{X}           (finalize/broadcast)
  
  const backends = ['etherdinner.com', 'punchtokensol.com'];
  
  for (const backend of backends) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`BACKEND: ${backend}`);
    console.log('='.repeat(60));
    
    // Try GET endpoints
    const getEndpoints = [
      '/api/is-banned',
      '/api/locales?lang=en',
      '/api/config',
    ];
    
    for (const ep of getEndpoints) {
      const res = await get(`https://${backend}${ep}`);
      const bodyStr = res.body?.toString('utf8', 0, 200) || '';
      console.log(`\nGET ${ep} -> ${res.status}`);
      if (res.status !== 404) console.log(`  Body: ${bodyStr.substring(0, 200)}`);
    }
    
    // Try POST endpoints
    const postEndpoints = [
      { path: '/api/process', body: '{}' },
      { path: '/api/c/i', body: Buffer.from([0, 1, 2, 3]) },
      { path: '/api/c/c/test/test', body: '{}' },
      { path: '/api/c/f/test', body: Buffer.from([0, 1, 2, 3]) },
      { path: '/api/handler', body: JSON.stringify({ action: 'scan', wallet: 'test' }) },
    ];
    
    for (const ep of postEndpoints) {
      const res = await post(`https://${backend}${ep.path}`, ep.body);
      const bodyStr = res.body?.toString('utf8', 0, 200) || '';
      console.log(`\nPOST ${ep.path} -> ${res.status}`);
      if (res.status !== 404) console.log(`  Body: ${bodyStr.substring(0, 200)}`);
    }
  }
  
  // Also check Solscan for the PDA authority
  console.log('\n\n=== CHECKING PDA AUTHORITY ON SOLSCAN ===');
  const solscanRes = await get('https://api.solscan.io/v2/account?address=DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV');
  console.log(`Solscan status: ${solscanRes.status}`);
  console.log(`Body: ${solscanRes.body?.toString('utf8', 0, 500)}`);
})();
