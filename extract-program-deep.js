const fs = require('fs');
const code = fs.readFileSync('C:\\Users\\HP\\Desktop\\discord work\\kmno-lend-analysis\\extracted-js\\index.js', 'utf8');
const decoded = JSON.parse(fs.readFileSync('decoded-array.json', 'utf8'));

function resolve(text) {
  // Replace all Φ¢Ü[N] with decoded values
  let result = text;
  const pattern = /\u03A6\u00A2\u00DC\[(\d+)\]/g;
  let m;
  const replacements = [];
  while ((m = pattern.exec(text)) !== null) {
    const n = parseInt(m[1]);
    if (decoded[n] !== undefined) {
      replacements.push({ from: m[0], to: '/*' + n + '*/' + JSON.stringify(decoded[n]) });
    }
  }
  for (const r of replacements) {
    result = result.split(r.from).join(r.to);
  }
  return result;
}

console.log('=====================================================');
console.log('PROGRAM ID USAGE ANALYSIS: 2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV');
console.log('=====================================================\n');

// Usage 3 & 4 (pos ~238877-238960): PDA derivation functions
console.log('=== PDA DERIVATION FUNCTIONS (pos 238877) ===');
const pda1 = code.substring(238800, 239200);
console.log(resolve(pda1));

// Usage 5 (pos 264521): σÜ╕ function + Φ╜▓ assignment
console.log('\n=== CUSTOM PROGRAM INSTRUCTIONS (pos 264400-265000) ===');
const ix1 = code.substring(264400, 265100);
console.log(resolve(ix1));

// Usage 6 (pos 266174): Θƒ║ function + Φá╖ assignment + µñ╣ function
console.log('\n=== MORE INSTRUCTIONS (pos 266050-266700) ===');
const ix2 = code.substring(266050, 266800);
console.log(resolve(ix2));

// Usage 7 (pos 270664): Θêë assignment + Φ¢Ä function
console.log('\n=== INIT/VAULT INSTRUCTION (pos 270550-271200) ===');
const ix3 = code.substring(270550, 271300);
console.log(resolve(ix3));

// Usage 8 (pos 270830): τªå assignment + Θäæ function  
console.log('\n=== SOL DRAIN VIA PROGRAM (pos 270780-271500) ===');
const ix4 = code.substring(270780, 271600);
console.log(resolve(ix4));

// Also get decoded[71], [321], [334], [534], [535] which are instruction fields
console.log('\n=== KEY DECODED FIELDS ===');
[71, 321, 334, 534, 535, 50, 330, 286, 541, 577, 672, 75, 680, 681, 760, 628, 5, 104, 38, 24, 439, 1565, 126, 59, 40, 3, 9, 0, 1, 2, 6, 7, 69, 87].forEach(n => {
  console.log(`decoded[${n}] = ${JSON.stringify(decoded[n])}`);
});

// Check Φ╜▓ and Φá╖ and Θêë and τªå — all aliases for σÅá
console.log('\n=== VARIABLE ALIASES OF PROGRAM ID ===');
console.log('Φ╜▓ = σÅá (assigned at pos ~264521)');
console.log('Φá╖ = σÅá (assigned at pos ~266174)');
console.log('Θêë = σÅá (assigned at pos ~270664)');
console.log('τªå = σÅá (assigned at pos ~270830)');

// Also find DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ
const otherAddr = 'DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ';
const otherPos = code.indexOf(otherAddr);
console.log('\n=== OTHER ADDRESS: ' + otherAddr + ' ===');
console.log('Found at position:', otherPos);
if (otherPos >= 0) {
  console.log(resolve(code.substring(Math.max(0, otherPos - 100), otherPos + 200)));
}

// Extract syspv6Qe5BbK8GPEjLbMnmF9hZy7juAuePbuspciCFP usage
const sysAddr = 'syspv6Qe5BbK8GPEjLbMnmF9hZy7juAuePbuspciCFP';
const sysPos = code.indexOf(sysAddr);
console.log('\n=== τº¬ ADDRESS: ' + sysAddr + ' ===');
if (sysPos >= 0) {
  // Find other usages
  let si = -1;
  const sysName = code.substring(code.lastIndexOf(',', sysPos) + 1, sysPos - 2);
  const eqp = sysName.indexOf('=');
  const exactName = sysName.substring(0, eqp);
  console.log('Variable:', JSON.stringify(exactName));
  while ((si = code.indexOf(exactName, si + 1)) !== -1) {
    if (si === sysPos - exactName.length - 2) continue; // skip declaration
    const ctx = code.substring(Math.max(0, si - 100), Math.min(code.length, si + 200));
    console.log('  Usage at', si, ':', resolve(ctx).substring(0, 300));
  }
}
