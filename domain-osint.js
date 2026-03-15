#!/usr/bin/env node
/**
 * Domain OSINT Scanner
 * 
 * Usage:
 *   node domain-osint.js <domain1> [domain2] [domain3] ...
 * 
 * Examples:
 *   node domain-osint.js etherdinner.com
 *   node domain-osint.js warofeth.com our-roulette.com 0xbabylon.com
 *   node domain-osint.js etherdinner.com --json          # Output as JSON
 *   node domain-osint.js etherdinner.com --save           # Save report to file
 */

const args = process.argv.slice(2);
const flags = args.filter(a => a.startsWith('--'));
const domains = args.filter(a => !a.startsWith('--'));
const JSON_OUTPUT = flags.includes('--json');
const SAVE_REPORT = flags.includes('--save');

if (domains.length === 0) {
  console.log('Usage: node domain-osint.js <domain1> [domain2] ...');
  console.log('Flags: --json (JSON output), --save (save report to file)');
  process.exit(1);
}

// ═══════════════════════════════════════════════════════════════
// Helper functions
// ═══════════════════════════════════════════════════════════════

async function fetchJSON(url, opts = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(url, { ...opts, signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', ...opts.headers } });
    clearTimeout(timeout);
    return r;
  } catch (e) {
    clearTimeout(timeout);
    throw e;
  }
}

function extractTitle(html) {
  const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return m ? m[1].trim() : null;
}

function stripHTML(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

// ═══════════════════════════════════════════════════════════════
// OSINT Modules
// ═══════════════════════════════════════════════════════════════

async function getDNSRecords(domain) {
  const results = {};
  const types = ['A', 'AAAA', 'NS', 'MX', 'TXT', 'CNAME', 'SOA'];
  
  await Promise.all(types.map(async (type) => {
    try {
      const r = await fetchJSON(`https://dns.google/resolve?name=${domain}&type=${type}`);
      const d = await r.json();
      if (d.Answer && d.Answer.length > 0) {
        results[type] = d.Answer.map(a => a.data);
      }
    } catch (e) { /* skip */ }
  }));

  // Wildcard check
  try {
    const r = await fetchJSON(`https://dns.google/resolve?name=randomtest-xyz-98765.${domain}&type=A`);
    const d = await r.json();
    results._wildcard = !!(d.Answer && d.Answer.length > 0);
    if (results._wildcard) results._wildcardIPs = d.Answer.map(a => a.data);
  } catch (e) { results._wildcard = false; }

  return results;
}

async function getSSLCerts(domain) {
  try {
    const r = await fetchJSON(`https://crt.sh/?q=${domain}&output=json`);
    const certs = await r.json();
    
    const byYear = {};
    certs.forEach(c => {
      const y = (c.not_before || '').slice(0, 4) || '????';
      if (!byYear[y]) byYear[y] = [];
      byYear[y].push({
        date: (c.not_before || '').slice(0, 10),
        expires: (c.not_after || '').slice(0, 10),
        issuer: (c.issuer_name || '').match(/CN=([^,]+)/)?.[1] || 'unknown',
        names: (c.name_value || '').split('\n'),
        id: c.id,
      });
    });

    const dates = certs.map(c => c.not_before).filter(Boolean).sort();
    
    return {
      total: certs.length,
      earliest: dates[0] || null,
      latest: dates[dates.length - 1] || null,
      byYear,
    };
  } catch (e) {
    return { total: 0, error: e.message };
  }
}

async function getWaybackSnapshots(domain) {
  try {
    // Use matchType=domain to catch www. and bare domain variants
    const r = await fetchJSON(`https://web.archive.org/cdx/search/cdx?url=${domain}&matchType=domain&output=json&limit=30&fl=timestamp,original,statuscode,mimetype&filter=statuscode:200|301|302`);
    const text = await r.text();
    if (!text.trim()) return { count: 0, snapshots: [] };
    
    const data = JSON.parse(text);
    if (data.length <= 1) return { count: 0, snapshots: [] };

    const snapshots = data.slice(1).map(row => ({
      timestamp: row[0],
      url: row[1],
      status: row[2],
      mime: row[3],
      date: `${row[0].slice(0,4)}-${row[0].slice(4,6)}-${row[0].slice(6,8)}`,
    }));

    return { count: snapshots.length, snapshots };
  } catch (e) {
    return { count: 0, error: e.message };
  }
}

async function getWaybackContent(domain, timestamp) {
  try {
    const r = await fetchJSON(`https://web.archive.org/web/${timestamp}id_/http://${domain}/`);
    const body = await r.text();
    return {
      status: r.status,
      title: extractTitle(body),
      preview: stripHTML(body).slice(0, 300),
    };
  } catch (e) {
    return { error: e.message };
  }
}

async function getWHOIS(domain) {
  try {
    const r = await fetchJSON(`https://www.whois.com/whois/${domain}`);
    const html = await r.text();
    
    const result = {};
    
    // Strip HTML tags first for cleaner regex matching
    // But also keep the raw HTML for structured extraction
    
    // Method 1: Extract from the structured data section (df-label/df-value pairs)
    const extractField = (label) => {
      // Try structured HTML format: <div class="df-label">Label:</div>...<div class="df-value">Value</div>
      const re1 = new RegExp(label + ':\\s*<\\/div>\\s*<div[^>]*class="df-value"[^>]*>([^<]+)', 'i');
      const m1 = html.match(re1);
      if (m1) return m1[1].trim();
      
      // Try plain text format
      const re2 = new RegExp(label + ':\\s*([^\\s<][^<\\n]+)', 'i');
      const m2 = html.match(re2);
      if (m2) return m2[1].trim();
      
      return null;
    };

    result.registered = extractField('Registered On');
    result.expires = extractField('Expires On');
    result.updated = extractField('Updated On');
    result.registrar = extractField('Registrar');
    
    // Status - may contain multiple values  
    const statusMatch = html.match(/Status:\s*<\/div>\s*<div[^>]*class="df-value"[^>]*>([\s\S]*?)<\/div>/i)
      || html.match(/Status:\s*(client[^<]+)/i);
    if (statusMatch) {
      result.status = statusMatch[1].replace(/<br\s*\/?>/g, ', ').replace(/<[^>]+>/g, '').trim();
    }
    
    // Nameservers
    const nsMatch = html.match(/Name Servers:\s*<\/div>\s*<div[^>]*class="df-value"[^>]*>([\s\S]*?)<\/div>/i);
    if (nsMatch) {
      result.nameservers = nsMatch[1].replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').trim().split(/\s+/).filter(ns => ns.includes('.'));
    }

    // Extract registrant info
    const regStateMatch = html.match(/Registrant Contact[\s\S]*?State:\s*<\/div>\s*<div[^>]*>([^<]+)/i)
      || html.match(/Registrant Contact[\s\S]*?State:\s*([^\s<]+)/i);
    const regCountryMatch = html.match(/Registrant Contact[\s\S]*?Country:\s*<\/div>\s*<div[^>]*>([^<]+)/i)
      || html.match(/Registrant Contact[\s\S]*?Country:\s*([^\s<]+)/i);
    
    if (regStateMatch || regCountryMatch) {
      result.registrant = { 
        state: regStateMatch ? regStateMatch[1].trim() : '?', 
        country: regCountryMatch ? regCountryMatch[1].trim() : '?',
      };
    }

    // Clean up null values
    for (const key of Object.keys(result)) {
      if (result[key] === null) delete result[key];
    }

    return result;
  } catch (e) {
    return { error: e.message };
  }
}

async function checkLiveSite(domain) {
  const result = { https: null, http: null };

  // HTTPS check
  try {
    const r = await fetchJSON(`https://${domain}`, { redirect: 'manual' });
    result.https = {
      status: r.status,
      server: r.headers.get('server'),
      redirect: r.headers.get('location'),
      poweredBy: r.headers.get('x-powered-by'),
    };
    if (r.status < 400) {
      const body = await r.text();
      result.https.title = extractTitle(body);
      result.https.preview = stripHTML(body).slice(0, 300);
    }
  } catch (e) {
    result.https = { error: 'unreachable' };
  }

  // HTTP check (if HTTPS failed)
  if (result.https?.error) {
    try {
      const r = await fetchJSON(`http://${domain}`, { redirect: 'manual' });
      result.http = {
        status: r.status,
        redirect: r.headers.get('location'),
      };
    } catch (e) {
      result.http = { error: 'unreachable' };
    }
  }

  return result;
}

async function probeBackendEndpoints(domain) {
  const endpoints = [
    { path: '/is-banned', method: 'GET', desc: 'Ban check' },
    { path: '/is-ban', method: 'GET', desc: 'Ban check (alt)' },
    { path: '/api/config', method: 'GET', desc: 'Config endpoint' },
    { path: '/c/i', method: 'POST', desc: 'Binary config init' },
    { path: '/api', method: 'GET', desc: 'API root' },
    { path: '/locales', method: 'GET', desc: 'Locales' },
    { path: '/health', method: 'GET', desc: 'Health check' },
    { path: '/panel', method: 'GET', desc: 'DaaS panel' },
    { path: '/login', method: 'GET', desc: 'Login page' },
  ];

  const results = {};

  await Promise.all(endpoints.map(async ({ path, method, desc }) => {
    try {
      const r = await fetchJSON(`https://${domain}${path}`, {
        method,
        redirect: 'manual',
        headers: { 'Content-Type': 'application/octet-stream' },
      });
      const status = r.status;
      let body = '';
      try { body = await r.text(); } catch {}
      
      results[path] = {
        status,
        desc,
        redirect: r.headers.get('location') || undefined,
        preview: status !== 404 ? body.slice(0, 150) : undefined,
      };
    } catch (e) {
      results[path] = { status: 'error', desc, error: e.message?.slice(0, 50) };
    }
  }));

  return results;
}

// ═══════════════════════════════════════════════════════════════
// Main analyzer
// ═══════════════════════════════════════════════════════════════

async function analyzeDomain(domain) {
  const report = { domain, timestamp: new Date().toISOString() };

  if (!JSON_OUTPUT) {
    console.log('\n' + '═'.repeat(65));
    console.log(`  DOMAIN OSINT: ${domain}`);
    console.log('═'.repeat(65));
  }

  // Run independent lookups in parallel
  const [dns, ssl, wayback, whois, live, endpoints] = await Promise.all([
    getDNSRecords(domain),
    getSSLCerts(domain),
    getWaybackSnapshots(domain),
    getWHOIS(domain),
    checkLiveSite(domain),
    probeBackendEndpoints(domain),
  ]);

  report.dns = dns;
  report.ssl = ssl;
  report.wayback = wayback;
  report.whois = whois;
  report.live = live;
  report.endpoints = endpoints;

  // Fetch earliest Wayback snapshot content
  if (wayback.snapshots && wayback.snapshots.length > 0) {
    const earliest = wayback.snapshots[0];
    const latest = wayback.snapshots[wayback.snapshots.length - 1];
    
    const [earliestContent, latestContent] = await Promise.all([
      getWaybackContent(domain, earliest.timestamp),
      earliest.timestamp !== latest.timestamp ? getWaybackContent(domain, latest.timestamp) : null,
    ]);

    report.waybackContent = {
      earliest: { ...earliest, ...earliestContent },
      latest: latest.timestamp !== earliest.timestamp ? { ...latest, ...latestContent } : null,
    };
  }

  // ── Print report ──
  if (!JSON_OUTPUT) {
    // WHOIS
    console.log('\n┌─ WHOIS ─────────────────────────────────────────┐');
    if (whois.error) {
      console.log(`│  Error: ${whois.error}`);
    } else {
      if (whois.registered) console.log(`│  Registered:  ${whois.registered}`);
      if (whois.expires) console.log(`│  Expires:     ${whois.expires}`);
      if (whois.updated) console.log(`│  Updated:     ${whois.updated}`);
      if (whois.registrar) console.log(`│  Registrar:   ${whois.registrar}`);
      if (whois.registrant) console.log(`│  Registrant:  ${whois.registrant.state}, ${whois.registrant.country}`);
      if (whois.status) console.log(`│  Status:      ${whois.status}`);
      if (whois.nameservers) console.log(`│  Nameservers: ${Array.isArray(whois.nameservers) ? whois.nameservers.join(', ') : whois.nameservers}`);
    }
    console.log('└────────────────────────────────────────────────────┘');

    // DNS
    console.log('\n┌─ DNS Records ──────────────────────────────────────┐');
    for (const [type, records] of Object.entries(dns)) {
      if (type.startsWith('_')) continue;
      console.log(`│  ${type.padEnd(6)}: ${records.join(', ')}`);
    }
    if (Object.keys(dns).filter(k => !k.startsWith('_')).length === 0) {
      console.log('│  (no DNS records - domain may be suspended/expired)');
    }
    console.log(`│  Wildcard: ${dns._wildcard ? 'YES → ' + (dns._wildcardIPs || []).join(', ') : 'NO'}`);
    console.log('└────────────────────────────────────────────────────┘');

    // SSL Certs
    console.log('\n┌─ SSL Certificate History ─────────────────────────┐');
    if (ssl.error) {
      console.log(`│  Error: ${ssl.error}`);
    } else {
      console.log(`│  Total certs: ${ssl.total}`);
      if (ssl.earliest) console.log(`│  First seen:  ${ssl.earliest}`);
      if (ssl.latest) console.log(`│  Last seen:   ${ssl.latest}`);
      if (ssl.byYear) {
        for (const [year, certs] of Object.entries(ssl.byYear).sort()) {
          console.log(`│  ${year}: ${certs.length} cert(s)`);
          certs.slice(0, 2).forEach(c => {
            console.log(`│    ${c.date} | ${c.issuer} | ${c.names.join(', ')}`);
          });
        }
      }
    }
    console.log('└────────────────────────────────────────────────────┘');

    // Wayback
    console.log('\n┌─ Wayback Machine ─────────────────────────────────┐');
    console.log(`│  Snapshots: ${wayback.count}`);
    if (wayback.snapshots) {
      wayback.snapshots.slice(0, 8).forEach(s => {
        console.log(`│    ${s.date} | ${s.status} | ${s.url}`);
      });
    }
    if (report.waybackContent) {
      const e = report.waybackContent.earliest;
      if (e) {
        console.log(`│`);
        console.log(`│  Earliest content (${e.date}):`);
        if (e.title) console.log(`│    Title: ${e.title}`);
        if (e.preview) console.log(`│    Preview: ${e.preview.slice(0, 150)}`);
      }
      const l = report.waybackContent.latest;
      if (l) {
        console.log(`│`);
        console.log(`│  Latest content (${l.date}):`);
        if (l.title) console.log(`│    Title: ${l.title}`);
        if (l.preview) console.log(`│    Preview: ${l.preview.slice(0, 150)}`);
      }
    }
    console.log('└────────────────────────────────────────────────────┘');

    // Live site
    console.log('\n┌─ Live Site Status ────────────────────────────────┐');
    if (live.https?.error) {
      console.log(`│  HTTPS: ${live.https.error}`);
    } else if (live.https) {
      console.log(`│  HTTPS: ${live.https.status}`);
      if (live.https.server) console.log(`│  Server: ${live.https.server}`);
      if (live.https.redirect) console.log(`│  Redirect: ${live.https.redirect}`);
      if (live.https.title) console.log(`│  Title: ${live.https.title}`);
      if (live.https.preview) console.log(`│  Preview: ${live.https.preview.slice(0, 150)}`);
    }
    if (live.http && live.http.error !== live.https?.error) {
      console.log(`│  HTTP: ${live.http.error || live.http.status}`);
      if (live.http.redirect) console.log(`│  Redirect: ${live.http.redirect}`);
    }
    console.log('└────────────────────────────────────────────────────┘');

    // Backend endpoints
    console.log('\n┌─ Backend Endpoint Probing ────────────────────────┐');
    for (const [path, info] of Object.entries(endpoints)) {
      const status = info.status === 404 ? '404' : info.status === 'error' ? 'ERR' : String(info.status);
      const marker = info.status !== 404 && info.status !== 'error' ? '⚡' : '  ';
      console.log(`│  ${marker} ${path.padEnd(15)} → ${status}${info.redirect ? ' → ' + info.redirect : ''}`);
    }
    console.log('└────────────────────────────────────────────────────┘');

    // Analysis summary
    console.log('\n┌─ Analysis ────────────────────────────────────────┐');
    const certYears = ssl.byYear ? Object.keys(ssl.byYear).sort() : [];
    const isAgedDomain = certYears.length > 0 && parseInt(certYears[0]) < 2025;
    const isReregistered = whois.registered && whois.registered.startsWith('202') && isAgedDomain;
    const isSuspended = (whois.status || '').toLowerCase().includes('hold');
    const dnsNS = (dns.NS || []);
    const whoisNS = (whois.nameservers || []);
    const allNS = dnsNS.length > 0 ? dnsNS : whoisNS;
    const isCloudflare = allNS.some(ns => ns.includes('cloudflare'));
    const isNiceNIC = (whois.registrar || '').toLowerCase().includes('nicenic');
    const isMoscow = whois.registrant?.state?.toLowerCase() === 'moscow';
    const isDown = live.https?.error === 'unreachable';

    if (isAgedDomain) console.log(`│  🔍 AGED DOMAIN: First SSL cert from ${certYears[0]}`);
    if (isReregistered) console.log(`│  🔄 RE-REGISTERED: WHOIS says ${whois.registered} but certs from ${certYears[0]}`);
    if (isSuspended) console.log(`│  ⛔ DOMAIN SUSPENDED: clientHold flag active (DNS disabled)`);
    if (isCloudflare) console.log(`│  ☁️  Cloudflare DNS detected`);
    if (isNiceNIC) console.log(`│  📋 NiceNIC registrar (Hong Kong) — known drainer registrar`);
    if (isMoscow) console.log(`│  🇷🇺 Moscow registrant — matches 0xBabylon DaaS platform`);
    if (isDown) console.log(`│  💀 Site currently OFFLINE / unreachable`);
    if (!isDown && !isSuspended) console.log(`│  ✅ Site is LIVE`);
    console.log('└────────────────────────────────────────────────────┘');
  }

  return report;
}

// ═══════════════════════════════════════════════════════════════
// Cross-domain correlation
// ═══════════════════════════════════════════════════════════════

function printCorrelation(reports) {
  if (reports.length < 2) return;

  console.log('\n\n' + '═'.repeat(65));
  console.log('  CROSS-DOMAIN CORRELATION');
  console.log('═'.repeat(65));

  // Table header
  const cols = reports.map(r => r.domain.slice(0, 20));
  console.log('\n│ ' + 'Field'.padEnd(18) + ' │ ' + cols.map(c => c.padEnd(22)).join(' │ ') + ' │');
  console.log('│' + '─'.repeat(20) + '│' + cols.map(() => '─'.repeat(24)).join('│') + '│');

  // Registrar
  const registrars = reports.map(r => (r.whois?.registrar || '?').slice(0, 22));
  console.log('│ ' + 'Registrar'.padEnd(18) + ' │ ' + registrars.map(v => v.padEnd(22)).join(' │ ') + ' │');

  // Registrant
  const registrants = reports.map(r => r.whois?.registrant ? `${r.whois.registrant.state}, ${r.whois.registrant.country}` : '?');
  console.log('│ ' + 'Registrant'.padEnd(18) + ' │ ' + registrants.map(v => v.slice(0, 22).padEnd(22)).join(' │ ') + ' │');

  // Registered date
  const regDates = reports.map(r => r.whois?.registered || '?');
  console.log('│ ' + 'Registered'.padEnd(18) + ' │ ' + regDates.map(v => v.padEnd(22)).join(' │ ') + ' │');

  // First SSL cert
  const firstCerts = reports.map(r => r.ssl?.earliest?.slice(0, 10) || '?');
  console.log('│ ' + 'First SSL cert'.padEnd(18) + ' │ ' + firstCerts.map(v => v.padEnd(22)).join(' │ ') + ' │');

  // Wayback snapshots
  const snapCounts = reports.map(r => String(r.wayback?.count || 0));
  console.log('│ ' + 'Wayback snaps'.padEnd(18) + ' │ ' + snapCounts.map(v => v.padEnd(22)).join(' │ ') + ' │');

  // Nameservers (from DNS or WHOIS fallback)
  const nsPairs = reports.map(r => {
    const dnsNS = (r.dns?.NS || []);
    const whoisNS = (r.whois?.nameservers || []);
    const ns = dnsNS.length > 0 ? dnsNS : whoisNS;
    return ns.map(n => n.replace('.ns.cloudflare.com.', '').replace('.ns.cloudflare.com', '')).join('/') || 'none';
  });
  console.log('│ ' + 'NS (Cloudflare)'.padEnd(18) + ' │ ' + nsPairs.map(v => v.slice(0, 22).padEnd(22)).join(' │ ') + ' │');

  // Status
  const statuses = reports.map(r => {
    if ((r.whois?.status || '').toLowerCase().includes('hold')) return 'SUSPENDED';
    if (r.live?.https?.error === 'unreachable') return 'OFFLINE';
    return r.live?.https?.status || '?';
  });
  console.log('│ ' + 'Status'.padEnd(18) + ' │ ' + statuses.map(v => String(v).padEnd(22)).join(' │ ') + ' │');

  // Shared patterns
  console.log('\n┌─ Shared Patterns ─────────────────────────────────┐');
  const allNiceNIC = reports.every(r => (r.whois?.registrar || '').toLowerCase().includes('nicenic'));
  const allMoscow = reports.every(r => r.whois?.registrant?.state?.toLowerCase() === 'moscow');
  const getNS = (r) => {
    const dnsNS = (r.dns?.NS || []);
    const whoisNS = (r.whois?.nameservers || []);
    return (dnsNS.length > 0 ? dnsNS : whoisNS).map(n => n.replace('.ns.cloudflare.com.', '').replace('.ns.cloudflare.com', '')).sort().join(',');
  };
  const allCF = reports.every(r => getNS(r).includes('cloudflare') || (r.whois?.nameservers || []).some(ns => ns.includes('cloudflare')));
  const sameNS = new Set(reports.map(r => getNS(r))).size === 1 && getNS(reports[0]) !== '';

  if (allNiceNIC) console.log('│  ✅ ALL use NiceNIC registrar (Hong Kong)');
  if (allMoscow) console.log('│  ✅ ALL have Moscow, RU registrant');
  if (allCF) console.log('│  ✅ ALL use Cloudflare DNS');
  if (sameNS) console.log('│  ✅ ALL share same Cloudflare NS pair (same account!)');
  else console.log('│  ❌ Different Cloudflare NS pairs (different accounts or random)');

  // Check which domains share NS pairs
  const nsGroups = {};
  reports.forEach(r => {
    const ns = getNS(r);
    if (!nsGroups[ns]) nsGroups[ns] = [];
    nsGroups[ns].push(r.domain);
  });
  if (Object.keys(nsGroups).length > 1 && Object.keys(nsGroups).length < reports.length) {
    console.log('│  NS groupings:');
    for (const [ns, doms] of Object.entries(nsGroups)) {
      if (ns) console.log(`│    ${doms.join(', ')} → ${ns}`);
    }
  }

  console.log('└────────────────────────────────────────────────────┘');
}

// ═══════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════

async function main() {
  console.log(`\n🔍 Domain OSINT Scanner — ${new Date().toISOString()}`);
  console.log(`Scanning ${domains.length} domain(s): ${domains.join(', ')}\n`);

  const reports = [];

  for (const domain of domains) {
    try {
      const report = await analyzeDomain(domain);
      reports.push(report);
    } catch (e) {
      console.error(`\n❌ Failed to analyze ${domain}: ${e.message}`);
    }
  }

  // Cross-domain correlation (if multiple domains)
  if (!JSON_OUTPUT && reports.length >= 2) {
    printCorrelation(reports);
  }

  // JSON output  
  if (JSON_OUTPUT) {
    console.log(JSON.stringify(reports, null, 2));
  }

  // Save to file
  if (SAVE_REPORT) {
    const fs = require('fs');
    const filename = `osint-report-${domains.join('_').replace(/\./g, '-')}-${Date.now()}.json`;
    fs.writeFileSync(filename, JSON.stringify(reports, null, 2));
    console.log(`\n📄 Report saved to ${filename}`);
  }

  console.log('\n✅ Scan complete.');
}

main().catch(e => {
  console.error('Fatal error:', e);
  process.exit(1);
});
