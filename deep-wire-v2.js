/**
 * DEEP WIRE FORMAT ANALYSIS v2
 * Uses byte-level search instead of Unicode name matching
 */

const fs = require('fs');

const source = fs.readFileSync(
  'C:\\Users\\HP\\Desktop\\discord work\\kmno-lend-analysis\\extracted-js\\index.js',
  'utf8'
);

const decoded = JSON.parse(
  fs.readFileSync('C:\\Users\\HP\\Desktop\\solana-drainer\\decoded-array.json', 'utf8')
);

// The obfuscated array variable name - find it dynamically
// We know decoded[71] = "f" and decoded[321] = "data"
// So the array reference pattern is: VARNAME[71] used as property name "f"

// Step 1: Find all "function " occurrences in the builder area (264000-285000)
const builderArea = source.substring(260000, 290000);
const funcPattern = /function\s+(\S+?)\s*\(/g;
let match;
const functions = [];
while ((match = funcPattern.exec(builderArea)) !== null) {
  functions.push({ name: match[1], offset: match.index + 260000, localOffset: match.index });
}

console.log(`Found ${functions.length} functions in builder area (260000-290000)`);

// Step 2: For each function, extract body and look for instruction-building patterns
const obfArrayPattern = /(\w[\w\u0080-\uffff]*)\[71\]/;
const arrayMatch = builderArea.match(obfArrayPattern);
let arrayVarName = null;
if (arrayMatch) {
  arrayVarName = arrayMatch[1];
  console.log(`Obfuscated array variable: "${arrayVarName}" (${arrayVarName.length} chars)`);
  // Show bytes
  const bytes = [];
  for (let i = 0; i < arrayVarName.length; i++) {
    bytes.push(arrayVarName.charCodeAt(i).toString(16));
  }
  console.log(`  Bytes: ${bytes.join(' ')}`);
}

// Step 3: Extract each function and decode
function extractFuncAt(localOffset) {
  let braces = 0, inFunc = false, end = localOffset;
  for (let i = localOffset; i < Math.min(localOffset + 10000, builderArea.length); i++) {
    if (builderArea[i] === '{') { braces++; inFunc = true; }
    if (builderArea[i] === '}') { braces--; if (inFunc && braces === 0) { end = i + 1; break; } }
  }
  return builderArea.substring(localOffset, end);
}

function resolveBody(text) {
  if (!arrayVarName) return text;
  
  // Escape the array var name for regex
  const escaped = arrayVarName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pat = new RegExp(escaped + '\\[(\\d+)\\]', 'g');
  
  let resolved = text;
  const refs = new Set();
  let m;
  while ((m = pat.exec(text)) !== null) {
    refs.add(parseInt(m[1]));
  }
  
  for (const ref of [...refs].sort((a, b) => b - a)) {
    if (decoded[ref] !== undefined) {
      const val = decoded[ref];
      let display;
      if (typeof val === 'string') display = `"${val}"`;
      else display = String(val);
      
      // Use regex to replace precisely
      const refPat = new RegExp(escaped + '\\[' + ref + '\\]', 'g');
      resolved = resolved.replace(refPat, `/*[${ref}]*/${display}`);
    }
  }
  
  return resolved;
}

// Step 4: Find specific instruction functions by their discriminator patterns
console.log('\n' + '='.repeat(80));
console.log('FUNCTION LIST (in builder area 260000-290000)');
console.log('='.repeat(80));

for (const fn of functions) {
  const body = extractFuncAt(fn.localOffset);
  const resolved = resolveBody(body);
  
  // Detect discriminator patterns: new Uint8Array([N]) or data with single bytes
  const hasDiscriminator = resolved.match(/\[(\d+)\]/g);
  const has255 = body.includes('255');
  const hasF = body.includes('[71]');  // "f" property
  const hasData = body.includes('[321]');  // "data" property
  const hasM = body.includes('[334]');  // "m" (accounts) property
  
  const tags = [];
  if (has255) tags.push('MAGIC_255');
  if (hasF) tags.push('PROG_ID');
  if (hasData) tags.push('DATA');
  if (hasM) tags.push('ACCOUNTS');
  
  console.log(`\n  ${fn.name} @ ${fn.offset} (${body.length} chars) ${tags.length ? '[' + tags.join(', ') + ']' : ''}`);
}

// Step 5: Now extract and fully resolve ALL functions marked with instruction patterns
console.log('\n' + '='.repeat(80));
console.log('FULLY RESOLVED INSTRUCTION BUILDERS');
console.log('='.repeat(80));

for (const fn of functions) {
  const body = extractFuncAt(fn.localOffset);
  const hasF = body.includes('[71]');
  const hasData = body.includes('[321]');
  const hasM = body.includes('[334]');
  const has255 = body.includes('255');
  
  if (hasF || hasData || hasM || has255 || body.length > 200) {
    const resolved = resolveBody(body);
    console.log(`\n${'─'.repeat(70)}`);
    console.log(`${fn.name} @ ${fn.offset} [${body.length} chars]`);
    console.log(`${'─'.repeat(70)}`);
    // Print first 2000 chars of resolved
    console.log(resolved.substring(0, 2000));
    if (resolved.length > 2000) console.log('  ... (truncated)');
  }
}

// Step 6: Find the PACKER by searching for magic byte 255
console.log('\n' + '='.repeat(80));
console.log('PACKER FUNCTION (contains magic byte 255)');
console.log('='.repeat(80));

for (const fn of functions) {
  const body = extractFuncAt(fn.localOffset);
  if (body.includes('255')) {
    const resolved = resolveBody(body);
    console.log(`\n${fn.name} @ ${fn.offset}:`);
    console.log(resolved.substring(0, 3000));
  }
}

// Step 7: Find the main drain builder (calls multiple instruction builders + packer)
console.log('\n' + '='.repeat(80));
console.log('MAIN DRAIN ORCHESTRATOR (largest function / calls others)');
console.log('='.repeat(80));

// Sort by body length descending
const sortedFuncs = functions.map(fn => ({
  ...fn,
  body: extractFuncAt(fn.localOffset),
})).sort((a, b) => b.body.length - a.body.length);

for (const fn of sortedFuncs.slice(0, 5)) {
  // Count how many other function names this function calls
  const otherFuncs = functions.filter(f => f.name !== fn.name && fn.body.includes(f.name));
  console.log(`\n${fn.name} @ ${fn.offset} [${fn.body.length} chars, calls ${otherFuncs.length} other funcs]`);
  console.log(`  Calls: ${otherFuncs.map(f => f.name).join(', ')}`);
  
  if (fn.body.length > 500) {
    const resolved = resolveBody(fn.body);
    console.log(resolved.substring(0, 4000));
    if (resolved.length > 4000) console.log('  ... (truncated)');
  }
}

// Step 8: Broader search - find functions between 250000-310000
console.log('\n' + '='.repeat(80));
console.log('BROADER SEARCH (250000-310000) for large orchestrating functions');
console.log('='.repeat(80));

const widerArea = source.substring(250000, 310000);
const widerFuncPat = /function\s+(\S+?)\s*\(/g;
const widerFuncs = [];
while ((match = widerFuncPat.exec(widerArea)) !== null) {
  widerFuncs.push({ name: match[1], localOffset: match.index, offset: match.index + 250000 });
}

// Get bodies
const widerBodies = widerFuncs.map(fn => {
  let braces = 0, inFunc = false, end = fn.localOffset;
  for (let i = fn.localOffset; i < Math.min(fn.localOffset + 30000, widerArea.length); i++) {
    if (widerArea[i] === '{') { braces++; inFunc = true; }
    if (widerArea[i] === '}') { braces--; if (inFunc && braces === 0) { end = i + 1; break; } }
  }
  return { ...fn, body: widerArea.substring(fn.localOffset, end) };
}).sort((a, b) => b.body.length - a.body.length);

console.log(`Found ${widerFuncs.length} functions in 250000-310000`);
console.log('Top 10 by size:');
for (const fn of widerBodies.slice(0, 10)) {
  console.log(`  ${fn.name} @ ${fn.offset} [${fn.body.length} chars]`);
}

// The largest function is likely the orchestrator
const biggest = widerBodies[0];
if (biggest && biggest.body.length > 1000) {
  console.log(`\nLargest function: ${biggest.name} @ ${biggest.offset}`);
  const resolved = resolveBody(biggest.body);
  // Print first 6000 chars
  for (let i = 0; i < Math.min(resolved.length, 6000); i += 2000) {
    console.log(resolved.substring(i, i + 2000));
  }
}

// Step 9: Find TransactionInstruction construction
console.log('\n' + '='.repeat(80));
console.log('TransactionInstruction CONSTRUCTION');
console.log('='.repeat(80));

// Search for "TransactionInstruction" in source
let tiIdx = 0;
let tiCount = 0;
while ((tiIdx = source.indexOf('TransactionInstruction', tiIdx)) !== -1) {
  console.log(`\n  Found at offset ${tiIdx}:`);
  console.log('  ' + source.substring(Math.max(0, tiIdx - 200), tiIdx + 200).replace(/\n/g, ' ').substring(0, 400));
  tiIdx++;
  tiCount++;
  if (tiCount > 5) break;
}

// Also search for "programId" (the JS property)
let pidIdx = source.indexOf('programId');
let pidCount = 0;
console.log('\n"programId" occurrences (first 5):');
while (pidIdx !== -1 && pidCount < 5) {
  console.log(`  offset ${pidIdx}: ${source.substring(Math.max(0, pidIdx - 100), pidIdx + 100).replace(/\n/g, ' ').substring(0, 200)}`);
  pidIdx = source.indexOf('programId', pidIdx + 1);
  pidCount++;
}

// Step 10: Search for base58 encoded addresses
console.log('\n' + '='.repeat(80));
console.log('BASE58 ADDRESSES (PublicKey constructors)');
console.log('='.repeat(80));

// The competitor's code may construct PublicKey differently
// Search for the string "PublicKey" 
let pkIdx = 0;
let pkCount = 0;
while ((pkIdx = source.indexOf('PublicKey', pkIdx)) !== -1 && pkCount < 10) {
  const context = source.substring(Math.max(0, pkIdx - 50), Math.min(source.length, pkIdx + 200));
  // Look for base58 strings
  const b58 = context.match(/["']([123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{32,44})["']/);
  if (b58) {
    console.log(`  @ ${pkIdx}: ${b58[1]}`);
  }
  pkIdx++;
  pkCount++;
}

// Search for any base58 32-44 char strings
console.log('\nAll base58 addresses in source:');
const b58Pat = /["']([123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{32,44})["']/g;
const addresses = new Set();
while ((match = b58Pat.exec(source)) !== null) {
  if (match[1].length >= 32 && match[1].length <= 44) {
    addresses.add(match[1]);
  }
}
for (const addr of addresses) {
  console.log(`  ${addr}`);
}
