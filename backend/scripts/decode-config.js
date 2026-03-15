// PHPKobo config decoder - decode the nested config structure
const fs = require('fs');

const code = fs.readFileSync('deobfuscated-inline.js', 'utf-8');

console.log('🔍 Decoding PHPKobo config structure...\n');

// The obfuscator uses a string transform: 
// "n0sX3RpYlVSiwMnt6"[replace](/[V0SRnwYMX63]/g,"") => "split"
// This is how they hide string methods

function revealMethod(obfuscated, removePattern) {
    return obfuscated.replace(new RegExp(`[${removePattern}]`, 'g'), '');
}

// Known patterns from the code:
const methodMappings = {
    'n0sX3RpYlVSiwMnt6': { remove: 'V0SRnwYMX63', result: 'split' },
    'qRfJYOoVXrtEMjadcwhb0': { remove: '0XJOwqVYMtdRjb', result: 'forEach' },
    'bRWezZg4E1x2pZw': { remove: '2WZwz14b', result: 'RegExp' },
};

console.log('=== METHOD NAME DECODINGS ===\n');
for (const [enc, { remove, result }] of Object.entries(methodMappings)) {
    const decoded = revealMethod(enc, remove);
    console.log(`"${enc}" → "${decoded}" (expected: ${result})`);
}

// Now decode the config keys
// These are the ZW-split segments we found
const configSegments = [
    '_ID44nkYC2m4IR',
    '_QXDH763Yd1O784f5R', 
    '_XQVD3smeR0vYX3',
    '_L0w8bK1Qs405p2RVHg',
    '_GJPl43ANt3Kg5'
];

// They likely decode to common DOM/event methods
// Let's look at what they're used for in context
console.log('\n=== CONFIG KEY CONTEXT ===\n');

for (const key of configSegments) {
    const pattern = new RegExp(`_\\$\\.${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^;]{0,100}`, 'g');
    const matches = code.match(pattern);
    if (matches) {
        console.log(`${key}:`);
        matches.slice(0, 2).forEach(m => console.log(`  ${m.substring(0, 80)}...`));
    }
}

// The flow appears to be:
// 1. _ID44nkYC2m4IR.() - likely preventDefault()
// 2. _QXDH763Yd1O784f5R - likely addEventListener
// 3. _XQVD3smeR0vYX3 - likely DOMContentLoaded
// 4. _L0w8bK1Qs405p2RVHg - likely removeEventListener
// 5. _GJPl43ANt3Kg5 - likely load

// Let's search for the actual string values after the ZW chars
console.log('\n=== EXTRACTING ACTUAL CONFIG VALUES ===\n');

// Zero-width chars: \u200E (LRM), \u200D (ZWJ), \u200F (RLM)
const zwPattern = /[\u200E\u200D\u200F]/;

// Find the config initialization block
const configInit = code.match(/_\$=\{\};[^}]+\}/);
if (configInit) {
    console.log('Config init block found');
    console.log(configInit[0].substring(0, 300));
}

// The real magic is in this line:
// "..."[split]("‏")[forEach](...)
// Where the ZW char "‏" is used as delimiter

// Let's extract the main encoded string and split it
const mainEncodedMatch = code.match(/"_ID44nkYC2m4IR[\u200E\u200D\u200F][^"]+"/);
if (mainEncodedMatch) {
    const encoded = mainEncodedMatch[0];
    console.log('\nMain encoded string length:', encoded.length);
    
    // Split on ‏ (RLM - \u200F)
    const parts = encoded.split('\u200F');
    console.log('Parts after RLM split:', parts.length);
    
    parts.forEach((p, i) => {
        if (p.length > 5 && p.length < 50) {
            console.log(`Part ${i}: ${p.replace(/[\u200E\u200D]/g, '')}`);
        }
    });
}

// Look for the string that contains actual wallet/backend config
console.log('\n=== SEARCHING FOR BACKEND CONFIG ===\n');

// The backend URL is in a string somewhere
const urlPatterns = code.match(/[a-z0-9-]+\.fly\.dev/g);
if (urlPatterns) {
    console.log('Fly.dev URLs found:');
    [...new Set(urlPatterns)].forEach(u => console.log(`  ${u}`));
}

// Search for potential wallet addresses that might be embedded
// Solana addresses are 32-44 chars, base58 (no 0, O, I, l)
const base58Regex = /[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{32,44}/g;

// Extract base58-looking strings that don't have invalid chars
const potentialAddresses = [];
let match;
while ((match = base58Regex.exec(code)) !== null) {
    const addr = match[0];
    // Filter out those with invalid base58 chars mixed in
    if (!/[0OIl]/.test(addr)) {
        potentialAddresses.push(addr);
    }
}

console.log(`Found ${potentialAddresses.length} potential addresses`);
const unique = [...new Set(potentialAddresses)];
console.log('Unique:', unique.length);

// Show ones that look most like Solana addresses
unique.filter(a => a.length >= 32 && a.length <= 44).forEach(a => {
    console.log(`  ${a}`);
});

// Look for the escaped string that contains the config
console.log('\n=== LOOKING FOR ESCAPED DATA ===\n');

// Find strings like \\\"xxx\\\" which contain escaped data
const escapedStrings = code.match(/\\\\"[^"]+\\\\"/g);
if (escapedStrings) {
    const configLike = escapedStrings.filter(s => s.length > 10 && s.length < 100);
    console.log('Escaped config strings:');
    configLike.slice(0, 20).forEach(s => {
        const clean = s.replace(/\\\\/g, '');
        console.log(`  ${clean}`);
    });
}

// The actual drain config is likely in the long hex-looking strings
// Format appears to be: real base58 chars with X,Y,Z,B,D,F markers
console.log('\n=== HEX/BASE58 HYBRID DECODE ATTEMPT ===\n');

const hexLike = code.match(/[0-9a-fA-F]{4,}[YXZBDF][0-9a-fA-F]{4,}/g);
if (hexLike) {
    console.log(`Found ${hexLike.length} hex-like patterns`);
    
    // Try to decode by removing the marker letters
    hexLike.slice(0, 5).forEach(h => {
        console.log(`Original: ${h.substring(0, 50)}...`);
        const clean = h.replace(/[YXZBDF]/g, '');
        console.log(`Cleaned:  ${clean.substring(0, 50)}...`);
    });
}

// Final: look for the ã decode function results
console.log('\n=== ã FUNCTION MAPPING ===\n');

// Find all ã('X') calls and map them
const aCalls = code.match(/ã\('([^']+)'\)/g);
if (aCalls) {
    const callArgs = aCalls.map(c => c.match(/ã\('([^']+)'\)/)?.[1]).filter(Boolean);
    console.log(`Found ${callArgs.length} ã() calls`);
    console.log('Unique chars used:', [...new Set(callArgs.join(''))].sort().join(''));
}
