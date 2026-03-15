// Execute the PHPKobo decoder in a sandboxed environment
const vm = require('vm');
const fs = require('fs');

console.log('🔍 Running PHPKobo decoder in sandbox...\n');

// Read the obfuscated HTML
const html = fs.readFileSync('deobfuscated-inline.js', 'utf-8');

// Extract just the script content
const scriptContent = html.replace(/<\/?script[^>]*>/g, '');

// Create a mock window/document environment
const mockWindow = {
    document: {
        characterSet: 'UTF-8',
        createElement: () => ({}),
        body: { appendChild: () => {} },
        head: { appendChild: () => {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
    },
    console: {
        log: (...args) => console.log('[SANDBOX]', ...args),
        error: (...args) => console.error('[SANDBOX ERROR]', ...args),
        warn: (...args) => console.warn('[SANDBOX WARN]', ...args),
    },
    location: {
        href: 'https://secure-sol-finder.vercel.app/',
        hostname: 'secure-sol-finder.vercel.app',
    },
    navigator: {
        userAgent: 'Mozilla/5.0',
    },
    fetch: async (url, opts) => {
        console.log('[FETCH INTERCEPTED]', url, opts?.body);
        return { ok: true, json: async () => ({}) };
    },
    XMLHttpRequest: function() {
        return {
            open: () => {},
            send: (data) => console.log('[XHR INTERCEPTED]', data),
            setRequestHeader: () => {},
        };
    },
    localStorage: {
        getItem: () => null,
        setItem: () => {},
    },
    sessionStorage: {
        getItem: () => null,
        setItem: () => {},
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout: (fn) => fn(),
    setInterval: () => {},
    RegExp: RegExp,
    Array: Array,
    Object: Object,
    String: String,
    Number: Number,
    Boolean: Boolean,
    Date: Date,
    Math: Math,
    JSON: JSON,
    Buffer: Buffer,
    Uint8Array: Uint8Array,
    Int32Array: Int32Array,
    TextEncoder: TextEncoder,
    TextDecoder: TextDecoder,
};

// Track all string creations
const trackedStrings = [];
const originalFromCharCode = String.fromCharCode;
String.fromCharCode = function(...codes) {
    const result = originalFromCharCode.apply(String, codes);
    if (result.length > 10 && /[a-zA-Z]/.test(result)) {
        trackedStrings.push(result);
    }
    return result;
};

// Track Function calls
let trackedFunctions = [];
const originalFunction = Function;
mockWindow.Function = function(...args) {
    console.log('[FUNCTION CALL]', args.length > 0 ? args[args.length - 1].substring(0, 100) + '...' : 'empty');
    trackedFunctions.push(args);
    return originalFunction.apply(this, args);
};

// Try to execute in sandbox
const context = vm.createContext(mockWindow);
context.window = context;
context.self = context;
context.globalThis = context;

// The obfuscator uses Unicode zero-width chars as delimiters
// Let's decode those first
const zwChars = {
    '\u200B': '[ZWS]',  // Zero-width space
    '\u200C': '[ZWNJ]', // Zero-width non-joiner
    '\u200D': '[ZWJ]',  // Zero-width joiner  
    '\u200E': '[LRM]',  // Left-to-right mark
    '\u200F': '[RLM]',  // Right-to-left mark
    '\uFEFF': '[BOM]',  // Byte order mark
};

console.log('=== ZERO-WIDTH CHARACTER ANALYSIS ===\n');

let zwCount = 0;
let processedScript = scriptContent;
for (const [zw, name] of Object.entries(zwChars)) {
    const count = (scriptContent.match(new RegExp(zw, 'g')) || []).length;
    if (count > 0) {
        console.log(`${name}: ${count} occurrences`);
        zwCount += count;
    }
}
console.log(`Total zero-width chars: ${zwCount}`);

// These zero-width chars are used as string delimiters in the obfuscation
// Let's look for the pattern: they split config keys
const splits = scriptContent.split(/[\u200E\u200D\u200F]/);
console.log(`\nSplit on zero-width: ${splits.length} parts`);

// The first part after ZW chars usually contains the keys
if (splits.length > 1) {
    console.log('\n=== ZERO-WIDTH SPLIT SEGMENTS ===');
    splits.filter(s => s.length > 10 && s.length < 100).slice(0, 10).forEach((s, i) => {
        // Clean up non-printable
        const clean = s.replace(/[^\x20-\x7E]/g, '?');
        console.log(`Segment ${i}: ${clean}`);
    });
}

// Look for string that contains "n0sX3Rp" - this is a marker
const markerMatch = scriptContent.match(/n0sX3RpYlVSiwMnt6/);
if (markerMatch) {
    const idx = scriptContent.indexOf(markerMatch[0]);
    console.log('\n=== FOUND MARKER PATTERN ===');
    console.log('Context:', scriptContent.substring(idx - 50, idx + 100));
}

// Extract config structure
console.log('\n=== DECODING CONFIG STRUCTURE ===\n');

// The pattern is: _$._XXX = decoded_value
// Let's find all _$. references
const configRefs = scriptContent.match(/_\$\._[A-Za-z0-9]+/g);
if (configRefs) {
    const unique = [...new Set(configRefs)];
    console.log('Config keys found:', unique.length);
    unique.forEach(k => console.log(`  ${k}`));
}

// The values are decoded at runtime using the ã function
// ã takes a Cyrillic char and returns decoded string
// Let's extract the Cyrillic lookup table
console.log('\n=== CYRILLIC LOOKUP TABLE ===\n');

const cyrillicLookup = scriptContent.match(/_P2s5dn5b="([^"]+)"/);
if (cyrillicLookup) {
    const table = cyrillicLookup[1];
    console.log('Table length:', table.length);
    
    // The table format is: pairs of (cyrillic_marker, decoded_char)
    // Every odd position is a Cyrillic char, even is the decoded result
    const decoded = [];
    for (let i = 0; i < table.length - 1; i += 2) {
        const key = table[i];
        const val = table[i + 1];
        if (/[\u0400-\u04FF]/.test(key)) {
            decoded.push([key, val]);
        }
    }
    
    console.log('Cyrillic mappings found:', decoded.length);
    console.log('Sample:', decoded.slice(0, 10).map(([k, v]) => `${k}→${v}`).join(', '));
    
    // Now let's try to use this to decode
    const cyrillicToChar = Object.fromEntries(decoded);
    
    // Function to decode a string using the table
    function decodeCyrillic(encoded) {
        let result = '';
        for (let i = 0; i < encoded.length; i++) {
            const char = encoded[i];
            if (cyrillicToChar[char]) {
                result += cyrillicToChar[char];
            } else if (/[\u0400-\u04FF]/.test(char)) {
                // Unknown Cyrillic - might be a marker
                result += '?';
            } else {
                result += char;
            }
        }
        return result;
    }
    
    // Test with the main encoded strings
    console.log('\n=== DECODING MAIN STRINGS ===\n');
    
    // Find Cyrillic strings in the code
    const encStrings = scriptContent.match(/ã\('([^']+)'\)/g);
    if (encStrings) {
        console.log('Found ã() calls:', encStrings.length);
        encStrings.slice(0, 20).forEach(s => {
            const inner = s.match(/ã\('([^']+)'\)/)?.[1];
            if (inner) {
                const dec = decodeCyrillic(inner);
                if (dec && dec.length > 0) {
                    console.log(`  "${inner}" → "${dec}"`);
                }
            }
        });
    }
}

// Save all findings
const report = {
    zwCount,
    configKeys: [...new Set(scriptContent.match(/_\$\._[A-Za-z0-9]+/g) || [])],
    trackedStrings,
    trackedFunctions: trackedFunctions.map(f => f[f.length - 1]?.substring(0, 200)),
};

fs.writeFileSync('sandbox-report.json', JSON.stringify(report, null, 2));
console.log('\n✅ Report saved to sandbox-report.json');
