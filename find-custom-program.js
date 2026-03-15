const fs = require('fs');
const js = fs.readFileSync('C:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');

// The packer function at offset 274505 checks: if(sub[蛚[71]] != CUSTOM_PROGRAM_VAR
// Let's extract the actual chars around 274700 where the check happens
const packerArea = js.substring(274500, 274600);
console.log('=== Packer check area ===');

// Find the character sequence for the programId validation
// The pattern is: [蛚[71]]!=XXXX
const checkArea = js.substring(274600, 274900);
for (let i = 0; i < checkArea.length; i++) {
  if (checkArea.substring(i, i+7) === '[蛚[71]') {
    console.log('Found [蛚[71] at offset', 274600+i);
    console.log('Context:', checkArea.substring(i-10, i+40));
    // The char(s) right after ]!= is the program var
    const after = checkArea.substring(i+9, i+20); 
    console.log('After ]!=:', [...after].map(c => c + ' (U+' + c.codePointAt(0).toString(16) + ')').join(', '));
  }
}

// Also look in the broader area
const broadArea = js.substring(274500, 275200);
for (let i = 0; i < broadArea.length; i++) {
  if (broadArea.substring(i, i+7) === '[蛚[71]') {
    console.log('\nFound [蛚[71] at offset', 274500+i);
    console.log('Context:', broadArea.substring(Math.max(0,i-5), i+30));
  }
}

// Now search for all instructions that use non-standard programId
// Standard ones: Σ╣æ (System), τÆÿ (Token2022), Φ₧â (TokenProgram), τåô (AToken), τ╣» (Stake)
// Search for return statements with [蛚[71]]: in the builder area
console.log('\n=== All programId returns in builder area (264000-278000) ===');
const builderArea = js.substring(264000, 278000);
let pos = 0;
while (pos < builderArea.length) {
  const searchStr = '[蛚[71]]:';
  const idx = builderArea.indexOf(searchStr, pos);
  if (idx === -1) break;
  const afterIdx = idx + searchStr.length;
  // Get the variable name (next few chars until comma or })
  const endIdx = Math.min(
    builderArea.indexOf(',', afterIdx),
    builderArea.indexOf('}', afterIdx)
  );
  const varName = builderArea.substring(afterIdx, endIdx > afterIdx ? endIdx : afterIdx + 10);
  console.log('Offset', 264000+idx, ':', varName.trim());
  
  // Get the unicode code point of each char
  const chars = [...varName.trim()];
  console.log('  Chars:', chars.map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase()).join(' '));
  pos = idx + searchStr.length;
}
