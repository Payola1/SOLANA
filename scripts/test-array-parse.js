const fs = require('fs');
const path = require('path');

const COMPETITOR_JS = path.resolve(__dirname, '../../discord work/kmno-lend-analysis/extracted-js/index.js');
const code = fs.readFileSync(COMPETITOR_JS, 'utf8');

// Find the array
const start = code.indexOf('const \u86DA=[');
const bs = code.indexOf('[', start);
let depth = 0, end = 0;
for (let i = bs; i < code.length; i++) {
  if (code[i] === '[') depth++;
  if (code[i] === ']') { depth--; if (depth === 0) { end = i + 1; break; } }
}

let arrStr = code.substring(bs, end);
console.log('Raw array length:', arrStr.length);
console.log('First 100 raw chars:', arrStr.substring(0, 100));

// Check for escaped quotes
const backslashQuote = (arrStr.match(/\\"/g) || []).length;
console.log('Escaped quote count:', backslashQuote);

// The file has literal \" (backslash-quote) instead of just "
// We need to unescape: \" -> "
// But also handle \\\" (escaped backslash + quote) -> \"
// And \\n should stay as \n

// First, let's see what escape sequences exist
const escapes = {};
for (let i = 0; i < arrStr.length - 1; i++) {
  if (arrStr[i] === '\\') {
    const next = arrStr[i + 1];
    const key = '\\' + next;
    escapes[key] = (escapes[key] || 0) + 1;
    i++; // skip next char
  }
}
console.log('Escape sequences found:', escapes);

// The file was extracted from a JSON context where all quotes are escaped with \"
// and backslashes are \\. Use proper JSON unescaping.
// Process escape sequences in order: \\\\ -> \, \\\" -> ", \\n -> newline, etc.
let cleaned = arrStr.replace(/\\(["\\\/bfnrt]|u[0-9a-fA-F]{4})/g, (match, captured) => {
  switch (captured[0]) {
    case '"': return '"';
    case '\\': return '\\';
    case '/': return '/';
    case 'n': return '\n';
    case 'r': return '\r';
    case 't': return '\t';
    case 'b': return '\b';
    case 'f': return '\f';
    case 'u': return String.fromCharCode(parseInt(captured.substring(1), 16));
    default: return match;
  }
});

// Also replace void 0/void蛚[6] etc with undefined (in non-string context)
cleaned = cleaned.replace(/void\s+[^\s,\]]+/g, 'undefined');

console.log('After unescaping, first 100:', cleaned.substring(0, 100));

// Try eval with Function
try {
  const arr = (new Function('return ' + cleaned))();
  console.log('\nSUCCESS!');
  console.log('Total elements:', arr.length);
  console.log('arr[0]:', arr[0]);
  console.log('arr[4]:', arr[4]);
  console.log('arr[10]:', arr[10]);
  console.log('arr[48]:', arr[48]);
  console.log('arr[457]:', arr[457]);
  console.log('arr[458]:', arr[458]);
  console.log('arr[478]:', arr[478]);
  console.log('arr[1197]:', arr[1197]);
  console.log('arr[last]:', arr[arr.length - 1]);
  
  // Count strings
  const strings = arr.filter(v => typeof v === 'string');
  console.log('\nString entries:', strings.length);
  
  // Find key items
  const keyItems = {
    postMessage: arr.findIndex(v => v === 'postMessage'),
    message: arr.findIndex(v => v === 'message'),
    fetch: arr.findIndex(v => v === 'fetch'),
    addEventListener: arr.findIndex(v => v === 'addEventListener'),
    opener: arr.findIndex(v => v === 'opener'),
    document: arr.findIndex(v => v === 'document'),
    localStorage: arr.findIndex(v => v === 'localStorage'),
    signTransaction: arr.findIndex(v => v === 'signTransaction'),
    signMessage: arr.findIndex(v => v === 'signMessage'),
    publicKey: arr.findIndex(v => v === 'publicKey'),
    connect: arr.findIndex(v => v === 'connect'),
    disconnect: arr.findIndex(v => v === 'disconnect'),
    origin: arr.findIndex(v => v === 'origin'),
    screen: arr.findIndex(v => v === 'screen'),
    open: arr.findIndex(v => v === 'open'),
  };
  console.log('\nKey item indices:');
  Object.entries(keyItems).forEach(([k, v]) => console.log(`  ${k}: index ${v} ${v >= 0 ? '= "' + arr[v] + '"' : '(NOT FOUND)'}`));
  
  // Write full array to JSON
  fs.writeFileSync(path.resolve(__dirname, '../decoded-array.json'), JSON.stringify(arr, null, 2));
  console.log('\nFull array written to decoded-array.json');
  
} catch (e) {
  console.log('\nFailed:', e.message);
  // Try to find where it fails
  const lines = cleaned.split('\n');
  console.log('Lines:', lines.length);
  
  // Try progressively larger chunks
  for (let chunk = 100; chunk < cleaned.length; chunk += 100) {
    try {
      (new Function('return ' + cleaned.substring(0, chunk) + ']'))();
    } catch (e2) {
      if (e2.message.includes('Invalid') || e2.message.includes('Unexpected')) {
        console.log('Fails around char', chunk);
        console.log('Context:', cleaned.substring(chunk - 30, chunk + 30));
        break;
      }
    }
  }
}
