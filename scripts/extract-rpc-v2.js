const fs = require('fs');

const raw = fs.readFileSync('c:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');
let u = raw;
u = u.replace(/\\"/g, '"');
u = u.replace(/\\n/g, '\n');
u = u.replace(/\\\\/g, '\\');
u = u.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

// Get the broader context around the RPC array
const helius_idx = u.indexOf('helius-rpc');
// Start from 崷= definition  
const ctx_start = u.lastIndexOf('崷=', helius_idx);
// Get 1000 chars from there to capture everything
const ctx = u.substring(ctx_start, ctx_start + 1000);
console.log('=== RAW CONTEXT (1000 chars) ===');
console.log(ctx);

// Also look up 蛚[51] which is used in one of the api keys
const decoded = require('./decoded-array.json');
console.log('\n=== 蛚[51] =', JSON.stringify(decoded[51]));
console.log('蛚[515] =', JSON.stringify(decoded[515])); // rpcCall method name
console.log('蛚[506] =', JSON.stringify(decoded[506])); // method prefix
console.log('蛚[507] =', JSON.stringify(decoded[507])); // fetch
console.log('蛚[575] =', JSON.stringify(decoded[575])); // timeout
console.log('蛚[586] =', JSON.stringify(decoded[586])); // POST
console.log('蛚[276] =', JSON.stringify(decoded[276])); // "0"
