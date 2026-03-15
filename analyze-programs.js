const fs = require('fs');
const js = fs.readFileSync('C:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');
const d = require('./decoded-array.json');

// 1. The known program assignments we found:
// 乑 = SystemProgram (11111...1)
// 璘 = Token-2022 (TokenzQd...)
// 螃 = TokenProgram (TokenkegQ...)
// 熓 = ATokenProgram

// 2. The deep-wire shows instruction builders using these programId vars:
// τ╣», Φ╜▓, Φá╖, τÆÿ, Φ₧â, τªå, τúƒ, Θêë
// Let's find where each is defined by searching for their character assignments

// 3. Let's look at the area around 235000-237000 where program vars are assigned
console.log('=== Program assignment area (235000-237000) ===');
console.log(js.substring(235000, 237000));

console.log('\n\n=== Area right before first builder (263000-264200) ===');
console.log(js.substring(263000, 264200));

// 4. Check key decoded array values for disc bytes
console.log('\n\n=== Disc bytes from decoded array ===');
console.log('69 (first byte in packer):', d[69]);  // 255 — but that's the array index, the value might be the disc
console.log('101 (used in µ¿î):', d[101]);  // 19
console.log('252 (used in Θäæ):', d[252]);  // 21
console.log('716 (used in µï¬):', d[716]);  // 20
console.log('123 (used in ΦÉú):', d[123]);  // 22
console.log('40 (data[40]=amount):', d[40]);  // 10

// These are disc bytes: 19, 20, 21, 22 — sub-instruction discriminators!
// And 255 is the outer packer disc!

console.log('\n\n=== Compute unit values ===');
console.log('543:', d[543]);  // 5000
console.log('669:', d[669]);  // 50000
console.log('672:', d[672]);  // 1700
console.log('682:', d[682]);  // 1400
console.log('745:', d[745]);  // 20000
console.log('679:', d[679]);  // 890880
console.log('692:', d[692]);  // 60000
console.log('75:', d[75]);    // compute budget unit value?
console.log('577:', d[577]);  // 10000

// 5. Look for where the Solana addresses starting with base58 are in 260000-264000 range 
// These might be the custom program ID
const base58Regex = /[=,]\"([1-9A-HJ-NP-Za-km-z]{32,44})\"/g;
let match;
let found = [];
const searchArea = js.substring(260000, 265000);
while ((match = base58Regex.exec(searchArea)) !== null) {
  found.push({ offset: 260000 + match.index, addr: match[1] });
}
console.log('\n\n=== Base58 addresses in builder area (260000-265000) ===');
found.forEach(f => console.log(f.offset, f.addr));

// Also search broader area
found = [];
const searchArea2 = js.substring(258000, 265000);
while ((match = base58Regex.exec(searchArea2)) !== null) {
  found.push({ offset: 258000 + match.index, addr: match[1] });
}
console.log('\n=== Base58 addresses in 258000-265000 ===');
found.forEach(f => console.log(f.offset, f.addr));
