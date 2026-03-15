const fs = require('fs');

const raw = fs.readFileSync('c:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');
let u = raw;
u = u.replace(/\\"/g, '"');
u = u.replace(/\\n/g, '\n');
u = u.replace(/\\\\/g, '\\');
u = u.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

// Extract from offset 199705 where helius-rpc is found
// The pattern is: 崷="https://mainnet.helius-rpc.com/?api-key=",扢=[...]
const helius_idx = u.indexOf('helius-rpc');
const prefix_start = u.lastIndexOf('崷=', helius_idx);
const array_start = u.indexOf('扢=[', prefix_start);
const array_end = u.indexOf(']', array_start + 3);

const prefix_str = u.substring(prefix_start, array_start);
const array_str = u.substring(array_start + 2, array_end + 1);

console.log('=== PREFIX ===');
console.log(prefix_str);
console.log('\n=== FULL ARRAY ===');
console.log(array_str);

// Also get what comes after the array
console.log('\n=== AFTER ARRAY (200 chars) ===');
console.log(u.substring(array_end + 1, array_end + 201));

// Now extract just the URL strings manually
const fullCtx = u.substring(prefix_start, array_end + 1);
console.log('\n=== FULL CONTEXT ===');
console.log(fullCtx);

// Also look for the 員 class (connection pool) and how rotation works
const poolIdx = u.indexOf('忷=new 員');
if (poolIdx > 0) {
  console.log('\n=== CONNECTION POOL USAGE ===');
  console.log(u.substring(poolIdx, poolIdx + 400));
}

// Find 員 class definition
const classIdx = u.indexOf('員=class');
if (classIdx > 0) {
  console.log('\n=== 員 CLASS (first 800 chars) ===');
  console.log(u.substring(classIdx, classIdx + 800));
}
