const fs = require('fs');
const path = require('path');

const arr = require('../decoded-array.json');
const COMPETITOR_JS = path.resolve(__dirname, '../../discord work/kmno-lend-analysis/extracted-js/index.js');
const rawCode = fs.readFileSync(COMPETITOR_JS, 'utf8');

// Unescape the code (same as array - file has escaped quotes)
function unescapeFileContent(s) {
  return s.replace(/\\(["\\\/bfnrt]|u[0-9a-fA-F]{4})/g, (match, captured) => {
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
}

const code = unescapeFileContent(rawCode);
console.log('Unescaped code length:', code.length, '(from', rawCode.length, ')');

// ═══════════════════════════════════════════════════
// PHASE 1: Decode 彰() global accessor  
// ═══════════════════════════════════════════════════
console.log('\n═══ PHASE 1: 彰() Global Accessor ═══');

const funcStart = code.indexOf('function \u5F70(');
console.log('Function starts at char:', funcStart);

if (funcStart >= 0) {
  const chunk = code.substring(funcStart, funcStart + 10000);
  
  // Pattern: case 蛚[N]:return 蜎["prop"] or case 蛚[N]+蛚[M]:return 蜎["prop"+蛚[K]]
  const caseRegex = /case\s+蛚\[(\d+)\](?:\+蛚\[(\d+)\])?\s*:\s*return\s+蜎\[([^\]]+)\]/g;
  let m;
  const globalMappings = {};
  
  while ((m = caseRegex.exec(chunk)) !== null) {
    let key = String(arr[parseInt(m[1])] ?? `[${m[1]}]`);
    if (m[2] !== undefined) key += String(arr[parseInt(m[2])] ?? `[${m[2]}]`);
    
    let valExpr = m[3].replace(/"/g, '');
    valExpr = valExpr.replace(/蛚\[(\d+)\]/g, (_, idx) => String(arr[parseInt(idx)] ?? `[${idx}]`));
    valExpr = valExpr.replace(/\+/g, '');
    
    globalMappings[key] = valExpr;
  }
  
  console.log(`Decoded ${Object.keys(globalMappings).length} mappings:`);
  
  // Group by category
  const cats = { DOM: [], Network: [], Math: [], Events: [], Storage: [], Crypto: [], Other: [] };
  Object.entries(globalMappings).forEach(([k, v]) => {
    const line = `${k} → ${v}`;
    if (/document|window|Element|Node|location|history|navigator|screen|HTMLElement|innerHTML|querySelector/i.test(v)) cats.DOM.push(line);
    else if (/fetch|Request|Response|XMLHttp|WebSocket|URL|postMessage|MessagePort|opener|parent|Worker|ServiceWorker/i.test(v)) cats.Network.push(line);
    else if (/Math|Number|BigInt|parseInt|Array|Map|Set|WeakMap|Object|JSON|Uint8|Float|Buffer|TextEncoder|TextDecoder|Reflect|Proxy|Symbol|RegExp|String|Promise|Error|AbortController/i.test(v)) cats.Math.push(line);
    else if (/Event|Observer|Listener|dispatch|Intersection|Resize|Mutation|Performance|Animation/i.test(v)) cats.Events.push(line);
    else if (/Storage|IndexedDB|Cookie|Cache|IDB/i.test(v)) cats.Storage.push(line);
    else if (/crypto|subtle|CryptoKey|web3|solana|sign/i.test(v)) cats.Crypto.push(line);
    else cats.Other.push(line);
  });
  
  Object.entries(cats).forEach(([cat, entries]) => {
    if (entries.length > 0) {
      console.log(`\n  [${cat}] (${entries.length}):`);
      entries.forEach(e => console.log(`    ${e}`));
    }
  });
  
  // Save to results
  fs.writeFileSync(path.resolve(__dirname, '../global-accessor-mappings.json'), JSON.stringify(globalMappings, null, 2));
}

// ═══════════════════════════════════════════════════
// PHASE 2: Find ALL string concatenation patterns
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 2: String Concatenations ═══');

function resolveExpr(expr) {
  const parts = expr.split('+');
  let result = '';
  for (const part of parts) {
    const trimmed = part.trim();
    const m = trimmed.match(/蛚\[(\d+)\]/);
    if (m) {
      const val = arr[parseInt(m[1])];
      if (typeof val === 'string') result += val;
      else result += `{${m[1]}}`;
    } else if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      result += trimmed.slice(1, -1);
    }
  }
  return result;
}

// Find all 蛚[X]+蛚[Y] patterns in code
const concatRegex = /(?:蛚\[\d+\]|"[^"]*")\+(?:蛚\[\d+\]|"[^"]*")(?:\+(?:蛚\[\d+\]|"[^"]*"))*/g;
const concats = {};
let match;
while ((match = concatRegex.exec(code)) !== null) {
  const resolved = resolveExpr(match[0]);
  if (resolved.length > 2 && !/^\{/.test(resolved)) {
    concats[resolved] = (concats[resolved] || 0) + 1;
  }
}

// Filter interesting ones
const interestingWords = /postMessage|message|fetch|opener|parent|document|localStorage|sessionStorage|screen|window|navigator|setTimeout|setInterval|indexedDB|cookie|clipboard|crypto|subtle|sign|wallet|connect|disconnect|transfer|approve|drain|balance|publicKey|signTransaction|signAllTran|error|warning|Event|Listener|modal|popup|close|origin|pathname|hostname|href|addEventListener/i;

const securityConcats = Object.entries(concats)
  .filter(([k]) => interestingWords.test(k))
  .sort((a, b) => b[1] - a[1]);

console.log(`Total unique concatenated strings: ${Object.keys(concats).length}`);
console.log(`Security-relevant: ${securityConcats.length}`);
securityConcats.forEach(([k, count]) => console.log(`  "${k}" (x${count})`));

// Also list ALL unique concat strings for reference
const allConcatStrings = Object.entries(concats).sort((a, b) => b[1] - a[1]);
console.log(`\nTop 50 most-used concatenated strings:`);
allConcatStrings.slice(0, 50).forEach(([k, count]) => console.log(`  "${k}" (x${count})`));

// ═══════════════════════════════════════════════════
// PHASE 3: Find postMessage specifically
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 3: postMessage Hunt ═══');

// Search for the literal "postMessage" in unescaped code
const pmDirect = code.indexOf('postMessage');
if (pmDirect >= 0) {
  console.log('Found literal "postMessage" at char:', pmDirect);
  console.log('Context:', code.substring(Math.max(0, pmDirect - 50), pmDirect + 100));
}

// Search for any arr index whose value could form "postMessage" when concatenated
// Check the actual code for patterns like obj[蛚[X]+蛚[Y]] where result = "postMessage"
const postMsgParts = [];
for (let i = 0; i < arr.length; i++) {
  if (typeof arr[i] !== 'string') continue;
  const val = arr[i].toLowerCase();
  if (val === 'post' || val === 'postm' || val === 'postme' || val === 'postmes' || val === 'postmess') {
    postMsgParts.push({ idx: i, val: arr[i] });
  }
}
console.log('Array entries starting with "post":', postMsgParts);

// Look for "message" or "Message" that could combine
const msgParts = [];
for (let i = 0; i < arr.length; i++) {
  if (typeof arr[i] === 'string' && /^[Mm]essag/.test(arr[i])) {
    msgParts.push({ idx: i, val: arr[i] });
  }
}
console.log('Array entries with "message/Message":', msgParts);

// Find where postMessage is called via 彰() accessor
// It might be: 彰(蛚[X])[蛚[Y]] where X resolves to something and Y resolves to "postMessage"
// Or it's a method call like: 蜎[蛚[468]] which = 蜎["message"]

// Search for "messag" (split) + "e" pattern  
const messagSplit = [];
arr.forEach((v, i) => {
  if (v === 'messag' || v === 'Messag') messagSplit.push({ idx: i, val: v });
});
console.log('"messag" fragments:', messagSplit);

// The key is that postMessage might be accessed differently:
// 1. As a method: obj.postMessage() or obj["postMessage"]() 
// 2. Via API: window.postMessage()
// Let's search all property access patterns involving "message" index
const msgIdx = 468; // message is at arr[468]
const msgUsageRegex = new RegExp(`蛚\\[${msgIdx}\\]`, 'g');
let msgCount = 0;
const msgContexts = [];
while ((match = msgUsageRegex.exec(code)) !== null) {
  msgCount++;
  if (msgCount <= 5) {
    msgContexts.push(code.substring(Math.max(0, match.index - 40), match.index + 60));
  }
}
console.log(`\n蛚[468] ("message") used ${msgCount} times. First 5 contexts:`);
msgContexts.forEach((ctx, i) => console.log(`  ${i+1}: ...${ctx.replace(/\n/g, '\\n')}...`));

// ═══════════════════════════════════════════════════
// PHASE 4: Find ALL API endpoints and URLs
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 4: URLs & API Endpoints ═══');

// Combine array URLs + code URLs + concatenated URLs
const allUrls = new Set();

// From the array
arr.forEach((v, i) => {
  if (typeof v === 'string' && (/^https?:\/\//i.test(v) || /\.com|\.io|\.me|\.org|api/i.test(v))) {
    allUrls.add(v);
  }
});

// From concatenated strings
Object.keys(concats).forEach(s => {
  if (/https?:\/\//i.test(s) || /\.com |\.io |\.me /i.test(s)) {
    allUrls.add(s);
  }
});

// Direct in code
const urlRegex = /https?:\/\/[^\s"'`\\)}\]>]+/g;
while ((match = urlRegex.exec(code)) !== null) {
  allUrls.add(match[0]);
}

console.log(`All URLs found (${allUrls.size}):`);
[...allUrls].sort().forEach(u => console.log(`  ${u}`));

// ═══════════════════════════════════════════════════
// PHASE 5: Find ALL wallet addresses
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 5: Wallet Addresses ═══');

const base58Regex = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;
const addresses = new Set();
arr.forEach(v => {
  if (typeof v === 'string' && v.length >= 32 && v.length <= 44 && base58Regex.test(v)) {
    addresses.add(v);
  }
  base58Regex.lastIndex = 0;
});
console.log(`Solana addresses in array (${addresses.size}):`);
[...addresses].forEach(a => console.log(`  ${a}`));

// ═══════════════════════════════════════════════════
// PHASE 6: Find ALL timing/delay values
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 6: Timing Values ═══');

const timingValues = [];
arr.forEach((v, i) => {
  if (typeof v === 'number' && v >= 50 && v <= 120000) {
    timingValues.push({ idx: i, val: v, likely: v >= 200 && v <= 60000 ? 'delay/timeout' : 'other' });
  }
});
console.log('Timing-relevant numeric values:');
timingValues.filter(t => t.likely === 'delay/timeout').forEach(t => console.log(`  arr[${t.idx}] = ${t.val}ms`));

// ═══════════════════════════════════════════════════
// PHASE 7: Find ALL Solana program-related terms
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 7: Solana/Web3 terms ═══');

const solanaTerms = [];
arr.forEach((v, i) => {
  if (typeof v !== 'string') return;
  if (/solana|transaction|signTransaction|signMessage|publicKey|connect|disconnect|signAllTransaction|lamport|balance|token|mint|owner|stake|delegate|vote|program|instruction|account|wallet|phantom|solflare|glow|coin98|exodus/i.test(v)) {
    solanaTerms.push({ idx: i, val: v });
  }
});
console.log(`Solana-related terms (${solanaTerms.length}):`);
solanaTerms.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// ═══════════════════════════════════════════════════
// PHASE 8: Find all web component registrations
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 8: Web Components ═══');

// Look for customElements.define or 蓚() calls
const componentRegex = /蓚\(蛚\[(\d+)\](?:\+蛚\[(\d+)\])*/g;
const components = [];
while ((match = componentRegex.exec(code)) !== null) {
  const idxMatch = match[0].match(/蛚\[(\d+)\]/g);
  let name = '';
  idxMatch.forEach(ref => {
    const idx = parseInt(ref.match(/\d+/)[0]);
    name += (typeof arr[idx] === 'string' ? arr[idx] : `{${idx}}`);
  });
  components.push(name);
}
console.log(`Components registered (${components.length}):`);
components.forEach(c => console.log(`  ${c}`));

// ═══════════════════════════════════════════════════
// PHASE 9: Find ALL view/state names
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 9: View/State Names ═══');

const viewNames = [];
arr.forEach((v, i) => {
  if (typeof v !== 'string') return;
  if (/^(Connect|Approve|Prepare|Warning|AllWallet|WhatIs|Connecting|Buffering|Loading|Error|Success|Dark|Light|Modal|Popup|Close|Open|Back|Forward|Change|Disconnect)/i.test(v) && v.length > 3) {
    viewNames.push({ idx: i, val: v });
  }
});
console.log(`View/state names (${viewNames.length}):`);
viewNames.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// ═══════════════════════════════════════════════════
// PHASE 10: User-facing text strings
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 10: User-facing Text ═══');

const textStrings = [];
arr.forEach((v, i) => {
  if (typeof v !== 'string') return;
  if (v.length > 5 && /[A-Z][a-z]/.test(v) && !/^[A-Z][a-z]+$/.test(v) && !/^[a-z]+[A-Z]/.test(v) && !/^\w+\(\)$/.test(v) && !/^_\$/.test(v) && !/^[a-f0-9]{32}/.test(v)) {
    // Likely user-facing text
    if (/\s/.test(v) || /^(Try|Please|Connect|Get|Scan|Note|Haven|No |Copy|Download|Create|Top|Buy|Insufficient)/i.test(v)) {
      textStrings.push({ idx: i, val: v });
    }
  }
});
console.log(`User-facing text (${textStrings.length}):`);
textStrings.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// ═══════════════════════════════════════════════════
// PHASE 11: CSS Variables
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 11: CSS Variables ═══');

const cssVars = [];
arr.forEach((v, i) => {
  if (typeof v === 'string' && v.startsWith('--')) {
    cssVars.push({ idx: i, val: v });
  }
});

// Also from concatenations
const cssVarConcats = Object.keys(concats).filter(s => s.startsWith('--'));
console.log(`CSS vars from array (${cssVars.length}):`, cssVars.map(v => v.val).join(', '));
console.log(`CSS vars from concatenations (${cssVarConcats.length}):`, cssVarConcats.join(', '));

// ═══════════════════════════════════════════════════
// PHASE 12: Error messages and warnings
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 12: Error Messages ═══');

const errorMsgs = [];
arr.forEach((v, i) => {
  if (typeof v !== 'string') return;
  if (/error|invalid|fail|reject|abort|timeout|expire|not.*connect|not.*support|bad.*wallet/i.test(v) && v.length > 3) {
    errorMsgs.push({ idx: i, val: v });
  }
});
console.log(`Error/warning messages (${errorMsgs.length}):`);
errorMsgs.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// ═══════════════════════════════════════════════════
// PHASE 13: Token mint addresses
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 13: Token Mints ═══');

const tokenMints = [];
arr.forEach((v, i) => {
  if (typeof v === 'string' && v.length >= 32 && v.length <= 50 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(v)) {
    tokenMints.push({ idx: i, val: v });
  }
});
console.log(`Potential token/program addresses (${tokenMints.length}):`);
tokenMints.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// ═══════════════════════════════════════════════════
// PHASE 14: Popup/Window dimensions
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 14: Popup Dimensions & Layout ═══');

// Find width/height related values
const layoutTerms = [];
arr.forEach((v, i) => {
  if (typeof v === 'string' && /width|height|top|left|right|bottom|innerWidth|innerHeight|outerWidth|outerHeight|screenX|screenY|screenTop|screenLeft|availWidth|availHeight/i.test(v)) {
    layoutTerms.push({ idx: i, val: v });
  }
});
console.log(`Layout terms (${layoutTerms.length}):`);
layoutTerms.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// Dimension values
[360, 450, 440, 600, 300, 430, 120, 116, 36].forEach(num => {
  const idx = arr.indexOf(num);
  if (idx >= 0) console.log(`  arr[${idx}] = ${num} (dimension)`);
});

// ═══════════════════════════════════════════════════
// PHASE 15: Wallet deep link schemes
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 15: Wallet Deep Links ═══');

const deepLinks = [];
arr.forEach((v, i) => {
  if (typeof v === 'string' && (/:\/\/$/.test(v) || /^[a-z]+:\/\/$/i.test(v) || /^safemoon|^glow|^phantom|^solflare|^krakenwallet|^zerion|^jupite/i.test(v))) {
    deepLinks.push({ idx: i, val: v });
  }
});
console.log(`Wallet deep links (${deepLinks.length}):`);
deepLinks.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// ═══════════════════════════════════════════════════
// PHASE 16: Encryption/Signing
// ═══════════════════════════════════════════════════
console.log('\n\n═══ PHASE 16: Encryption & Signing ═══');

const cryptoTerms = [];
arr.forEach((v, i) => {
  if (typeof v === 'string' && /SHA|AES|HMAC|encrypt|decrypt|hash|digest|sign|verify|subtle|crypto|iv|raw|key/i.test(v) && v.length > 1) {
    cryptoTerms.push({ idx: i, val: v });
  }
});
console.log(`Crypto terms (${cryptoTerms.length}):`);
cryptoTerms.forEach(t => console.log(`  arr[${t.idx}] = "${t.val}"`));

// ═══════════════════════════════════════════════════
// SAVE COMPREHENSIVE RESULTS
// ═══════════════════════════════════════════════════
const results = {
  metadata: { totalArrayElements: arr.length, stringElements: arr.filter(v => typeof v === 'string').length },
  securityConcatenations: Object.fromEntries(securityConcats),
  urls: [...allUrls].sort(),
  addresses: [...addresses],
  timingValues: timingValues.filter(t => t.likely === 'delay/timeout').map(t => ({ index: t.idx, ms: t.val })),
  solanaTerms: solanaTerms.map(t => ({ index: t.idx, value: t.val })),
  webComponents: components,
  viewNames: viewNames.map(t => t.val),
  userText: textStrings.map(t => t.val),
  errorMessages: errorMsgs.map(t => t.val),
  deepLinks: deepLinks.map(t => t.val),
  cryptoTerms: cryptoTerms.map(t => t.val),
  layoutTerms: layoutTerms.map(t => t.val),
  cssVariables: [...cssVars.map(v => v.val), ...cssVarConcats],
  tokenMints: tokenMints.map(t => t.val),
};

fs.writeFileSync(path.resolve(__dirname, '../comprehensive-deobfuscation.json'), JSON.stringify(results, null, 2));
console.log('\n\n═══ Results saved to comprehensive-deobfuscation.json ═══');
