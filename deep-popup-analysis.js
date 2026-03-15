#!/usr/bin/env node
/**
 * Deep Popup Domain Analyzer
 * Probes the competitor's popup domain for all known assets,
 * connects endpoints, media files, and infrastructure details.
 * Also monitors config for domain rotation.
 */

const crypto = require('crypto');
const https = require('https');
const http = require('http');
const tls = require('tls');
const dns = require('dns');
const fs = require('fs');

const SALT = "07DDRHv0vwvn8B";

// ─── Helpers ────────────────────────────────────────────────────────────
function fetch(url, options = {}) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const data = options.body || '';
    const opts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(options.headers || {}),
      },
      timeout: 15000,
      rejectUnauthorized: true,
    };
    const req = mod.request(opts, res => {
      let body = Buffer.alloc(0);
      res.on('data', c => body = Buffer.concat([body, c]));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body,
        url: url,
        redirectUrl: res.headers.location || null,
      }));
    });
    req.on('error', e => resolve({ status: 0, error: e.message, url }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout', url }); });
    if (data) req.write(data);
    req.end();
  });
}

function getTlsCert(hostname, port = 443) {
  return new Promise((resolve) => {
    const sock = tls.connect(port, hostname, { rejectUnauthorized: false }, () => {
      const cert = sock.getPeerCertificate();
      sock.end();
      resolve(cert);
    });
    sock.on('error', e => resolve({ error: e.message }));
    sock.setTimeout(10000, () => { sock.destroy(); resolve({ error: 'timeout' }); });
  });
}

function dnsLookup(hostname) {
  return new Promise((resolve) => {
    const results = {};
    let pending = 4;
    const done = () => { if (--pending === 0) resolve(results); };
    
    dns.resolve4(hostname, (err, addrs) => { results.A = err ? [] : addrs; done(); });
    dns.resolve6(hostname, (err, addrs) => { results.AAAA = err ? [] : addrs; done(); });
    dns.resolveCname(hostname, (err, addrs) => { results.CNAME = err ? [] : addrs; done(); });
    dns.resolveTxt(hostname, (err, addrs) => { results.TXT = err ? [] : addrs; done(); });
  });
}

// ─── Config decryption ──────────────────────────────────────────────────
function deriveKey(hostname) {
  return crypto.createHash('sha256').update(hostname + SALT).digest();
}

function decryptConfig(encryptedBuffer, hostname) {
  const key = deriveKey(hostname);
  const iv = encryptedBuffer.subarray(0, 12);
  const authTag = encryptedBuffer.subarray(encryptedBuffer.length - 16);
  const ciphertext = encryptedBuffer.subarray(12, encryptedBuffer.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'));
  if (n === 0n) return '1';
  let e = '';
  while (n > 0n) { e = B58[Number(n % 58n)] + e; n /= 58n; }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) e = '1' + e;
  return e;
}

function extractPopupDomain(decrypted) {
  // Walk through config binary to find domain string
  // Layout: 3 header + 3x32 pubkeys + config bytes + strings
  let off = 0x81; // start of string section
  // Skip deny message
  const denyLen = decrypted[off]; off++;
  off += denyLen;
  // Read domain
  const domLen = decrypted[off]; off++;
  const domain = decrypted.subarray(off, off + domLen).toString('utf8');
  return domain;
}

// ═══════════════════════════════════════════════════════════════════════
//  MAIN
// ═══════════════════════════════════════════════════════════════════════
(async () => {
  const popupDomain = 'etherdinner.com';
  const frontDomain = 'punchtokensol.com';
  
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║     DEEP POPUP DOMAIN ANALYSIS — etherdinner.com            ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  // ═══ 1. DNS Analysis ═══
  console.log('━━━ 1. DNS RECORDS ━━━\n');
  for (const domain of [popupDomain, frontDomain]) {
    console.log(`  [${domain}]`);
    const dnsRes = await dnsLookup(domain);
    console.log(`    A:     ${dnsRes.A.join(', ') || 'none'}`);
    console.log(`    AAAA:  ${dnsRes.AAAA.join(', ') || 'none'}`);
    console.log(`    CNAME: ${dnsRes.CNAME.join(', ') || 'none'}`);
    console.log(`    TXT:   ${dnsRes.TXT.map(t => t.join('')).join('; ') || 'none'}`);
    console.log();
  }

  // ═══ 2. TLS Certificate Analysis ═══
  console.log('━━━ 2. TLS CERTIFICATE ━━━\n');
  for (const domain of [popupDomain, frontDomain]) {
    console.log(`  [${domain}]`);
    const cert = await getTlsCert(domain);
    if (cert.error) {
      console.log(`    ERROR: ${cert.error}`);
    } else {
      console.log(`    Subject:  ${cert.subject?.CN || JSON.stringify(cert.subject)}`);
      console.log(`    Issuer:   ${cert.issuer?.O || cert.issuer?.CN || JSON.stringify(cert.issuer)}`);
      console.log(`    Valid:    ${cert.valid_from} → ${cert.valid_to}`);
      console.log(`    Serial:   ${cert.serialNumber}`);
      const sans = cert.subjectaltname?.split(', ').map(s => s.replace('DNS:', '')) || [];
      console.log(`    SANs:     ${sans.join(', ')}`);
      console.log(`    Fingerprint: ${cert.fingerprint256?.substring(0, 40)}...`);
    }
    console.log();
  }

  // ═══ 3. HTTP Response Analysis ═══
  console.log('━━━ 3. HTTP RESPONSE HEADERS ━━━\n');
  for (const domain of [popupDomain]) {
    const res = await fetch(`https://${domain}/`);
    console.log(`  [${domain}]`);
    console.log(`    Status: ${res.status}`);
    console.log(`    Server: ${res.headers?.server || 'N/A'}`);
    console.log(`    X-Powered-By: ${res.headers?.['x-powered-by'] || 'N/A'}`);
    console.log(`    Content-Type: ${res.headers?.['content-type'] || 'N/A'}`);
    console.log(`    Content-Length: ${res.headers?.['content-length'] || res.body?.length || 'N/A'}`);
    console.log(`    Cache-Control: ${res.headers?.['cache-control'] || 'N/A'}`);
    console.log(`    X-Frame-Options: ${res.headers?.['x-frame-options'] || 'N/A'}`);
    console.log(`    CSP: ${(res.headers?.['content-security-policy'] || 'N/A').substring(0, 100)}`);
    console.log(`    CORS: ${res.headers?.['access-control-allow-origin'] || 'N/A'}`);
    console.log(`    All headers:`);
    for (const [k, v] of Object.entries(res.headers || {})) {
      console.log(`      ${k}: ${String(v).substring(0, 120)}`);
    }
    console.log();
  }

  // ═══ 4. Probe Known Popup Endpoints ═══
  console.log('━━━ 4. POPUP ENDPOINTS ━━━\n');
  
  const popupPaths = [
    // Root
    '/',
    // Connect endpoint (from deobfuscation: /connect/<params>)
    '/connect',
    '/connect/',
    '/connect/test',
    // Nuxt media (warning videos)
    '/_nuxt/',
    '/_nuxt/media/',
    '/_nuxt/media/malicious.webm',
    '/_nuxt/media/200tx.webm',
    '/_nuxt/media/refund.webm',
    // Common Nuxt paths
    '/_nuxt/builds/',
    '/_nuxt/builds/latest.json',
    '/_payload.json',
    '/api/',
    '/api/config',
    // Favicon / assets
    '/favicon.ico',
    '/robots.txt',
    '/sitemap.xml',
    '/.well-known/',
    // Common framework detection
    '/__nuxt_error',
    '/_nuxt/entry.js',
  ];
  
  for (const path of popupPaths) {
    const res = await fetch(`https://${popupDomain}${path}`);
    const bodyPreview = res.body?.toString('utf8', 0, 100).replace(/\n/g, ' ').trim() || '';
    const isHtml = (res.headers?.['content-type'] || '').includes('html');
    const isVideo = (res.headers?.['content-type'] || '').includes('video');
    const icon = res.status === 200 ? '✓' : res.status === 404 ? '✗' : '?';
    
    let extra = '';
    if (res.status === 200 && isVideo) extra = ` [VIDEO: ${res.body?.length} bytes]`;
    else if (res.status === 200 && isHtml) extra = ` [HTML: ${res.body?.length} bytes]`;
    else if (res.status === 200) extra = ` [${res.headers?.['content-type']}]`;
    else if (res.status >= 300 && res.status < 400) extra = ` → ${res.redirectUrl}`;
    
    console.log(`  ${icon} ${res.status} ${path}${extra}`);
    
    // If 200 and HTML, check for framework indicators
    if (res.status === 200 && isHtml && res.body) {
      const html = res.body.toString('utf8');
      if (html.includes('__nuxt')) console.log('      → Nuxt.js detected');
      if (html.includes('__next')) console.log('      → Next.js detected');
      if (html.includes('vite')) console.log('      → Vite detected');
      if (html.includes('react')) console.log('      → React detected');
      if (html.includes('vue')) console.log('      → Vue.js detected');
      if (html.includes('<title>')) {
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        if (titleMatch) console.log(`      → Title: "${titleMatch[1]}"`);
      }
    }
  }

  // ═══ 5. Root Page Deep Analysis ═══
  console.log('\n━━━ 5. ROOT PAGE ANALYSIS ━━━\n');
  const rootRes = await fetch(`https://${popupDomain}/`);
  if (rootRes.status === 200 && rootRes.body) {
    const html = rootRes.body.toString('utf8');
    
    // Extract script tags
    const scripts = html.match(/<script[^>]*src="([^"]+)"/gi) || [];
    console.log(`  Scripts found: ${scripts.length}`);
    scripts.forEach(s => {
      const src = s.match(/src="([^"]+)"/)?.[1];
      console.log(`    ${src}`);
    });
    
    // Extract link tags
    const links = html.match(/<link[^>]*href="([^"]+)"/gi) || [];
    console.log(`\n  CSS/Links found: ${links.length}`);
    links.forEach(l => {
      const href = l.match(/href="([^"]+)"/)?.[1];
      console.log(`    ${href}`);
    });
    
    // Extract meta tags
    const metas = html.match(/<meta[^>]+>/gi) || [];
    console.log(`\n  Meta tags: ${metas.length}`);
    metas.forEach(m => console.log(`    ${m.substring(0, 120)}`));
    
    // Check for inline config/data
    const inlineScripts = html.match(/<script[^>]*>([^<]+)<\/script>/gi) || [];
    console.log(`\n  Inline scripts: ${inlineScripts.length}`);
    inlineScripts.forEach((s, i) => {
      const content = s.replace(/<\/?script[^>]*>/gi, '').trim();
      if (content.length > 0) {
        console.log(`    [${i}] ${content.substring(0, 200)}`);
      }
    });
    
    // Save the full page
    fs.writeFileSync('popup-domain-root.html', html);
    console.log('\n  Full HTML saved to popup-domain-root.html');
  } else {
    console.log(`  Root returns ${rootRes.status} — ${rootRes.error || 'no content'}`);
  }

  // ═══ 6. Connect Page Analysis ═══
  console.log('\n━━━ 6. CONNECT PAGE ━━━\n');
  const connectRes = await fetch(`https://${popupDomain}/connect/test`);
  if (connectRes.status === 200 && connectRes.body) {
    const html = connectRes.body.toString('utf8');
    console.log(`  Status: ${connectRes.status} (${connectRes.body.length} bytes)`);
    
    if (html.includes('<title>')) {
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch) console.log(`  Title: "${titleMatch[1]}"`);
    }
    
    const scripts = html.match(/<script[^>]*src="([^"]+)"/gi) || [];
    console.log(`  Scripts: ${scripts.length}`);
    scripts.forEach(s => {
      const src = s.match(/src="([^"]+)"/)?.[1];
      console.log(`    ${src}`);
    });
    
    fs.writeFileSync('popup-domain-connect.html', html);
    console.log('  Full HTML saved to popup-domain-connect.html');
  } else {
    console.log(`  /connect/test returns ${connectRes.status}`);
  }

  // ═══ 7. Check Domain Rotation ═══
  console.log('\n━━━ 7. DOMAIN ROTATION CHECK ━━━\n');
  console.log(`  Fetching fresh config from ${frontDomain}...`);
  
  const configRes = await fetch(`https://${frontDomain}/api/config`);
  if (configRes.status === 200 && configRes.body?.length > 28) {
    try {
      const decrypted = decryptConfig(configRes.body, frontDomain);
      const currentDomain = extractPopupDomain(decrypted);
      
      console.log(`  Current popup domain in config: ${currentDomain}`);
      console.log(`  Expected: ${popupDomain}`);
      console.log(`  Match: ${currentDomain === popupDomain ? 'YES ✓' : 'NO ✗ — ROTATION DETECTED!'}`);
      
      if (currentDomain !== popupDomain) {
        console.log(`\n  *** DOMAIN HAS ROTATED! ***`);
        console.log(`  Old: ${popupDomain}`);
        console.log(`  New: ${currentDomain}`);
        
        // Probe the new domain
        console.log(`\n  Probing new domain ${currentDomain}...`);
        const newDns = await dnsLookup(currentDomain);
        console.log(`    A: ${newDns.A.join(', ')}`);
        const newCert = await getTlsCert(currentDomain);
        if (!newCert.error) {
          console.log(`    TLS Subject: ${newCert.subject?.CN}`);
          console.log(`    TLS Issuer: ${newCert.issuer?.O || newCert.issuer?.CN}`);
        }
        const newRoot = await fetch(`https://${currentDomain}/`);
        console.log(`    Root: ${newRoot.status} (${newRoot.body?.length} bytes)`);
      }
      
      // Extract all pubkeys for comparison
      const pk1 = b58(decrypted.subarray(3, 35));
      const pk2 = b58(decrypted.subarray(35, 67));
      const pk3 = b58(decrypted.subarray(67, 99));
      console.log(`\n  Config pubkeys unchanged:`);
      console.log(`    Key1: ${pk1}`);
      console.log(`    Key2: ${pk2}`);
      console.log(`    Key3: ${pk3}`);
      
    } catch (e) {
      console.log(`  Decryption failed: ${e.message}`);
    }
  } else {
    console.log(`  Config fetch failed: ${configRes.status}`);
  }

  // ═══ 8. IP/Infrastructure Comparison ═══
  console.log('\n━━━ 8. INFRASTRUCTURE COMPARISON ━━━\n');
  const popupDns = await dnsLookup(popupDomain);
  const frontDns = await dnsLookup(frontDomain);
  
  const popupIps = popupDns.A;
  const frontIps = frontDns.A;
  const sharedIps = popupIps.filter(ip => frontIps.includes(ip));
  
  console.log(`  ${popupDomain} IPs: ${popupIps.join(', ')}`);
  console.log(`  ${frontDomain} IPs: ${frontIps.join(', ')}`);
  console.log(`  Shared IPs: ${sharedIps.length > 0 ? sharedIps.join(', ') : 'NONE — different infrastructure'}`);
  
  // ═══ 9. Generate Rotation Monitor Script ═══
  console.log('\n━━━ 9. ROTATION LOG ━━━\n');
  
  const logEntry = {
    timestamp: new Date().toISOString(),
    frontendDomain: frontDomain,
    popupDomain: popupDomain,
    popupIps: popupIps,
    frontIps: frontIps,
    popupStatus: (await fetch(`https://${popupDomain}/`)).status,
  };
  
  // Append to rotation log
  const logFile = 'popup-domain-rotation.log';
  let existingLog = [];
  try {
    existingLog = JSON.parse(fs.readFileSync(logFile, 'utf8'));
  } catch {}
  existingLog.push(logEntry);
  fs.writeFileSync(logFile, JSON.stringify(existingLog, null, 2));
  console.log(`  Log entry saved to ${logFile}`);
  console.log(`  Total entries: ${existingLog.length}`);
  
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log('  ANALYSIS COMPLETE');
  console.log('══════════════════════════════════════════════════════════════\n');
})();
