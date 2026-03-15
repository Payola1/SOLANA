const fs = require('fs');
const js = fs.readFileSync('C:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');

// Unique programId chars found:
// 繯 U+7E6F  - used once
// 轲 U+8F72  - used many times  
// 蠷 U+8837  - used 3 times
// 璘 U+7498  - used once
// 磟 U+78DF  - used twice (ComputeBudget?)
// 鈉 U+9209  - used once
// 禆 U+7986  - used MOST - 7 times (this is the custom program!)

const programVars = {
  '\u7E6F': '繯',
  '\u8F72': '轲',
  '\u8837': '蠷',
  '\u7498': '璘',
  '\u78DF': '磟',
  '\u9209': '鈉',
  '\u7986': '禆'
};

// Search for where each is assigned a value
for (const [char, name] of Object.entries(programVars)) {
  // Search for assignment: char= or char= (not !=, ==, ===)
  let pos = 0;
  let found = false;
  while (pos < js.length) {
    const idx = js.indexOf(char, pos);
    if (idx === -1) break;
    
    // Check what comes after
    const nextChar = js[idx + char.length];
    if (nextChar === '=') {
      const afterEquals = js[idx + char.length + 1];
      if (afterEquals !== '=' && afterEquals !== '>') {
        // This is an assignment!
        const context = js.substring(idx, idx + 150);
        console.log(`${name} (U+${char.codePointAt(0).toString(16)}) assigned at offset ${idx}:`);
        console.log('  ', context.substring(0, 120).replace(/\n/g, ' '));
        console.log();
        found = true;
        break;
      }
    }
    pos = idx + 1;
  }
  if (!found) {
    console.log(`${name} (U+${char.codePointAt(0).toString(16)}): NO direct assignment found`);
  }
}

// Also check the packer validation: where 禆 is checked as required programId
console.log('\n=== Packer validation check ===');
const packerCheck = js.indexOf('\u7986', 274500);
if (packerCheck > 0) {
  console.log('禆 in packer area at', packerCheck);
  console.log(js.substring(packerCheck - 30, packerCheck + 60));
}
