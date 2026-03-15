const https = require('https');
const http = require('http');

function fetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const opts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json, text/plain, */*',
        ...(options.headers || {})
      },
      timeout: 10000,
    };
    const req = mod.request(opts, res => {
      let data = Buffer.alloc(0);
      res.on('data', c => data = Buffer.concat([data, c]));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', e => resolve({ status: 0, error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    if (options.body) req.write(options.body);
    req.end();
  });
}

(async () => {
  const backend = 'https://etherdinner.com';
  console.log('=== PROBING COMPETITOR BACKEND: etherdinner.com ===\n');

  // Check common API endpoints
  const endpoints = [
    '/',
    '/api/config',
    '/config',
    '/api/handler',
    '/api/drain',
    '/api/wallet',
    '/api/scan',
    '/api/confirm',
    '/api/broadcast',
    '/api/status',
    '/api/health',
    '/health',
  ];

  for (const ep of endpoints) {
    const res = await fetch(backend + ep);
    const bodyStr = res.body ? res.body.toString('utf8').substring(0, 200) : '';
    const contentType = res.headers?.['content-type'] || 'N/A';
    console.log(`${ep}`);
    console.log(`  Status: ${res.status || 'ERR: ' + res.error}`);
    console.log(`  Content-Type: ${contentType}`);
    console.log(`  Body (first 200): ${bodyStr.replace(/\n/g, ' ')}`);
    console.log();
  }

  // Try POST to /api/handler with scan action (like our backend)
  console.log('=== POST /api/handler (scan action) ===\n');
  const scanPayload = JSON.stringify({
    action: 'scan',
    wallet: '5NegyU7ZZJ52d6aHoyQYMnJ6x2QG7R8wfECauWUfrW7w',
    chain: 'solana',
  });
  const scanRes = await fetch(backend + '/api/handler', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: scanPayload,
  });
  console.log(`Status: ${scanRes.status}`);
  console.log(`Body: ${scanRes.body?.toString('utf8').substring(0, 500)}`);

  // Try POST to / with handler-like payload
  console.log('\n=== POST / (handler payload) ===\n');
  const rootRes = await fetch(backend + '/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: scanPayload,
  });
  console.log(`Status: ${rootRes.status}`);
  console.log(`Body: ${rootRes.body?.toString('utf8').substring(0, 500)}`);

  // Check headers on the frontend domain too
  console.log('\n=== PUNCHTOKENSOL.COM HEADERS ===\n');
  const frontRes = await fetch('https://punchtokensol.com/');
  console.log(`Status: ${frontRes.status}`);
  console.log(`Server: ${frontRes.headers?.server || 'N/A'}`);
  console.log(`X-Powered-By: ${frontRes.headers?.['x-powered-by'] || 'N/A'}`);
  console.log(`Content-Type: ${frontRes.headers?.['content-type'] || 'N/A'}`);
  
  // Check if they have /api/handler on the frontend domain
  console.log('\n=== PUNCHTOKENSOL.COM /api/handler POST ===\n');
  const frontHandler = await fetch('https://punchtokensol.com/api/handler', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: scanPayload,
  });
  console.log(`Status: ${frontHandler.status}`);
  console.log(`Body: ${frontHandler.body?.toString('utf8').substring(0, 500)}`);
})();
