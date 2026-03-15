const fs = require('fs');
const path = require('path');

const arr = require('../decoded-array.json');
const COMPETITOR_JS = path.resolve(__dirname, '../../discord work/kmno-lend-analysis/extracted-js/index.js');
const rawCode = fs.readFileSync(COMPETITOR_JS, 'utf8');

function unesc(s) {
  return s.replace(/\\(["\\\/bfnrt]|u[0-9a-fA-F]{4})/g, (m, c) => {
    switch (c[0]) {
      case '"': return '"'; case '\\': return '\\'; case '/': return '/';
      case 'n': return '\n'; case 'r': return '\r'; case 't': return '\t';
      case 'u': return String.fromCharCode(parseInt(c.substring(1), 16));
      default: return m;
    }
  });
}
const code = unesc(rawCode);

function resolve(idx) {
  const v = arr[idx];
  return typeof v === 'string' ? v : `{${idx}:${v}}`;
}

function resolveExpr(expr) {
  const parts = expr.split('+');
  return parts.map(p => {
    const m = p.trim().match(/蛚\[(\d+)\]/);
    if (m) return resolve(parseInt(m[1]));
    if (p.trim().startsWith('"')) return p.trim().slice(1, -1);
    return p.trim();
  }).join('');
}

console.log('═══ DEEP DIVE: POPUP↔OPENER COMMUNICATION ═══\n');

// Find all patterns where opener/parent/source is referenced
const openerPatterns = [
  { name: 'opener', idx: -1 }, // formed by concat
  { name: 'parent', idx: arr.indexOf('parent') },
  { name: 'source', idx: arr.indexOf('source') },
  { name: 'origin', idx: arr.indexOf('origin') },
  { name: 'postMessage', idx: -1 }, // formed by concat
];

// Find opener references via concat
// arr[434]="open" + arr[1534]="er" = "opener"
console.log('opener = arr[434]("open") + arr[1534]("er")');
const openerRegex = /蛚\[434\]\+蛚\[1534\]/g;
let m, count = 0;
while ((m = openerRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 80), m.index + 80).replace(/\n/g, '\\n');
  console.log(`  Usage ${count}: ...${ctx}...`);
}
console.log(`  Total: ${count} uses\n`);

// Find postMessage - search for arr indices that combine to form it
// In concatenated strings output, "postMessage" appeared (x1)
// Let's find it in code
const pmIdx = code.indexOf('postMessage');
if (pmIdx >= 0) {
  console.log(`Literal "postMessage" at char ${pmIdx}:`);
  console.log(`  ${code.substring(pmIdx - 100, pmIdx + 100).replace(/\n/g, '\\n')}\n`);
}

// Search for message index 468 patterns near opener
const msgUsages = [];
const msgRegex = /蛚\[468\]/g;
while ((m = msgRegex.exec(code)) !== null) {
  msgUsages.push({
    pos: m.index,
    ctx: code.substring(Math.max(0, m.index - 120), m.index + 120).replace(/\n/g, '\\n')
  });
}
console.log(`arr[468] ("message") total uses: ${msgUsages.length}`);
msgUsages.forEach((u, i) => console.log(`  ${i+1}: ${u.ctx}\n`));

// Search for addEventListener (arr[1034]) usages
console.log('\n═══ addEventListener USAGES ═══');
const aelRegex = /蛚\[1034\]/g;
count = 0;
while ((m = aelRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 80), m.index + 80).replace(/\n/g, '\\n');
  console.log(`  ${count}: ${ctx}`);
}
console.log(`  Total: ${count}\n`);

// Search for event listener with "message" as event type
// addEventListener("message", handler)
console.log('\n═══ postMessage EVENT LISTENER HUNT ═══');
// Look for 蛚[1034] (addEventListener) near 蛚[468] (message)
for (const u of msgUsages) {
  const nearby = code.substring(Math.max(0, u.pos - 200), u.pos + 200);
  if (nearby.includes('蛚[1034]') || nearby.includes('addEventListener')) {
    console.log('FOUND addEventListener near "message":');
    console.log(`  ${nearby.replace(/\n/g, '\\n')}\n`);
  }
}

console.log('\n═══ DEEP DIVE: dlicom.me BACKEND CALLS ═══\n');

// Find dlicom.me usage
const dliIdx = code.indexOf('dlicom');
if (dliIdx >= 0) {
  // Get surrounding context
  const ctx = code.substring(Math.max(0, dliIdx - 200), dliIdx + 400).replace(/\n/g, '\\n');
  console.log(`dlicom.me found at char ${dliIdx}:`);
  console.log(`  ${ctx}\n`);
}

// Find fetch (via global accessor f5vdtBo) usage
console.log('\n═══ FETCH CALLS (via 彰("f5vdtBo")) ═══');
const fetchAccessor = /彰\(蛚\[\d+\]\)\s*\(/g;
const fetchRegex = /f5vdtBo/g;
count = 0;
while ((m = fetchRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 100), m.index + 300).replace(/\n/g, '\\n');
  console.log(`  ${count}: ${ctx}\n`);
}
console.log(`  Total f5vdtBo (fetch) refs: ${count}\n`);

// Find POST method references (arr[586]="POST") 
console.log('\n═══ POST REQUESTS ═══');
const postRegex = /蛚\[586\]/g;
count = 0;
while ((m = postRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 100), m.index + 300).replace(/\n/g, '\\n');
  console.log(`  ${count}: ${ctx}\n`);
}

console.log('\n═══ DEEP DIVE: TELEGRAM INTEGRATION ═══\n');

// TelegramWebviewProxy (arr[1540])
const tgProxy = arr.indexOf('TelegramWebviewProxy');
console.log(`TelegramWebviewProxy at arr[${tgProxy}]`);

const tgRegex = /蛚\[1540\]|TelegramWebviewProxy|tgWebApp/g;
while ((m = tgRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 100), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  ${ctx}\n`);
}

// tgid/tgus (arr[435], arr[436])
console.log('Telegram user params:');
console.log(`  arr[435] = "${arr[435]}" (tgid)`);
console.log(`  arr[436] = "${arr[436]}" (tgus)`);

console.log('\n═══ DEEP DIVE: POPUP WINDOW MANAGEMENT ═══\n');

// window.open (arr[434])
const openRegex = /蛚\[434\]/g;
count = 0;
while ((m = openRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 60), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  open() usage ${count}: ${ctx}\n`);
}

// resizeTo (tJl1oU)
console.log('resizeTo usage:');
const resizeToRegex = /tJl1oU/g;
while ((m = resizeToRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 60), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  ${ctx}\n`);
}

// moveTo (WcgWW0D)
console.log('moveTo usage:');
const moveToRegex = /WcgWW0D/g;
while ((m = moveToRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 60), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  ${ctx}\n`);
}

// outerHeight (ar7MEJM)
console.log('outerHeight usage:');
const outerHRegex = /ar7MEJM/g;
while ((m = outerHRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 60), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  ${ctx}\n`);
}

console.log('\n═══ DEEP DIVE: SIGN TRANSACTION FLOW ═══\n');

// signTransaction (arr[857])
const signTxRegex = /蛚\[857\]/g;
count = 0;
while ((m = signTxRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 80), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  signTransaction usage ${count}: ${ctx}\n`);
}
console.log(`Total signTransaction refs: ${count}`);

// signAllTransactions (arr[498])
console.log('\nsignAllTransactions:');
const signAllRegex = /蛚\[498\]/g;
count = 0;
while ((m = signAllRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 80), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  ${count}: ${ctx}\n`);
}

// The warning text about signing
console.log('\n═══ DEEP DIVE: SOCIAL ENGINEERING TEXT ═══\n');

// Find the "Transactions are reverted" text in code
const revertedIdx = code.indexOf('Transactions are reverted');
if (revertedIdx >= 0) {
  console.log('Reverted text context:');
  console.log(code.substring(Math.max(0, revertedIdx - 200), revertedIdx + 400).replace(/\n/g, '\\n'));
}

// Find "You have an insufficient balance"
const insuffIdx = code.indexOf('You have an insufficient balance');
if (insuffIdx >= 0) {
  console.log('\nInsufficient balance context:');
  console.log(code.substring(Math.max(0, insuffIdx - 200), insuffIdx + 400).replace(/\n/g, '\\n'));
}

// Find "Connect another account" 
const connectAnother = code.indexOf('Connect another account');
if (connectAnother >= 0) {
  console.log('\nConnect another account context:');
  console.log(code.substring(Math.max(0, connectAnother - 200), connectAnother + 400).replace(/\n/g, '\\n'));
}

// Find "This account is used as target"
const targetAccount = code.indexOf('This account is used as target');
if (targetAccount >= 0) {
  console.log('\nTarget account context:');
  console.log(code.substring(Math.max(0, targetAccount - 200), targetAccount + 400).replace(/\n/g, '\\n'));
}

console.log('\n═══ DEEP DIVE: PHANTOM API CALLS ═══\n');

// x-phan header prefix (arr[555])
console.log('Phantom API header prefix: arr[555] = "' + arr[555] + '"');
const phantomApiRegex = /api\.phantom/g;
while ((m = phantomApiRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 100), m.index + 300).replace(/\n/g, '\\n');
  console.log(`  ${ctx}\n`);
}

// Solflare API
const solflareApiRegex = /wallet-api\.solflare/g;
while ((m = solflareApiRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 100), m.index + 300).replace(/\n/g, '\\n');
  console.log(`Solflare API: ${ctx}\n`);
}

// Helius RPC
const heliusRegex = /helius-rpc/g;
while ((m = heliusRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 100), m.index + 300).replace(/\n/g, '\\n');
  console.log(`Helius RPC: ${ctx}\n`);
}

console.log('\n═══ DEEP DIVE: INDEXEDDB STORAGE ═══\n');

// indexedDB (Bi1iWSc)
const idbRegex = /Bi1iWSc/g;
count = 0;
while ((m = idbRegex.exec(code)) !== null) {
  count++;
  const ctx = code.substring(Math.max(0, m.index - 80), m.index + 300).replace(/\n/g, '\\n');
  console.log(`  ${count}: ${ctx}\n`);
}

// objectStore, cache, transaction keywords
const cacheIdx = arr.indexOf('cache');
const objStoreIdx = arr.indexOf('objectStore');
console.log(`cache at arr[${cacheIdx}], objectStore at arr[${objStoreIdx}]`);

console.log('\n═══ DEEP DIVE: ENCRYPTION (AES-GCM/HMAC) ═══\n');

// Find crypto.subtle usage
const cryptoRegex = /蛚\[261\]|蛚\[285\]/g; // crypto, subtle
while ((m = cryptoRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 60), m.index + 300).replace(/\n/g, '\\n');
  console.log(`  crypto/subtle: ${ctx}\n`);
}

console.log('\n═══ DEEP DIVE: matchMedia (DARK/LIGHT THEME) ═══\n');

// matchMedia (jEJLpj)
const mediaRegex = /jEJLpj/g;
while ((m = mediaRegex.exec(code)) !== null) {
  const ctx = code.substring(Math.max(0, m.index - 60), m.index + 200).replace(/\n/g, '\\n');
  console.log(`  ${ctx}\n`);
}

console.log('\n═══ DEEP DIVE: VISIBILITY STATE ═══\n');

// visibilityState (arr[1504])
const visIdx = arr.indexOf('visibilityState');
console.log(`visibilityState at arr[${visIdx}]`);
if (visIdx >= 0) {
  const visRegex = new RegExp(`蛚\\[${visIdx}\\]`, 'g');
  while ((m = visRegex.exec(code)) !== null) {
    const ctx = code.substring(Math.max(0, m.index - 100), m.index + 200).replace(/\n/g, '\\n');
    console.log(`  ${ctx}\n`);
  }
}

// visible (arr[1505])
const visibleIdx = arr.indexOf('visible');
console.log(`visible at arr[${visibleIdx}]`);

console.log('\n═══ DONE ═══');
