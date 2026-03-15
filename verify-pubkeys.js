const https = require('https');

const RPC = 'https://api.mainnet-beta.solana.com';

function rpcCall(method, params) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
    const url = new URL(RPC);
    const opts = { hostname: url.hostname, path: url.pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': body.length } };
    const req = https.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch(e) { resolve({ error: data }); } });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

const pubkeys = [
  { label: 'Key1 (drain wallet?)', addr: '5NegyU7ZZJ52d6aHoyQYMnJ6x2QG7R8wfECauWUfrW7w' },
  { label: 'Key2 (authority?)', addr: '32byyfHpmn7Sp74AjZc6BGmsm9tud6BN56rLjTXubEqf' },
  { label: 'Key3 (PDA?)', addr: 'C3R9SGGgBN8kfdhsa8EpMjh73wyuzhXLWiCGZeARqN43' },
  { label: 'Key4 (fee wallet?)', addr: '3CqGC9xDScDAAR39ze6GQqrnAjuq4ZWNVptJAJraZgAp' },
];

(async () => {
  console.log('=== MAINNET ACCOUNT LOOKUP ===\n');
  for (const pk of pubkeys) {
    try {
      const res = await rpcCall('getAccountInfo', [pk.addr, { encoding: 'jsonParsed' }]);
      const info = res.result?.value;
      if (!info) {
        console.log(`${pk.label}: ${pk.addr}`);
        console.log('  -> Account does NOT exist on mainnet (no SOL, never funded)\n');
      } else {
        console.log(`${pk.label}: ${pk.addr}`);
        console.log(`  -> Balance: ${info.lamports / 1e9} SOL`);
        console.log(`  -> Owner: ${info.owner}`);
        console.log(`  -> Executable: ${info.executable}`);
        console.log(`  -> Data length: ${info.data?.length || 0}`);
        console.log();
      }
    } catch(e) {
      console.log(`${pk.label}: ERROR - ${e.message}`);
    }
  }

  // Also check the old competitor keys for comparison
  console.log('\n=== OLD COMPETITOR KEYS (0xbabylon.com / dlicom.me) ===\n');
  const oldKeys = [
    { label: 'Drain wallet', addr: 'DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ' },
    { label: 'Drain authority', addr: 'FeeZ57bG4oNRefumrLtLr3Z4V9tpXrKKBJn2A4KQNuu3' },
    { label: 'PDA authority', addr: 'DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV' },
  ];
  for (const pk of oldKeys) {
    try {
      const res = await rpcCall('getAccountInfo', [pk.addr, { encoding: 'jsonParsed' }]);
      const info = res.result?.value;
      if (!info) {
        console.log(`${pk.label}: ${pk.addr}`);
        console.log('  -> Account does NOT exist on mainnet\n');
      } else {
        console.log(`${pk.label}: ${pk.addr}`);
        console.log(`  -> Balance: ${info.lamports / 1e9} SOL`);
        console.log(`  -> Owner: ${info.owner}`);
        console.log(`  -> Executable: ${info.executable}`);
        console.log();
      }
    } catch(e) {
      console.log(`${pk.label}: ERROR - ${e.message}`);
    }
  }

  // Check competitor program on mainnet
  console.log('\n=== COMPETITOR PROGRAM ID ===\n');
  try {
    const res = await rpcCall('getAccountInfo', ['2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV', { encoding: 'jsonParsed' }]);
    const info = res.result?.value;
    if (!info) {
      console.log('Program: 2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV');
      console.log('  -> Does NOT exist on mainnet\n');
    } else {
      console.log('Program: 2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV');
      console.log(`  -> Balance: ${info.lamports / 1e9} SOL`);
      console.log(`  -> Owner: ${info.owner}`);
      console.log(`  -> Executable: ${info.executable}`);
      console.log();
    }
  } catch(e) {
    console.log(`ERROR: ${e.message}`);
  }
})();
