const fs = require('fs');

// Read the obfuscated file
const obfuscated = fs.readFileSync('deobfuscated-inline.js', 'utf-8');

console.log('📄 File size:', obfuscated.length, 'bytes\n');

// Decode all octal escape sequences (\\162 -> r)
function decodeOctal(str) {
    return str.replace(/\\\\([0-7]{3})/g, (_, oct) => {
        return String.fromCharCode(parseInt(oct, 8));
    });
}

// Decode hex escape sequences (\\x64 -> d)
function decodeHex(str) {
    return str.replace(/\\\\x([0-9a-fA-F]{2})/g, (_, hex) => {
        return String.fromCharCode(parseInt(hex, 16));
    });
}

// Decode unicode escape sequences
function decodeUnicode(str) {
    return str.replace(/\\\\u([0-9a-fA-F]{4})/g, (_, hex) => {
        return String.fromCharCode(parseInt(hex, 16));
    });
}

// Decode all types
let decoded = obfuscated;
decoded = decodeOctal(decoded);
decoded = decodeHex(decoded);
decoded = decodeUnicode(decoded);

// Find all strings that look interesting
console.log('=== DECODED KEY STRINGS ===\n');

// Extract meaningful strings
const meaningfulPatterns = [
    // API endpoints
    /https?:\/\/[^\s"'\\]+/g,
    // Function names
    /\b(signTransaction|sendTransaction|getBalance|transfer|sign|connect|disconnect)\b/g,
    // Solana programs
    /[1-9A-HJ-NP-Za-km-z]{32,44}/g,
    // Config keys
    /(telegram|chatId|drainWallet|receiver|destination|owner)/gi,
];

for (const pattern of meaningfulPatterns) {
    const matches = decoded.match(pattern);
    if (matches) {
        const unique = [...new Set(matches)];
        console.log(`Pattern ${pattern}:`);
        unique.slice(0, 10).forEach(m => console.log(`  ${m}`));
        console.log();
    }
}

// Look for the PHPKobo decoder key
console.log('=== LOOKING FOR DECODER KEY ===\n');

// The phpkobo obfuscator typically uses a key stored in the code
const keyPattern = /_[A-Za-z0-9]+\._[A-Za-z0-9]+\s*=\s*["'][^"']+["']/g;
const keyMatches = decoded.match(keyPattern);
if (keyMatches) {
    console.log('Config assignments found:');
    keyMatches.slice(0, 20).forEach(m => console.log(`  ${m}`));
}

// Look for character mapping
console.log('\n=== CHARACTER MAPPING ===\n');
const charMapping = decoded.match(/_[A-Za-z0-9]+\[["']0["']\]\s*=\s*\(\s*\)\s*=>/g);
if (charMapping) {
    console.log('Found mappings:', charMapping.length);
}

// Extract the main configuration string (usually a long hex/encoded string)
const configStrings = decoded.match(/["'][A-Za-z0-9+/=]{100,}["']/g);
if (configStrings) {
    console.log('\n=== LONG CONFIG STRINGS ===\n');
    configStrings.forEach((s, i) => {
        console.log(`String ${i + 1} (${s.length} chars):`);
        console.log(`  ${s.substring(0, 100)}...`);
        
        // Try base64 decode
        const clean = s.replace(/["']/g, '');
        try {
            const decoded64 = Buffer.from(clean, 'base64').toString('utf-8');
            if (decoded64.length > 0 && /[a-zA-Z]/.test(decoded64)) {
                console.log(`  Base64 decoded: ${decoded64.substring(0, 100)}...`);
            }
        } catch (e) {}
    });
}

// Try to find Solana-specific constants
console.log('\n=== SEARCHING FOR SOLANA CONSTANTS ===\n');
const solanaConstants = [
    'So11111111111111111111111111111111111111112', // Native SOL mint
    '11111111111111111111111111111111',  // System Program
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // Token Program
    'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', // Associated Token
];

for (const addr of solanaConstants) {
    if (decoded.includes(addr)) {
        console.log(`Found: ${addr}`);
    }
}

// Save decoded version
fs.writeFileSync('decoded-output.js', decoded);
console.log('\n✅ Decoded file saved to decoded-output.js');

// Try to execute the decoder function to get the real values
console.log('\n=== ATTEMPTING RUNTIME DECODE ===\n');

// Extract the Function() call
const funcMatch = obfuscated.match(/Function\("([^"]+)"/);
if (funcMatch) {
    console.log('Found Function() call with', funcMatch[1].length, 'char payload');
    
    // The payload is usually a custom encoding
    const payload = funcMatch[1];
    
    // Try to find the decoder
    const decoderMatch = obfuscated.match(/_[A-Za-z0-9]+\s*=\s*\(_[A-Za-z0-9]+\)\s*=>/);
    if (decoderMatch) {
        console.log('Found decoder pattern:', decoderMatch[0].substring(0, 50));
    }
}

// Extract all variable assignments that look like config
console.log('\n=== CONFIG VARIABLE ASSIGNMENTS ===\n');
const configAssignments = decoded.match(/_L55c0Y\.[A-Za-z0-9_]+\s*=\s*["'][^"']*["']/g);
if (configAssignments) {
    configAssignments.forEach(a => console.log(a));
}

// Look for the Cyrillic decode function
console.log('\n=== CYRILLIC STRING SEARCH ===\n');
const cyrillicStrings = decoded.match(/[А-Яа-яЁё][^\n]{10,100}/g);
if (cyrillicStrings) {
    console.log('Found Cyrillic strings:');
    cyrillicStrings.slice(0, 5).forEach(s => console.log(`  ${s}`));
}
