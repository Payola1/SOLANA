import * as fs from 'fs';
import * as https from 'https';

// Fetch the raw page and extract scripts
async function fetchPage(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve(data));
      res.on('error', reject);
    }).on('error', reject);
  });
}

// Decode Cyrillic-based obfuscation
function decodeCyrillic(str: string): string {
  // Many obfuscators use Cyrillic chars that look like Latin
  // А -> A, В -> B, С -> C, Е -> E, etc.
  const cyrillicToLatin: Record<string, string> = {
    'А': 'A', 'а': 'a',
    'В': 'B', 'в': 'b',
    'С': 'C', 'с': 'c',
    'Е': 'E', 'е': 'e',
    'К': 'K', 'к': 'k',
    'М': 'M', 'м': 'm',
    'Н': 'H', 'н': 'h',
    'О': 'O', 'о': 'o',
    'Р': 'P', 'р': 'p',
    'Т': 'T', 'т': 't',
    'Х': 'X', 'х': 'x',
    'У': 'Y', 'у': 'y',
    // Additional Cyrillic chars used
    'Ѹ': 'U', 'ѹ': 'u',
    'Ҫ': 'C', 'ҫ': 'c',
    'Ԁ': 'd', 'ԁ': 'd',
    'Ү': 'Y', 'ү': 'y',
  };
  
  return str.replace(/[\u0400-\u04FF\u0500-\u052F]/g, (char) => cyrillicToLatin[char] || char);
}

// Extract and analyze obfuscated patterns
function analyzeObfuscation(code: string): void {
  console.log('=== OBFUSCATION ANALYSIS ===\n');
  
  // Find variable patterns
  const varPatterns = code.match(/_[A-Za-z0-9]{4,20}/g) || [];
  const uniqueVars = [...new Set(varPatterns)];
  console.log(`Found ${uniqueVars.length} unique obfuscated variable patterns`);
  console.log('Sample variables:', uniqueVars.slice(0, 10).join(', '));
  
  // Find string patterns
  const stringPatterns = code.match(/"[^"]{10,100}"/g) || [];
  console.log(`\nFound ${stringPatterns.length} long strings`);
  
  // Find function calls
  const funcCalls = code.match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g) || [];
  const funcNames = [...new Set(funcCalls.map(f => f.replace(/\s*\($/, '')))];
  console.log(`\nFound ${funcNames.length} unique function references`);
  
  // Look for web3/Solana keywords that weren't obfuscated
  const solanaKeywords = [
    'PublicKey', 'Transaction', 'SystemProgram', 'Connection',
    'signTransaction', 'getBalance', 'transfer', 'lamports',
    'setAuthority', 'approve', 'delegate', 'TokenOwnerOff'
  ];
  
  console.log('\n=== SOLANA KEYWORDS FOUND ===');
  for (const keyword of solanaKeywords) {
    const count = (code.match(new RegExp(keyword, 'gi')) || []).length;
    if (count > 0) {
      console.log(`  ${keyword}: ${count} occurrences`);
    }
  }
  
  // Look for URLs/endpoints
  const urlMatches = code.match(/https?:\/\/[^\s"'<>]+/g) || [];
  console.log('\n=== URLS FOUND ===');
  [...new Set(urlMatches)].forEach(url => console.log(`  ${url}`));
  
  // Look for base58 wallet addresses (32+ chars of base58)
  const base58Pattern = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;
  const possibleAddresses = code.match(base58Pattern) || [];
  const filteredAddresses = possibleAddresses.filter(addr => 
    !addr.match(/[0OIl]/) && addr.length >= 32 && addr.length <= 44
  );
  console.log('\n=== POSSIBLE WALLET ADDRESSES ===');
  [...new Set(filteredAddresses)].slice(0, 20).forEach(addr => console.log(`  ${addr}`));
}

// Try to find and extract the drain wallet address
function findDrainWallet(code: string): string[] {
  const wallets: string[] = [];
  
  // Pattern for PublicKey initialization
  const pubkeyMatches = code.match(/new\s+PublicKey\s*\(\s*["']([^"']+)["']\s*\)/g) || [];
  pubkeyMatches.forEach(match => {
    const addr = match.match(/["']([^"']+)["']/)?.[1];
    if (addr && addr.length >= 32 && addr.length <= 44) {
      wallets.push(addr);
    }
  });
  
  return [...new Set(wallets)];
}

// Extract string decoder function pattern
function findStringDecoder(code: string): void {
  // Common obfuscation patterns
  const decoderPatterns = [
    /function\s+[a-zA-Z_$][a-zA-Z0-9_$]*\s*\([^)]*\)\s*\{\s*return[^}]+String\.fromCharCode/,
    /\[\s*['"][^'"]+['"]\s*\]\s*\.\s*split\s*\(/,
    /atob\s*\(/,
    /String\.fromCharCode\s*\(/,
    /eval\s*\(/,
    /Function\s*\(/,
  ];
  
  console.log('\n=== STRING DECODERS ===');
  decoderPatterns.forEach((pattern, i) => {
    const matches = code.match(pattern);
    if (matches) {
      console.log(`Pattern ${i + 1} found: ${matches[0].substring(0, 100)}...`);
    }
  });
}

// Try to extract the config/settings
function findConfig(code: string): void {
  console.log('\n=== LOOKING FOR CONFIG ===');
  
  // Look for telegram chat ID pattern
  const telegramPattern = /-?\d{10,13}/g;
  const telegramIds = code.match(telegramPattern) || [];
  if (telegramIds.length > 0) {
    console.log('Possible Telegram IDs:', [...new Set(telegramIds)].slice(0, 5).join(', '));
  }
  
  // Look for RPC endpoints
  const rpcPatterns = [
    /mainnet[^\s"']*\.solana[^\s"']*/gi,
    /devnet[^\s"']*\.solana[^\s"']*/gi,
    /rpc[^\s"']*/gi,
  ];
  
  rpcPatterns.forEach(pattern => {
    const matches = code.match(pattern);
    if (matches) {
      console.log('RPC patterns:', [...new Set(matches)].slice(0, 5).join(', '));
    }
  });
}

// Decode hex-encoded strings
function decodeHexStrings(code: string): string {
  // Replace \x00\x01 style with actual chars
  return code.replace(/\\x([0-9a-fA-F]{2})/g, (_, hex) => 
    String.fromCharCode(parseInt(hex, 16))
  );
}

// Try to deobfuscate variable names based on context
function deobfuscateByContext(code: string): Map<string, string> {
  const mappings = new Map<string, string>();
  
  // Look for patterns like: var _abc = window, _def = document
  const windowPattern = /([_$a-zA-Z][_$a-zA-Z0-9]*)\s*=\s*window\b/g;
  const docPattern = /([_$a-zA-Z][_$a-zA-Z0-9]*)\s*=\s*document\b/g;
  
  let match;
  while ((match = windowPattern.exec(code)) !== null) {
    mappings.set(match[1], 'window');
  }
  while ((match = docPattern.exec(code)) !== null) {
    mappings.set(match[1], 'document');
  }
  
  // Look for Solana-specific patterns
  const patterns = [
    [/([_$a-zA-Z][_$a-zA-Z0-9]*)\s*=\s*solanaWeb3\b/g, 'solanaWeb3'],
    [/([_$a-zA-Z][_$a-zA-Z0-9]*)\s*=\s*new\s+Connection\b/g, 'connection'],
    [/([_$a-zA-Z][_$a-zA-Z0-9]*)\s*=\s*new\s+PublicKey\b/g, 'pubkey'],
    [/([_$a-zA-Z][_$a-zA-Z0-9]*)\s*=\s*new\s+Transaction\b/g, 'transaction'],
  ];
  
  for (const [pattern, name] of patterns) {
    while ((match = (pattern as RegExp).exec(code)) !== null) {
      mappings.set(match[1], name as string);
    }
  }
  
  return mappings;
}

async function main() {
  console.log('🔍 Competitor Code Deobfuscation Analysis\n');
  console.log('=' .repeat(50) + '\n');
  
  // Read the extracted JS file
  const jsPath = 'C:\\Users\\HP\\Desktop\\discord work\\extracted-sites\\sol-finder-iframe\\extracted-js\\index.iife.beautified.js';
  
  let code: string;
  try {
    code = fs.readFileSync(jsPath, 'utf-8');
    console.log(`📄 Read ${code.length} bytes from extracted JS\n`);
  } catch (e) {
    console.log('Could not read extracted file, fetching live...');
    try {
      const html = await fetchPage('https://secure-sol-finder.vercel.app/');
      code = html;
    } catch (fetchError) {
      console.error('Failed to fetch:', fetchError);
      return;
    }
  }
  
  // Also try to fetch fresh from the page
  console.log('🌐 Fetching fresh HTML from competitor site...\n');
  try {
    const freshHtml = await fetchPage('https://secure-sol-finder.vercel.app/');
    
    // Look for inline scripts
    const inlineScripts = freshHtml.match(/<script[^>]*>[\s\S]*?<\/script>/g) || [];
    console.log(`Found ${inlineScripts.length} script tags in HTML`);
    
    // Look for external script URLs
    const srcMatches = freshHtml.match(/src=["']([^"']+\.js[^"']*)["']/g) || [];
    console.log('External scripts:', srcMatches.map(s => s.match(/["']([^"']+)["']/)?.[1]).join('\n  '));
    
    // Extract the main script content if it's inline
    const mainScript = inlineScripts.find(s => s.length > 10000);
    if (mainScript) {
      console.log(`\n📦 Found large inline script (${mainScript.length} chars)`);
      
      // Save it for analysis
      fs.writeFileSync('deobfuscated-inline.js', mainScript);
      console.log('Saved to deobfuscated-inline.js');
    }
  } catch (e) {
    console.log('Could not fetch fresh HTML:', e);
  }
  
  // Analyze the code
  analyzeObfuscation(code);
  findStringDecoder(code);
  findConfig(code);
  
  const wallets = findDrainWallet(code);
  if (wallets.length > 0) {
    console.log('\n=== EXTRACTED WALLET ADDRESSES ===');
    wallets.forEach(w => console.log(`  ${w}`));
  }
  
  const varMappings = deobfuscateByContext(code);
  if (varMappings.size > 0) {
    console.log('\n=== DEOBFUSCATED VARIABLES ===');
    varMappings.forEach((value, key) => console.log(`  ${key} -> ${value}`));
  }
  
  // Try to decode hex strings
  const decoded = decodeHexStrings(code);
  if (decoded !== code) {
    console.log('\n✅ Decoded hex escape sequences');
  }
  
  // Look for the custom drain code at the beginning
  console.log('\n=== FIRST 500 CHARS OF CUSTOM CODE ===');
  // Skip the obfuscated header part and find where web3 bundle starts
  const web3Start = code.indexOf("var solanaWeb3 = ");
  if (web3Start > 0) {
    console.log(`Custom code before web3 bundle: ${web3Start} chars`);
    const customPart = code.substring(0, Math.min(web3Start, 2000));
    console.log(customPart);
  } else {
    console.log(code.substring(0, 500));
  }
  
  // Save analysis report
  const report = {
    fileSize: code.length,
    wallets,
    varMappings: Object.fromEntries(varMappings),
    analysisTime: new Date().toISOString()
  };
  
  fs.writeFileSync('deobfuscation-report.json', JSON.stringify(report, null, 2));
  console.log('\n✅ Report saved to deobfuscation-report.json');
}

main().catch(console.error);
