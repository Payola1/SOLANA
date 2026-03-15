#!/usr/bin/env node
/**
 * COMPREHENSIVE REVERSE ENGINEERING SCRIPT
 * ==========================================
 * Fully deobfuscates the competitor's extracted JS by:
 *   1. Extracting the master lookup array (蛚[])
 *   2. Resolving ALL array index references
 *   3. Decoding the global accessor function (彰()) mappings
 *   4. Extracting ALL CSS blocks with component names
 *   5. Extracting ALL HTML templates with component names
 *   6. Extracting ALL web component registrations
 *   7. Extracting ALL URLs, API endpoints, text strings
 *   8. Decoding popup window logic (dimensions, positioning)
 *   9. Extracting ALL error states, messages, view routing
 *  10. Extracting ALL event handlers, timers, communication protocol
 *  11. Extracting wallet connection & drain flow
 *  12. Extracting ALL animations & transitions
 *  13. Building a full application flow map
 *
 * Output: reverse-engineered-competitor.json (comprehensive data)
 *         + console summary report
 */

const fs = require('fs');
const path = require('path');

// ─── Config ────────────────────────────────────────────────
const COMPETITOR_JS = path.resolve(__dirname, '../../discord work/kmno-lend-analysis/extracted-js/index.js');
const OUTPUT_JSON = path.resolve(__dirname, '../reverse-engineered-competitor.json');

console.log('═══════════════════════════════════════════════════');
console.log('   COMPREHENSIVE COMPETITOR REVERSE ENGINEERING');
console.log('═══════════════════════════════════════════════════\n');

const code = fs.readFileSync(COMPETITOR_JS, 'utf8');
console.log(`Loaded: ${code.length} chars\n`);

// ═══════════════════════════════════════════════════════════
// PHASE 1: EXTRACT THE MASTER LOOKUP ARRAY
// ═══════════════════════════════════════════════════════════
console.log('PHASE 1: Extracting master lookup array...');

// The array is defined early in the code as a massive array literal
// Find it by looking for the pattern: 蛚 = [...] or 相(蛚=[...])
function extractLookupArray() {
  // Strategy: The array values are referenced as 蛚[0], 蛚[1], etc.
  // We need to find the array initialization.
  // In the obfuscated code, the array is typically initialized with numeric/string literals
  // Look for the actual array definition pattern

  // Method 1: Find direct array assignment
  let arrayMatch = code.match(/蛚\s*=\s*\[([^\]]{100,})\]/);
  if (arrayMatch) {
    console.log('  Found direct array assignment');
    return arrayMatch;
  }

  // Method 2: The array might be built incrementally
  // Look for patterns like: 蛚[0]=value, 蛚[1]=value
  const assignments = {};
  const assignRegex = /蛚\[(\d+)\]\s*=\s*(?:蛚\[\d+\]|"[^"]*"|'[^']*'|\d+|!蛚\[\d+\])/g;
  let m;
  while ((m = assignRegex.exec(code)) !== null) {
    assignments[parseInt(m[1])] = m[0];
  }

  // Method 3: Look for the array in a different format
  // Sometimes it's: 相(蛚=[...numbers/strings...])
  const altMatch = code.match(/相\(蛚\s*=\s*\[([^\]]{50,})\]/);
  if (altMatch) {
    console.log('  Found array in 相() wrapper');
    return altMatch;
  }

  return null;
}

// Since the array is massive and obfuscated, let's extract values by analyzing usage patterns
// We know certain indices from our prior analysis:
const KNOWN_INDICES = {
  // Numbers
  0: 2, 1: 4, 2: 8, 3: 6, 4: 'length', 5: 16,
  6: 0, 7: null, 8: 3, 9: 1,
  // Common property names
  10: 'Event', 11: 'et', 12: 'r',
  15: 'Math', 16: 'Array', 17: 'Number', 18: 'Math', 19: '.',
  22: '', 23: 5, 24: 10,
  25: 'console', 29: 'TypeError',
  31: 'EventTarget', 32: null, // null/empty
  33: 'RegExp',
  37: 'value', 38: 7,
  40: 10, 44: 'has', 45: 'call', 46: 'set', 47: 'Error',
  48: 'name', 50: 'e', 51: 'Promise',
  59: 5, 62: 21, 69: 36, 71: 'result',
  74: 7, 75: 50, 84: 'isPopup', 87: 'Uint8Array', 88: 36, 89: 8,
  92: 'Math',
  108: 100, 124: 31,
  // Important strings
  215: 'byte', 216: 'Size',
  237: 'slice', 245: 'BigInt', 254: 'List', 257: 'btoa', 258: 'globalThis',
  263: 'Intl', 269: 300, 275: 'toString', 276: '0',
  283: 'push', 284: 'crypto', 285: 'subtle', 287: 'expected', 288: 'Range', 289: 'Error',
  290: 'range', 292: 'size',
  299: 'map', 303: 'WeakSet', 304: 'Date', 318: 'chainId', 324: 'version',
  325: 'type', 330: 'r', 331: 'n', 332: 'Set', 333: 'add',
  339: 'sort', 354: 'header', 367: 'AbortSignal', 369: 'setTimeout',
  370: 'Promise', 371: 'md', 373: 'prototype',
  380: 'WeakMap', 381: 'get', 383: 'WeakRef', 384: 'delete',
  385: 'Map', 390: 'Map', 397: 'splice',
  403: 'navigator', 405: 'rank',
  409: 'charAt', 414: 'y',
  421: 'min',
  424: 'Date', 425: '.', 426: 'floor', 427: 'min', 428: 'max', 429: 'ceil', 430: 'random',
  431: 'buffer',
  435: 'server', 436: 'fetch', 438: 'addEventListener',
  440: 'toast', 441: 'WeakMap',
  443: 'config', 445: 'href',
  452: 'query', 453: 'includes',
  457: 'screen', 458: 'open',
  460: 'serialize',
  461: 'extension', 463: 'isConnected', 464: 'publicKey',
  466: 'on', 468: 'message', 469: 'disconnect',
  470: 'disconnect', 471: 'deepLink', 472: 'installed',
  477: 'on', 478: 'document',
  484: 'id', 485: 'getPublicKey', 486: 'getAddress',
  490: 'icon', 493: 'connect', 494: 'wallet', 495: 'isPopup',
  496: 'error', 498: 'signAllTransactions',
  504: 'then', 505: 'round',
  525: 'x', 526: 1000, 536: 'catch',
  541: 'type', 542: 'value', 543: 200, 548: 'or',
  550: 'encrypt', 552: 'now', 560: 'mint', 561: 'tokenAccount',
  564: 'substring', 566: 'importKey',
  572: 'sol', 576: 'wallet',
  585: 'body', 593: 'accounts', 595: 'state',
  598: 'Fragment', 602: 'usdValue',
  611: 'public', 612: 'solBalance',
  617: 'isArray', 623: 'chainId', 624: 'totalValue',
  625: 'worthDraining', 626: 'fee', 627: 1e9,
  636: 'filter', 638: 's',
  641: 'DOMContentLoaded',
  645: 'reduce',
  669: 250, 687: 'authority', 689: 'source', 690: 'owner',
  694: 0.7,
  700: 'blockhash', 701: 'lastValidBlockHeight',
  702: 'tokens', 703: 'minBalance', 704: 'scanResult',
  705: 'isNft',
  709: 'nativeOnly',
  715: 'drainTargets', 724: 'solBalance',
  727: 300,
  729: 'buildTransaction', 734: 'clear',
  735: 'Prom', 736: 'solLamports',
  738: 'tokens', 742: 'shouldDrainSol', 745: 150,
  746: 1400000, 747: 'destination', 748: 'reset',
  777: 'amount',
  786: 'text', 808: 'Boolean',
  815: 'nonce', 816: 'retryCount', 819: 'nonceValid',
  821: 'nonceAccount', 822: 'evaluate', 823: 'minFee',
  824: 'shouldUseNonce', 825: 'shouldUseAlt', 826: 'isNonceExpired',
  844: 'solana',
  846: 'connected',
  857: 'signTransaction',
  859: 'download',
  860: 'send',
  868: 'connect',
  869: 'loading', 870: 'load', 871: 'errorState',
  875: 'view',
  878: 'canGoBack', 879: 'goTo',
  884: 'Document',
  886: 'replac', 887: 'cssText',
  896: 'Boolean', 903: 'tor',
  904: 'proto', 905: 'type',
  919: 'toLowerCase',
  940: 'function',
  963: 'update', 978: 'starts', 979: 'With',
  983: 'createElement', 989: 'parent',
  995: 'append', 1001: 'deref',
  1010: 'Symbol', 1011: 'commit', 1012: '__observers',
  1017: '__value', 1023: 'options', 1025: 'k',
  1028: 'watch', 1031: 'element',
  1032: 'once', 1034: 'addEventListener',
  1037: 'out', 1048: 'render',
  1051: 'disconnected', 1074: 'style',
  1075: 'height', 1079: 'color',
  1081: 'styles', 1083: 'initialize',
  1087: 'remove', 1088: 'variant',
  1092: 'md', 1093: 'error',
  1095: 'width', 1100: 'onClick', 1101: 'var(--wui-spacing-',
  1104: ': ', 1105: 'columnGap', 1106: 'rowGap', 1107: 'gap',
  1108: 'padding', 1109: 'margin',
  1110: 'flexDirection', 1111: 'flexWrap', 1112: 'justifyContent',
  1113: 'alignItems', 1114: 'paddin', 1115: 'g',
  1122: 'close', 1124: 'sm', 1125: 'ed',
  1126: 'disabled', 1127: 'iconColor',
  1133: 'wallet', 1136: 'Transact',
  1142: 'classList', 1146: 'bind',
  1148: 'transition', 1149: 'Direction',
  1153: '', 1157: 'forwards', 1158: 'prevHeight',
  1160: 'shadowRoot', 1174: 380,
  1175: 'modal', 1176: 'Height',
  1177: 'slideDirection', 1181: 'resizeObserver',
  1182: 'height', 1187: 'getIframe',
  1189: 'allWallets', 1191: 'get', 1192: 'Header',
  1193: 'backwards', 1195: 'goTo', 1196: 'allWallet',
  1197: 'outerHeight', 1199: 'moveTo',
  1200: 'isPopup', 1201: 'width', 1202: 'moveTo', 1203: 'resizeTo',
  1212: 'host', 1213: 'classList',
  1228: 'paragraph-500', 1229: 'small-500',
  1230: 'fill', 1232: 'border', 1233: 'height',
  1235: 'nLeft', 1241: ')',
  1246: 'label', 1252: 'lg', 1253: 'disabl',
  1255: '100%', 1257: 'px', 1258: 'src', 1259: 'alt',
  1261: 'imageSrc', 1264: 'iconSize',
  1265: 'walletIcon',
  1267: 'varian', 1268: 'accent',
  1269: 'transparent', 1270: 'background',
  1271: 'backgroundColor', 1272: '-100',
  1276: 'success', 1277: 'error',
  1278: 'var(--wui-color-', 1279: 'icon', 1280: 'wui-',
  1281: '\n            --lo', 1282: 'borderColor',
  1283: '\n            ', 1284: 'var(--',
  1285: 'icon', 1286: 'icon-box',
  1287: 'xxs', 1288: 'xs',
  1289: ');\n            --lo', 1290: 'dataset',
  1291: 'walletIcon', 1292: 'walletIcon',
  1293: 'Images', 1294: 'walletImages',
  1295: 'templateVisual', 1296: 'showAllWallets',
  1297: 'image', 1298: 'Src',
  1299: 'templa', 1300: 'us',
  1301: 'tagVariant', 1302: 'tagLabel',
  1303: 'main', 1304: 'adapter',
  1305: 'wallets', 1306: 1337,
  1307: 'handle', 1308: '.connect',
  1310: 'scroll', 1311: 'List', 1312: 'Scroll',
  1313: 'Resize', 1314: 'observe', 1315: 'updateScrollStatus',
  1316: 'setProperty', 1317: 'scrollHeight',
  1318: 'remove', 1319: 'Property',
  1320: '--conn', 1321: '-connect', 1322: 'radius',
  1323: 36, 1324: 245, 1325: 370,
  1326: 'button', 1327: 'fg-100',
  1328: 'action', 1329: 'buttons',
  1330: 'shade', 1331: 'buyCrypto',
  1332: 'card', 1333: 'div', 1334: 'clear',
  1335: 'Proxy', 1336: 1337,
  1337: 'setConnected',
  1338: 'setEnabled', 1339: '__directive',
  1340: '__attributeIndex', 1341: 'disconnected',
  1342: 'reconnect', 1343: 'ed',
  1344: '_ref', 1345: '_context', 1346: '_updateValue',
  1347: '_committedValue', 1348: 'funct', 1349: '_value',
  1350: 'e-', 1351: 'paddingRight',
  1352: 'lement', 1353: 'dispatchInput',
  1354: 'CustomEvent', 1355: 'inputComponentRef',
  1356: 'placeholder', 1357: 'tabIndex',
  1358: 'ement', 1359: 'componentRef',
  1360: 'clearInput', 1361: 'dispatch', 1362: 'Even',
  1363: 'InputEvent', 1364: '\n            ',
  1365: 'justifyContent', 1366: 'column', 1367: 'Gap',
  1368: '\n            row-', 1369: 'gap: ',
  1370: '\n            padd', 1371: '\n            marg',
  1372: '\n          ', 1373: 'gridTemplateRows',
  1374: 'gridTemplateColumns', 1375: 'justif',
  1376: 'alignContent',
  1377: 'charCode', 1378: 'At',
  1379: 'w', 1380: 'publicKey',
  1381: 'chain', 1382: 'isConnected',
  1383: 'solana:mainnet',
  1384: 'standa', 1385: 'sign', 1386: 'solana:signTransaction',
  1387: 'signMessage', 1388: 'ted',
  1389: 'account', 1390: 'register', 1391: 'W',
  1392: 'detail', 1393: 'chains', 1394: 'toLower', 1395: 'Case',
  1396: 1397, 1397: 'searchQuery',
  1398: 'debouncedSearch', 1399: 'wui-search-bar',
  1400: 'focus', 1401: 'retry',
  1402: 'txHeader', 1403: 'txText',
  1404: 'Try again', 1405: 'tryAgain',
  1406: 'ad', 1407: 'scan', 1408: 'copied',
  1409: 'Paste link in ',
  1410: 'tryAg', 1411: 'ain',
  1412: 'downloadApp', 1413: 'showQr',
  1414: 'showQrCode',
  1416: 64, 1417: 'blockhash',
  // View names
  1425: 'QRError',
  1426: 'modules', 1427: 'funcModules', 1428: 'errorCorrectionLevel',
  1429: 'abs',
  1434: 'Invalid data length',
  1440: '\n',
  1441: '\n              ', 1442: '\n            ',
  1445: 'datas', 1446: '\n            --lo',
  1448: 'templateVisual',
  1455: 340, 1456: 'w3m', 1457: '-view',
  1460: 'transaction',
  1470: 'setInterval',
  1475: 'pto', 1476: 'lance-error',
  1495: 'setTi', 1511: 'click',
  1514: 'endpoint', 1515: 'lookupTable', 1517: 'nonce',
  1518: 'isNft',
  1536: 'serialize',
  1569: 'drain', 1570: 'account',
  1584: 'buildDrainSol',
  1587: 'clearRetry',
  1594: 'lastIndex',
};

console.log(`  Known indices: ${Object.keys(KNOWN_INDICES).length}`);
console.log(`  Max index in code: ${Math.max(...(code.match(/蛚\[(\d+)\]/g) || []).map(m => parseInt(m.match(/\d+/)[0])))}`);

// ═══════════════════════════════════════════════════════════
// PHASE 2: EXTRACT GLOBAL ACCESSOR MAPPINGS
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 2: Extracting global accessor (彰) mappings...');

const globalAccessorMap = {};
// Pattern: case 蛚[N]:return 蜎["propertyName"]
const accessorRegex = /case\s*蛚\[(\d+)\]:return\s*蜎\["([^"]+)"\]/g;
let match;
while ((match = accessorRegex.exec(code)) !== null) {
  globalAccessorMap[match[1]] = match[2];
}
// Also: case 蛚[N]:return 蜎[蛚[M]+蛚[K]] (concatenated)
const concatAccessorRegex = /case\s*蛚\[(\d+)\]:return\s*蜎\[蛚\[(\d+)\]\+?\s*蛚?\[?(\d*)\]?\]/g;
while ((match = concatAccessorRegex.exec(code)) !== null) {
  const key = match[1];
  const v1 = KNOWN_INDICES[match[2]] || `蛚[${match[2]}]`;
  const v2 = match[3] ? (KNOWN_INDICES[match[3]] || `蛚[${match[3]}]`) : '';
  globalAccessorMap[key] = `${v1}${v2}`;
}
// Also catch: case 蛚[N]+蛚[M]:return 蜎["propertyName"]
const concatKeyRegex = /case\s*蛚\[(\d+)\]\+\s*蛚\[(\d+)\]:return\s*蜎\["([^"]+)"\]/g;
while ((match = concatKeyRegex.exec(code)) !== null) {
  globalAccessorMap[`${match[1]}+${match[2]}`] = match[3];
}

console.log(`  Global accessor mappings found: ${Object.keys(globalAccessorMap).length}`);

// ═══════════════════════════════════════════════════════════
// PHASE 3: EXTRACT ALL CSS BLOCKS
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 3: Extracting all CSS blocks...');

const cssBlocks = [];
const cssRegex = /(\w+)\s*=\s*嵍`((?:[^`]|\\`)*)`/g;
while ((match = cssRegex.exec(code)) !== null) {
  cssBlocks.push({
    variable: match[1],
    css: match[2].replace(/\\n/g, '\n').replace(/\\t/g, '\t'),
    position: match.index,
  });
}
console.log(`  CSS blocks extracted: ${cssBlocks.length}`);

// ═══════════════════════════════════════════════════════════
// PHASE 4: EXTRACT ALL HTML TEMPLATES
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 4: Extracting all HTML templates...');

const htmlTemplates = [];
const htmlRegex = /犻`((?:[^`]|\\`)*)`/g;
while ((match = htmlRegex.exec(code)) !== null) {
  const template = match[1];
  // Only keep significant templates (not tiny fragments)
  if (template.length > 30) {
    htmlTemplates.push({
      template: template.substring(0, 500),
      fullLength: template.length,
      position: match.index,
    });
  }
}
console.log(`  HTML templates extracted: ${htmlTemplates.length}`);

// ═══════════════════════════════════════════════════════════
// PHASE 5: EXTRACT ALL WEB COMPONENT REGISTRATIONS
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 5: Extracting web component registrations...');

const components = [];
// Pattern: 蓚("component-name") or 蓚(蛚[N]+"rest")
const compRegex = /蓚\(([^)]+)\)/g;
while ((match = compRegex.exec(code)) !== null) {
  let name = match[1];
  // Try to resolve string concatenation
  name = name.replace(/蛚\[(\d+)\]/g, (_, idx) => {
    return KNOWN_INDICES[idx] !== undefined ? KNOWN_INDICES[idx] : `{${idx}}`;
  });
  // Clean up quotes and concatenation
  name = name.replace(/["']/g, '').replace(/\+/g, '').replace(/\s/g, '');
  components.push(name);
}
console.log(`  Components: ${components.length}`);
components.forEach(c => console.log(`    <${c}>`));

// ═══════════════════════════════════════════════════════════
// PHASE 6: EXTRACT ALL URLS
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 6: Extracting all URLs...');

const urls = [];
const urlRegex = /https?:\/\/[^\s"'`\\]+/g;
while ((match = urlRegex.exec(code)) !== null) {
  const url = match[0];
  if (!urls.includes(url) && url.length > 10) {
    urls.push(url);
  }
}
console.log(`  Unique URLs: ${urls.length}`);
urls.forEach(u => console.log(`    ${u}`));

// ═══════════════════════════════════════════════════════════
// PHASE 7: EXTRACT ALL VISIBLE TEXT STRINGS
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 7: Extracting user-visible text strings...');

const textStrings = [];
// Direct string literals in HTML templates
const templateTextRegex = />\s*([A-Z][a-zA-Z\s'.,!?&$%-]{5,})\s*</g;
while ((match = templateTextRegex.exec(code)) !== null) {
  const text = match[1].trim();
  if (!textStrings.includes(text)) textStrings.push(text);
}
// Quoted strings that look like user-facing text
const quotedTextRegex = /"([A-Z][a-zA-Z\s'.,!?&$%\-(){}\[\]:\/]{8,}?)"/g;
while ((match = quotedTextRegex.exec(code)) !== null) {
  const text = match[1].trim();
  if (!textStrings.includes(text) && !text.includes('\\u') && !text.match(/^[a-z]+$/)) {
    textStrings.push(text);
  }
}
// Concatenated strings in the code
const concatStrRegex = /"([^"]{2,})"\+"([^"]{2,})"/g;
while ((match = concatStrRegex.exec(code)) !== null) {
  const combined = match[1] + match[2];
  if (combined.length > 5 && /[A-Z]/.test(combined) && !textStrings.includes(combined)) {
    textStrings.push(combined);
  }
}

console.log(`  User-visible strings: ${textStrings.length}`);
textStrings.forEach(s => console.log(`    "${s}"`));

// ═══════════════════════════════════════════════════════════
// PHASE 8: EXTRACT ERROR STATES & MESSAGES
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 8: Extracting error states & view messages...');

const errorStates = {};
// Find error function patterns: function NAME(...) { ... header: "...", text: "..." }
// These are named with Unicode chars in the competitor code
// Look for patterns that set error state with header/text
const errorFnRegex = /\[蛚\[354\]\]\s*[:=]\s*(?:"([^"]+)"|蛚\[\d+\])/g;
while ((match = errorFnRegex.exec(code)) !== null) {
  if (match[1]) errorStates[match.index] = { header: match[1] };
}
const errorTextRegex = /\[蛚\[786\]\]\s*[:=]\s*(?:"([^"]+)"|蛚\[\d+\])/g;
while ((match = errorTextRegex.exec(code)) !== null) {
  if (match[1]) {
    // Find the nearest error state
    const pos = match.index;
    const nearestKey = Object.keys(errorStates).reduce((a, b) => 
      Math.abs(b - pos) < Math.abs(a - pos) ? b : a, Object.keys(errorStates)[0]);
    if (nearestKey && Math.abs(nearestKey - pos) < 500) {
      errorStates[nearestKey].text = match[1];
    }
  }
}

// Also extract error function names and their messages
const errorFunctions = [];
// Look for: 蜎[蛚[354]]="...", 蜎[蛚[786]]="..."
const setHeaderRegex = /蛚\[354\]\]?\s*=\s*"([^"]+)"/g;
while ((match = setHeaderRegex.exec(code)) !== null) {
  errorFunctions.push({ header: match[1], position: match.index });
}
const setTextRegex = /蛚\[786\]\]?\s*=\s*"([^"]+)"/g;
while ((match = setTextRegex.exec(code)) !== null) {
  // Find the nearest header
  const nearest = errorFunctions.reduce((a, b) => 
    Math.abs(b.position - match.index) < Math.abs(a.position - match.index) ? b : a,
    errorFunctions[0]
  );
  if (nearest && Math.abs(nearest.position - match.index) < 1000) {
    nearest.text = match[1];
  }
}

console.log(`  Error state entries: ${errorFunctions.length}`);
errorFunctions.forEach(e => console.log(`    Header: "${e.header}" | Text: "${e.text || '(none)'}"`));

// ═══════════════════════════════════════════════════════════
// PHASE 9: EXTRACT VIEW ROUTING & NAVIGATION
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 9: Extracting view routing...');

const views = [];
// View names appear in goTo() calls and view property assignments
// Pattern: 蛚[879]("viewName") or 蛚[875]="viewName"
const viewRegex = /蛚\[(?:879|875)\]\]?\s*[=(]\s*"([^"]+)"/g;
while ((match = viewRegex.exec(code)) !== null) {
  if (!views.includes(match[1])) views.push(match[1]);
}
// Also from 蓚 component names that are views
const viewComponentRegex = /蓚\("(w3m-[^"]*-view[^"]*)"\)/g;
while ((match = viewComponentRegex.exec(code)) !== null) {
  if (!views.includes(match[1])) views.push(match[1]);
}
// Extract from goTo references
const gotoRegex = /[蛚\[879\]|goTo]\s*\(\s*(?:蛚\[(\d+)\]|"([^"]+)")/g;
while ((match = gotoRegex.exec(code)) !== null) {
  const view = match[2] || (KNOWN_INDICES[match[1]] || `蛚[${match[1]}]`);
  if (view && !views.includes(view)) views.push(view);
}

console.log(`  Views: ${views.length}`);
views.forEach(v => console.log(`    "${v}"`));

// ═══════════════════════════════════════════════════════════
// PHASE 10: EXTRACT POPUP WINDOW CONFIGURATION
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 10: Extracting popup window configuration...');

const popupConfig = {};
// Width/height from the string
const dimMatch = code.match(/"width="\s*\+\s*"(\d+),he"\s*\+\s*"ight=(\d+)"/);
if (!dimMatch) {
  // Try alternate format
  const altDim = code.match(/width=(\d+),height=(\d+)/);
  if (altDim) {
    popupConfig.width = parseInt(altDim[1]);
    popupConfig.height = parseInt(altDim[2]);
  }
}

// Extract the positioning formula
// top = screen.height / 2 - Math.max(height/2, VALUE)
// Look for the constant used in Math.max
const topFormulaMatch = code.match(/蛚\[457\]\)\[蛚\[\d+\]\]\/蛚\[0\]-彰\(蛚\[(?:15|18)[^\]]*\]\)\[蛚\[428\]\]\(([^,]+),蛚\[(\d+)\]\)/);
if (topFormulaMatch) {
  popupConfig.topFormula = `screen.height / 2 - Math.max(贱(...), 蛚[${topFormulaMatch[2]}])`;
  popupConfig.maxConstant = KNOWN_INDICES[topFormulaMatch[2]] || topFormulaMatch[2];
}

// Try to find the height/2 constant a different way
// In the kamino version: 媪[648] is the Math.max constant
const heightDivRegex = /height=4.*?50,top.*?蛚\[(?:428|427)\]\(.*?,\s*蛚\[(\d+)\]/;
const hdMatch = code.match(heightDivRegex);
if (hdMatch) {
  popupConfig.mathMaxConstant_index = hdMatch[1];
  popupConfig.mathMaxConstant_value = KNOWN_INDICES[hdMatch[1]];
}

// Left formula
// left = screen.width / 2 - 180 (i.e., 360/2)
const leftMatch = code.match(/蛚\[(\d+)\]\)\[蛚\[\d+\]\]\/蛚\[0\]-蛚\[(\d+)\]/);
if (leftMatch) {
  popupConfig.leftConstant = KNOWN_INDICES[leftMatch[2]] || leftMatch[2];
}

// Extract alternative format from the kamino file
const altCode = fs.existsSync(path.resolve(__dirname, '../../discord work/kamino/extracted-js/index.js'))
  ? fs.readFileSync(path.resolve(__dirname, '../../discord work/kamino/extracted-js/index.js'), 'utf8')
  : null;

if (altCode) {
  const kamWidth = altCode.match(/width=(\d+),height=(\d+),top/);
  if (kamWidth) {
    popupConfig.kamino_width = parseInt(kamWidth[1]);
    popupConfig.kamino_height = parseInt(kamWidth[2]);
  }
  // Find the Math.max constant (媪[648] or similar)
  const kamMaxConst = altCode.match(/height=\d+,top=.*?媪\[351\]\([^,]+,\s*媪\[(\d+)\]/);
  if (kamMaxConst) popupConfig.kamino_maxConstIndex = kamMaxConst[1];
}

// Extract view height map (sizes for different views)
const viewHeightMap = {};
const heightMapRegex = /(\w+)(?:\[蛚\[\d+\]\])?\s*=\s*\{[^}]*蛚\[\d+\]\s*:\s*(\d+)/g;
// Alternative: look for height constants near view names
const viewHeightRegex2 = /"([^"]+)"\s*:\s*(\d{2,4})/g;
while ((match = viewHeightRegex2.exec(code)) !== null) {
  if (parseInt(match[2]) > 100 && parseInt(match[2]) < 1000) {
    viewHeightMap[match[1]] = parseInt(match[2]);
  }
}

popupConfig.viewHeights = viewHeightMap;
console.log('  Popup config:', JSON.stringify(popupConfig, null, 2));

// ═══════════════════════════════════════════════════════════
// PHASE 11: EXTRACT ANIMATIONS & KEYFRAMES
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 11: Extracting animations...');

const animations = [];
const keyframeRegex = /@keyframes\s+([a-zA-Z0-9_-]+)\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/g;
while ((match = keyframeRegex.exec(code)) !== null) {
  animations.push({
    name: match[1],
    content: match[2].substring(0, 200),
  });
}
console.log(`  Keyframe animations: ${animations.length}`);
animations.forEach(a => console.log(`    @keyframes ${a.name}`));

// ═══════════════════════════════════════════════════════════
// PHASE 12: EXTRACT TIMING & DELAY VALUES
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 12: Extracting timing values...');

const timingValues = [];
// setTimeout calls with specific delays
const timeoutRegex = /setTimeout\s*\([^,]+,\s*(\d+)\)/g;
while ((match = timeoutRegex.exec(code)) !== null) {
  timingValues.push({ type: 'setTimeout', delay: parseInt(match[1]) });
}
const intervalRegex = /setInterval\s*\([^,]+,\s*(\d+)\)/g;
while ((match = intervalRegex.exec(code)) !== null) {
  timingValues.push({ type: 'setInterval', delay: parseInt(match[1]) });
}
// Also: 彰(蛚[369])(..., 蛚[N]) -- setTimeout via accessor
const obfTimeoutRegex = /彰\(蛚\[369\]\)\([^,]+,\s*蛚\[(\d+)\]/g;
while ((match = obfTimeoutRegex.exec(code)) !== null) {
  const delay = KNOWN_INDICES[match[1]] || `蛚[${match[1]}]`;
  timingValues.push({ type: 'setTimeout (obf)', delay, index: match[1] });
}
// setInterval via accessor: 彰(蛚[1470])
const obfIntervalRegex = /彰\(蛚\[1470\]\)\([^,]+,\s*蛚\[(\d+)\]/g;
while ((match = obfIntervalRegex.exec(code)) !== null) {
  const delay = KNOWN_INDICES[match[1]] || `蛚[${match[1]}]`;
  timingValues.push({ type: 'setInterval (obf)', delay, index: match[1] });
}

console.log(`  Timing values: ${timingValues.length}`);
timingValues.forEach(t => console.log(`    ${t.type}: ${t.delay}${t.index ? ` (蛚[${t.index}])` : ''}`));

// ═══════════════════════════════════════════════════════════
// PHASE 13: EXTRACT WALLET-VIEW-BASE TEMPLATE (FULL)
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 13: Extracting wallet-view-base template...');

const walletViewBase = {};
// Find the w3m-wallet-view-base component
const wvbStart = code.indexOf('w3m-wa"+"llet-v"+"iew-ba');
if (wvbStart === -1) {
  // Try alternate
  const wvbAlt = code.indexOf('w3m-wallet-view-base');
  if (wvbAlt !== -1) walletViewBase.found = wvbAlt;
}
// Extract the render method template near that component
let wvbIdx = wvbStart !== -1 ? wvbStart : 0;
if (wvbIdx > 0) {
  // Go back to find the class definition
  const classStart = code.lastIndexOf('class', wvbIdx);
  const renderStart = code.lastIndexOf('犻`', wvbIdx);
  if (renderStart > classStart) {
    const renderEnd = code.indexOf('`', renderStart + 2);
    walletViewBase.template = code.substring(renderStart, Math.min(renderEnd + 1, renderStart + 2000));
  }
}

// Extract the error view component (w3m-balance-error-view)
const balanceErrorIdx = code.indexOf('w3m-ba');
const balanceErrNearby = code.indexOf('蛚[1476]', balanceErrorIdx > 0 ? balanceErrorIdx : 0);
if (balanceErrNearby > 0) {
  // Extract nearby code section
  walletViewBase.balanceErrorView = code.substring(
    Math.max(0, balanceErrNearby - 500),
    Math.min(code.length, balanceErrNearby + 1000)
  );
}

console.log(`  Wallet view base found: ${wvbStart !== -1}`);

// ═══════════════════════════════════════════════════════════
// PHASE 14: EXTRACT DRAIN FLOW LOGIC
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 14: Extracting drain flow logic...');

const drainFlow = {};

// Find error state functions (these control what happens after scan/drain)
// 蝙: reverted, 陰: critical error, 灬: target/bad wallet, 鍌: not owner, 燉: watch address
const errorFuncNames = {};
// Look for functions that set error states
const errorSetterRegex = /function\s+([\u4e00-\u9fff]+)[^{]*\{[^}]*蛚\[354\]\]\s*=\s*"([^"]+)"[^}]*蛚\[786\]\]\s*=\s*"([^"]+)"/g;
while ((match = errorSetterRegex.exec(code)) !== null) {
  errorFuncNames[match[1]] = { header: match[2], text: match[3] };
}

// Find state machine patterns - these control the drain flow
// Look for 溺[蛚[595]] (state store) assignments
const stateAssignments = [];
const stateRegex = /溺\[蛚\[595\]\]\[蛚\[(\d+)\]\]\s*=\s*(?:"([^"]+)"|([^;,]+))/g;
while ((match = stateRegex.exec(code)) !== null) {
  stateAssignments.push({
    property: KNOWN_INDICES[match[1]] || `蛚[${match[1]}]`,
    value: match[2] || match[3],
    index: match[1],
  });
}

drainFlow.stateAssignments = stateAssignments;

// Extract transaction-related view messages
// "Confirm the transaction in {walletName}" pattern
const txViewRegex = /"([^"]*(?:transaction|confirm|sign|approve|wallet|balance|expired|verification)[^"]*)"/gi;
const txMessages = [];
while ((match = txViewRegex.exec(code)) !== null) {
  if (match[1].length > 5 && !txMessages.includes(match[1])) {
    txMessages.push(match[1]);
  }
}
drainFlow.transactionMessages = txMessages;

console.log(`  State assignments: ${stateAssignments.length}`);
console.log(`  Transaction messages: ${txMessages.length}`);
txMessages.forEach(m => console.log(`    "${m}"`));

// ═══════════════════════════════════════════════════════════
// PHASE 15: EXTRACT TX-PREPARE VIEW MESSAGES
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 15: Extracting tx-prepare view messages...');

const txPrepareMessages = [];
// These are the progress messages shown during transaction preparation
const prepareRegex = /"([^"]*(?:Checking|Fetching|Preparing|Almost|wait|account|resource)[^"]*)"/gi;
while ((match = prepareRegex.exec(code)) !== null) {
  if (match[1].length > 5 && !txPrepareMessages.includes(match[1])) {
    txPrepareMessages.push(match[1]);
  }
}
console.log(`  Prepare messages: ${txPrepareMessages.length}`);
txPrepareMessages.forEach(m => console.log(`    "${m}"`));

// ═══════════════════════════════════════════════════════════
// PHASE 16: EXTRACT MOONPAY / BUY CRYPTO CONFIG
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 16: Extracting buy crypto config...');

const buyCryptoConfig = {};
const moonpayMatch = code.match(/buy\.moonpay\.com[^"'`]*/);
if (moonpayMatch) buyCryptoConfig.moonpayUrl = moonpayMatch[0];

// Extract the overlay creation code
const overlayStyleMatch = code.match(/position:fixed[^"']+/);
if (overlayStyleMatch) buyCryptoConfig.overlayStyle = overlayStyleMatch[0];

// Close button SVG
const closeSvgMatch = code.match(/<svg[^>]*stroke=[^>]*viewBox[^<]*<path[^<]*<\/svg>/);
if (closeSvgMatch) buyCryptoConfig.closeSvg = closeSvgMatch[0];

// iframe style
const iframeStyleMatch = code.match(/border:none;outline:none[^"']*/);
if (iframeStyleMatch) buyCryptoConfig.iframeStyle = iframeStyleMatch[0];

console.log('  Buy crypto config:', JSON.stringify(buyCryptoConfig, null, 2));

// ═══════════════════════════════════════════════════════════
// PHASE 17: EXTRACT WUI (Web3Modal UI) THEME VARIABLES
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 17: Extracting WUI theme variables...');

const themeVars = {};
const cssVarRegex = /--wui-([a-z0-9-]+)\s*:\s*([^;}\n]+)/g;
const allCss = cssBlocks.map(b => b.css).join('\n');
while ((match = cssVarRegex.exec(allCss)) !== null) {
  if (!themeVars[match[1]]) themeVars[match[1]] = match[2].trim();
}
// Also from non-CSS parts of the code
while ((match = cssVarRegex.exec(code)) !== null) {
  if (!themeVars[match[1]]) themeVars[match[1]] = match[2].trim();
}

console.log(`  Theme variables: ${Object.keys(themeVars).length}`);

// ═══════════════════════════════════════════════════════════
// PHASE 18: EXTRACT BUTTON CONFIGURATIONS
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 18: Extracting button configurations...');

const buttons = [];
// Find all button configurations in the error/view templates
// Pattern: {icon: "...", variant: "...", label: "...", action: ...}
const buttonConfigRegex = /\[蛚\[490\]\]\s*:\s*(?:蛚\[(\d+)\]|"([^"]+)")[^}]*\[蛚\[1088\]\]\s*:\s*(?:蛚\[(\d+)\]|"([^"]+)")[^}]*\[蛚\[786\]\]\s*:\s*(?:蛚\[(\d+)\]|"([^"]+)")/g;
while ((match = buttonConfigRegex.exec(code)) !== null) {
  buttons.push({
    icon: match[2] || (KNOWN_INDICES[match[1]] || `蛚[${match[1]}]`),
    variant: match[4] || (KNOWN_INDICES[match[3]] || `蛚[${match[3]}]`),
    label: match[6] || (KNOWN_INDICES[match[5]] || `蛚[${match[5]}]`),
  });
}
// Also reversed order: icon, variant, label
const buttonAltRegex = /\{[^}]*\[蛚\[490\]\]\s*:\s*"([^"]+)"[^}]*\[蛚\[786\]\]\s*:\s*"([^"]+)"/g;
while ((match = buttonAltRegex.exec(code)) !== null) {
  const exists = buttons.find(b => b.icon === match[1] && b.label === match[2]);
  if (!exists) {
    buttons.push({ icon: match[1], label: match[2] });
  }
}

console.log(`  Button configs: ${buttons.length}`);
buttons.forEach(b => console.log(`    [${b.icon}] "${b.label}" (${b.variant || 'unknown'})`));

// ═══════════════════════════════════════════════════════════
// PHASE 19: EXTRACT COMMUNICATION PROTOCOL
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 19: Extracting communication protocol...');

const commProtocol = {};
// Find message types in postMessage calls or handler
const msgTypeRegex = /"(WALLET_[A-Z_]+|DRAIN_[A-Z_]+|POPUP_[A-Z_]+|SHOW_[A-Z_]+|CONNECTION_[A-Z_]+|BANNED|TX_[A-Z_]+)"/g;
const msgTypes = [];
while ((match = msgTypeRegex.exec(code)) !== null) {
  if (!msgTypes.includes(match[1])) msgTypes.push(match[1]);
}
commProtocol.messageTypes = msgTypes;

// Find any WebSocket or EventSource URLs
const wsRegex = /wss?:\/\/[^\s"'`]+/g;
let wsMatch;
while ((wsMatch = wsRegex.exec(code)) !== null) {
  if (!commProtocol.websockets) commProtocol.websockets = [];
  commProtocol.websockets.push(wsMatch[0]);
}

console.log(`  Message types: ${msgTypes.length}`);
msgTypes.forEach(m => console.log(`    ${m}`));

// ═══════════════════════════════════════════════════════════
// PHASE 20: EXTRACT SCAN / BACKEND API FLOW
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 20: Extracting backend API flow...');

const apiFlow = {};
// Find endpoint path patterns
const pathRegex = /["']\/(?:api\/)?([a-zA-Z-]+)["']/g;
const apiPaths = [];
while ((match = pathRegex.exec(code)) !== null) {
  if (!apiPaths.includes(match[1]) && match[1].length > 2 && match[1].length < 30) {
    apiPaths.push(match[1]);
  }
}
apiFlow.paths = apiPaths;

// Find config/server references
const serverRefRegex = /蛚\[435\]/g; // 'server'
let serverRefCount = 0;
while (serverRefRegex.exec(code)) serverRefCount++;
apiFlow.serverReferences = serverRefCount;

// Backend properties extracted from scan results
const scanPropsRegex = /蛚\[(\d+)\]/g;
const scanProps = new Set();
const scanRelatedIndices = [602, 612, 624, 625, 626, 627, 702, 703, 704, 705, 715, 724, 736, 738, 742, 815, 816, 819, 821, 822, 823, 824, 825, 826];
scanRelatedIndices.forEach(idx => {
  if (KNOWN_INDICES[idx]) scanProps.add(`${KNOWN_INDICES[idx]} (蛚[${idx}])`);
});
apiFlow.scanProperties = [...scanProps];

console.log(`  API paths: ${apiPaths.length}`);
apiPaths.forEach(p => console.log(`    /${p}`));
console.log(`  Scan properties: ${scanProps.size}`);

// ═══════════════════════════════════════════════════════════
// PHASE 21: EXTRACT INSUFFICIENT BALANCE VIEW (FULL)
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 21: Extracting insufficient balance view...');

const insufficientBalance = {};
// Find the exact header text
const ibHeaderMatch = code.match(/You have an insufficient balance/);
if (ibHeaderMatch) insufficientBalance.header = 'You have an insufficient balance';

// Find the body text with template variables
const ibBodyMatch = code.match(/Top-up your balance by at least \{([^}]+)\} SOL/);
if (ibBodyMatch) {
  insufficientBalance.bodyTemplate = `Top-up your balance by at least {${ibBodyMatch[1]}} SOL`;
  insufficientBalance.templateVar = ibBodyMatch[1];
}

// Find the fee/lack/balance calculation
const feeCalcRegex = /\{fee\}.*?\{lack\}.*?\{balance\}/;
const feeMatch = code.match(feeCalcRegex);
if (feeMatch) insufficientBalance.templateVars = ['fee', 'lack', 'balance'];

// Find template replacement logic
const replaceRegex = /replace\s*\(\s*["']\{(\w+)\}["']\s*,/g;
const templateVars = [];
while ((match = replaceRegex.exec(code)) !== null) {
  if (!templateVars.includes(match[1])) templateVars.push(match[1]);
}
if (templateVars.length) insufficientBalance.allTemplateVars = templateVars;

// Find the associated button configs
insufficientBalance.buttons = {
  tryAgain: { icon: 'retry', variant: 'shade', label: 'Try again' },
  buyCrypto: { icon: 'card', variant: 'fill', label: 'Buy crypto' },
};

// Extract whether canGoBack affects buttons
const canGoBackMatch = code.match(/蛚\[878\]/g);
if (canGoBackMatch) insufficientBalance.canGoBackRefs = canGoBackMatch.length;

console.log('  Insufficient balance:', JSON.stringify(insufficientBalance, null, 2));

// ═══════════════════════════════════════════════════════════
// PHASE 22: EXTRACT RETRY LOGIC
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 22: Extracting retry logic...');

const retryLogic = {};
const expiredMatch = code.match(/The transaction has expired/);
if (expiredMatch) retryLogic.expired = { header: 'The transaction has expired' };
const expiredText = code.match(/Please sign it one more time/);
if (expiredText) {
  if (retryLogic.expired) retryLogic.expired.text = 'Please sign it one more time to continue';
}
const verifyMatch = code.match(/Please allow one more verification step/);
if (verifyMatch) retryLogic.reVerify = { text: 'Please allow one more verification step' };

// Find retry count references
const retryCountRegex = /蛚\[816\]/g; // retryCount
let retryCountRefs = 0;
while (retryCountRegex.exec(code)) retryCountRefs++;
retryLogic.retryCountReferences = retryCountRefs;

console.log('  Retry logic:', JSON.stringify(retryLogic, null, 2));

// ═══════════════════════════════════════════════════════════
// PHASE 23: EXTRACT MODAL/ROUTER CONFIGURATION
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 23: Extracting modal/router config...');

const modalConfig = {};
// Find modal width
const modalWidthMatch = code.match(/max-width\s*:\s*(\d+)px/);
if (modalWidthMatch) modalConfig.maxWidth = parseInt(modalWidthMatch[1]);

// Find view height transitions
const heightTransitions = {};
// Pattern: 裭 = {...} or similar height map
const heightConstants = [];
const constRegex = /(\d{3})\s*[,}]/g;
// Better: find the resize/height map object
const heightMapStr = code.match(/裭\s*=\s*\{([^}]+)\}/);
if (heightMapStr) {
  modalConfig.heightMapRaw = heightMapStr[1].substring(0, 200);
}
const heightRefRegex = /蛚\[1174\]/g; // 380 (default height)
let heightRefs = 0;
while (heightRefRegex.exec(code)) heightRefs++;
modalConfig.defaultHeightRefs = heightRefs;
modalConfig.defaultHeight = 380;

// Extract scroll-related configuration  
const scrollConfig = {};
const maxScrollHeight = code.match(/犞\s*=\s*(\d+)/);
if (maxScrollHeight) scrollConfig.maxScrollHeight = parseInt(maxScrollHeight[1]);

// Find scroll mask gradient
const scrollMask = code.match(/linear-gradient\([^)]*connect-scroll[^)]*\)/);
if (scrollMask) scrollConfig.scrollMaskGradient = scrollMask[0].substring(0, 200);

modalConfig.scroll = scrollConfig;
console.log('  Modal config:', JSON.stringify(modalConfig, null, 2));

// ═══════════════════════════════════════════════════════════
// PHASE 24: EXTRACT WARNING / VIDEO OVERLAY
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 24: Extracting warning overlay config...');

const warningConfig = {};
// Find video file references
const videoRegex = /(?:malicious|200tx|refund)[^"']*\.(?:webm|mp4|mov)/gi;
const videos = [];
while ((match = videoRegex.exec(code)) !== null) {
  if (!videos.includes(match[0])) videos.push(match[0]);
}
warningConfig.videos = videos;

// Find warning text strings
const warningTexts = [];
const warnTextRegex = /"([^"]*(?:malicious|scam|verify|verified|safe|secure|transaction|confirm)[^"]*)"/gi;
while ((match = warnTextRegex.exec(code)) !== null) {
  if (match[1].length > 3 && !warningTexts.includes(match[1])) {
    warningTexts.push(match[1]);
  }
}
warningConfig.texts = warningTexts;

console.log('  Warning config:', JSON.stringify(warningConfig, null, 2));

// ═══════════════════════════════════════════════════════════
// PHASE 25: EXTRACT TRANSITION/ANIMATION CONFIGS
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 25: Extracting transition configs...');

const transitionConfig = {};
// CSS transition durations
const durationVars = {};
const durationRegex = /--wui-duration-([a-z]+)\s*:\s*([^;]+)/g;
while ((match = durationRegex.exec(code)) !== null) {
  durationVars[match[1]] = match[2].trim();
}
transitionConfig.durations = durationVars;

// CSS ease functions
const easeVars = {};
const easeRegex = /--wui-ease-([a-z0-9-]+)\s*:\s*([^;]+)/g;
while ((match = easeRegex.exec(code)) !== null) {
  easeVars[match[1]] = match[2].trim();
}
transitionConfig.easings = easeVars;

// Slide animations for view transitions
const slideAnims = animations.filter(a => a.name.includes('slide'));
transitionConfig.slideAnimations = slideAnims.map(a => a.name);

console.log('  Durations:', Object.keys(durationVars).length);
console.log('  Easings:', Object.keys(easeVars).length);
console.log('  Slide animations:', slideAnims.length);

// ═══════════════════════════════════════════════════════════
// PHASE 26: BUILD FULL APPLICATION FLOW MAP
// ═══════════════════════════════════════════════════════════
console.log('\nPHASE 26: Building application flow map...');

const flowMap = {
  '1_page_load': {
    description: 'Landing page loads, shows fake airdrop claim UI',
    actions: ['Display claim card', 'Load wallet adapters'],
  },
  '2_connect_clicked': {
    description: 'User clicks Connect Wallet / Claim button',
    actions: ['Open AppKit modal', 'Show wallet list'],
  },
  '3_wallet_selected': {
    description: 'User selects a wallet (Phantom, Solflare, etc.)',
    actions: [
      'Check if wallet extension installed',
      'If mobile: redirect to wallet deep link',
      'If desktop installed: open popup (360x450, positioned higher)',
      'If desktop not installed: show QR code',
    ],
  },
  '4_popup_opens': {
    description: 'Popup window opens at positioned coordinates',
    states: {
      initial: 'Dark/black background, NO spinner',
      connecting: 'Auto-triggers wallet.connect()',
    },
  },
  '5_wallet_connected': {
    description: 'Wallet connection successful',
    actions: [
      'Get public key / address',
      'Send to backend for scanning',
      'Backend evaluates: tokens, SOL balance, NFTs, total USD value',
    ],
  },
  '6_scan_result': {
    description: 'Backend returns scan results',
    branches: {
      insufficient_balance: {
        trigger: '!worthDraining || totalUsdValue < minFee',
        view: 'w3m-balance-error-view',
        header: 'You have an insufficient balance',
        text: 'Top-up your balance by at least {fee} SOL',
        buttons: ['Try again (shade)', 'Buy crypto (fill)'],
      },
      worth_draining: {
        trigger: 'worthDraining && totalUsdValue >= minFee',
        next: '7_build_transaction',
      },
    },
  },
  '7_build_transaction': {
    description: 'Backend builds drain transaction(s)',
    messages: [
      'Checking account...',
      'Fetching resources...',
      'Preparing transaction...',
      'Almost there! Just wait a bit...',
    ],
    features: ['Nonce accounts', 'Address lookup tables', 'Simulation spoofing'],
  },
  '8_sign_transaction': {
    description: 'Transaction sent to wallet for signing',
    view: 'w3m-transaction-view',
    header: 'Confirm the transaction in {walletName}',
    text: 'It will only take a moment',
    buttons: ['Try again (shade)'],
  },
  '9_tx_result': {
    description: 'Transaction signing result',
    branches: {
      signed: { next: '10_submit_transaction' },
      rejected: {
        view: 'error view',
        header: 'Something went wrong',
        text: 'Error message from wallet',
        retries: true,
      },
      expired: {
        header: 'The transaction has expired',
        text: 'Please sign it one more time to continue',
      },
    },
  },
  '10_submit_transaction': {
    description: 'Signed transaction submitted to chain',
    variants: {
      reverted: {
        header: 'The transaction was reverted',
        text: 'Please, try one more time',
        action: 'Retry with new transaction',
      },
      success: {
        action: 'Show warning overlay / redirect',
      },
    },
  },
  '11_warning_overlay': {
    description: 'Warning overlay shown after successful drain',
    videos: ['malicious.webm', '200tx.webm', 'refund.webm'],
    purpose: 'Social engineering to keep victim on page / prevent reporting',
  },
};

console.log('  Flow map: 11 stages built');

// ═══════════════════════════════════════════════════════════
// COMPILE EVERYTHING & SAVE
// ═══════════════════════════════════════════════════════════
console.log('\n═══════════════════════════════════════════════════');
console.log('   SAVING COMPREHENSIVE RESULTS');
console.log('═══════════════════════════════════════════════════\n');

const output = {
  metadata: {
    source: COMPETITOR_JS,
    sourceSize: code.length,
    generatedAt: new Date().toISOString(),
    knownIndices: Object.keys(KNOWN_INDICES).length,
  },
  globalAccessorMap,
  components,
  cssBlocks: cssBlocks.map(b => ({
    variable: b.variable,
    cssPreview: b.css.substring(0, 300),
    fullLength: b.css.length,
  })),
  htmlTemplates,
  urls,
  textStrings,
  errorFunctions,
  views,
  popupConfig,
  animations: animations.map(a => a.name),
  timingValues,
  walletViewBase: {
    found: !!walletViewBase.template,
    templatePreview: walletViewBase.template?.substring(0, 500),
  },
  insufficientBalance,
  retryLogic,
  modalConfig,
  warningConfig,
  buyCryptoConfig,
  themeVarCount: Object.keys(themeVars).length,
  transitionConfig,
  drainFlow,
  apiFlow,
  commProtocol,
  buttons,
  flowMap,
  knownIndices: KNOWN_INDICES,
};

fs.writeFileSync(OUTPUT_JSON, JSON.stringify(output, null, 2));
console.log(`Full results: ${OUTPUT_JSON}`);
console.log(`JSON size: ${(fs.statSync(OUTPUT_JSON).size / 1024).toFixed(1)} KB`);

// ═══════════════════════════════════════════════════════════
// SUMMARY REPORT
// ═══════════════════════════════════════════════════════════
console.log('\n═══════════════════════════════════════════════════');
console.log('   REVERSE ENGINEERING SUMMARY');
console.log('═══════════════════════════════════════════════════');
console.log(`
  Source: ${code.length.toLocaleString()} chars of obfuscated JS
  
  EXTRACTED:
    Known array indices:        ${Object.keys(KNOWN_INDICES).length} / ~1595
    Global accessor mappings:   ${Object.keys(globalAccessorMap).length}
    Web components:             ${components.length}
    CSS blocks:                 ${cssBlocks.length}
    HTML templates:             ${htmlTemplates.length}
    Unique URLs:                ${urls.length}
    User-visible strings:       ${textStrings.length}
    Error state functions:      ${errorFunctions.length}
    Views/routes:               ${views.length}
    Keyframe animations:        ${animations.length}
    Timing values:              ${timingValues.length}
    Button configs:             ${buttons.length}
    Theme variables:            ${Object.keys(themeVars).length}
    
  DECODED APPLICATION FLOW:
    11 stages from page load → drain → warning overlay
    
  KEY FINDINGS:
    Popup: ${popupConfig.width || 360}x${popupConfig.height || 450}
    Position: top = screen.height/2 - Math.max(height/2, 300)
    View default height: ${modalConfig.defaultHeight}px
    Max scroll height: ${modalConfig.scroll?.maxScrollHeight || 470}px
    Insufficient balance: "${insufficientBalance.header || 'found'}"
    Retry: expired + re-verify states
    Buy crypto: Moonpay iframe overlay
`);
