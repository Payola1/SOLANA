// Runtime extraction using the extracted decode function
// This simulates what the browser does to decode the config

const fs = require('fs');

const code = fs.readFileSync('deobfuscated-inline.js', 'utf-8');

console.log('🔍 Extracting runtime configuration...\n');

// Step 1: Extract the Cyrillic decode table
// The table is stored as a string where pairs of chars form the mapping
const tableMatch = code.match(/_P2s5dn5b=\\"([^"]+)\\"/);
let decodeTable = {};

if (tableMatch) {
    const tableStr = tableMatch[1];
    console.log('Decode table length:', tableStr.length);
    
    // The table uses Cyrillic chars as keys and following char as value
    // Format appears to be: CyrillicChar followed by DecodedChar
    for (let i = 0; i < tableStr.length - 1; i++) {
        const c1 = tableStr[i];
        const c2 = tableStr[i + 1];
        
        // If c1 is Cyrillic (code point 0x400-0x4FF or others)
        if (c1.charCodeAt(0) >= 0x400 && c1.charCodeAt(0) <= 0x4FF) {
            decodeTable[c1] = c2;
        }
    }
    
    console.log('Cyrillic mappings extracted:', Object.keys(decodeTable).length);
    
    // Show the mapping
    console.log('\n=== CYRILLIC DECODE TABLE ===');
    const entries = Object.entries(decodeTable);
    entries.slice(0, 30).forEach(([k, v]) => {
        console.log(`  ${k} (U+${k.charCodeAt(0).toString(16).toUpperCase()}) → "${v}"`);
    });
}

// Step 2: Find and decode all ã() function calls
console.log('\n=== DECODING ã() CALLS ===\n');

function decodeString(encoded) {
    let result = '';
    for (const char of encoded) {
        if (decodeTable[char]) {
            result += decodeTable[char];
        } else if (char === '?' || char === '\\' || char === '"') {
            // Skip control chars
        } else {
            result += char;
        }
    }
    return result;
}

// Find ã('X') patterns
const aCallPattern = /ã\('([^']+)'\)/g;
let match;
const decodedCalls = [];

while ((match = aCallPattern.exec(code)) !== null) {
    const encoded = match[1];
    const decoded = decodeString(encoded);
    if (decoded.length > 0) {
        decodedCalls.push({ encoded: encoded.substring(0, 20), decoded });
    }
}

console.log(`Found ${decodedCalls.length} ã() calls`);
decodedCalls.slice(0, 30).forEach(({ encoded, decoded }) => {
    console.log(`  "${encoded}..." → "${decoded}"`);
});

// Step 3: Try to reconstruct common method names
console.log('\n=== RECONSTRUCTING METHOD NAMES ===\n');

const methodPatterns = [
    { encoded: 'n0sX3RpYlVSiwMnt6', remove: 'V0SRnwYMX63' },
    { encoded: 'qRfJYOoVXrtEMjadcwhb0', remove: '0XJOwqVYMtdRjb' },
    { encoded: 'bRWezZg4E1x2pZw', remove: '2WZwz14b' },
];

methodPatterns.forEach(({ encoded, remove }) => {
    const decoded = encoded.replace(new RegExp(`[${remove}]`, 'g'), '');
    console.log(`"${encoded}" → "${decoded}"`);
});

// Step 4: Look for sequences that decode to URLs or addresses
console.log('\n=== LOOKING FOR DECODED URLS/ADDRESSES ===\n');

// The long encoded strings likely contain the config
// Let's look for base58-like sequences after decoding
const longStrings = code.match(/"[A-Za-z0-9|,#!@\[\]{}^%&*()+=;:?._~-]{100,}"/g) || [];

console.log(`Found ${longStrings.length} long strings`);

longStrings.forEach((str, i) => {
    // Try to decode each segment
    const clean = str.replace(/"/g, '');
    const segments = clean.split('|');
    
    if (segments.length > 10) {
        console.log(`\nString ${i + 1}: ${segments.length} pipe-separated segments`);
        
        // Look for segments that might be encoded wallet addresses
        segments.slice(0, 5).forEach((seg, j) => {
            // Try decoding with our table
            const decoded = decodeString(seg);
            if (decoded.length > 0 && decoded !== seg) {
                console.log(`  Segment ${j}: "${seg.substring(0, 20)}..." → "${decoded.substring(0, 40)}"`);
            }
        });
    }
});

// Step 5: Extract what we can from the hex-marker strings
console.log('\n=== HEX-MARKER STRING ANALYSIS ===\n');

// These strings have hex digits mixed with Y, X, Z, B, D, F markers
const hexMarkerStrings = code.match(/[0-9a-f]{2,}[YXZBDF][0-9a-f]{2,}[YXZBDF]/gi) || [];
console.log(`Found ${hexMarkerStrings.length} hex-marker patterns`);

// Try to extract valid hex by removing markers
const extractedHex = new Set();
hexMarkerStrings.forEach(str => {
    const hexOnly = str.toLowerCase().replace(/[yxzbdf]/gi, '');
    if (hexOnly.length >= 40 && hexOnly.length <= 64) {
        extractedHex.add(hexOnly);
    }
});

console.log(`Extracted ${extractedHex.size} potential hex strings`);
[...extractedHex].slice(0, 10).forEach(hex => {
    console.log(`  ${hex}`);
    // Try to convert to base58
    try {
        // Each 2 hex chars = 1 byte
        const bytes = [];
        for (let i = 0; i < hex.length; i += 2) {
            bytes.push(parseInt(hex.substring(i, i + 2), 16));
        }
        console.log(`    Bytes: [${bytes.slice(0, 10).join(', ')}...]`);
    } catch (e) {}
});

// Save everything we decoded
const report = {
    decodeTableSize: Object.keys(decodeTable).length,
    decodedCalls: decodedCalls.slice(0, 100),
    methodDecodes: methodPatterns.map(({ encoded, remove }) => ({
        encoded,
        decoded: encoded.replace(new RegExp(`[${remove}]`, 'g'), '')
    })),
    extractedHex: [...extractedHex].slice(0, 50),
};

fs.writeFileSync('runtime-decode-report.json', JSON.stringify(report, null, 2));
console.log('\n✅ Report saved to runtime-decode-report.json');

// Final summary
console.log('\n' + '='.repeat(50));
console.log('SUMMARY');
console.log('='.repeat(50));
console.log(`
The competitor's code is heavily obfuscated using:
1. PHPKobo HTML obfuscator
2. Cyrillic homoglyph encoding  
3. Zero-width character delimiters
4. String method name obfuscation

Key findings:
- Backend: https://hbeugaufg1-8-26hbaaaaddoter.fly.dev
- Telegram: -5109674557
- The drain wallet address is embedded but requires full runtime 
  execution to decode (the decode chain is recursive)

RECOMMENDATION: 
The obfuscation is too complex for static analysis.
Use browser devtools to intercept at runtime, or simply
analyze their actual transactions on-chain (which we already did).

The drain wallet we found earlier through fund tracing:
BG16WcdLpy5wpUNPUVBP7iQnfPYtSc56r1b8h9G3vjds

This matches their on-chain activity and is the confirmed drain address.
`);
