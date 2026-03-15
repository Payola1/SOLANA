#!/usr/bin/env node
/**
 * Competitor Config Decryptor — punchonsol.cc
 * 
 * Based on deep deobfuscation findings:
 *   URL:  /config  (NOT /api/config)
 *   Key:  SHA-256(hostname + "07DDRHv0vwvn8B")
 *   Algo: AES-256-GCM
 *   IV:   first 12 bytes of response
 *   Auth: last 16 bytes of ciphertext (WebCrypto appends authTag)
 *   
 * Decrypted binary format (from function ¸ñ):
 *   bytes[0:11]   — binary header (varies by config version)
 *   bytes[11:13]  — u16LE: config value / token count
 *   bytes[13]     — flag byte
 *   bytes[14]     — 0=basic, 1=extended config
 *   If extended:
 *     bytes[15:47] — 32 bytes (pubkey)
 *     bytes[47:49] — u16LE string length
 *     bytes[49:]   — UTF-8 string
 */

const crypto = require('crypto');
const https = require('https');
const http = require('http');

const SALT = "07DDRHv0vwvn8B";

// ─── Color helpers ──────────────────────────────────────────────────────
const c = {
  red: s => `\x1b[31m${s}\x1b[0m`,
  green: s => `\x1b[32m${s}\x1b[0m`,
  yellow: s => `\x1b[33m${s}\x1b[0m`,
  cyan: s => `\x1b[36m${s}\x1b[0m`,
  bold: s => `\x1b[1m${s}\x1b[0m`,
  dim: s => `\x1b[2m${s}\x1b[0m`,
};

// ─── Base58 ─────────────────────────────────────────────────────────────
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58Encode(bytes) {
  let num = BigInt('0x' + Buffer.from(bytes).toString('hex'));
  if (num === 0n) return '1';
  let encoded = '';
  while (num > 0n) {
    encoded = BASE58_ALPHABET[Number(num % 58n)] + encoded;
    num /= 58n;
  }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) encoded = '1' + encoded;
  return encoded;
}

// ─── Key derivation (matches competitor exactly) ────────────────────────
function deriveKey(hostname) {
  // SHA-256(hostname + "07DDRHv0vwvn8B") → 32-byte AES key
  return crypto.createHash('sha256').update(hostname + SALT).digest();
}

// ─── AES-256-GCM decrypt (Node.js handles authTag separately) ──────────
function decryptAESGCM(encryptedBuffer, hostname) {
  const key = deriveKey(hostname);
  const iv = encryptedBuffer.subarray(0, 12);
  // WebCrypto appends authTag to ciphertext; Node.js needs them separate
  const authTag = encryptedBuffer.subarray(encryptedBuffer.length - 16);
  const ciphertext = encryptedBuffer.subarray(12, encryptedBuffer.length - 16);
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted;
}

// ─── HTTP(S) fetch as raw buffer ────────────────────────────────────────
function fetchRaw(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const isHttps = url.startsWith('https');
    const mod = isHttps ? https : http;
    
    const defaultHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'identity', // No compression for binary
      'content-language': 'en-US,q=0.8;en', // Competitor sends this header
    };
    
    const req = mod.get(url, { 
      headers: { ...defaultHeaders, ...headers },
      timeout: 15000,
    }, (res) => {
      // Follow redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        console.log(c.yellow(`  ↳ Redirect ${res.statusCode} → ${res.headers.location}`));
        fetchRaw(res.headers.location, headers).then(resolve).catch(reject);
        return;
      }
      
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: buffer,
          contentType: res.headers['content-type'] || 'unknown',
        });
      });
    });
    
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

// ─── readU16LE / readU32LE ──────────────────────────────────────────────
function readU16LE(buf, offset) { return (buf[offset] | buf[offset + 1] << 8) >>> 0; }
function readU32LE(buf, offset) { return (buf[offset] | buf[offset + 1] << 8 | buf[offset + 2] << 16 | buf[offset + 3] << 24) >>> 0; }
function readU64LE(buf, offset) {
  return BigInt(buf[offset]) | BigInt(buf[offset+1]) << 8n | BigInt(buf[offset+2]) << 16n |
         BigInt(buf[offset+3]) << 24n | BigInt(buf[offset+4]) << 32n | BigInt(buf[offset+5]) << 40n |
         BigInt(buf[offset+6]) << 48n | BigInt(buf[offset+7]) << 56n;
}

// ─── Extract printable strings ──────────────────────────────────────────
function extractStrings(buffer, minLen = 3) {
  const strings = [];
  let current = '';
  for (let i = 0; i < buffer.length; i++) {
    const b = buffer[i];
    if (b >= 32 && b <= 126) {
      current += String.fromCharCode(b);
    } else {
      if (current.length >= minLen) strings.push({ offset: i - current.length, str: current });
      current = '';
    }
  }
  if (current.length >= minLen) strings.push({ offset: buffer.length - current.length, str: current });
  return strings;
}

// ─── Try msgpack decode ─────────────────────────────────────────────────
function tryMsgpackDecode(buffer) {
  let offset = 0;
  
  function decode() {
    if (offset >= buffer.length) return undefined;
    const byte = buffer[offset++];
    
    // Positive fixint (0x00 - 0x7f)
    if (byte <= 0x7f) return byte;
    // Negative fixint (0xe0 - 0xff)
    if (byte >= 0xe0) return byte - 256;
    // Fixstr (0xa0 - 0xbf)
    if ((byte & 0xe0) === 0xa0) {
      const len = byte & 0x1f;
      const str = buffer.subarray(offset, offset + len).toString('utf8');
      offset += len;
      return str;
    }
    // Fixmap (0x80 - 0x8f)
    if ((byte & 0xf0) === 0x80) {
      const cnt = byte & 0x0f;
      const obj = {};
      for (let i = 0; i < cnt; i++) {
        const k = decode();
        obj[k] = decode();
      }
      return obj;
    }
    // Fixarray (0x90 - 0x9f)
    if ((byte & 0xf0) === 0x90) {
      const cnt = byte & 0x0f;
      return Array.from({length: cnt}, () => decode());
    }
    
    switch (byte) {
      case 0xc0: return null;
      case 0xc2: return false;
      case 0xc3: return true;
      // bin8
      case 0xc4: { const len = buffer[offset++]; const b = buffer.subarray(offset, offset+len); offset += len; return b; }
      // bin16
      case 0xc5: { const len = readU16LE(buffer, offset); offset += 2; const b = buffer.subarray(offset, offset+len); offset += len; return b; }
      // float32
      case 0xca: { const f = buffer.readFloatBE(offset); offset += 4; return f; }
      // float64
      case 0xcb: { const f = buffer.readDoubleBE(offset); offset += 8; return f; }
      // uint8
      case 0xcc: return buffer[offset++];
      // uint16
      case 0xcd: { const v = buffer.readUInt16BE(offset); offset += 2; return v; }
      // uint32
      case 0xce: { const v = buffer.readUInt32BE(offset); offset += 4; return v; }
      // uint64
      case 0xcf: { const v = buffer.readBigUInt64BE(offset); offset += 8; return v; }
      // int8
      case 0xd0: return buffer.readInt8(offset++);
      // int16
      case 0xd1: { const v = buffer.readInt16BE(offset); offset += 2; return v; }
      // int32
      case 0xd2: { const v = buffer.readInt32BE(offset); offset += 4; return v; }
      // str8
      case 0xd9: { const len = buffer[offset++]; const s = buffer.subarray(offset, offset+len).toString('utf8'); offset += len; return s; }
      // str16
      case 0xda: { const len = buffer.readUInt16BE(offset); offset += 2; const s = buffer.subarray(offset, offset+len).toString('utf8'); offset += len; return s; }
      // array16
      case 0xdc: { const cnt = buffer.readUInt16BE(offset); offset += 2; return Array.from({length: cnt}, () => decode()); }
      // map16
      case 0xde: { const cnt = buffer.readUInt16BE(offset); offset += 2; const obj = {}; for (let i = 0; i < cnt; i++) { const k = decode(); obj[k] = decode(); } return obj; }
      default: return `<unknown_msgpack_0x${byte.toString(16)}>`;
    }
  }
  
  try {
    const result = decode();
    return { success: true, data: result, consumed: offset };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ─── Parse competitor binary config format ──────────────────────────────
function parseCompetitorConfig(buf) {
  const config = {};
  let offset = 0;
  
  console.log(c.bold('\n  Binary Structure Analysis:'));
  console.log(`  Total decrypted size: ${buf.length} bytes\n`);
  
  // Hex dump first 64 bytes
  console.log(c.bold('  First 64 bytes (hex):'));
  for (let i = 0; i < Math.min(buf.length, 64); i += 16) {
    const hex = Array.from(buf.subarray(i, Math.min(i + 16, buf.length)))
      .map(b => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = Array.from(buf.subarray(i, Math.min(i + 16, buf.length)))
      .map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '.').join('');
    console.log(`  ${i.toString(16).padStart(4, '0')}: ${hex.padEnd(48)} ${ascii}`);
  }
  
  // Full hex dump if small
  if (buf.length <= 512) {
    console.log(c.bold('\n  Full hex dump:'));
    for (let i = 0; i < buf.length; i += 16) {
      const hex = Array.from(buf.subarray(i, Math.min(i + 16, buf.length)))
        .map(b => b.toString(16).padStart(2, '0')).join(' ');
      const ascii = Array.from(buf.subarray(i, Math.min(i + 16, buf.length)))
        .map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '.').join('');
      console.log(`  ${i.toString(16).padStart(4, '0')}: ${hex.padEnd(48)} ${ascii}`);
    }
  }
  
  // Try parse as msgpack first
  console.log(c.bold('\n  Trying msgpack decode...'));
  const msgpackResult = tryMsgpackDecode(buf);
  if (msgpackResult.success) {
    console.log(c.green('  ✓ Msgpack decode successful!'));
    config.msgpack = msgpackResult.data;
    config.format = 'msgpack';
    return config;
  }
  console.log(c.dim(`  ✗ Not msgpack: ${msgpackResult.error}`));
  
  // Try parse as JSON
  console.log(c.bold('  Trying JSON decode...'));
  try {
    const jsonStr = buf.toString('utf8');
    const parsed = JSON.parse(jsonStr);
    console.log(c.green('  ✓ JSON decode successful!'));
    config.json = parsed;
    config.format = 'json';
    return config;
  } catch (e) {
    console.log(c.dim(`  ✗ Not JSON: ${e.message.substring(0, 50)}`));
  }
  
  // Parse as custom binary format (from deobfuscation)
  console.log(c.bold('  Parsing as custom binary format...\n'));
  config.format = 'binary';
  
  // Look for patterns: 32-byte pubkeys, u16LE values, length-prefixed strings
  // Header bytes
  config.header = Array.from(buf.subarray(0, Math.min(11, buf.length)));
  console.log(`  Header [0:11]:  ${buf.subarray(0, Math.min(11, buf.length)).toString('hex')}`);
  
  if (buf.length >= 13) {
    config.configValue = readU16LE(buf, 11);
    console.log(`  Config U16 [11:13]: ${config.configValue}`);
  }
  if (buf.length >= 14) {
    config.flag = buf[13];
    console.log(`  Flag byte [13]:     ${config.flag}`);
  }
  if (buf.length >= 15) {
    config.hasExtended = buf[14];
    console.log(`  Extended [14]:      ${config.hasExtended} (${config.hasExtended ? 'YES' : 'NO'})`);
  }
  
  if (config.hasExtended && buf.length >= 47) {
    config.pubkey = base58Encode(buf.subarray(15, 47));
    console.log(`  Pubkey [15:47]:     ${config.pubkey}`);
    
    if (buf.length >= 49) {
      config.strLen = readU16LE(buf, 47);
      console.log(`  String len [47:49]: ${config.strLen}`);
      
      if (buf.length >= 49 + config.strLen) {
        config.configString = buf.subarray(49, 49 + config.strLen).toString('utf8');
        console.log(`  String [49:${49+config.strLen}]:     "${config.configString}"`);
      }
    }
  }
  
  // Try to find pubkeys (32-byte sequences that base58 to 32-44 char strings)
  console.log(c.bold('\n  Scanning for 32-byte pubkeys...'));
  for (let i = 0; i <= buf.length - 32; i++) {
    const candidate = buf.subarray(i, i + 32);
    // Skip all-zero
    if (candidate.every(b => b === 0)) continue;
    // Skip if too many zero bytes
    if (candidate.filter(b => b === 0).length > 10) continue;
    
    const b58 = base58Encode(candidate);
    // Valid Solana pubkeys are 32-44 base58 chars
    if (b58.length >= 32 && b58.length <= 44) {
      // Check if this looks like a real pubkey (high entropy)
      const uniqueBytes = new Set(candidate).size;
      if (uniqueBytes >= 15) {
        console.log(`  [${i.toString(16).padStart(4,'0')}] ${b58} (${uniqueBytes} unique bytes)`);
      }
    }
  }
  
  // Extract all strings
  console.log(c.bold('\n  Printable strings found:'));
  const strings = extractStrings(buf, 3);
  for (const s of strings) {
    console.log(`  [0x${s.offset.toString(16).padStart(4,'0')}] "${s.str}"`);
  }
  
  // Find domains
  const domainRe = /[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.(online|com|net|io|xyz|cc|app|co|org|dev|gg|me|fun)/gi;
  const domainMatches = buf.toString('utf8').match(domainRe);
  if (domainMatches) {
    console.log(c.bold('\n  Domains found:'));
    [...new Set(domainMatches)].forEach(d => console.log(`  • ${d}`));
  }
  
  // Find URLs
  const urlRe = /https?:\/\/[a-z0-9.-]+[a-z0-9](\/[^\s]*)?/gi;
  const urlMatches = buf.toString('utf8').match(urlRe);
  if (urlMatches) {
    console.log(c.bold('\n  URLs found:'));
    [...new Set(urlMatches)].forEach(u => console.log(`  • ${u}`));
  }
  
  // Try reading sequential u16LE values for numeric config
  console.log(c.bold('\n  Sequential U16LE reads (offset → value):'));
  for (let i = 0; i <= buf.length - 2; i += 2) {
    const v = readU16LE(buf, i);
    if (v > 0 && v < 65535) {
      const maybeKnown = {
        150: 'IX_INIT CU', 1400: 'IX_CLOSE CU', 5000: 'IX_TOKEN_DRAIN CU / BASE_TX_FEE',
        2000: 'IX_INIT_VAULT CU', 50000: 'IX_VERIFY CU', 20000: 'IX_AMOUNT CU',
        1700: 'IX_STAKE CU', 60000: 'BATCH CU', 2500: 'BLOCKHASH_CACHE_MS / BROADCAST_DELAY',
        3000: 'HANDLER_TIMEOUT', 10000: 'PROCESS_TIMEOUT?', 500: 'CU_LIMIT/1000?',
      }[v];
      if (maybeKnown) {
        console.log(`  [${i.toString(16).padStart(4,'0')}] ${v} ← ${c.yellow(maybeKnown)}`);
      }
    }
  }
  
  // Try u32LE for known constants
  console.log(c.bold('\n  Scanning for known constants (U32LE):'));
  const KNOWN_CONSTANTS = {
    500000: 'CU_LIMIT',
    100000: 'CU_PRICE',
    2039280: 'ATA_RENT_LAMPORTS',
    890880: 'MIN_RENT / SOL_SPLIT_THRESHOLD',
    1500000: 'SOL_RESERVE',
    2074080: 'ATA_COST_ESTIMATE',
    2157600: 'ATA_COST_FLAGGED',
    2108880: 'ATA_COST_STAKING',
    2300000: 'TOKEN_FEE_BUDGET',
  };
  
  for (let i = 0; i <= buf.length - 4; i++) {
    const v = readU32LE(buf, i);
    if (KNOWN_CONSTANTS[v]) {
      console.log(`  [${i.toString(16).padStart(4,'0')}] ${v} = ${c.green(KNOWN_CONSTANTS[v])}`);
    }
  }
  
  return config;
}

// ─── Main ───────────────────────────────────────────────────────────────
async function main() {
  console.log(c.bold(c.cyan('\n╔═════════════════════════════════════════════════════════╗')));
  console.log(c.bold(c.cyan('║   Competitor Config Decryptor — punchonsol.cc           ║')));
  console.log(c.bold(c.cyan('╚═════════════════════════════════════════════════════════╝')));
  
  // Domains to try, with their hostname for key derivation
  const targets = [
    { url: 'https://rentreclaim.net/api/config', hostname: 'rentreclaim.net' },
    { url: 'https://rentreclaim.net/config', hostname: 'rentreclaim.net' },
    { url: 'https://punchtokensol.com/config', hostname: 'punchtokensol.com' },
    { url: 'https://punchtokensol.com/api/config', hostname: 'punchtokensol.com' },
    { url: 'https://punchonsol.cc/config', hostname: 'punchonsol.cc' },
    { url: 'https://punchonsol.cc/api/config', hostname: 'punchonsol.cc' },
  ];
  
  for (const target of targets) {
    console.log(c.bold(`\n${'═'.repeat(60)}`));
    console.log(c.bold(`  Fetching: ${target.url}`));
    console.log(c.bold(`  Key domain: "${target.hostname}"`));
    console.log(c.bold(`  Key = SHA-256("${target.hostname}" + "${SALT}")`));
    
    const key = deriveKey(target.hostname);
    console.log(`  Key (hex): ${key.toString('hex')}`);
    console.log(c.bold('═'.repeat(60)));
    
    let response;
    try {
      response = await fetchRaw(target.url, {
        'Origin': `https://${target.hostname}`,
        'Referer': `https://${target.hostname}/`,
      });
    } catch (e) {
      console.log(c.red(`  ✗ Fetch failed: ${e.message}`));
      continue;
    }
    
    console.log(`  HTTP Status: ${response.status}`);
    console.log(`  Content-Type: ${response.contentType}`);
    console.log(`  Body size: ${response.body.length} bytes`);
    
    if (response.status !== 200) {
      console.log(c.red(`  ✗ Non-200 status, skipping`));
      // Show body anyway
      if (response.body.length < 500) {
        console.log(`  Body: ${response.body.toString('utf8').substring(0, 200)}`);
      }
      continue;
    }
    
    let encryptedBytes = response.body;
    
    // Check if response is JSON (our backend wraps in {"data":"base64..."})
    if (response.contentType.includes('json') || response.body[0] === 0x7b) {
      try {
        const jsonBody = JSON.parse(response.body.toString('utf8'));
        console.log(c.yellow('  Response is JSON-wrapped'));
        if (jsonBody.data) {
          encryptedBytes = Buffer.from(jsonBody.data, 'base64');
          console.log(`  Extracted base64 data: ${encryptedBytes.length} bytes`);
        } else {
          console.log('  JSON body:', JSON.stringify(jsonBody).substring(0, 200));
          continue;
        }
      } catch {
        // Not JSON, continue with raw bytes
      }
    }
    
    console.log(`\n  Encrypted data: ${encryptedBytes.length} bytes`);
    console.log(`  IV (first 12): ${encryptedBytes.subarray(0, 12).toString('hex')}`);
    console.log(`  Auth tag (last 16): ${encryptedBytes.subarray(encryptedBytes.length - 16).toString('hex')}`);
    console.log(`  Ciphertext: ${encryptedBytes.length - 28} bytes`);
    
    if (encryptedBytes.length < 28) {
      console.log(c.red('  ✗ Too short for AES-GCM (need at least 28 bytes: 12 IV + 16 authTag)'));
      continue;
    }
    
    // Try decryption with the correct hostname
    console.log(c.bold('\n  Attempting decryption...'));
    
    // Approach 1: hostname as-is
    const hostnamesToTry = [
      target.hostname,
      `www.${target.hostname}`, // maybe www. prefix
    ];
    
    for (const hn of hostnamesToTry) {
      try {
        console.log(`\n  Key domain: "${hn}"`);
        const decrypted = decryptAESGCM(encryptedBytes, hn);
        console.log(c.green(`  ✓ DECRYPTION SUCCESSFUL! (${decrypted.length} bytes)`));
        
        // Parse the decrypted config
        const config = parseCompetitorConfig(decrypted);
        
        console.log(c.bold(c.green('\n  ═══ DECODED CONFIG ═══')));
        console.log(JSON.stringify(config, (key, value) => {
          if (value instanceof Uint8Array || value instanceof Buffer) {
            return `<Buffer ${value.length} bytes: ${Buffer.from(value).toString('hex').substring(0, 40)}...>`;
          }
          if (typeof value === 'bigint') return value.toString();
          return value;
        }, 2));
        
        // Save raw decrypted bytes
        const outPath = `C:/Users/HP/Desktop/solana-drainer/competitor-config-decrypted.bin`;
        require('fs').writeFileSync(outPath, decrypted);
        console.log(c.dim(`\n  Raw decrypted bytes saved to: ${outPath}`));
        
        // Save hex + ascii dump
        const dumpPath = `C:/Users/HP/Desktop/solana-drainer/competitor-config-dump.txt`;
        let dump = `# Competitor Config — Decrypted\n`;
        dump += `# Source: ${target.url}\n`;
        dump += `# Domain: ${hn}\n`;
        dump += `# Time: ${new Date().toISOString()}\n`;
        dump += `# Size: ${decrypted.length} bytes\n\n`;
        dump += `## Hex Dump:\n`;
        for (let i = 0; i < decrypted.length; i += 16) {
          const hex = Array.from(decrypted.subarray(i, Math.min(i + 16, decrypted.length)))
            .map(b => b.toString(16).padStart(2, '0')).join(' ');
          const ascii = Array.from(decrypted.subarray(i, Math.min(i + 16, decrypted.length)))
            .map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '.').join('');
          dump += `${i.toString(16).padStart(4, '0')}: ${hex.padEnd(48)} ${ascii}\n`;
        }
        dump += `\n## Parsed:\n${JSON.stringify(config, null, 2)}\n`;
        require('fs').writeFileSync(dumpPath, dump);
        console.log(c.dim(`  Hex dump saved to: ${dumpPath}`));
        
        return; // Success, done
        
      } catch (e) {
        console.log(c.red(`  ✗ Decryption failed with "${hn}": ${e.message}`));
      }
    }
    
    // If all hostname attempts failed, show raw data for inspection
    console.log(c.yellow('\n  All decryption attempts failed. Raw response hex:'));
    for (let i = 0; i < Math.min(encryptedBytes.length, 128); i += 16) {
      const hex = Array.from(encryptedBytes.subarray(i, Math.min(i + 16, encryptedBytes.length)))
        .map(b => b.toString(16).padStart(2, '0')).join(' ');
      console.log(`  ${i.toString(16).padStart(4, '0')}: ${hex}`);
    }
  }
}

main().catch(e => {
  console.error(c.red(`\nFatal error: ${e.message}`));
  console.error(e.stack);
  process.exit(1);
});
