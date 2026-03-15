#!/usr/bin/env node
/**
 * ============================================================================
 * COMPREHENSIVE DEOBFUSCATOR for competitor's app-924a52.js
 * ============================================================================
 * 
 * This script systematically decodes ALL hidden functions, data, and logic
 * from the heavily obfuscated competitor code.
 * 
 * What it does:
 *   1. Strips the outer Function() constructor wrapper
 *   2. Replaces all 蛚[N] array lookups with actual decoded values (18,341 refs)
 *   3. Resolves computed property access obj[蛚[N]] → obj.propertyName
 *   4. Applies known variable name mappings (~60+ variables → meaningful names)
 *   5. Pretty-prints the single-line code into formatted, readable JS
 *   6. Extracts and catalogs:
 *      - All function definitions with offsets and purpose
 *      - All hardcoded Solana addresses  
 *      - All instruction discriminators
 *      - All config fields and constants
 *      - All wallet adapter references
 *      - All RPC/network endpoints
 *   7. Splits output into categorized sections (frontend, backend, crypto)
 * 
 * Usage: node scripts/comprehensive-deobfuscator.js
 * 
 * Outputs:
 *   - deobfuscated/full-deobfuscated.js        (complete readable source)
 *   - deobfuscated/functions-catalog.json       (all functions with metadata)
 *   - deobfuscated/addresses-catalog.json       (all Solana addresses)
 *   - deobfuscated/constants-catalog.json       (all important constants)
 *   - deobfuscated/instruction-builders.js      (extracted drain instruction code)
 *   - deobfuscated/wallet-adapters.js           (extracted wallet/UI code)
 *   - deobfuscated/config-and-state.js          (extracted config/state management)
 *   - deobfuscated/tx-pipeline.js               (transaction pipeline code)
 *   - deobfuscated/DEOBFUSCATION_REPORT.md      (human-readable analysis report)
 */

const fs = require('fs');
const path = require('path');

// ─── Configuration ───────────────────────────────────────────────────────────

const INPUT_FILE = path.resolve(__dirname, '../../discord work/app-924a52.js');
const DECODED_ARRAY_FILE = path.resolve(__dirname, '../decoded-array.json');
const OUTPUT_DIR = path.resolve(__dirname, '../deobfuscated');

// ─── Known Variable Name Mappings ────────────────────────────────────────────
// From COMPETITOR_SANDWICH_RESEARCH.md appendix + analysis

const VARIABLE_NAMES = {
  // Core program identifiers
  '叠': 'PROGRAM_ID',
  '轲': 'PROGRAM_ID_ALIAS_1',      // alias of 叠
  '蠷': 'PROGRAM_ID_ALIAS_2',      // alias of 叠  
  '鈉': 'PROGRAM_ID_ALIAS_3',      // alias of 叠
  '禆': 'PROGRAM_ID_ALIAS_4',      // alias of 叠
  
  // Key addresses
  '贇': 'DRAIN_WALLET',             // DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ
  '熐': 'DRAIN_AUTHORITY',          // FeeZ57bG4oNRefumrLtLr3Z4V9tpXrKKBJn2A4KQNuu3
  '蝟': 'PDA_AUTHORITY',            // DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV
  '詣': 'KEY_1_B64',               // BKVM59wJYMXnZfTkacKjnqNwChLFmbTcdFBsEc6UKUxx
  '俉': 'KEY_2_B64',               // EhgxYkt2EWuLmWUMxHooxFHqxxv7oBUgrywC83y22XAq
  '秪': 'SYSVAR_CUSTOM',           // syspv6Qe5BbK8GPEjLbMnmF9hZy7juAuePbuspciCFP
  
  // System programs
  '璘': 'TOKEN_2022_PROGRAM',
  '螃': 'SPL_TOKEN_PROGRAM',
  '熓': 'ASSOCIATED_TOKEN_PROGRAM',
  '乑': 'SYSTEM_PROGRAM',
  '铰': 'SYSVAR_CLOCK',
  '钿': 'SYSVAR_STAKE_HISTORY',
  '划': 'SYSVAR_RECENT_BLOCKHASHES',
  '胫': 'SYSVAR_RENT',
  
  // Instruction builder functions
  '鍃': 'packInstructions',        // Packer (magic byte 255)
  '浕': 'buildSetComputeUnitLimit', 
  '禃': 'buildSetComputeUnitPrice',
  '唴': 'buildFakeMintInstruction', // disc 14
  '间': 'buildTrailMintInstruction',// disc 16
  '椹': 'buildTokenDrainInstruction', // disc 12
  '怠': 'buildAccountInstruction',  // disc 3
  '澂': 'buildAccountCloseInstruction', // disc 4
  '韺': 'buildStakeCloseInstruction',   // disc 17
  '羒': 'buildMarkerInstruction',   // disc 2
  '蛎': 'buildSolTransferInstruction',  // disc 10
  '嚸': 'encodeString',            // string encoder, NOT instruction
  
  // TX pipeline functions
  '訧': 'finalizeTxWithBlockhash',  // TX finalize + blockhash + sign
  '痻': 'compileVersionedTransaction', // wraps VersionedTransaction
  
  // Drain operation functions
  '垆': 'getFakeMintPairs',         // fake mint pair selector + sorter
  '瀻': 'buildStandaloneFakeMintTx',
  '茴': 'buildSpoofTransaction',
  '疛': 'buildTestMarkerTx',
  '驵': 'batchTokenDrainLoop',
  '坑': 'singleTokenDrainLoop',
  '攃': 'accountCloseLoop',
  '惆': 'solDrainFunction',
  '忮': 'stakeCloseOperations',
  
  // Config/state
  '阣': 'FAKE_TOKEN_MAP',           // fake token mapping object
  '抝': 'SPECIAL_TOKEN_OVERRIDE',   // special token override mapping
  '舙': 'OLD_DEPRECATED_MINTS',     // 8 deprecated fake mint addresses
  '肠': 'rpcConnection',            // RPC connection object
  
  // Core accessor
  '蛚': 'D',                        // decoded array
  '搟': 'shuffleArray',             // array rotation function
  '簾': 'defineLength',             // object property definer with length
  '相': 'seq',                      // sequence/comma operator replacement
  '彰': 'globalLookup',            // global namespace accessor
  '皩': 'noop',                     // empty function
  '呹': 'getGlobalThis',           // returns globalThis/window/self
};

// Discriminator table
const DISCRIMINATORS = {
  2: 'MARKER',
  3: 'ACCOUNT_INIT',
  4: 'ACCOUNT_CLOSE',
  5: 'SOL_TRANSFER',
  10: 'SOL_DRAIN',
  12: 'TOKEN_DRAIN',
  14: 'FAKE_MINT_LEAD',
  16: 'FAKE_MINT_TRAIL',
  17: 'STAKE_CLOSE',
  18: 'ACCOUNT_CLOSE_ALT',
  23: 'FAKE_MINT_V2',
};

// ─── Load Data ───────────────────────────────────────────────────────────────

console.log('Loading obfuscated source...');
const rawCode = fs.readFileSync(INPUT_FILE, 'utf8');
console.log(`  Size: ${rawCode.length} bytes`);

console.log('Loading decoded array...');
const decodedArray = JSON.parse(fs.readFileSync(DECODED_ARRAY_FILE, 'utf8'));
console.log(`  Entries: ${decodedArray.length}`);

// Create output directory
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// ─── Phase 1: Extract Function Body ─────────────────────────────────────────

console.log('\n=== Phase 1: Extracting function body ===');

// Structure:
// globalThis._h7c1=import.meta;Function("阊","...code...")(context)
// We need the string argument to Function(), which is the actual code

// Find the start of the Function body string
const funcConstructorStart = rawCode.indexOf('Function("阊","');
const bodyStart = funcConstructorStart + 'Function("阊","'.length;

// The body ends before the closing ")(
// But the body itself contains quotes, so we need to find it properly
// Actually, the structure is: Function("阊", "...massive code string...")({get"譙"(){...}})
// Since the entire file is 1 line and the Function body IS the code we see with vars, 
// let's just work with the raw code after extracting the meaningful portion.

// The actual code starts after the var declarations
const varDeclEnd = rawCode.indexOf(';', rawCode.indexOf('var 蜎')) + 1;
const shuffleEnd = rawCode.indexOf('}', rawCode.indexOf('function 搟')) + 1;

// The 蛚 array definition
const arrDefStart = rawCode.indexOf('const 蛚=[');
let brackets = 0;
let arrDefEnd = arrDefStart + 10;
for (let i = arrDefEnd; i < rawCode.length; i++) {
  if (rawCode[i] === '[') brackets++;
  if (rawCode[i] === ']') {
    if (brackets === 0) { arrDefEnd = i + 1; break; }
    brackets--;
  }
}

// The integrity check call (相(...簾(...)...))
const integrityCallStart = arrDefEnd + 1; // skip ;
// Find where 簾 is defined (that's after the integrity call)
const lianDefStart = rawCode.indexOf('function 簾(');
const integrityCallEnd = lianDefStart;

// Main code starts after the integrity check setup functions
const mainCodeStart = lianDefStart;

console.log(`  var declarations: 0-${varDeclEnd}`);
console.log(`  shuffle function: ${rawCode.indexOf('function 搟')}-${shuffleEnd}`);
console.log(`  array definition: ${arrDefStart}-${arrDefEnd}`);
console.log(`  integrity check: ${integrityCallStart}-${integrityCallEnd}`);
console.log(`  main code starts: ${mainCodeStart}`);

// Extract the main code body (everything after boilerplate)
let code = rawCode.substring(mainCodeStart);
console.log(`  Main code size: ${code.length} chars`);

// ─── Phase 2: Replace Array Lookups ─────────────────────────────────────────

console.log('\n=== Phase 2: Replacing 蛚[N] lookups ===');

let replacementCount = 0;
const replacementLog = [];

// Replace all 蛚[N] with actual values
// Must handle cases:
//   蛚[123]         → literal value
//   [蛚[123]]       → ["stringValue"] or [numValue]  
//   obj[蛚[123]]    → obj.stringValue or obj["stringValue"] if not valid identifier

code = code.replace(/蛚\[(\d+)\]/g, (match, indexStr) => {
  const index = parseInt(indexStr);
  if (index >= decodedArray.length) return match; // safety
  
  const value = decodedArray[index];
  replacementCount++;
  
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    // Escape the string properly for JS
    const escaped = value
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t');
    return `"${escaped}"`;
  }
  
  return match;
});

console.log(`  Replaced ${replacementCount} array lookups`);

// ─── Phase 3: Resolve Computed Property Access ──────────────────────────────

console.log('\n=== Phase 3: Resolving computed property access ===');

let propResolveCount = 0;

// Pattern: obj["propertyName"] → obj.propertyName (when valid identifier)
// Also handles: obj["propertyName"]( → obj.propertyName(
const validIdentifier = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

code = code.replace(/\["([^"\\]+)"\]/g, (match, propName) => {
  if (validIdentifier.test(propName)) {
    propResolveCount++;
    return `.${propName}`;
  }
  return match; // keep bracket notation for non-identifiers
});

console.log(`  Resolved ${propResolveCount} property accesses to dot notation`);

// ─── Phase 4: Apply Variable Name Mappings ──────────────────────────────────

console.log('\n=== Phase 4: Applying variable name mappings ===');

let nameReplacementCount = 0;

// Sort by length descending to avoid partial replacements
const sortedMappings = Object.entries(VARIABLE_NAMES)
  .sort((a, b) => b[0].length - a[0].length);

for (const [obfName, clearName] of sortedMappings) {
  // Use word boundary-aware replacement (Chinese chars are their own boundaries)
  const regex = new RegExp(escapeRegex(obfName), 'g');
  const before = code;
  code = code.replace(regex, clearName);
  const count = (before.length - code.length + clearName.length * ((before.match(regex) || []).length)) / 
    (obfName.length) * (obfName.length - clearName.length);
  const matchCount = (before.match(regex) || []).length;
  if (matchCount > 0) {
    nameReplacementCount += matchCount;
    console.log(`    ${obfName} → ${clearName} (${matchCount} occurrences)`);
  }
}

console.log(`  Total name replacements: ${nameReplacementCount}`);

// ─── Phase 5: Pretty-Print ─────────────────────────────────────────────────

console.log('\n=== Phase 5: Pretty-printing code ===');

let formatted = prettyPrint(code);
console.log(`  Formatted size: ${formatted.length} chars`);

// ─── Phase 6: Extract Catalogs ──────────────────────────────────────────────

console.log('\n=== Phase 6: Building catalogs ===');

// 6a. Functions catalog
const functions = extractFunctions(code, rawCode);
console.log(`  Functions found: ${functions.length}`);

// 6b. Addresses catalog  
const addresses = extractAddresses(decodedArray, rawCode);
console.log(`  Addresses found: ${addresses.length}`);

// 6c. Constants catalog
const constants = extractConstants(decodedArray);
console.log(`  Constants found: ${constants.length}`);

// ─── Phase 7: Extract Categorized Sections ──────────────────────────────────

console.log('\n=== Phase 7: Extracting categorized sections ===');

const sections = extractSections(formatted, rawCode);

// ─── Phase 8: Write Outputs ─────────────────────────────────────────────────

console.log('\n=== Phase 8: Writing output files ===');

// Full deobfuscated source
fs.writeFileSync(
  path.join(OUTPUT_DIR, 'full-deobfuscated.js'),
  '// ═══════════════════════════════════════════════════════════════════\n' +
  '// DEOBFUSCATED: competitor app-924a52.js\n' +
  '// Generated by comprehensive-deobfuscator.js\n' +
  '// Date: ' + new Date().toISOString() + '\n' +
  '// Original size: ' + rawCode.length + ' bytes (1 line)\n' +
  '// Deobfuscated size: ' + formatted.length + ' bytes\n' +
  '// Array lookups replaced: ' + replacementCount + '\n' +
  '// Property accesses resolved: ' + propResolveCount + '\n' +
  '// Variable names mapped: ' + nameReplacementCount + '\n' +
  '// ═══════════════════════════════════════════════════════════════════\n\n' +
  formatted
);
console.log('  ✓ full-deobfuscated.js');

// Functions catalog
fs.writeFileSync(
  path.join(OUTPUT_DIR, 'functions-catalog.json'),
  JSON.stringify(functions, null, 2)
);
console.log('  ✓ functions-catalog.json');

// Addresses catalog
fs.writeFileSync(
  path.join(OUTPUT_DIR, 'addresses-catalog.json'),
  JSON.stringify(addresses, null, 2)
);
console.log('  ✓ addresses-catalog.json');

// Constants catalog
fs.writeFileSync(
  path.join(OUTPUT_DIR, 'constants-catalog.json'),
  JSON.stringify(constants, null, 2)
);
console.log('  ✓ constants-catalog.json');

// Categorized extractions
for (const [name, content] of Object.entries(sections)) {
  fs.writeFileSync(path.join(OUTPUT_DIR, name), content);
  console.log(`  ✓ ${name}`);
}

// Generate report
const report = generateReport(functions, addresses, constants, replacementCount, propResolveCount, nameReplacementCount);
fs.writeFileSync(path.join(OUTPUT_DIR, 'DEOBFUSCATION_REPORT.md'), report);
console.log('  ✓ DEOBFUSCATION_REPORT.md');

console.log('\n=== DONE ===');
console.log(`All output written to: ${OUTPUT_DIR}`);

// ═══════════════════════════════════════════════════════════════════════════════
// Helper Functions
// ═══════════════════════════════════════════════════════════════════════════════

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pretty-print single-line JS into readable multi-line format.
 * Uses a bracket/brace/paren-aware approach with proper indentation.
 */
function prettyPrint(src) {
  const lines = [];
  let indent = 0;
  let currentLine = '';
  let inString = false;
  let stringChar = '';
  let escaped = false;
  
  const INDENT_STR = '  ';
  
  function pushLine(line) {
    if (line.trim()) {
      lines.push(INDENT_STR.repeat(Math.max(0, indent)) + line.trim());
    } else if (lines.length > 0 && lines[lines.length - 1] !== '') {
      lines.push('');
    }
  }
  
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    
    // Handle string literals
    if (inString) {
      currentLine += ch;
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === stringChar) {
        inString = false;
      }
      continue;
    }
    
    // Enter string
    if (ch === '"' || ch === "'" || ch === '`') {
      currentLine += ch;
      inString = true;
      stringChar = ch;
      continue;
    }
    
    // Handle structural characters
    if (ch === '{') {
      currentLine += ch;
      pushLine(currentLine);
      currentLine = '';
      indent++;
    } else if (ch === '}') {
      if (currentLine.trim()) pushLine(currentLine);
      currentLine = '';
      indent--;
      pushLine('}');
      // Check if followed by else, catch, finally, etc
      const nextChars = src.substring(i + 1, i + 20).trimStart();
      if (nextChars.startsWith('else') || nextChars.startsWith('catch') || 
          nextChars.startsWith('finally') || nextChars.startsWith('while')) {
        // don't add extra newline
      }
    } else if (ch === ';') {
      currentLine += ch;
      pushLine(currentLine);
      currentLine = '';
    } else if (ch === ',' && !isInsideParens(src, i)) {
      currentLine += ch;
      // Only break on commas at the top level of object/array literals
      // For function arguments, keep on same line
    } else {
      currentLine += ch;
    }
    
    // Safety: very long lines should be broken
    if (currentLine.length > 200 && (ch === ',' || ch === '(')) {
      pushLine(currentLine);
      currentLine = '';
    }
  }
  
  if (currentLine.trim()) pushLine(currentLine);
  
  return lines.join('\n');
}

/**
 * Check if position is inside parentheses (rough heuristic)
 */
function isInsideParens(src, pos) {
  let depth = 0;
  // Look back up to 500 chars for context
  const start = Math.max(0, pos - 500);
  for (let i = start; i < pos; i++) {
    if (src[i] === '(') depth++;
    if (src[i] === ')') depth--;
  }
  return depth > 0;
}

/**
 * Extract all function definitions from the code
 */
function extractFunctions(code, rawCode) {
  const functions = [];
  const funcRegex = /function\s+([\w\u4e00-\u9fff\u3400-\u4dbf]+)\s*\(([^)]*)\)/g;
  let match;
  
  while ((match = funcRegex.exec(rawCode)) !== null) {
    const name = match[1];
    const params = match[2];
    const offset = match.index;
    
    // Get surrounding context to determine function purpose
    const ctx = rawCode.substring(offset, Math.min(rawCode.length, offset + 500));
    
    // Determine category
    let category = 'unknown';
    let purpose = '';
    
    // Check known mappings
    if (VARIABLE_NAMES[name]) {
      purpose = VARIABLE_NAMES[name];
    }
    
    // Heuristic categorization
    if (ctx.includes('buildFakeMint') || ctx.includes('disc') || ctx.includes('唴') || ctx.includes('椹') || ctx.includes('间')) {
      category = 'instruction-builder';
    } else if (ctx.includes('签') || ctx.includes('signTransaction') || ctx.includes('signAll')) {
      category = 'tx-signing';
    } else if (ctx.includes('connect') || ctx.includes('wallet') || ctx.includes('adapter')) {
      category = 'wallet-adapter';
    } else if (ctx.includes('rpc') || ctx.includes('getLatestBlockhash') || ctx.includes('sendTransaction')) {
      category = 'rpc-network';
    } else if (ctx.includes('Uint8Array') || ctx.includes('encode') || ctx.includes('decode')) {
      category = 'encoding';
    } else if (ctx.includes('css') || ctx.includes('style') || ctx.includes('html') || ctx.includes('element') || ctx.includes('dom') || ctx.includes('render')) {
      category = 'frontend-ui';
    } else if (offset > 200000 && offset < 300000) {
      category = 'backend-logic';
    } else if (offset < 100000) {
      category = 'utility';
    }
    
    // Detect discriminator usage
    let discriminator = null;
    const discMatch = ctx.match(/蛚\[(\d+)\].*Uint8Array|Uint8Array.*蛚\[(\d+)\]/);
    if (discMatch) {
      const idx = parseInt(discMatch[1] || discMatch[2]);
      if (decodedArray[idx] !== undefined && typeof decodedArray[idx] === 'number' && decodedArray[idx] < 256) {
        discriminator = decodedArray[idx];
        if (DISCRIMINATORS[discriminator]) {
          purpose = purpose || DISCRIMINATORS[discriminator];
          category = 'instruction-builder';
        }
      }
    }
    
    functions.push({
      name,
      knownName: VARIABLE_NAMES[name] || null,
      params: params.split(',').map(p => p.trim()).filter(Boolean),
      offset,
      category,
      purpose: purpose || null,
      discriminator,
    });
  }
  
  return functions;
}

/**
 * Extract all Solana addresses
 */
function extractAddresses(decodedArray, rawCode) {
  const addresses = [];
  const seen = new Set();
  
  // From decoded array
  for (let i = 0; i < decodedArray.length; i++) {
    const v = decodedArray[i];
    if (typeof v === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) {
      if (!seen.has(v)) {
        seen.add(v);
        
        // Identify what the address is
        let label = identifyAddress(v);
        addresses.push({
          address: v,
          arrayIndex: i,
          label,
          source: 'decoded-array',
        });
      }
    }
  }
  
  // From inline code
  const inlineMatches = rawCode.match(/["'][1-9A-HJ-NP-Za-km-z]{32,44}["']/g);
  if (inlineMatches) {
    for (const m of inlineMatches) {
      const addr = m.slice(1, -1);
      if (!seen.has(addr)) {
        seen.add(addr);
        addresses.push({
          address: addr,
          arrayIndex: null,
          label: identifyAddress(addr),
          source: 'inline-code',
        });
      }
    }
  }
  
  return addresses;
}

/**
 * Identify known Solana addresses
 */
function identifyAddress(addr) {
  const known = {
    'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb': 'Token-2022 Program',
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': 'SPL Token Program',
    'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL': 'Associated Token Program',
    '11111111111111111111111111111111': 'System Program',
    'Stake11111111111111111111111111111111111111': 'Stake Program',
    'SysvarStakeHistory1111111111111111111111111': 'Sysvar Stake History',
    'SysvarRecentB1ockHashes25111111111111111111': 'Sysvar Recent Blockhashes',
    'SysvarC1ock11111111111111111111111111111111': 'Sysvar Clock',
    'SysvarRent111111111111111111111111111111111': 'Sysvar Rent',
    'ComputeBudget111111111111111111111111111111': 'Compute Budget Program',
    '2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV': 'Competitor Program ID',
    'DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ': 'Competitor Drain Wallet',
    'FeeZ57bG4oNRefumrLtLr3Z4V9tpXrKKBJn2A4KQNuu3': 'Competitor Drain Authority',
    'DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV': 'Competitor PDA Authority',
    'BKVM59wJYMXnZfTkacKjnqNwChLFmbTcdFBsEc6UKUxx': 'Competitor Key 1',
    'EhgxYkt2EWuLmWUMxHooxFHqxxv7oBUgrywC83y22XAq': 'Competitor Key 2',
    'SysvarRecentB1ockHashes11111111111111111111': 'Sysvar Recent Blockhashes',
    // Fake token mints (from FAKE_TOKEN_MAP)
    'AqT6JwcH7YqoikuW8zzG4GGAQHWsXVdMCVxcXwoJQuDQ': 'Fake Mint: deprecated/old #1',
    '3gNvrhowTuYVbyiA8GrsNx9tNGKU4i1exp3tJ1u21ssM': 'Fake Mint: deprecated/old #2',
    '7Q8PLFaQsnooxx39hzQtXzrw3rbLYWZT3wz1FUMeMFsp': 'Fake Mint: deprecated/old #3',
    'A2UG4M68Lac873Ln3Y4DEkMv2L96Awuk4PLqoVcFSLpJ': 'Fake Mint: deprecated/old #4',
    '95Lzwkj2GEtzJczUSBqtRNQYXmhUNkcXcn6pMX2iWWdT': 'Fake Mint: deprecated/old #5',
    'SJxouJZAbyoDmhCSZW49hAELPg8rQ1ZobMMt61pPczn': 'Fake Mint: deprecated/old #6',
    '3tFwmyd3dGuVfCLF9X4mfbfgvSWEZAD3ubr423V1wUb9': 'Fake Mint: deprecated/old #7',
    'FirqKA5bpvgb16LZ3HktFhM5tEDmCNzZGosWWhozU84g': 'Fake Mint: USDC',
    '3Z5c5GyL86etUdody5a5RVcME98XN2oGv85DMj8GoSZo': 'Fake Mint: USDT',
    '5GwLzKwyx1Lz4s7Qt8V7u8X5DgXNFBadt9EbEkn8uT3R': 'Fake Mint: SOL',
    'HFJNS24yTVtH47tvApiHYdz6iXaymeecdHHv96QdgrrJ': 'Fake Mint: JUP',
    '8WK8d9PWNwEQ2wg62yNrpYQczhxCLyAznffyFCWuS6J9': 'Fake Mint: PUMP',
    'EvViSoAVJEknZ6qvNopuBwCLmpmrLMtKBcveETa5z6AE': 'Fake Mint: Bonk',
    'AzfpsEe6uSnbnbEofZBDtZTXaCVZeupjUSjeUkzio72E': 'Fake Mint: Fartcoin',
    'AWAF3jiNH9HZP4jy4u3nAMELxkPVZjASQGNoUirRnkXh': 'Fake Mint: JitoSOL',
    'EfNqpNK1N5bYHtRaMRAjNmJeyvXZgJUakH1SzjB84rUS': 'Fake Mint: $WIF',
    'B8cWxwrTTFsza3nG6hTZqBkcwuHuqCj4S5t9NBdGLPwp': 'Fake Mint: WBTC',
    '4vrtnCKg1GNp5iAjLi8cQuY13uaQWPqueRoWdNHuFqMz': 'Fake Mint: WLFI',
    'GAfKTMWVn4A4xYg2anrE9SUgyvdQ17eou1avTUiTQLNU': 'Fake Mint: WhiteWhale',
  };
  
  return known[addr] || 'Unknown';
}

/**
 * Extract important constants from the decoded array
 */
function extractConstants(decodedArray) {
  const constants = [];
  
  for (let i = 0; i < decodedArray.length; i++) {
    const v = decodedArray[i];
    const type = typeof v;
    
    let category = 'other';
    let meaning = null;
    
    if (type === 'number') {
      if (v === 1000000000) { meaning = '1 SOL in lamports'; category = 'solana'; }
      else if (v === 1000000) { meaning = '1 USDC (6 decimals)'; category = 'solana'; }
      else if (v === 1500000) { meaning = '1.5 USDC or compute units'; category = 'solana'; }
      else if (v === 2039280) { meaning = 'Token account rent (lamports)'; category = 'solana'; }
      else if (v === 890880) { meaning = 'Mint account rent (lamports)'; category = 'solana'; }
      else if (v === 2074080) { meaning = 'Token-2022 account rent'; category = 'solana'; }
      else if (v === 2157600) { meaning = 'Token-2022 mint rent'; category = 'solana'; }
      else if (v === 2108880) { meaning = 'Token-2022 ATA rent'; category = 'solana'; }
      else if (v === 2300000) { meaning = 'Compute unit limit'; category = 'compute'; }
      else if (v === 5000) { meaning = 'Priority fee (microlamports)'; category = 'compute'; }
      else if (v === 25000) { meaning = 'Compute unit limit (small)'; category = 'compute'; }
      else if (v === 50000) { meaning = 'Compute unit limit (medium)'; category = 'compute'; }
      else if (v === 60000) { meaning = 'Compute unit limit (large)'; category = 'compute'; }
      else if (v === 100000) { meaning = 'Compute unit limit (xl)'; category = 'compute'; }
      else if (v === 1000) { meaning = 'Min balance / timeout'; category = 'config'; }
      else if (v >= 1000 && v <= 5000 && Number.isInteger(v)) { category = 'config'; }
      else if (v >= 100000000) { category = 'crypto-constant'; }
      else if (!Number.isInteger(v)) { category = 'float'; }
      else { category = 'number'; }
    } else if (type === 'string') {
      if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(v) && v.length <= 30) {
        category = 'identifier';
      } else if (v.includes('http') || v.includes('://')) {
        category = 'url';
      } else if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) {
        category = 'address';
      } else {
        category = 'string';
      }
    } else if (type === 'boolean') {
      category = 'boolean';
    }
    
    constants.push({
      index: i,
      value: v,
      type,
      category,
      meaning,
    });
  }
  
  // Filter to only interesting ones for the catalog
  return constants.filter(c => 
    c.meaning !== null || 
    c.category === 'solana' || 
    c.category === 'compute' || 
    c.category === 'url' || 
    c.category === 'address' ||
    c.category === 'config'
  );
}

/**
 * Extract categorized code sections from the formatted output
 */
function extractSections(formatted, rawCode) {
  const sections = {};
  
  // Instruction builders section (offsets 264000-275000 in original)
  const instrBuilderCode = extractByOffset(rawCode, 262000, 280000);
  sections['instruction-builders.js'] = 
    '// ═══════════════════════════════════════════════════════════════\n' +
    '// INSTRUCTION BUILDERS (disc 2-23)\n' +
    '// Extracted from offsets 262000-280000\n' +
    '// ═══════════════════════════════════════════════════════════════\n\n' +
    deobfuscateChunk(instrBuilderCode);
  
  // TX Pipeline (offsets 280000-300000)
  const txPipelineCode = extractByOffset(rawCode, 280000, 310000);
  sections['tx-pipeline.js'] = 
    '// ═══════════════════════════════════════════════════════════════\n' +
    '// TRANSACTION PIPELINE\n' +
    '// TX finalization, signing, multi-TX orchestration\n' +
    '// Extracted from offsets 280000-310000\n' +
    '// ═══════════════════════════════════════════════════════════════\n\n' +
    deobfuscateChunk(txPipelineCode);
  
  // Wallet adapters (wide range - look for connect/wallet patterns)
  // These tend to be in the 400000-550000 range
  const walletCode = extractByOffset(rawCode, 400000, rawCode.length);
  sections['wallet-adapters.js'] = 
    '// ═══════════════════════════════════════════════════════════════\n' +
    '// WALLET ADAPTERS & UI CODE\n' +
    '// Connect modal, wallet detection, signing flows\n' +
    '// Extracted from offsets 400000+\n' +
    '// ═══════════════════════════════════════════════════════════════\n\n' +
    deobfuscateChunk(walletCode);
  
  // Config and state management (230000-265000)  
  const configCode = extractByOffset(rawCode, 230000, 262000);
  sections['config-and-state.js'] = 
    '// ═══════════════════════════════════════════════════════════════\n' +
    '// CONFIGURATION & STATE MANAGEMENT\n' +
    '// Program ID, addresses, fake token map, connection config\n' +
    '// Extracted from offsets 230000-262000\n' +
    '// ═══════════════════════════════════════════════════════════════\n\n' +
    deobfuscateChunk(configCode);
  
  return sections;
}

/**
 * Extract a code chunk by byte offset from the raw source
 */
function extractByOffset(rawCode, start, end) {
  return rawCode.substring(
    Math.max(0, start),
    Math.min(rawCode.length, end)
  );
}

/**
 * Deobfuscate a chunk of code (array replace + property resolve + name map + pretty print)
 */
function deobfuscateChunk(chunk) {
  // Replace array lookups
  let result = chunk.replace(/蛚\[(\d+)\]/g, (match, indexStr) => {
    const index = parseInt(indexStr);
    if (index >= decodedArray.length) return match;
    const value = decodedArray[index];
    if (value === undefined) return 'undefined';
    if (value === null) return 'null';
    if (typeof value === 'boolean') return String(value);
    if (typeof value === 'number') return String(value);
    if (typeof value === 'string') {
      return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
    }
    return match;
  });
  
  // Resolve computed property access
  result = result.replace(/\["([^"\\]+)"\]/g, (match, propName) => {
    if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(propName)) {
      return `.${propName}`;
    }
    return match;
  });
  
  // Apply variable name mappings
  for (const [obfName, clearName] of Object.entries(VARIABLE_NAMES)) {
    result = result.replace(new RegExp(escapeRegex(obfName), 'g'), clearName);
  }
  
  // Pretty print
  return prettyPrint(result);
}

/**
 * Generate the analysis report
 */
function generateReport(functions, addresses, constants, arrayReplacements, propResolutions, nameReplacements) {
  const instrBuilders = functions.filter(f => f.category === 'instruction-builder');
  const walletFuncs = functions.filter(f => f.category === 'wallet-adapter');
  const encodingFuncs = functions.filter(f => f.category === 'encoding');
  const utilityFuncs = functions.filter(f => f.category === 'utility');
  const backendFuncs = functions.filter(f => f.category === 'backend-logic');
  const rpcFuncs = functions.filter(f => f.category === 'rpc-network');
  const txFuncs = functions.filter(f => f.category === 'tx-signing');
  const uiFuncs = functions.filter(f => f.category === 'frontend-ui');
  
  return `# Comprehensive Deobfuscation Report

## Source File
- **File**: \`app-924a52.js\`
- **Original size**: ${rawCode.length} bytes (1 line)
- **Encoding**: Single-line JavaScript wrapped in \`Function()\` constructor
- **Obfuscation**: Chinese character identifiers + array-based string lookup

## Deobfuscation Statistics

| Metric | Count |
|--------|-------|
| Array lookups replaced (\`蛚[N]\`) | ${arrayReplacements.toLocaleString()} |
| Property accesses resolved (\`obj["x"]\` → \`obj.x\`) | ${propResolutions.toLocaleString()} |
| Variable names mapped to meaningful names | ${nameReplacements.toLocaleString()} |
| Decoded array size | ${decodedArray.length} entries |
| Unique Chinese character identifiers | 1,118 |
| Total function definitions | ${functions.length} |

## Obfuscation Layers (All Decoded)

### Layer 1: \`Function()\` Constructor
The entire codebase is wrapped in:
\`\`\`js
globalThis._h7c1 = import.meta;
Function("阊", "...698KB of code...")(contextObject);
\`\`\`
This prevents direct inspection and hides variables from the global scope.

### Layer 2: Array-Based String Lookup
All strings, numbers, and property names are stored in a 1,595-entry array (\`蛚\`).
The array is defined inline, then rotated by the \`搟()\` shuffle function.
Every reference uses \`蛚[index]\` instead of literal values.

### Layer 3: Chinese Character Identifiers
675 top-level variables and 413+ function definitions use Chinese characters:
- \`叠\` = Program ID
- \`贇\` = Drain wallet
- \`唴()\` = Fake mint builder
- \`鍃()\` = Instruction packer
- (see full mapping in Variable Names section)

### Layer 4: Computed Property Access
Instead of \`obj.method()\`, the code uses \`obj[蛚[N]]()\`:
- Before: \`蜎[蛚[498]](蛚[627])\`
- After: \`wallet.signAllTransactions(1000000000)\`

### Layer 5: Integrity Checks (\`簾()\` / \`相()\`)
168 object wrappers with non-configurable \`length\` properties protect key variables
from tampering. The \`相()\` function chains expressions (comma operator replacement).

## Decoded Addresses

| Address | Label |
|---------|-------|
${addresses.map(a => `| \`${a.address}\` | ${a.label} |`).join('\n')}

## Key Constants

| Index | Value | Meaning |
|-------|-------|---------|
${constants.filter(c => c.meaning).map(c => `| ${c.index} | \`${c.value}\` | ${c.meaning} |`).join('\n')}

## Instruction Discriminator Table

| Disc | Purpose | Builder Function |
|------|---------|-----------------|
${Object.entries(DISCRIMINATORS).map(([d, name]) => {
  const builder = instrBuilders.find(f => f.discriminator === parseInt(d));
  return `| ${d} | ${name} | ${builder ? `\`${builder.name}\` (${builder.knownName || ''})` : 'N/A'} |`;
}).join('\n')}

## Function Catalog by Category

### Instruction Builders (${instrBuilders.length})
${instrBuilders.map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset}${f.discriminator !== null ? `, disc ${f.discriminator}` : ''})`).join('\n')}

### Transaction Signing (${txFuncs.length})
${txFuncs.map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset})`).join('\n') || 'None detected by heuristic'}

### Wallet/Adapter (${walletFuncs.length})
${walletFuncs.map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset})`).join('\n') || 'None detected by heuristic'}

### Frontend/UI (${uiFuncs.length})
${uiFuncs.map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset})`).join('\n') || 'None detected by heuristic'}

### Backend Logic (${backendFuncs.length})
${backendFuncs.map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset})`).join('\n') || 'None detected by heuristic'}

### RPC/Network (${rpcFuncs.length})
${rpcFuncs.map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset})`).join('\n') || 'None detected by heuristic'}

### Encoding/Serialization (${encodingFuncs.length})
${encodingFuncs.map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset})`).join('\n') || 'None detected by heuristic'}

### Utility (${utilityFuncs.length})
${utilityFuncs.slice(0, 30).map(f => `- \`${f.name}\` ${f.knownName ? `→ **${f.knownName}**` : ''} (offset ${f.offset})`).join('\n')}
${utilityFuncs.length > 30 ? `\n... and ${utilityFuncs.length - 30} more` : ''}

## Variable Name Mapping (Complete)

| Obfuscated | Meaningful Name | Purpose |
|------------|----------------|---------|
${Object.entries(VARIABLE_NAMES).map(([k, v]) => `| \`${k}\` | \`${v}\` | ${getVarPurpose(v)} |`).join('\n')}

## URLs Found

${constants.filter(c => c.category === 'url').map(c => `- [${c.index}]: \`${c.value}\``).join('\n') || 'None in decoded array (URLs constructed dynamically)'}

${addresses.filter(a => a.label.includes('http')).map(a => `- ${a.address}`).join('\n') || ''}

## Output Files

| File | Description |
|------|-------------|
| \`full-deobfuscated.js\` | Complete deobfuscated and prettified source (~${Math.round(formatted.length / 1024)}KB) |
| \`instruction-builders.js\` | Extracted drain instruction builders (disc 2-23) |
| \`tx-pipeline.js\` | Transaction finalization, signing, multi-TX orchestration |
| \`wallet-adapters.js\` | Wallet connect modal, adapter detection, signing flows |
| \`config-and-state.js\` | Program IDs, addresses, fake token map, RPC config |
| \`functions-catalog.json\` | JSON catalog of all ${functions.length} functions with metadata |
| \`addresses-catalog.json\` | JSON catalog of all ${addresses.length} Solana addresses |
| \`constants-catalog.json\` | JSON catalog of key constants from decoded array |

---
*Generated by comprehensive-deobfuscator.js on ${new Date().toISOString()}*
`;
}

function getVarPurpose(name) {
  const purposes = {
    'PROGRAM_ID': 'On-chain drain program',
    'PROGRAM_ID_ALIAS_1': 'Copy of program ID for specific builders',
    'PROGRAM_ID_ALIAS_2': 'Copy of program ID for token drain',
    'PROGRAM_ID_ALIAS_3': 'Copy of program ID for compute budget',
    'PROGRAM_ID_ALIAS_4': 'Copy of program ID for packer validation',
    'DRAIN_WALLET': 'Receives stolen funds',
    'DRAIN_AUTHORITY': 'Signs drain instructions',
    'PDA_AUTHORITY': 'Program-derived authority',
    'KEY_1_B64': 'Secondary key (base64)',
    'KEY_2_B64': 'Tertiary key (base64)',
    'SYSVAR_CUSTOM': 'Custom sysvar address',
    'TOKEN_2022_PROGRAM': 'SPL Token 2022 program',
    'SPL_TOKEN_PROGRAM': 'Original SPL Token program',
    'ASSOCIATED_TOKEN_PROGRAM': 'ATA derivation program',
    'SYSTEM_PROGRAM': 'Solana system program',
    'SYSVAR_CLOCK': 'Clock sysvar',
    'SYSVAR_STAKE_HISTORY': 'Stake history sysvar',
    'SYSVAR_RECENT_BLOCKHASHES': 'Blockhashes sysvar',
    'SYSVAR_RENT': 'Rent sysvar',
    'packInstructions': 'Packs sub-instructions with magic byte 255',
    'buildSetComputeUnitLimit': 'Compute budget: set unit limit',
    'buildSetComputeUnitPrice': 'Compute budget: set unit price',
    'buildFakeMintInstruction': 'Fake mint lead spoof (disc 14/23)',
    'buildTrailMintInstruction': 'Fake mint trail spoof (disc 16)',
    'buildTokenDrainInstruction': 'Token drain (disc 12)',
    'buildAccountInstruction': 'Account init (disc 3)',
    'buildAccountCloseInstruction': 'Account close (disc 4)',
    'buildStakeCloseInstruction': 'Stake close (disc 17)',
    'buildMarkerInstruction': 'Marker/flag (disc 2)',
    'buildSolTransferInstruction': 'SOL transfer (disc 10)',
    'encodeString': 'String encoder utility',
    'finalizeTxWithBlockhash': 'TX finalize + blockhash + sign',
    'compileVersionedTransaction': 'Wraps into VersionedTransaction',
    'getFakeMintPairs': 'Selects fake mints by USD value',
    'buildStandaloneFakeMintTx': 'Standalone fake mint TX',
    'buildSpoofTransaction': 'Spoof TX with fake mints',
    'buildTestMarkerTx': 'Test/marker TX builder',
    'batchTokenDrainLoop': 'Iterates tokens for batch drain',
    'singleTokenDrainLoop': 'Drains single token',
    'accountCloseLoop': 'Closes token accounts for rent',
    'solDrainFunction': 'Drains native SOL',
    'stakeCloseOperations': 'Closes stake accounts',
    'FAKE_TOKEN_MAP': 'Maps real mints → fake mints',
    'SPECIAL_TOKEN_OVERRIDE': 'Override mapping for special tokens',
    'OLD_DEPRECATED_MINTS': 'Skip list of 8 old mint addrs',
    'rpcConnection': 'Solana RPC connection object',
    'D': 'Master decoded string/value array',
    'shuffleArray': 'Rotates array by N positions',
    'defineLength': 'Defines non-configurable length prop',
    'seq': 'Sequence operator (comma replacement)',
    'globalLookup': 'Global namespace accessor (Math, Array, etc)',
    'noop': 'Empty/no-op function',
    'getGlobalThis': 'Returns globalThis/window',
  };
  return purposes[name] || '';
}
