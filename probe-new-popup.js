/**
 * Deep probe of the NEW rotated popup domain: efficient-firewall.sbs
 * Also re-probe endpoints and compare with old domain
 */
const https = require('https');
const http = require('http');
const dns = require('dns').promises;
const tls = require('tls');
const crypto = require('crypto');
const fs = require('fs');

const NEW_DOMAIN = 'efficient-firewall.sbs';
const OLD_DOMAIN = 'etherdinner.com';
const FRONTEND = 'punchtokensol.com';

function fetch(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.request(url, { 
      method: opts.method || 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      timeout: 15000,
      ...opts 
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ 
        status: res.statusCode, 
        headers: res.headers, 
        body: Buffer.concat(chunks),
        text: () => Buffer.concat(chunks).toString()
      }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.end(opts.body || undefined);
  });
}

function getTlsCert(host) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect(443, host, { servername: host, rejectUnauthorized: false }, () => {
      const cert = sock.getPeerCertificate();
      sock.end();
      resolve(cert);
    });
    sock.on('error', reject);
    sock.setTimeout(10000, () => { sock.destroy(); reject(new Error('timeout')); });
  });
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  DEEP PROBE — NEW POPUP DOMAIN: efficient-firewall.sbs     ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  // 1. DNS
  console.log('━━━ 1. DNS RECORDS ━━━\n');
  try {
    const a = await dns.resolve4(NEW_DOMAIN).catch(() => []);
    const aaaa = await dns.resolve6(NEW_DOMAIN).catch(() => []);
    const cname = await dns.resolveCname(NEW_DOMAIN).catch(() => []);
    const txt = await dns.resolveTxt(NEW_DOMAIN).catch(() => []);
    const ns = await dns.resolveNs(NEW_DOMAIN).catch(() => []);
    const mx = await dns.resolveMx(NEW_DOMAIN).catch(() => []);
    console.log(`  A:     ${a.join(', ') || 'none'}`);
    console.log(`  AAAA:  ${aaaa.join(', ') || 'none'}`);
    console.log(`  CNAME: ${cname.join(', ') || 'none'}`);
    console.log(`  TXT:   ${txt.map(t => t.join('')).join('; ') || 'none'}`);
    console.log(`  NS:    ${ns.join(', ') || 'none'}`);
    console.log(`  MX:    ${mx.map(m => `${m.exchange} (pri ${m.priority})`).join(', ') || 'none'}`);
  } catch(e) { console.log('  DNS ERROR:', e.message); }

  // 2. TLS Certificate
  console.log('\n━━━ 2. TLS CERTIFICATE ━━━\n');
  try {
    const cert = await getTlsCert(NEW_DOMAIN);
    console.log(`  Subject:    ${JSON.stringify(cert.subject)}`);
    console.log(`  Issuer:     ${JSON.stringify(cert.issuer)}`);
    console.log(`  Valid From: ${cert.valid_from}`);
    console.log(`  Valid To:   ${cert.valid_to}`);
    console.log(`  Serial:     ${cert.serialNumber}`);
    console.log(`  SAN:        ${cert.subjectaltname || 'none'}`);
    console.log(`  Fingerprint: ${cert.fingerprint}`);
  } catch(e) { console.log('  TLS ERROR:', e.message); }
  
  // 3. HTTP Headers (root)
  console.log('\n━━━ 3. HTTP HEADERS ━━━\n');
  try {
    const res = await fetch(`https://${NEW_DOMAIN}/`);
    console.log(`  Status: ${res.status}`);
    const hdrs = res.headers;
    for (const [k, v] of Object.entries(hdrs)) {
      console.log(`    ${k}: ${v}`);
    }
  } catch(e) { console.log('  ERROR:', e.message); }

  // 4. Comprehensive endpoint probing
  console.log('\n━━━ 4. ENDPOINT PROBING ━━━\n');
  const endpoints = [
    '/',
    '/index.html',
    '/connect',
    '/connect/',
    '/connect/test/test',
    '/connect/solana/test',
    '/_nuxt/',
    '/_nuxt/entry.js',
    '/_nuxt/entry.css',
    '/_nuxt/builds/',
    '/_nuxt/builds/latest.json',
    '/_nuxt/builds/meta/',
    '/_nuxt/media/',
    '/_nuxt/media/refund.webm',
    '/_nuxt/media/malicious.webm',
    '/_nuxt/media/200tx.webm',
    '/_nuxt/media/warning.webm',
    '/_nuxt/media/approve.webm',
    '/_nuxt/media/confirm.webm',
    '/_nuxt/media/connect.webm',
    '/api/',
    '/api/config',
    '/api/is-banned',
    '/api/handler',
    '/api/process',
    '/api/locales',
    '/api/c/i',
    '/_payload.json',
    '/favicon.ico',
    '/robots.txt',
    '/sitemap.xml',
    '/.well-known/',
    '/.well-known/walletconnect.txt',
    '/__nuxt_error',
    '/health',
    '/status',
    '/wp-login.php',  // fingerprint
  ];
  
  for (const ep of endpoints) {
    try {
      const res = await fetch(`https://${NEW_DOMAIN}${ep}`);
      const ct = res.headers['content-type'] || '';
      const size = res.body.length;
      const mark = res.status === 200 ? '✓' : '✗';
      let extra = '';
      if (ct.includes('video')) extra = ` [VIDEO: ${size} bytes]`;
      else if (ct.includes('javascript')) extra = ` [JS: ${size} bytes]`;
      else if (ct.includes('css')) extra = ` [CSS: ${size} bytes]`;
      else if (ct.includes('json')) extra = ` [JSON: ${size} bytes]`;
      else if (ct.includes('html') && size > 200) extra = ` [HTML: ${size} bytes]`;
      else if (ct.includes('image')) extra = ` [${ct}: ${size} bytes]`;
      else if (ct.includes('text/plain')) extra = ` [TEXT: ${size} bytes]`;
      else extra = ` [${ct || 'no-ct'}: ${size}b]`;
      console.log(`  ${mark} ${res.status} ${ep}${extra}`);
      
      // Save interesting responses
      if (res.status === 200 && ep === '/') {
        fs.writeFileSync('new-popup-root.html', res.body);
        console.log(`      → Saved to new-popup-root.html`);
      }
      if (res.status === 200 && ep.includes('/connect')) {
        fs.writeFileSync('new-popup-connect.html', res.body);
        console.log(`      → Saved to new-popup-connect.html`);
      }
      if (res.status === 200 && ep === '/robots.txt') {
        console.log(`      Content: ${res.text().substring(0, 200)}`);
      }
      if (res.status === 200 && ep === '/_nuxt/entry.js') {
        fs.writeFileSync('new-popup-entry.js', res.body);
        console.log(`      → Saved to new-popup-entry.js (${size} bytes)`);
      }
      if (res.status === 200 && ep === '/_nuxt/builds/latest.json') {
        console.log(`      Content: ${res.text().substring(0, 500)}`);
      }
      if (res.status === 200 && (ep.endsWith('.webm'))) {
        console.log(`      → Video found! ${size} bytes`);
      }
    } catch(e) {
      console.log(`  ✗ ERR ${ep}: ${e.message}`);
    }
  }

  // 5. Root page deep analysis (if 200)
  console.log('\n━━━ 5. ROOT PAGE ANALYSIS ━━━\n');
  try {
    const res = await fetch(`https://${NEW_DOMAIN}/`);
    if (res.status === 200) {
      const html = res.text();
      console.log(`  Page size: ${html.length} bytes`);
      
      // Extract title
      const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/i);
      console.log(`  Title: ${titleMatch ? titleMatch[1] : 'none'}`);
      
      // Extract meta tags
      const metas = html.matchAll(/<meta[^>]+>/gi);
      for (const m of metas) {
        console.log(`  Meta: ${m[0].substring(0, 120)}`);
      }
      
      // Extract script sources
      const scripts = html.matchAll(/src=["']([^"']+)["']/gi);
      for (const s of scripts) {
        console.log(`  Script/Src: ${s[1]}`);
      }
      
      // Extract link tags
      const links = html.matchAll(/<link[^>]+>/gi);
      for (const l of links) {
        console.log(`  Link: ${l[0].substring(0, 150)}`);
      }
      
      // Inline scripts
      const inlines = html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi);
      let idx = 0;
      for (const i of inlines) {
        if (i[1].trim()) {
          console.log(`  Inline script #${idx}: ${i[1].trim().substring(0, 200)}...`);
          idx++;
        }
      }
    } else {
      console.log(`  Root returns ${res.status}`);
    }
  } catch(e) { console.log('  ERROR:', e.message); }

  // 6. Try different connect URL patterns (from deobfuscated code)
  console.log('\n━━━ 6. CONNECT URL PATTERNS ━━━\n');
  const connectPatterns = [
    '/connect',
    '/connect/',
    '/connect?chain=solana',
    '/connect/solana',
    '/connect/ethereum',
    '/wallet',
    '/wallet-connect',
    '/modal',
    '/popup',
  ];
  for (const p of connectPatterns) {
    try {
      const res = await fetch(`https://${NEW_DOMAIN}${p}`);
      console.log(`  ${res.status} ${p} [${res.body.length}b]`);
      if (res.status === 200 && res.body.length > 200) {
        console.log(`    → Has content! Saving...`);
        fs.writeFileSync(`new-popup-connect-${p.replace(/\//g, '_')}.html`, res.body);
      }
    } catch(e) {
      console.log(`  ERR ${p}: ${e.message}`);
    }
  }

  // 7. Try decrypting config using new domain as key
  console.log('\n━━━ 7. CONFIG DECRYPTION WITH NEW DOMAIN ━━━\n');
  try {
    // Fetch config from punchtokensol.com
    const configRes = await fetch(`https://${FRONTEND}/api/config`);
    if (configRes.status === 200) {
      const encrypted = configRes.body;
      console.log(`  Config size: ${encrypted.length} bytes`);
      
      // Try decrypting with new domain name
      const salt = '07DDRHv0vwvn8B';
      const keyMaterial = NEW_DOMAIN + salt;
      const key = crypto.createHash('sha256').update(keyMaterial).digest();
      
      // AES-256-GCM: first 12 bytes = IV, last 16 = tag, rest = ciphertext
      const iv = encrypted.subarray(0, 12);
      const tag = encrypted.subarray(encrypted.length - 16);
      const ciphertext = encrypted.subarray(12, encrypted.length - 16);
      
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        const dec = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        console.log(`  ✓ Decryption with "${NEW_DOMAIN}" SUCCEEDED! ${dec.length} bytes`);
        fs.writeFileSync('new-config-decrypted.bin', dec);
        console.log(`  → Saved to new-config-decrypted.bin`);
        
        // Extract popup domain from decrypted config
        // Based on parse-config.js: popup domain starts at offset after denial message
        // Let's find readable strings
        const str = dec.toString('latin1');
        const readableStrings = [];
        let current = '';
        for (let i = 0; i < str.length; i++) {
          const c = str.charCodeAt(i);
          if (c >= 32 && c <= 126) {
            current += str[i];
          } else {
            if (current.length >= 3) readableStrings.push({ offset: i - current.length, str: current });
            current = '';
          }
        }
        if (current.length >= 3) readableStrings.push({ offset: str.length - current.length, str: current });
        
        console.log('\n  Readable strings in new config:');
        for (const s of readableStrings) {
          console.log(`    0x${s.offset.toString(16).padStart(2, '0')}: "${s.str}"`);
        }
        
        // Hex dump first 144 bytes
        console.log('\n  Hex dump (first 144 bytes):');
        for (let i = 0; i < Math.min(144, dec.length); i += 16) {
          const hex = Array.from(dec.subarray(i, Math.min(i+16, dec.length)))
            .map(b => b.toString(16).padStart(2, '0')).join(' ');
          const ascii = Array.from(dec.subarray(i, Math.min(i+16, dec.length)))
            .map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : '.').join('');
          console.log(`    ${i.toString(16).padStart(4, '0')}  ${hex.padEnd(48)}  ${ascii}`);
        }
      } catch(e2) {
        console.log(`  ✗ Decryption with "${NEW_DOMAIN}" FAILED: ${e2.message}`);
        
        // Try with frontend domain
        const key2 = crypto.createHash('sha256').update(FRONTEND + salt).digest();
        try {
          const decipher2 = crypto.createDecipheriv('aes-256-gcm', key2, iv);
          decipher2.setAuthTag(tag);
          const dec2 = Buffer.concat([decipher2.update(ciphertext), decipher2.final()]);
          console.log(`  ✓ Decryption with "${FRONTEND}" SUCCEEDED instead! ${dec2.length} bytes`);
        } catch(e3) {
          console.log(`  ✗ Decryption with "${FRONTEND}" also FAILED: ${e3.message}`);
        }
      }
    }
  } catch(e) { console.log('  ERROR:', e.message); }

  // 8. Domain pattern analysis
  console.log('\n━━━ 8. DOMAIN PATTERN ANALYSIS ━━━\n');
  const domains = [OLD_DOMAIN, NEW_DOMAIN];
  console.log('  Known popup domains:');
  for (const d of domains) {
    const tld = d.split('.').pop();
    const parts = d.split('.');
    const name = parts.slice(0, -1).join('.');
    console.log(`    ${d}`);
    console.log(`      TLD: .${tld}`);
    console.log(`      Name parts: ${name}`);
    console.log(`      Length: ${d.length} chars`);
    console.log(`      Looks auto-generated: ${/^[a-z]+-[a-z]+(-[a-z]+)*\.[a-z]+$/.test(d) ? 'YES' : 'NO'}`);
  }

  // 9. Compare refund.webm between old and new domain
  console.log('\n━━━ 9. MEDIA FILE COMPARISON ━━━\n');
  const mediaFiles = ['refund.webm', 'malicious.webm', '200tx.webm', 'warning.webm', 'approve.webm'];
  for (const mf of mediaFiles) {
    try {
      const res = await fetch(`https://${NEW_DOMAIN}/_nuxt/media/${mf}`);
      console.log(`  ${NEW_DOMAIN}/_nuxt/media/${mf}: ${res.status} [${res.body.length}b]`);
      if (res.status === 200 && res.body.length > 100) {
        fs.writeFileSync(`popup-media-${mf}`, res.body);
        console.log(`    → Saved popup-media-${mf}`);
      }
    } catch(e) {
      console.log(`  ${mf}: ERROR ${e.message}`);
    }
  }

  // 10. Update rotation log  
  console.log('\n━━━ 10. ROTATION LOG UPDATE ━━━\n');
  const logEntry = `${new Date().toISOString()} | ROTATED: ${OLD_DOMAIN} → ${NEW_DOMAIN}\n`;
  fs.appendFileSync('popup-domain-rotation.log', logEntry);
  console.log(`  Added rotation entry: ${OLD_DOMAIN} → ${NEW_DOMAIN}`);
  
  const log = fs.readFileSync('popup-domain-rotation.log', 'utf8');
  console.log('  Full log:');
  console.log(log.split('\n').filter(l => l).map(l => `    ${l}`).join('\n'));
  
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log('  DEEP PROBE COMPLETE');
  console.log('══════════════════════════════════════════════════════════════\n');
}

main().catch(console.error);
