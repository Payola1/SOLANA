const fs = require('fs');
const code = fs.readFileSync('C:\\Users\\HP\\Desktop\\discord work\\kmno-lend-analysis\\extracted-js\\index.js', 'utf8');
const decoded = JSON.parse(fs.readFileSync('decoded-array.json', 'utf8'));

// Find the exact position of the address string
const addrStr = '2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV';
const addrPos = code.indexOf(addrStr);
console.log('Address found at position:', addrPos);

// Extract the variable name (comes before ="address")
// Go backwards from addrPos to find the variable assignment
const beforeAddr = code.substring(addrPos - 10, addrPos);
console.log('Before addr:', JSON.stringify(beforeAddr));

// The pattern is: varName="address"
// The varName ends with =" so go back from there
const assignStart = code.lastIndexOf(',', addrPos) + 1;
const varWithQuote = code.substring(assignStart, addrPos);
console.log('Var assignment:', JSON.stringify(varWithQuote));

// Extract just the variable name (before =")
const eqPos = varWithQuote.indexOf('=');
const exactVarName = varWithQuote.substring(0, eqPos);
console.log('Exact var name:', JSON.stringify(exactVarName));
console.log('Var name length:', exactVarName.length);
console.log('Codepoints:', Array.from(exactVarName).map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase()));

// Now search for ALL occurrences
let idx = -1;
const usages = [];
while ((idx = code.indexOf(exactVarName, idx + 1)) !== -1) {
  usages.push(idx);
}
console.log('\nTotal usages of', exactVarName, ':', usages.length);

// Show each usage with context and decoded references
usages.forEach((pos, i) => {
  const start = Math.max(0, pos - 300);
  const end = Math.min(code.length, pos + 300);
  let ctx = code.substring(start, end);
  
  // Resolve decoded references
  const decodedPattern = /\u03A6\u00A2\u00DC\[(\d+)\]/g;
  let m;
  const replacements = [];
  while ((m = decodedPattern.exec(ctx)) !== null) {
    const n = parseInt(m[1]);
    if (decoded[n] !== undefined) {
      replacements.push({ from: m[0], to: '/*' + n + '*/' + JSON.stringify(decoded[n]) });
    }
  }
  for (const r of replacements) {
    ctx = ctx.split(r.from).join(r.to);
  }
  
  console.log('\n=== Usage ' + (i + 1) + ' (pos ' + pos + ') ===');
  console.log(ctx);
});
