const fs = require('fs');

// Base58 alphabet
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function decodeBase58(str) {
  let num = BigInt(0);
  for (const ch of str) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid base58 char: ${ch}`);
    num = num * BigInt(58) + BigInt(idx);
  }
  // Convert to bytes
  const bytes = [];
  while (num > 0n) {
    bytes.unshift(Number(num % 256n));
    num = num / 256n;
  }
  // Handle leading 1s (zeros in base58)
  for (const ch of str) {
    if (ch === '1') bytes.unshift(0);
    else break;
  }
  return Buffer.from(bytes);
}

const raw = fs.readFileSync('c:/Users/HP/Desktop/discord work/kmno-lend-analysis/extracted-js/index.js', 'utf8');
// Unescape unicode AND escaped quotes from JSON extraction
let u = raw.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
u = u.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\');

// From config-trace-output.txt line at char 547719, we saw:
// 嶠=搟(["6ugBBL"+"hRJqsu"+"B1H4G6"+"rGBMCy"+"MWjdFp"+"vpEUKn"+"p6XCB1"+"t7","9piPeQ"+"WJ7wx...
// This is the base58-encoded RPC endpoints array

// Find the pattern
const idx = u.indexOf('6ugBBL');
if (idx < 0) {
  console.log('Pattern not found');
  process.exit(1);
}

// Go back to find the start of the array
let start = u.lastIndexOf('[', idx);
// Find the matching ]
let depth = 1;
let pos = start + 1;
while (depth > 0 && pos < u.length) {
  if (u[pos] === '[') depth++;
  if (u[pos] === ']') depth--;
  pos++;
}
const arrayStr = u.substring(start, pos);
console.log('Array string length:', arrayStr.length);
console.log('First 500 chars:', arrayStr.substring(0, 500));
console.log('---');

// Extract all string literals from the array, handling concatenation
// Simple approach: eval each element
const elements = [];
let current = '';
let inStr = false;
let strChar = '';
let i = 1; // skip opening [
while (i < arrayStr.length - 1) {
  const ch = arrayStr[i];
  if (inStr) {
    if (ch === '\\' && i + 1 < arrayStr.length) {
      current += ch + arrayStr[i + 1];
      i += 2;
      continue;
    }
    if (ch === strChar) {
      inStr = false;
      i++;
      continue;
    }
    current += ch;
    i++;
  } else {
    if (ch === '"' || ch === "'") {
      inStr = true;
      strChar = ch;
      i++;
    } else if (ch === '+') {
      // concatenation - continue building current
      i++;
    } else if (ch === ',') {
      if (current.length > 0) {
        elements.push(current);
        current = '';
      }
      i++;
    } else {
      i++;
    }
  }
}
if (current.length > 0) elements.push(current);

console.log('Extracted', elements.length, 'base58 strings');

// Decode each base58 string to get RPC URLs
for (let j = 0; j < elements.length; j++) {
  try {
    const decoded = decodeBase58(elements[j]).toString('utf8');
    console.log(`[${j}] ${elements[j].substring(0, 30)}... => ${decoded}`);
  } catch (e) {
    console.log(`[${j}] ${elements[j].substring(0, 30)}... => DECODE ERROR: ${e.message}`);
  }
}
