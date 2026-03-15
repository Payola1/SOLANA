const fs = require('fs');

// Read the obfuscated file
const code = fs.readFileSync('deobfuscated-inline.js', 'utf-8');

// Cyrillic to Latin homoglyph mapping (both upper and lowercase)
const cyrillicMap = {
    'А': 'A', 'а': 'a', // Cyrillic A
    'В': 'B', 'в': 'b', // Cyrillic Ve
    'С': 'C', 'с': 'c', // Cyrillic Es
    'Е': 'E', 'е': 'e', // Cyrillic Ie
    'Н': 'H', 'н': 'h', // Cyrillic En (looks like H)
    'К': 'K', 'к': 'k', // Cyrillic Ka
    'М': 'M', 'м': 'm', // Cyrillic Em
    'О': 'O', 'о': 'o', // Cyrillic O
    'Р': 'P', 'р': 'p', // Cyrillic Er (looks like P)
    'Т': 'T', 'т': 't', // Cyrillic Te
    'У': 'Y', 'у': 'y', // Cyrillic U (sometimes used as Y)
    'Х': 'X', 'х': 'x', // Cyrillic Ha
    'І': 'I', 'і': 'i', // Ukrainian I
    'Ј': 'J', 'ј': 'j', // Cyrillic Je
    'Ѕ': 'S', 'ѕ': 's', // Cyrillic Dze
    'Ѳ': 'F', 'ѳ': 'f', // Cyrillic Fita
    // Extended characters
    'Ү': 'Y', 'ү': 'y',
    'Ғ': 'F', 'ғ': 'f',
    'Ә': 'A', 'ә': 'a',
    'Ө': 'O', 'ө': 'o',
};

// This obfuscator uses Cyrillic chars in a specific encoding pattern
// The string "АgѸҗdԹӠSӝюcӁϮlԁЏfҖԲrէӶrՉҏRЙնcѦ԰iФӨsЊԸbԼԞ" appears to be the decoder

console.log('🔍 Analyzing Cyrillic obfuscation pattern...\n');

// Extract the Cyrillic decode string
const cyrillicStrMatch = code.match(/_P2s5dn5b="([^"]+)"/);
if (cyrillicStrMatch) {
    console.log('Found decoder string:', cyrillicStrMatch[1].substring(0, 100));
}

// The actual encoding seems to use pairs of characters
// One Cyrillic char followed by an ASCII char

// Let's find the mapping by looking at the decode function
const decodeFunc = code.match(/return\(_VUDHrE9XYF=\(_U5fpWdhX9,_DoFpAjs1U,_LkkJS2aXLe\)=>\{([^}]+)\}/);
if (decodeFunc) {
    console.log('\nDecode function found:', decodeFunc[0].substring(0, 200));
}

// Extract the large encoded string blocks
console.log('\n=== ENCODED CONFIG BLOCKS ===\n');

// Find patterns like _L55c0Y._Xxx = "..."
const configBlocks = code.match(/_L55c0Y\.[A-Za-z0-9_]+\s*=\s*"[^"]+"/g);
if (configBlocks) {
    console.log(`Found ${configBlocks.length} config blocks`);
    configBlocks.forEach(block => {
        console.log(block.substring(0, 100) + '...');
    });
}

// The main encoded data appears to be after the script tag
console.log('\n=== LOOKING FOR MAIN DATA BLOCK ===\n');

// Find the long data string (contains SOL addresses encoded)
const dataMatch = code.match(/["|']([SBCVXAAJUIODYMKK][A-Z]{40,})["|']/);
if (dataMatch) {
    console.log('Found encoded data (length:', dataMatch[1].length, ')');
    console.log('First 100 chars:', dataMatch[1].substring(0, 100));
}

// The second config block contains hex-like data
const hexData = code.match(/["|'](\|[^"|']{1000,})["|']/);
if (hexData) {
    console.log('\nFound hex-like data (length:', hexData[1].length, ')');
    console.log('Sample:', hexData[1].substring(0, 200));
    
    // Try to decode - looks like it might be pipe-delimited
    const parts = hexData[1].split('|').filter(p => p.length > 0);
    console.log('\nParts count:', parts.length);
    console.log('Sample parts:', parts.slice(0, 5));
}

// The third config appears to have the actual wallet/token data encoded
// Format seems to be: hex-encoded coordinates with Y/X/Z/B/FF/D markers
console.log('\n=== ATTEMPTING PATTERN DECODE ===\n');

// The pattern seems to be: real hex chars interspersed with uppercase letters
// Y, X, Z, B, D, FF seem to be markers or separators

const thirdConfig = code.match(/["|']([0-9a-fA-F]+[YXZBDFf]+[^"|']{500,})["|']/);
if (thirdConfig) {
    const data = thirdConfig[1];
    console.log('Found potential address data:', data.substring(0, 200));
    
    // Try to extract hex sequences
    // Remove marker letters and decode
    const hexOnly = data.replace(/[YXZBDFf]/gi, '');
    console.log('\nHex-only:', hexOnly.substring(0, 100));
    
    // Try to decode as hex pairs to text
    let decoded = '';
    for (let i = 0; i < hexOnly.length - 1; i += 2) {
        const byte = parseInt(hexOnly.substring(i, i + 2), 16);
        if (byte >= 32 && byte <= 126) {
            decoded += String.fromCharCode(byte);
        }
    }
    console.log('Decoded text:', decoded.substring(0, 200));
}

// Try a different approach - the real wallet addresses are likely 
// split and scattered through the code
console.log('\n=== SEARCHING FOR KNOWN DRAIN WALLET ===\n');

// We know from earlier analysis the drain wallet is: BG16WcdLpy5wpUNPUVBP7iQnfPYtSc56r1b8h9G3vjds
const knownWallet = 'BG16WcdLpy5wpUNPUVBP7iQnfPYtSc56r1b8h9G3vjds';
const parts = knownWallet.match(/.{1,4}/g);

console.log('Searching for wallet parts:', parts.slice(0, 5).join(', '), '...');

// Check if any parts appear
parts.forEach(part => {
    if (code.includes(part)) {
        const idx = code.indexOf(part);
        console.log(`Found "${part}" at index ${idx}: ...${code.substring(idx - 10, idx + part.length + 10)}...`);
    }
});

// The telegram chat ID we found earlier: -5109674557
const telegramId = '5109674557';
if (code.includes(telegramId)) {
    const idx = code.indexOf(telegramId);
    console.log(`\nFound Telegram ID at ${idx}: ${code.substring(idx - 20, idx + 30)}`);
}

// Look for fly.dev backend
const backendMatch = code.match(/([a-z0-9]+\.fly\.dev)/);
if (backendMatch) {
    console.log('\nBackend URL found:', backendMatch[0]);
}

// Try to trace the value flow
console.log('\n=== TRACING VALUE FLOW ===\n');

// Find where ã function is defined (common in phpkobo)
const aFunc = code.match(/ã\s*=\s*\([^)]*\)\s*=>\s*\{[^}]+\}/);
if (aFunc) {
    console.log('ã function:', aFunc[0].substring(0, 200));
}

// Save cleaned up version
const cleaned = code
    // Remove Cyrillic lookalikes
    .replace(/[АВСЕНКМОРТУХІЈЅѲҮҒӘӨ]/g, (c) => cyrillicMap[c] || c)
    .replace(/[авсенкмортухіјѕѳүғәө]/g, (c) => cyrillicMap[c] || c);

fs.writeFileSync('cleaned-output.js', cleaned);
console.log('\n✅ Cleaned output saved to cleaned-output.js');

// Final analysis - look for the main execution flow
console.log('\n=== EXECUTION FLOW ===\n');
const mainExec = code.match(/\(function\s*\([^)]*\)\s*\{[^}]{0,500}/g);
if (mainExec) {
    console.log('Main execution blocks:', mainExec.length);
    mainExec.slice(0, 3).forEach((m, i) => {
        console.log(`\nBlock ${i + 1}:`, m.substring(0, 150));
    });
}
