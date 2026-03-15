#!/usr/bin/env node
/**
 * Domain Hunter — Find Expired/Available Crypto Domains
 * 
 * Searches for expired domains with crypto/web3/DeFi history that are available
 * to register. Uses the same strategy as the competitor: find aged domains
 * with Wayback/SSL history from crypto projects that have lapsed.
 * 
 * Sources:
 *   1. ExpiredDomains.net (scrape pending-delete + deleted lists with keyword filters)
 *   2. crt.sh SSL certificate history (find domains matching crypto patterns)
 *   3. Wayback Machine CDX (verify crypto history on candidates)
 *   4. RDAP/WHOIS availability check (confirm domain is registerable)
 * 
 * Usage:
 *   node domain-hunter.js                          # Default crypto keywords
 *   node domain-hunter.js --keywords "nft,defi"    # Custom keywords
 *   node domain-hunter.js --tld com                # Specific TLD (default: com)
 *   node domain-hunter.js --min-age 2              # Min age in years (default: 1)
 *   node domain-hunter.js --max-results 50         # Max results (default: 100)
 *   node domain-hunter.js --check-wayback          # Deep check Wayback content (slower)
 *   node domain-hunter.js --save                   # Save results to JSON file
 *   node domain-hunter.js --expired-domains-cookie "PHPSESSID=abc123"  # For expireddomains.net
 * 
 * The script scores each domain based on:
 *   - Age (older = better for bypassing security)
 *   - Crypto/web3 relevance (SSL history, Wayback content)
 *   - Backlink count (more backlinks = more trust)
 *   - TLD (.com > .net > .org > others)
 *   - Clean history (no malware/spam flags)
 */

// ═══════════════════════════════════════════════════════════════
// Configuration
// ═══════════════════════════════════════════════════════════════

const CRYPTO_KEYWORDS = [
  // Blockchain / General
  'eth', 'ethereum', 'solana', 'sol', 'crypto', 'blockchain', 'defi', 'web3',
  'token', 'coin', 'swap', 'stake', 'staking', 'yield', 'farm', 'mining',
  'wallet', 'dapp', 'dao', 'nft', 'mint', 'airdrop', 'chain', 'bridge',
  // DeFi specific
  'uniswap', 'sushi', 'pancake', 'dex', 'amm', 'liquidity', 'pool', 'vault',
  'lend', 'borrow', 'compound', 'aave', 'curve', 'balancer',
  // Gambling/Games (like warofeth, our-roulette)
  'roulette', 'casino', 'bet', 'dice', 'lottery', 'jackpot', 'poker',
  'game', 'play', 'war', 'battle', 'fight', 'arena',
  // Financial
  'finance', 'invest', 'trade', 'trading', 'exchange', 'market', 'profit',
  'capital', 'fund', 'money', 'pay', 'payment',
  // Crypto specific terms
  'hodl', 'moon', 'lambo', 'whale', 'pump', 'rug', 'ape',
  'metaverse', 'gamefi', 'p2e', 'play2earn',
];

// Keywords that make a domain more suspicious/less desirable
const NEGATIVE_KEYWORDS = [
  'pharmacy', 'viagra', 'cialis', 'pills', 'drug', 'porn', 'xxx', 'adult',
  'spam', 'malware', 'phishing', 'scam',
];

const args = process.argv.slice(2);

function getArg(name, defaultVal) {
  const idx = args.indexOf(`--${name}`);
  if (idx === -1) return defaultVal;
  return args[idx + 1] || defaultVal;
}

const hasFlag = (name) => args.includes(`--${name}`);

const CONFIG = {
  keywords: (getArg('keywords', '') || CRYPTO_KEYWORDS.slice(0, 15).join(',')).split(',').map(k => k.trim()).filter(Boolean),
  tld: getArg('tld', 'com'),
  minAge: parseInt(getArg('min-age', '1')),
  maxResults: parseInt(getArg('max-results', '100')),
  checkWayback: hasFlag('check-wayback'),
  save: hasFlag('save'),
  expiredDomainsCookie: getArg('expired-domains-cookie', ''),
  verbose: hasFlag('verbose') || hasFlag('v'),
};

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

async function fetchWithTimeout(url, opts = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      ...opts,
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        ...(opts.headers || {}),
      },
    });
    clearTimeout(timeout);
    return r;
  } catch (e) {
    clearTimeout(timeout);
    throw e;
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function log(...args) { if (CONFIG.verbose) console.log('[DEBUG]', ...args); }

function scoreKeywordMatch(domain) {
  const lower = domain.toLowerCase();
  let score = 0;
  let matchedKeywords = [];

  for (const kw of CRYPTO_KEYWORDS) {
    if (lower.includes(kw.toLowerCase())) {
      score += kw.length >= 5 ? 3 : 1; // Longer keywords = more specific = higher score
      matchedKeywords.push(kw);
    }
  }

  // Negative keywords reduce score
  for (const neg of NEGATIVE_KEYWORDS) {
    if (lower.includes(neg.toLowerCase())) {
      score -= 10;
      matchedKeywords.push(`-${neg}`);
    }
  }

  return { score, matchedKeywords };
}

// ═══════════════════════════════════════════════════════════════
// Source 1: ExpiredDomains.net Scraper
// ═══════════════════════════════════════════════════════════════

async function searchExpiredDomains(keyword, tld = 'com') {
  const results = [];

  // ExpiredDomains.net has multiple lists we can query:
  // 1. Pending delete (about to expire)
  // 2. Deleted domains (recently dropped, may be available) 
  // 3. Expired auction domains

  const endpoints = [
    // Deleted .com domains with keyword
    `https://www.expireddomains.net/domain-name-search/?q=${encodeURIComponent(keyword)}&searchinit=1`,
    // Pending delete
    `https://www.expireddomains.net/expired-domains/?q=${encodeURIComponent(keyword)}`,
    // Deleted 
    `https://www.expireddomains.net/deleted-domains/?q=${encodeURIComponent(keyword)}`,
  ];

  const headers = {
    'Accept': 'text/html,application/xhtml+xml',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  // Add session cookie if provided (free account gives more results)
  if (CONFIG.expiredDomainsCookie) {
    headers['Cookie'] = CONFIG.expiredDomainsCookie;
  }

  for (const url of endpoints) {
    try {
      log(`Fetching: ${url}`);
      const r = await fetchWithTimeout(url, { headers }, 20000);
      const html = await r.text();

      // Parse domain rows from HTML table
      // ExpiredDomains.net uses table with class "base1" 
      const domainRegex = /class="field_domain"[^>]*>\s*<a[^>]*>([^<]+)<\/a>/gi;
      let match;
      while ((match = domainRegex.exec(html)) !== null) {
        const domain = match[1].trim();
        if (domain && domain.includes('.') && domain.endsWith(`.${tld}`)) {
          results.push(domain);
        }
      }

      // Also try alternative pattern (some pages use different markup)
      const altRegex = /<td class="[^"]*">\s*<a[^>]*href="[^"]*"[^>]*title="([^"]+\.\w+)"[^>]*>/gi;
      while ((match = altRegex.exec(html)) !== null) {
        const domain = match[1].trim();
        if (domain && domain.includes('.') && domain.endsWith(`.${tld}`) && !results.includes(domain)) {
          results.push(domain);
        }
      }

      await sleep(1500); // Rate limit
    } catch (err) {
      log(`ExpiredDomains error for ${keyword}: ${err.message}`);
    }
  }

  return [...new Set(results)]; // Deduplicate
}

// ═══════════════════════════════════════════════════════════════
// Source 2: crt.sh Certificate Transparency Search
// Finds domains that HAD SSL certificates with crypto keywords
// ═══════════════════════════════════════════════════════════════

async function searchCrtSh(keyword, maxResults = 50) {
  const results = [];
  try {
    // crt.sh lets you search certificate subjects by keyword
    const url = `https://crt.sh/?q=%25${encodeURIComponent(keyword)}%25&output=json`;
    log(`Searching crt.sh: ${url}`);

    const r = await fetchWithTimeout(url, {}, 30000);
    if (!r.ok) return results;

    const certs = await r.json();

    // Extract unique domain names from certificate common names
    const seen = new Set();
    for (const cert of certs.slice(0, 500)) { // Limit processing
      const cn = cert.common_name || '';
      const names = (cert.name_value || '').split('\n');

      for (const name of [cn, ...names]) {
        const clean = name.replace(/^\*\./, '').trim().toLowerCase();
        if (clean &&
            clean.includes('.') &&
            !clean.includes(' ') &&
            !clean.startsWith('.') &&
            !seen.has(clean) &&
            // Skip CDN/infrastructure domains
            !clean.includes('cloudflare') &&
            !clean.includes('amazonaws') &&
            !clean.includes('azure') &&
            !clean.includes('google') &&
            !clean.includes('github') &&
            !clean.includes('fastly')) {
          seen.add(clean);
          
          // Only include if it's a reasonable domain (not too many subdomains)
          const parts = clean.split('.');
          if (parts.length <= 3) {
            results.push(clean);
          }
        }
      }

      if (seen.size >= maxResults) break;
    }
  } catch (err) {
    log(`crt.sh error for ${keyword}: ${err.message}`);
  }

  return results;
}

// ═══════════════════════════════════════════════════════════════
// Source 3: Wayback Machine CDX — Check if domain has archived history
// ═══════════════════════════════════════════════════════════════

async function checkWaybackHistory(domain) {
  try {
    const url = `https://web.archive.org/cdx/search/cdx?url=${domain}&matchType=domain&output=json&limit=5&fl=timestamp,statuscode&collapse=timestamp:6`;
    const r = await fetchWithTimeout(url, {}, 10000);
    if (!r.ok) return null;

    const data = await r.json();
    if (!data || data.length <= 1) return null; // First row is header

    const snapshots = data.slice(1); // Remove header row
    const firstYear = snapshots[0]?.[0]?.substring(0, 4);
    const lastYear = snapshots[snapshots.length - 1]?.[0]?.substring(0, 4);
    const totalSnapshots = snapshots.length;

    return {
      firstYear: parseInt(firstYear),
      lastYear: parseInt(lastYear),
      totalSnapshots,
      age: new Date().getFullYear() - parseInt(firstYear),
    };
  } catch {
    return null;
  }
}

/**
 * Deep Wayback check — fetch actual page content to verify crypto relevance
 */
async function checkWaybackContent(domain) {
  try {
    // Get the earliest snapshot
    const url = `https://web.archive.org/cdx/search/cdx?url=${domain}&matchType=host&output=json&limit=3&fl=timestamp,original&filter=statuscode:200&collapse=timestamp:8`;
    const r = await fetchWithTimeout(url, {}, 10000);
    if (!r.ok) return null;

    const data = await r.json();
    if (!data || data.length <= 1) return null;

    const snapshots = data.slice(1);
    const ts = snapshots[0][0];

    // Fetch the actual archived page
    const pageUrl = `https://web.archive.org/web/${ts}/${domain}`;
    const pageR = await fetchWithTimeout(pageUrl, {}, 15000);
    const html = await pageR.text();

    // Extract title
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';

    // Strip HTML and check for crypto keywords in content
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').toLowerCase();
    const cryptoHits = [];
    for (const kw of CRYPTO_KEYWORDS) {
      if (text.includes(kw.toLowerCase())) {
        cryptoHits.push(kw);
      }
    }

    return {
      title,
      cryptoKeywordsFound: cryptoHits,
      isCrypto: cryptoHits.length >= 2,
      timestamp: ts,
    };
  } catch {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// Source 4: SSL Certificate History (crt.sh per-domain)
// ═══════════════════════════════════════════════════════════════

async function getCertHistory(domain) {
  try {
    const url = `https://crt.sh/?q=${encodeURIComponent(domain)}&output=json`;
    const r = await fetchWithTimeout(url, {}, 10000);
    if (!r.ok) return null;

    const certs = await r.json();
    if (!certs.length) return null;

    // Sort by not_before date
    const sorted = certs
      .map(c => ({
        issuer: c.issuer_name,
        notBefore: c.not_before,
        notAfter: c.not_after,
      }))
      .sort((a, b) => new Date(a.notBefore) - new Date(b.notBefore));

    const firstCert = sorted[0];
    const lastCert = sorted[sorted.length - 1];
    const firstYear = new Date(firstCert.notBefore).getFullYear();
    const lastCertExpiry = new Date(lastCert.notAfter);

    return {
      totalCerts: certs.length,
      firstCertDate: firstCert.notBefore,
      lastCertDate: lastCert.notBefore,
      firstYear,
      certExpired: lastCertExpiry < new Date(),
      sslAge: new Date().getFullYear() - firstYear,
    };
  } catch {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// Availability Check via RDAP (official ICANN protocol)
// ═══════════════════════════════════════════════════════════════

async function checkAvailabilityRDAP(domain) {
  try {
    // First get the RDAP server for this TLD
    const tld = domain.split('.').pop();
    
    // Known RDAP endpoints for common TLDs
    const rdapServers = {
      'com': 'https://rdap.verisign.com/com/v1',
      'net': 'https://rdap.verisign.com/net/v1',
      'org': 'https://rdap.org/domain/',
      'io': 'https://rdap.nic.io/domain/',
      'xyz': 'https://rdap.nic.xyz/domain/',
      'info': 'https://rdap.afilias.net/rdap/info/domain/',
    };

    let url;
    if (rdapServers[tld]) {
      url = tld === 'com' || tld === 'net'
        ? `${rdapServers[tld]}/domain/${domain}`
        : `${rdapServers[tld]}${domain}`;
    } else {
      // Fallback to IANA bootstrap
      url = `https://rdap.org/domain/${domain}`;
    }

    let r;
    try {
      r = await fetchWithTimeout(url, {}, 10000);
    } catch (fetchErr) {
      return { available: 'unknown', status: `fetch_error: ${fetchErr.message}` };
    }
    
    if (r.status === 404) {
      // 404 from RDAP = domain not found = AVAILABLE
      return { available: true, status: 'not_found', registrar: null };
    }

    if (r.ok) {
      let data;
      try { data = await r.json(); } catch { return { available: 'unknown', status: 'json_parse_error' }; }
      const status = data.status || [];
      const registrar = data.entities?.find(e => e.roles?.includes('registrar'))?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3] || null;
      const events = data.events || [];
      const expiry = events.find(e => e.eventAction === 'expiration')?.eventDate;
      const registration = events.find(e => e.eventAction === 'registration')?.eventDate;

      return {
        available: false,
        status: status.join(', '),
        registrar,
        registrationDate: registration,
        expiryDate: expiry,
        expired: expiry ? new Date(expiry) < new Date() : false,
        // Domains with redemptionPeriod or pendingDelete are about to drop
        pendingDelete: status.includes('pendingDelete'),
        redemptionPeriod: status.includes('redemptionPeriod'),
        clientHold: status.includes('clientHold'),
      };
    }

    return { available: 'unknown', status: `HTTP ${r.status}` };
  } catch (err) {
    return { available: 'unknown', status: `error: ${err?.message || err}` };
  }
}

// ═══════════════════════════════════════════════════════════════
// Alternative: Check via DNS (no DNS = likely available)
// ═══════════════════════════════════════════════════════════════

async function checkDNS(domain) {
  try {
    const url = `https://dns.google/resolve?name=${domain}&type=A`;
    const r = await fetchWithTimeout(url, {}, 5000);
    const data = await r.json();

    // Status 3 = NXDOMAIN (domain doesn't exist in DNS)
    if (data.Status === 3) return { hasDNS: false, nxdomain: true };
    // Status 0 = NOERROR (domain exists)
    if (data.Status === 0) {
      const ips = (data.Answer || []).filter(a => a.type === 1).map(a => a.data);
      return { hasDNS: true, nxdomain: false, ips };
    }
    return { hasDNS: false, nxdomain: false, status: data.Status };
  } catch {
    return { hasDNS: false, nxdomain: false, error: true };
  }
}

// ═══════════════════════════════════════════════════════════════
// Domain Scoring Algorithm
// ═══════════════════════════════════════════════════════════════

function scoreDomain(domain, data) {
  let score = 0;
  const reasons = [];

  // 1. Keyword relevance (0-15 points)
  const kwMatch = scoreKeywordMatch(domain);
  score += kwMatch.score;
  if (kwMatch.matchedKeywords.length) reasons.push(`keywords: ${kwMatch.matchedKeywords.join(', ')}`);

  // 2. Domain age from Wayback (0-20 points)
  if (data.wayback) {
    const age = data.wayback.age;
    if (age >= 7) { score += 20; reasons.push(`age: ${age}yr (excellent)`); }
    else if (age >= 5) { score += 15; reasons.push(`age: ${age}yr (great)`); }
    else if (age >= 3) { score += 10; reasons.push(`age: ${age}yr (good)`); }
    else if (age >= 1) { score += 5; reasons.push(`age: ${age}yr`); }
  }

  // 3. SSL certificate history (0-10 points)
  if (data.certs) {
    if (data.certs.sslAge >= 5) { score += 10; reasons.push(`SSL since ${data.certs.firstYear}`); }
    else if (data.certs.sslAge >= 3) { score += 7; reasons.push(`SSL since ${data.certs.firstYear}`); }
    else if (data.certs.sslAge >= 1) { score += 3; reasons.push(`SSL history`); }

    // Expired certs = domain has been abandoned
    if (data.certs.certExpired) { score += 5; reasons.push('cert expired (abandoned)'); }
  }

  // 4. Wayback content relevance (0-15 points)
  if (data.waybackContent) {
    if (data.waybackContent.isCrypto) {
      score += 15;
      reasons.push(`crypto content: ${data.waybackContent.cryptoKeywordsFound.slice(0, 3).join(', ')}`);
    } else if (data.waybackContent.cryptoKeywordsFound.length > 0) {
      score += 5;
      reasons.push(`some crypto refs`);
    }
  }

  // 5. Availability bonus (0-20 points)
  if (data.rdap) {
    if (data.rdap.available === true) { score += 20; reasons.push('AVAILABLE to register'); }
    else if (data.rdap.pendingDelete) { score += 15; reasons.push('pendingDelete (dropping soon)'); }
    else if (data.rdap.redemptionPeriod) { score += 10; reasons.push('redemptionPeriod'); }
    else if (data.rdap.clientHold) { score += 5; reasons.push('clientHold (suspended)'); }
    else if (data.rdap.expired) { score += 8; reasons.push('expired but not dropped'); }
  }

  // 6. DNS check
  if (data.dns && data.dns.nxdomain) {
    score += 5;
    reasons.push('NXDOMAIN (no DNS)');
  }

  // 7. TLD bonus
  const tld = domain.split('.').pop();
  if (tld === 'com') score += 5;
  else if (tld === 'net' || tld === 'org') score += 3;
  else if (tld === 'io') score += 2;

  // 8. Domain length penalty (shorter = better)
  const nameOnly = domain.split('.')[0];
  if (nameOnly.length <= 8) score += 3;
  else if (nameOnly.length <= 12) score += 1;
  else if (nameOnly.length > 20) score -= 3;

  // 9. Negative keyword penalty
  for (const neg of NEGATIVE_KEYWORDS) {
    if (domain.toLowerCase().includes(neg)) {
      score -= 15;
      reasons.push(`NEGATIVE: contains "${neg}"`);
    }
  }

  return { score, reasons };
}

// ═══════════════════════════════════════════════════════════════
// Main Pipeline
// ═══════════════════════════════════════════════════════════════

async function discoverCandidates() {
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║           DOMAIN HUNTER — Expired Crypto Domain Finder      ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  console.log(`Keywords: ${CONFIG.keywords.join(', ')}`);
  console.log(`TLD: .${CONFIG.tld}`);
  console.log(`Min Age: ${CONFIG.minAge} year(s)`);
  console.log(`Max Results: ${CONFIG.maxResults}`);
  console.log(`Deep Wayback Check: ${CONFIG.checkWayback ? 'YES' : 'NO (use --check-wayback to enable)'}`);
  console.log('');

  // ── Phase 1: Collect candidate domains from multiple sources ──
  console.log('━━━ PHASE 1: Discovering candidate domains ━━━\n');

  const allCandidates = new Set();

  // Source A: ExpiredDomains.net (if cookie provided)
  console.log('[1/2] Searching ExpiredDomains.net...');
  const expiredDomainsKeywords = CONFIG.keywords.slice(0, 8); // Limit to avoid rate limits
  for (const kw of expiredDomainsKeywords) {
    process.stdout.write(`  Keyword "${kw}"... `);
    try {
      const found = await searchExpiredDomains(kw, CONFIG.tld);
      found.forEach(d => allCandidates.add(d.toLowerCase()));
      console.log(`${found.length} domains`);
    } catch (e) {
      console.log(`error: ${e.message}`);
    }
    await sleep(2000); // Rate limit
  }

  // Source B: crt.sh certificate transparency
  console.log('\n[2/2] Searching crt.sh certificate transparency...');
  const crtKeywords = CONFIG.keywords.filter(k => k.length >= 4).slice(0, 6); // Only longer keywords
  for (const kw of crtKeywords) {
    process.stdout.write(`  Keyword "${kw}"... `);
    try {
      const found = await searchCrtSh(kw, 30);
      // Filter to desired TLD
      const filtered = found.filter(d => d.endsWith(`.${CONFIG.tld}`));
      filtered.forEach(d => allCandidates.add(d.toLowerCase()));
      console.log(`${found.length} certs → ${filtered.length} .${CONFIG.tld} domains`);
    } catch (e) {
      console.log(`error: ${e.message}`);
    }
    await sleep(1500);
  }

  console.log(`\n📦 Total unique candidates: ${allCandidates.size}\n`);

  if (allCandidates.size === 0) {
    console.log('No candidates found. Try different keywords or provide ExpiredDomains.net cookie.');
    console.log('  Get a free account at: https://www.expireddomains.net/register/');
    console.log('  Then pass: --expired-domains-cookie "PHPSESSID=your_session_id"');
    return [];
  }

  // ── Phase 2: Check availability + history for each candidate ──
  console.log('━━━ PHASE 2: Checking availability & history ━━━\n');

  const candidates = [...allCandidates].slice(0, CONFIG.maxResults);
  const results = [];
  let checked = 0;

  for (const domain of candidates) {
    checked++;
    process.stdout.write(`  [${checked}/${candidates.length}] ${domain.padEnd(35)} `);

    const data = {};

    try {
    // Check DNS first (fastest, eliminates registered+active domains)
    data.dns = await checkDNS(domain);

    // Check RDAP availability
    data.rdap = await checkAvailabilityRDAP(domain);

    // Skip if clearly registered and active (no DNS issues, no pending states)
    if (data.rdap.available === false &&
        !data.rdap.pendingDelete &&
        !data.rdap.redemptionPeriod &&
        !data.rdap.clientHold &&
        !data.rdap.expired &&
        data.dns.hasDNS) {
      console.log('⊘ registered+active, skipping');
      continue;
    }

    // Check Wayback history (slower)
    data.wayback = await checkWaybackHistory(domain);

    // Skip if too young
    if (data.wayback && data.wayback.age < CONFIG.minAge) {
      console.log(`⊘ too young (${data.wayback.age}yr)`);
      continue;
    }

    // Check SSL cert history
    data.certs = await getCertHistory(domain);

    // Deep Wayback content check (optional, slower)
    if (CONFIG.checkWayback && data.wayback) {
      data.waybackContent = await checkWaybackContent(domain);
    }

    // Score the domain
    const { score, reasons } = scoreDomain(domain, data);

    const result = {
      domain,
      score,
      reasons,
      available: data.rdap?.available,
      pendingDelete: data.rdap?.pendingDelete || false,
      redemptionPeriod: data.rdap?.redemptionPeriod || false,
      clientHold: data.rdap?.clientHold || false,
      expired: data.rdap?.expired || false,
      nxdomain: data.dns?.nxdomain || false,
      registrar: data.rdap?.registrar || null,
      expiryDate: data.rdap?.expiryDate || null,
      waybackAge: data.wayback?.age || null,
      waybackSnapshots: data.wayback?.totalSnapshots || 0,
      firstYear: data.wayback?.firstYear || data.certs?.firstYear || null,
      sslCerts: data.certs?.totalCerts || 0,
      certExpired: data.certs?.certExpired || false,
      waybackTitle: data.waybackContent?.title || null,
      cryptoContent: data.waybackContent?.isCrypto || false,
    };

    results.push(result);

    // Status indicator
    const statusIcon = result.available === true ? '✅' :
                        result.pendingDelete ? '⏳' :
                        result.nxdomain ? '🔍' :
                        result.clientHold ? '⚠️' :
                        result.expired ? '📅' : '❓';
    console.log(`${statusIcon} score=${score} ${reasons.slice(0, 2).join(' | ')}`);

    } catch (domainErr) {
      console.log(`⚠ error: ${domainErr?.message || domainErr}`);
    }

    await sleep(800); // Rate limit between checks
  }

  return results;
}

async function main() {
  const startTime = Date.now();
  const results = await discoverCandidates();

  if (results.length === 0) {
    console.log('\nNo suitable domains found.');
    return;
  }

  // Sort by score descending
  results.sort((a, b) => b.score - a.score);

  // ── Phase 3: Display Results ──
  console.log('\n\n━━━ RESULTS: Top Domains by Score ━━━\n');

  // Categorize
  const available = results.filter(r => r.available === true);
  const pendingDrop = results.filter(r => r.pendingDelete || r.redemptionPeriod);
  const suspended = results.filter(r => r.clientHold);
  const expired = results.filter(r => r.expired && !r.pendingDelete);
  const potential = results.filter(r => r.nxdomain && r.available !== true && !r.pendingDelete);

  // ── Available NOW ──
  if (available.length) {
    console.log(`\n🟢 AVAILABLE TO REGISTER (${available.length}):`);
    console.log('─'.repeat(80));
    console.log('Domain'.padEnd(35) + 'Score'.padEnd(8) + 'Age'.padEnd(6) + 'SSL'.padEnd(6) + 'Snapshots'.padEnd(12) + 'Reasons');
    console.log('─'.repeat(80));
    for (const r of available.slice(0, 20)) {
      console.log(
        r.domain.padEnd(35) +
        String(r.score).padEnd(8) +
        (r.waybackAge ? `${r.waybackAge}yr` : '?').padEnd(6) +
        String(r.sslCerts).padEnd(6) +
        String(r.waybackSnapshots).padEnd(12) +
        r.reasons.slice(0, 3).join(' | ')
      );
    }
  }

  // ── Pending Delete (dropping soon) ──
  if (pendingDrop.length) {
    console.log(`\n🟡 PENDING DELETE / DROPPING SOON (${pendingDrop.length}):`);
    console.log('─'.repeat(80));
    for (const r of pendingDrop.slice(0, 15)) {
      console.log(
        r.domain.padEnd(35) +
        `score=${r.score}`.padEnd(12) +
        (r.expiryDate ? `expires: ${r.expiryDate.split('T')[0]}` : '') +
        (r.registrar ? `  registrar: ${r.registrar}` : '')
      );
    }
  }

  // ── Suspended (clientHold) ──
  if (suspended.length) {
    console.log(`\n🟠 SUSPENDED / clientHold (${suspended.length}):`);
    console.log('  These are suspended by registrar — may become available if not renewed');
    for (const r of suspended.slice(0, 10)) {
      console.log(`  ${r.domain.padEnd(35)} score=${r.score} ${r.registrar || ''}`);
    }
  }

  // ── Expired but not dropped ──
  if (expired.length) {
    console.log(`\n🔴 EXPIRED BUT NOT YET DROPPED (${expired.length}):`);
    for (const r of expired.slice(0, 10)) {
      console.log(`  ${r.domain.padEnd(35)} score=${r.score} expires: ${r.expiryDate?.split('T')[0] || '?'}`);
    }
  }

  // ── NXDOMAIN (likely available) ──
  if (potential.length) {
    console.log(`\n🔵 NXDOMAIN / POTENTIALLY AVAILABLE (${potential.length}):`);
    console.log('  These have no DNS — run RDAP check to confirm availability');
    for (const r of potential.slice(0, 10)) {
      console.log(`  ${r.domain.padEnd(35)} score=${r.score} age=${r.waybackAge || '?'}yr`);
    }
  }

  // ── Summary ──
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n━━━ SUMMARY ━━━`);
  console.log(`Total candidates checked: ${results.length}`);
  console.log(`Available NOW:            ${available.length}`);
  console.log(`Pending delete:           ${pendingDrop.length}`);
  console.log(`Suspended:                ${suspended.length}`);
  console.log(`Expired:                  ${expired.length}`);
  console.log(`NXDOMAIN/potential:        ${potential.length}`);
  console.log(`Time elapsed:             ${elapsed}s`);

  // ── Registration Tips ──
  console.log(`\n━━━ HOW TO REGISTER ━━━`);
  console.log(`Competitor uses NiceNIC (nicenic.com) — abuse-tolerant, crypto payments`);
  console.log(`  • .COM wholesale: $14.99-15.30/yr via NiceNIC reseller`);
  console.log(`  • Accepts BTC, USDT, ETH, LTC`);
  console.log(`  • Bulk registration via reseller API`);
  console.log(`  • Point NS to Cloudflare after registration`);
  console.log(`\nAlternative registrars:`);
  console.log(`  • Njalla (njal.la) — privacy-focused, Bitcoin accepted`);
  console.log(`  • Namesilo — cheap, privacy included, crypto accepted`);
  console.log(`  • Porkbun — good privacy and pricing`);

  // Save results
  if (CONFIG.save) {
    const filename = `domain-hunter-results-${new Date().toISOString().split('T')[0]}.json`;
    const { writeFileSync } = await import('fs');
    writeFileSync(filename, JSON.stringify({
      timestamp: new Date().toISOString(),
      config: CONFIG,
      summary: {
        total: results.length,
        available: available.length,
        pendingDelete: pendingDrop.length,
        suspended: suspended.length,
        expired: expired.length,
        potential: potential.length,
      },
      results: results.slice(0, 50),
    }, null, 2));
    console.log(`\n💾 Results saved to ${filename}`);
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
