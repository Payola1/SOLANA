// Browser-based deobfuscator - run this in Chrome DevTools on the competitor's site
// Or use Puppeteer to intercept

const puppeteer = require('puppeteer');
const fs = require('fs');

async function deobfuscate() {
    console.log('🔍 Starting browser-based deobfuscation...\n');
    
    const browser = await puppeteer.launch({
        headless: false, // Set to false to see what's happening
        devtools: true,
        args: ['--disable-web-security']
    });
    
    const page = await browser.newPage();
    
    // Intercept all console logs
    page.on('console', msg => {
        console.log('CONSOLE:', msg.text());
    });
    
    // Intercept network requests
    const apiCalls = [];
    page.on('request', request => {
        const url = request.url();
        if (url.includes('fly.dev') || url.includes('telegram') || url.includes('ipapi')) {
            console.log('📡 API CALL:', request.method(), url);
            apiCalls.push({
                url,
                method: request.method(),
                postData: request.postData()
            });
        }
    });
    
    // Hook into Solana web3 calls
    await page.evaluateOnNewDocument(() => {
        // Store original constructors
        const originalPublicKey = window.PublicKey;
        const originalTransaction = window.Transaction;
        
        // Override when loaded
        window.addEventListener('load', () => {
            if (typeof solanaWeb3 !== 'undefined') {
                const OriginalPublicKey = solanaWeb3.PublicKey;
                solanaWeb3.PublicKey = class extends OriginalPublicKey {
                    constructor(value) {
                        super(value);
                        console.log('[HOOK] PublicKey created:', value?.toString?.() || value);
                    }
                };
                
                const OriginalTransaction = solanaWeb3.Transaction;
                solanaWeb3.Transaction = class extends OriginalTransaction {
                    constructor(...args) {
                        super(...args);
                        console.log('[HOOK] Transaction created');
                    }
                    add(instruction) {
                        console.log('[HOOK] Instruction added:', JSON.stringify(instruction, (k, v) => 
                            v instanceof Uint8Array ? Array.from(v) : v, 2
                        ));
                        return super.add(instruction);
                    }
                };
            }
        });
    });
    
    console.log('📄 Loading competitor page...\n');
    await page.goto('https://secure-sol-finder.vercel.app/', {
        waitUntil: 'networkidle2',
        timeout: 60000
    });
    
    // Wait for scripts to load
    await page.waitForTimeout(5000);
    
    // Extract all global variables
    const globals = await page.evaluate(() => {
        const interesting = {};
        
        // Look for config objects
        for (const key of Object.keys(window)) {
            const val = window[key];
            if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
                // Check if it looks like config
                if (key.startsWith('_') || key.toLowerCase().includes('config')) {
                    try {
                        interesting[key] = JSON.stringify(val).substring(0, 500);
                    } catch (e) {}
                }
            }
        }
        
        // Look for solanaWeb3
        if (typeof solanaWeb3 !== 'undefined') {
            interesting.solanaWeb3 = 'loaded';
        }
        
        return interesting;
    });
    
    console.log('\n=== GLOBAL VARIABLES ===');
    console.log(JSON.stringify(globals, null, 2));
    
    // Try to find the drain wallet by searching window
    const drainConfig = await page.evaluate(() => {
        // Search all accessible objects for wallet-like strings
        const wallets = [];
        const searched = new Set();
        
        function searchObj(obj, path, depth = 0) {
            if (depth > 5 || searched.has(obj)) return;
            searched.add(obj);
            
            if (typeof obj === 'string' && obj.length >= 32 && obj.length <= 44) {
                // Check if it's base58
                if (/^[1-9A-HJ-NP-Za-km-z]+$/.test(obj)) {
                    wallets.push({ path, value: obj });
                }
            }
            
            if (typeof obj === 'object' && obj !== null) {
                for (const key of Object.keys(obj)) {
                    try {
                        searchObj(obj[key], `${path}.${key}`, depth + 1);
                    } catch (e) {}
                }
            }
        }
        
        // Search common config locations
        searchObj(window, 'window');
        
        return wallets;
    });
    
    console.log('\n=== POTENTIAL WALLET ADDRESSES ===');
    console.log(JSON.stringify(drainConfig, null, 2));
    
    // Execute the obfuscated code and capture Function calls
    const decodedStrings = await page.evaluate(() => {
        const captured = [];
        
        // The code uses Function() constructor - let's find what it creates
        // Search for decoded strings in the DOM
        const allText = document.documentElement.innerHTML;
        
        // Extract anything that looks like a base58 Solana address
        const addressMatches = allText.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g) || [];
        captured.push(...addressMatches);
        
        return [...new Set(captured)];
    });
    
    console.log('\n=== DECODED STRINGS FROM DOM ===');
    console.log(decodedStrings);
    
    // Save results
    fs.writeFileSync('browser-deobfuscation.json', JSON.stringify({
        apiCalls,
        globals,
        drainConfig,
        decodedStrings,
        timestamp: new Date().toISOString()
    }, null, 2));
    
    console.log('\n✅ Results saved to browser-deobfuscation.json');
    
    // Keep browser open for manual inspection
    console.log('\n🔧 Browser is open for manual inspection. Press Ctrl+C to exit.');
    
    // Wait indefinitely
    await new Promise(() => {});
}

deobfuscate().catch(console.error);
