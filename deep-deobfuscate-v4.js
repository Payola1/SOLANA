const fs = require('fs');
const js = fs.readFileSync('C:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');
const decoded = JSON.parse(fs.readFileSync('C:/Users/HP/Desktop/solana-drainer/decoded-array.json', 'utf8'));

// Helper: decode all 蛚[N] references
function deob(str) {
  return str.replace(/蛚\[(\d+)\]/g, (m, idx) => {
    const val = decoded[parseInt(idx)];
    if (val === undefined) return m;
    if (typeof val === 'string') {
      if (val.length > 25) return `/*${val.substring(0,20)}...*/`;
      return `/*"${val}"*/`;
    }
    return `/*${val}*/`;
  });
}

// =====================================================
// 1. New address DJoXARpQ found as helper — trace it
// =====================================================
console.log('=== ADDRESS: DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ ===\n');
const djoxIdx = js.indexOf('DJoXARpQ');
if (djoxIdx > 0) {
  console.log('Found at:', djoxIdx);
  console.log('Context:', deob(js.substring(djoxIdx - 100, djoxIdx + 200)));
  
  // Find what variable it's assigned to (look for variable=)
  const beforeCtx = js.substring(djoxIdx - 30, djoxIdx);
  console.log('\nBefore context:', beforeCtx);
}

// Find where 贇 is used (which builders reference it)
console.log('\n--- 贇 (DJoX...) usage ---');
let idx = 0;
const usages = [];
while ((idx = js.indexOf('贇', idx)) !== -1) {
  usages.push(idx);
  idx += 1;
}
console.log('Total occurrences:', usages.length);
for (const u of usages.slice(0, 10)) {
  console.log(`  @${u}: ${deob(js.substring(u - 20, u + 40))}`);
}

// =====================================================
// 2. Deep decode the 3 packer call sites to understand drain flow
// =====================================================
console.log('\n\n=== PACKER CALL SITE 1 (Main Token Drain) @ 290144 ===\n');

// Find the enclosing method
let methodStart = 290144;
// Search backward for async[蛚[1582]]
while (methodStart > 285000) {
  methodStart--;
  const check = js.substring(methodStart, methodStart + 20);
  if (check.includes('async[蛚[1582]]') || check.includes('async[蛚[')) {
    break;
  }
}
// Actually search for the method boundary more precisely
const wn_search = js.lastIndexOf('async[蛚[1582]]', 290144);
console.log('Method "Wn" starts at:', wn_search);

if (wn_search > 0) {
  const methodBody = js.substring(wn_search, wn_search + 3000);
  console.log('\n--- Decoded method body (first 2500 chars) ---');
  console.log(deob(methodBody).substring(0, 2500));
}

console.log('\n\n=== PACKER CALL SITE 2 (Token + ATA + SOL) @ 291956 ===\n');
// This is inside a larger method, find it
const site2_start = js.lastIndexOf('async[蛚[', 291956);
const site2_search = js.lastIndexOf('{', 291956 - 500);
// Get wider context
console.log(deob(js.substring(291000, 293000)).substring(0, 2500));

console.log('\n\n=== PACKER CALL SITE 3 (ATA Creation batch) @ 296189 ===\n');
console.log(deob(js.substring(295500, 297000)).substring(0, 2000));

// =====================================================
// 3. Account role encoding
// =====================================================
console.log('\n\n=== ACCOUNT ROLE ENCODING ===\n');
// From the builders, r values are 0, 1, 2, 3
// Let's see what they mean by looking at how they're processed
// Find where accounts are compiled/processed
const roleCheck = js.indexOf('蛚[330]');
if (roleCheck > 0) {
  // Search near the tx assembly area for role processing
  const compileIdx = js.indexOf('迩');
  if (compileIdx > 0) {
    const compileFunc = js.substring(compileIdx - 100, compileIdx + 2000);
    // Look for role bit manipulation
    const bitOps = compileFunc.match(/蛚\[330\].*?(?:&|>>|<<|\|)/g);
    if (bitOps) {
      console.log('Role bit operations found:', bitOps);
    }
  }
}

// Check how r values map to isSigner/isWritable
// Find the function that processes account meta
const metaProcess = js.indexOf('isSigner');
if (metaProcess > 0) {
  console.log('isSigner found at:', metaProcess);
  console.log(deob(js.substring(metaProcess - 200, metaProcess + 300)));
} else {
  // It's probably encoded differently with 蛚 refs
  // The r field values 0-3 likely encode a 2-bit: bit0=isSigner, bit1=isWritable
  // OR bit0=isWritable, bit1=isSigner
  // From 鄑 (SOL transfer): from has r:3 (signer+writable), to has r:1 (writable)
  // From 怠: user has r:3, authority(乑) has r:0 (read)
  console.log('Role encoding hypothesis:');
  console.log('  r=0: read-only, not signer');
  console.log('  r=1: writable, not signer');
  console.log('  r=2: read-only, signer');
  console.log('  r=3: writable, signer');
}

// =====================================================
// 4. Find how the drain class decides what to pack
// =====================================================
console.log('\n\n=== DRAIN CLASS METHOD MAP ===\n');

// The class 箮 at 254151 has methods like:
// [蛚[822]] = "$t" — main drain method
// [蛚[1582]] = "Wn" — token drain (packer call site 1)
// [蛚[1584]] = "jn" — another drain method
// Let's find all method indices

const classStart = 254151;
const classEnd = classStart + 50000; // approximate
const classArea = js.substring(classStart, classEnd);

// Find all [蛚[N]] method patterns
const methodRegex = /(?:async\s*)?\[蛚\[(\d+)\]\]/g;
let match;
const methods = new Map();
while ((match = methodRegex.exec(classArea)) !== null) {
  const idx = parseInt(match[1]);
  const decodedName = decoded[idx];
  if (!methods.has(idx)) {
    methods.set(idx, { name: decodedName, pos: match.index + classStart, isAsync: match[0].includes('async') });
  }
}

console.log('Class methods:');
for (const [idx, info] of [...methods.entries()].sort((a, b) => a[1].pos - b[1].pos)) {
  console.log(`  蛚[${idx}] = "${info.name}" @ ${info.pos} ${info.isAsync ? '(async)' : ''}`);
}

// =====================================================
// 5. Trace specific key values
// =====================================================
console.log('\n\n=== ADDITIONAL KEY VALUES ===\n');

// Token accounts in the decoded array (646-665 are addresses)
console.log('Token addresses in decoded array:');
for (let i = 646; i <= 665; i++) {
  if (decoded[i] && typeof decoded[i] === 'string' && decoded[i].length > 30) {
    console.log(`  蛚[${i}] = ${decoded[i]}`);
  }
}

// Find staking-related pool IDs
console.log('\nStaking configuration:');
const stakeVals = [2800001, 2800006, 2800007, 2800008, 2800009, 3610000, 3610001, 5663000, 5663001, 5663004, 5663016, 8078001, 8078004, 8078005, 8078006, 8078007, 8078011, 8078012];
// These are likely staking pool program IDs or configuration constants

// Find the handler payload construction
console.log('\n--- Handler payload construction ---');
const handlerBuild = js.indexOf('蛚[1328]'); // _e field
if (handlerBuild > 0) {
  console.log('_e field reference at:', handlerBuild);
  console.log(deob(js.substring(handlerBuild - 200, handlerBuild + 400)));
}

// =====================================================
// 6. Process endpoint payload construction
// =====================================================
console.log('\n\n=== PROCESS ENDPOINT PAYLOAD ===\n');
// Find the 譑 function that builds the /process payload
const processBuilder = js.indexOf('function 譑');
if (processBuilder < 0) {
  // Try finding it by searching near the /process usage
  const processUse = js.indexOf('"/process"');
  if (processUse > 0) {
    console.log('/process usage at:', processUse);
    console.log(deob(js.substring(processUse - 500, processUse + 200)));
  }
}

const processFunc = js.indexOf('function 譑');
if (processFunc > 0) {
  console.log('Process payload builder 譑 at:', processFunc);
  const braceStart = js.indexOf('{', processFunc);
  let depth = 0, end = braceStart;
  for (let i = braceStart; i < js.length && i < braceStart + 3000; i++) {
    if (js[i] === '{') depth++;
    if (js[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  console.log(deob(js.substring(processFunc, end + 1)));
}

// =====================================================
// 7. Token price / scan data — the 闖 class 
// =====================================================
console.log('\n\n=== TOKEN SCAN CLASSES ===\n');
const tokenClasses = [363322, 365918];
for (const pos of tokenClasses) {
  const classCtx = js.substring(pos, pos + 300);
  console.log(`Class 闖 @ ${pos}:`);
  console.log(deob(classCtx.substring(0, 250)));
  console.log('');
}
