/**
 * Trace how the competitor's obfuscated JS parses the binary config
 * to extract the popup domain
 */

const fs = require('fs');

// Read and unescape the competitor's JS
const raw = fs.readFileSync('c:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');
const code = raw.replace(/\\(["\\\/bfnrt]|u[0-9a-fA-F]{4})/g, (m, c) => {
  const map = {'"':'"','\\':'\\','/':'/','b':'\b','f':'\f','n':'\n','r':'\r','t':'\t'};
  return map[c] || String.fromCharCode(parseInt(c.slice(1), 16));
});

const arr = require('../decoded-array.json');

console.log('Code length:', code.length);
console.log('');

// 1. Search for "config loading" context
const configLoadIdx = code.indexOf('config loading');
if (configLoadIdx > -1) {
  console.log('=== "config loading" context (±500 chars) ===');
  console.log(code.substring(configLoadIdx - 500, configLoadIdx + 500));
  console.log('\n');
}

// 2. Search for DataView (binary config parsing uses DataView)
const dvMatches = [];
let searchFrom = 0;
while (true) {
  const idx = code.indexOf('DataView', searchFrom);
  if (idx === -1) break;
  dvMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`DataView occurrences: ${dvMatches.length}`);
dvMatches.forEach((idx, i) => {
  console.log(`\n--- DataView #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 150, idx + 250));
});

// 3. Search for Uint8Array 
const u8Matches = [];
searchFrom = 0;
while (true) {
  const idx = code.indexOf('Uint8Array', searchFrom);
  if (idx === -1) break;
  u8Matches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\nUint8Array occurrences: ${u8Matches.length}`);
// Only show first 5 and any near config-related code
u8Matches.slice(0, 10).forEach((idx, i) => {
  console.log(`\n--- Uint8Array #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 100, idx + 200));
});

// 4. Search for getFloat32 / getUint8 / getUint16 (binary parsing)
for (const method of ['getFloat32', 'getUint8', 'getUint16', 'getInt32', 'getUint32']) {
  const idx = code.indexOf(method);
  if (idx > -1) {
    console.log(`\n\n=== ${method} at char ${idx} ===`);
    console.log(code.substring(idx - 200, idx + 300));
  }
}

// 5. Search for TextDecoder (used to decode string from binary)
const tdIdx = code.indexOf('TextDecoder');
if (tdIdx > -1) {
  console.log('\n\n=== TextDecoder context ===');
  console.log(code.substring(tdIdx - 300, tdIdx + 400));
}

// 6. Search for the string "hostname" usage near popup opening  
const hnMatches = [];
searchFrom = 0;
while (true) {
  const idx = code.indexOf(arr[1519], searchFrom); // "hostname"
  if (idx === -1) break;
  hnMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\n"hostname" literal occurrences: ${hnMatches.length}`);
hnMatches.forEach((idx, i) => {
  console.log(`\n--- hostname #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 200, idx + 200));
});

// 7. Search for "pathname" usage
const pnMatches = [];
searchFrom = 0;
while (true) {
  const idx = code.indexOf(arr[1525], searchFrom); // "pathname"
  if (idx === -1) break;
  pnMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\n"pathname" literal occurrences: ${pnMatches.length}`);
pnMatches.forEach((idx, i) => {
  console.log(`\n--- pathname #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 200, idx + 200));
});

// 8. Critical: Search for arr[434] ("open") - window.open usage
const openMatches = [];
searchFrom = 0;
// The obfuscated code uses 蛚[434] for "open"
const openPattern = '\u86DA[434]';
while (true) {
  const idx = code.indexOf(openPattern, searchFrom);
  if (idx === -1) break;
  openMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\n蛚[434] ("open") occurrences: ${openMatches.length}`);
openMatches.forEach((idx, i) => {
  console.log(`\n--- open #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 300, idx + 400));
});

// 9. Search for "popup" in the code
searchFrom = 0;
const popupMatches = [];
while (true) {
  const idx = code.indexOf('popup', searchFrom);
  if (idx === -1) break;
  popupMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\n"popup" literal occurrences: ${popupMatches.length}`);
popupMatches.forEach((idx, i) => {
  console.log(`\n--- popup #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 100, idx + 200));
});

// 10. Search for arr[502] ("https://") - URL construction
const httpsPattern = '\u86DA[502]';
searchFrom = 0;
const httpsMatches = [];
while (true) {
  const idx = code.indexOf(httpsPattern, searchFrom);
  if (idx === -1) break;
  httpsMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\n蛚[502] ("https://") occurrences: ${httpsMatches.length}`);
httpsMatches.forEach((idx, i) => {
  console.log(`\n--- https:// #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 200, idx + 400));
});

// 11. Search for "/connect" (popup URL path)
const connectPathPattern = '\u86DA[1308]';
searchFrom = 0;
const connectMatches = [];
while (true) {
  const idx = code.indexOf(connectPathPattern, searchFrom);
  if (idx === -1) break;
  connectMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\n蛚[1308] (".connect") occurrences: ${connectMatches.length}`);
connectMatches.forEach((idx, i) => {
  console.log(`\n--- .connect #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 200, idx + 300));
});

// 12. Search for 蛚[1489] ("https://dlicom.me") - backend URL
const dlicomPattern = '\u86DA[1489]';
searchFrom = 0;
const dlicomMatches = [];
while (true) {
  const idx = code.indexOf(dlicomPattern, searchFrom);
  if (idx === -1) break;
  dlicomMatches.push(idx);
  searchFrom = idx + 1;
}
console.log(`\n\n蛚[1489] ("https://dlicom.me") occurrences: ${dlicomMatches.length}`);
dlicomMatches.forEach((idx, i) => {
  console.log(`\n--- dlicom.me #${i+1} at char ${idx} ---`);
  console.log(code.substring(idx - 200, idx + 300));
});
