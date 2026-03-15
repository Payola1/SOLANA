#!/usr/bin/env node
/**
 * Pre-deobfuscation analysis - extract key data from obfuscated code
 */
const fs = require('fs');
const path = require('path');

const c = fs.readFileSync('C:/Users/HP/Desktop/discord work/app-924a52.js', 'utf8');
const d = JSON.parse(fs.readFileSync('decoded-array.json', 'utf8'));

// 1. Base58 addresses in decoded array
console.log('=== BASE58 ADDRESSES IN DECODED ARRAY ===');
for (let i = 0; i < d.length; i++) {
  if (typeof d[i] === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(d[i])) {
    console.log(`  [${i}]: ${d[i]}`);
  }
}

// 2. URLs in decoded array
console.log('\n=== URLS IN DECODED ARRAY ===');
for (let i = 0; i < d.length; i++) {
  if (typeof d[i] === 'string' && (d[i].includes('http') || d[i].includes('wss:') || d[i].includes('://'))) {
    console.log(`  [${i}]: ${d[i]}`);
  }
}

// 3. Base58 addresses inline in code (not from array)
console.log('\n=== BASE58 ADDRESSES INLINE IN CODE ===');
const addrMatches = c.match(/["'][1-9A-HJ-NP-Za-km-z]{32,44}["']/g);
if (addrMatches) {
  const unique = [...new Set(addrMatches.map(a => a.slice(1, -1)))];
  unique.forEach(a => console.log(`  ${a}`));
}

// 4. Function definitions with their offset
console.log('\n=== FUNCTION DEFINITIONS (first 50) ===');
const funcRe = /function ([\u4e00-\u9fff\u3400-\u4dbf]+)\s*\(/g;
let match;
let funcCount = 0;
while ((match = funcRe.exec(c)) !== null && funcCount < 50) {
  console.log(`  offset ${match.index}: function ${match[1]}()`);
  funcCount++;
}

// 5. All discriminator values (Solana instruction discriminators)
console.log('\n=== POTENTIAL DISCRIMINATOR VALUES ===');
for (let i = 0; i < d.length; i++) {
  if (typeof d[i] === 'number' && d[i] >= 0 && d[i] <= 255 && Number.isInteger(d[i]) && d[i] > 15) {
    // Also check if this index is used near instruction-building code
    const usage = c.includes(`蛚[${i}]`);
    if (usage) {
      // Check context - is it near Uint8Array or instruction code?
      const idx = c.indexOf(`蛚[${i}]`);
      const ctx = c.substring(Math.max(0, idx - 100), idx + 100);
      if (ctx.includes('Uint8') || ctx.includes('Array') || ctx.includes('蛚[627]') || ctx.includes('蛚[763]')) {
        console.log(`  [${i}]: ${d[i]} (near array/instruction code)`);
      }
    }
  }
}

// 6. Large numbers (potential lamport values, timestamps, etc.)
console.log('\n=== LARGE NUMBERS IN DECODED ARRAY ===');
for (let i = 0; i < d.length; i++) {
  if (typeof d[i] === 'number' && d[i] >= 1000) {
    console.log(`  [${i}]: ${d[i]}`);
  }
}

// 7. Count unique Chinese char identifiers
const chineseIds = c.match(/[\u4e00-\u9fff\u3400-\u4dbf]+/g);
const uniqueChinese = [...new Set(chineseIds)];
console.log(`\n=== STATS ===`);
console.log(`Total unique Chinese identifiers: ${uniqueChinese.length}`);
console.log(`Decoded array size: ${d.length}`);
console.log(`File size: ${c.length} bytes`);
console.log(`蛚[N] references: ${(c.match(/蛚\[\d+\]/g) || []).length}`);

// 8. Variable assignment patterns (X = 蛚[N])
const varAssigns = c.match(/[\u4e00-\u9fff\u3400-\u4dbf]+=蛚\[\d+\]/g);
console.log(`Variable assignments from array: ${varAssigns ? varAssigns.length : 0}`);
