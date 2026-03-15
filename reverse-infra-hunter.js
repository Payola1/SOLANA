#!/usr/bin/env node
/**
 * Reverse Infrastructure Hunter
 * 
 * Finds domains sharing the same operator infrastructure fingerprints:
 * - Cloudflare NS pairs (e.g., ezra/jocelyn)
 * - NiceNIC registrar
 * - Moscow RU registrant
 * - Recent registration dates
 * 
 * Data Sources:
 *   1. Robtex Free API — reverse NS lookup (10 req/hour, cached)
 *   2. Robtex Passive DNS — reverse NS via NDJSON
 *   3. Google DNS — NS verification (unlimited)
 *   4. RDAP — registrar/registrant checks
 *   5. crt.sh — SSL certificate history
 * 
 * Usage:
 *   node reverse-infra-hunter.js                          # Run all NS pairs
 *   node reverse-infra-hunter.js --pair ezra/jocelyn      # Single pair
 *   node reverse-infra-hunter.js --from-domain 0xbabylon.com  # From known domain
 *   node reverse-infra-hunter.js --resume                 # Resume from cache
 *   node reverse-infra-hunter.js --verify-only            # Skip Robtex, just verify cached candidates
 *   node reverse-infra-hunter.js --save                   # Save results to file
 */

const fs = require('fs');
const path = require('path');

// ═══════════════════════════════════════════════════════════════
// Configuration
// ═══════════════════════════════════════════════════════════════

const KNOWN_NS_PAIRS = [
  { ns1: 'ezra', ns2: 'jocelyn', label: 'Platform Dev (Moscow) — 0xbabylon, honknft, etherhabits' },
  { ns1: 'jill', ns2: 'noel', label: 'Platform Dev (Moscow) — etherdinner' },
  { ns1: 'anirban', ns2: 'marjory', label: 'Platform Dev (Moscow) — warofeth, our-roulette' },
  { ns1: 'dane', ns2: 'nena', label: 'Operator — efficient-firewall.sbs, punchonsol.cc' },
  { ns1: 'penny', ns2: 'scott', label: 'Operator — punchtokensol.com (active lure)' },
];

const KNOWN_DOMAINS = [
  'punchtokensol.com', 'honknft.com', '0xbabylon.com', 'etherhabits.com',
  'etherdinner.com', 'warofeth.com', 'our-roulette.com',
  'efficient-firewall.sbs', 'punchonsol.cc'
];

const FINGERPRINTS = {
  registrars: ['nicenic', 'nicenic international'],
  registrantCountries: ['ru', 'russia', 'moscow'],
  registrantRegions: ['moscow', 'minnesota', 'california'],
  suspiciousKeywords: [
    'eth', 'ether', 'sol', 'solana', 'token', 'swap', 'defi', 'wallet',
    'nft', 'mint', 'bridge', 'stake', 'yield', 'farm', 'airdrop', 'claim',
    'punch', 'roulette', 'war', 'babylon', 'honk', 'dinner', 'habits',
    'firewall', 'crypto', 'coin', 'chain', 'web3', 'dapp', 'connect'
  ]
};

const ROBTEX_API = 'https://freeapi.robtex.com';
const ROBTEX_RATE_LIMIT = 10; // requests per hour
const ROBTEX_MIN_INTERVAL_MS = 30000; // Start with 30s between calls, back off on 429
let robtexIntervalMs = ROBTEX_MIN_INTERVAL_MS;
const CACHE_FILE = path.join(__dirname, 'infra-hunter-cache.json');
const RESULTS_FILE = path.join(__dirname, 'infra-hunter-results.json');

// ═══════════════════════════════════════════════════════════════
// CLI parsing
// ═══════════════════════════════════════════════════════════════

const args = process.argv.slice(2);
const flags = {
  pair: null,
  fromDomain: null,
  resume: args.includes('--resume'),
  verifyOnly: args.includes('--verify-only'),
  save: args.includes('--save'),
  fast: args.includes('--fast'), // skip Robtex API, use only passive DNS + crt.sh
  limit: 100,
};

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--pair' && args[i + 1]) flags.pair = args[++i];
  if (args[i] === '--from-domain' && args[i + 1]) flags.fromDomain = args[++i];
  if (args[i] === '--limit' && args[i + 1]) flags.limit = parseInt(args[++i]);
  if (args[i] === '--input' && args[i + 1]) flags.inputFile = args[++i];
  if (args[i] === '--pages' && args[i + 1]) flags.maxPages = parseInt(args[++i]);
}
if (!flags.maxPages) flags.maxPages = 5; // default 5 pages per NS = 500 domains

// ═══════════════════════════════════════════════════════════════
// Cache management
// ═══════════════════════════════════════════════════════════════

let cache = {
  robtexQueries: {},   // { "ns:ezra.ns.cloudflare.com": { domains: [...], timestamp, type } }
  candidates: {},      // { "domain.com": { nsPair, source, foundAt, ... } }
  verified: {},        // { "domain.com": { ns, registrar, registrant, score, ... } }
  lastRobtexQuery: 0,
  totalRobtexQueries: 0,
};

function loadCache() {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      console.log(`  [CACHE] Loaded ${Object.keys(cache.candidates).length} cached candidates, ${Object.keys(cache.verified).length} verified`);
    }
  } catch (e) {
    console.log('  [CACHE] No valid cache found, starting fresh');
  }
}

function saveCache() {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

// ═══════════════════════════════════════════════════════════════
// HTTP helpers
// ═══════════════════════════════════════════════════════════════

async function fetchWithTimeout(url, opts = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      ...opts,
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ...opts.headers
      }
    });
    clearTimeout(timeout);
    return r;
  } catch (e) {
    clearTimeout(timeout);
    throw e;
  }
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ═══════════════════════════════════════════════════════════════
// Robtex API (rate-limited)
// ═══════════════════════════════════════════════════════════════

async function waitForRobtexSlot() {
  const now = Date.now();
  const elapsed = now - cache.lastRobtexQuery;
  if (elapsed < robtexIntervalMs) {
    const waitMs = robtexIntervalMs - elapsed;
    const waitSec = (waitMs / 1000).toFixed(0);
    process.stdout.write(`  [RATE LIMIT] Waiting ${waitSec}s for next Robtex slot...`);
    await sleep(waitMs);
    process.stdout.write(' OK\n');
  }
  cache.lastRobtexQuery = Date.now();
  cache.totalRobtexQueries++;
}

async function robtexReverseNS(nameserver, historic = false) {
  const cacheKey = `${historic ? 'hist-ns' : 'ns'}:${nameserver}`;
  
  // Check cache (valid for 24 hours)
  if (cache.robtexQueries[cacheKey] && (Date.now() - cache.robtexQueries[cacheKey].timestamp) < 86400000) {
    console.log(`  [CACHE HIT] ${cacheKey}: ${cache.robtexQueries[cacheKey].domains.length} domains`);
    return cache.robtexQueries[cacheKey].domains;
  }
  
  const endpoint = historic ? '/historic_reverse_lookup_ns' : '/reverse_lookup_ns';
  const url = `${ROBTEX_API}${endpoint}?nameserver=${nameserver}&limit=100`;
  
  await waitForRobtexSlot();
  console.log(`  [ROBTEX API] ${historic ? 'Historic ' : ''}Reverse NS: ${nameserver}`);
  
  try {
    const r = await fetchWithTimeout(url, {}, 30000);
    if (r.status === 429) {
      console.log('  [RATE LIMITED] 429 — backing off');
      robtexIntervalMs = Math.min(robtexIntervalMs * 2, 360000);
      cache.lastRobtexQuery = Date.now();
      return [];
    }
    robtexIntervalMs = Math.max(ROBTEX_MIN_INTERVAL_MS, robtexIntervalMs * 0.8);
    const data = await r.json();
    
    let domains = [];
    if (data.results && data.results.hostnames && Array.isArray(data.results.hostnames)) {
      domains = data.results.hostnames.map(h => h.hostname || '').filter(Boolean);
      console.log(`  [ROBTEX] Estimated total: ${data.results.estimated_total || 'unknown'} (returned: ${domains.length})`);
    } else if (Array.isArray(data)) {
      domains = data.map(d => typeof d === 'string' ? d : (d.hostname || d.rrname || '')).filter(Boolean);
    }
    
    cache.robtexQueries[cacheKey] = { domains, timestamp: Date.now(), type: historic ? 'historic' : 'current' };
    saveCache();
    return domains;
  } catch (e) {
    console.log(`  [ROBTEX ERROR] ${e.message}`);
    return [];
  }
}

async function robtexSharedNS(knownDomain) {
  const cacheKey = `shared-ns:${knownDomain}`;
  
  if (cache.robtexQueries[cacheKey] && (Date.now() - cache.robtexQueries[cacheKey].timestamp) < 86400000) {
    console.log(`  [CACHE HIT] ${cacheKey}: ${cache.robtexQueries[cacheKey].domains.length} domains`);
    return cache.robtexQueries[cacheKey].domains;
  }
  
  const url = `${ROBTEX_API}/domain_shared_ns?hostname=${knownDomain}&limit=100`;
  
  await waitForRobtexSlot();
  console.log(`  [ROBTEX API] Shared NS for: ${knownDomain}`);
  
  try {
    const r = await fetchWithTimeout(url, {}, 30000);
    if (r.status === 429) {
      console.log('  [RATE LIMITED] 429 — backing off');
      robtexIntervalMs = Math.min(robtexIntervalMs * 2, 360000);
      return [];
    }
    robtexIntervalMs = Math.max(ROBTEX_MIN_INTERVAL_MS, robtexIntervalMs * 0.8);
    const data = await r.json();
    
    let domains = [];
    // Parse the response — could be various formats
    if (data.shared_domains && Array.isArray(data.shared_domains)) {
      domains = data.shared_domains.map(d => typeof d === 'string' ? d : (d.hostname || '')).filter(Boolean);
    } else if (data.results) {
      if (Array.isArray(data.results)) {
        domains = data.results.map(r => {
          if (typeof r === 'string') return r;
          if (r.hostname) return r.hostname;
          if (r.hostnames) return r.hostnames;
          return '';
        }).flat().filter(Boolean);
      } else if (typeof data.results === 'object') {
        // Might be keyed by nameserver
        for (const [ns, list] of Object.entries(data.results)) {
          if (Array.isArray(list)) {
            domains.push(...list.map(d => typeof d === 'string' ? d : (d.hostname || '')).filter(Boolean));
          }
        }
      }
    }
    
    console.log(`  [ROBTEX] Shared NS: ${domains.length} domains`);
    cache.robtexQueries[cacheKey] = { domains, timestamp: Date.now(), type: 'shared-ns' };
    saveCache();
    return domains;
  } catch (e) {
    console.log(`  [ROBTEX ERROR] ${e.message}`);
    return [];
  }
}

async function robtexPassiveDNS(nameserver, historic = false) {
  const cacheKey = `${historic ? 'hist-pdns' : 'pdns'}:${nameserver}`;
  
  if (cache.robtexQueries[cacheKey] && (Date.now() - cache.robtexQueries[cacheKey].timestamp) < 86400000) {
    console.log(`  [CACHE HIT] ${cacheKey}: ${cache.robtexQueries[cacheKey].domains.length} domains`);
    return cache.robtexQueries[cacheKey].domains;
  }
  
  const endpoint = historic ? '/pdns_reverse_historic' : '/pdns_reverse';
  const url = `${ROBTEX_API}${endpoint}?value=${nameserver}&type=ns`;
  
  await waitForRobtexSlot();
  console.log(`  [ROBTEX PDNS] ${historic ? 'Historic ' : ''}passive DNS: ${nameserver}`);
  
  try {
    const r = await fetchWithTimeout(url, {}, 30000);
    if (r.status === 429) {
      console.log('  [RATE LIMITED] 429 — backing off');
      robtexIntervalMs = Math.min(robtexIntervalMs * 2, 360000);
      return [];
    }
    const text = await r.text();
    
    // NDJSON format - one JSON object per line
    const domains = [];
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const obj = JSON.parse(line);
        if (obj.rrname) domains.push(obj.rrname);
        else if (obj.o) domains.push(obj.o);
      } catch (e) { /* skip bad lines */ }
    }
    
    cache.robtexQueries[cacheKey] = { domains, timestamp: Date.now(), type: historic ? 'historic-pdns' : 'pdns' };
    saveCache();
    console.log(`  [PDNS] Found ${domains.length} domains via passive DNS`);
    return domains;
  } catch (e) {
    console.log(`  [PDNS ERROR] ${e.message}`);
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════
// Google DNS — verify NS records (no rate limit)
// ═══════════════════════════════════════════════════════════════

async function verifyNS(domain) {
  try {
    const r = await fetchWithTimeout(`https://dns.google/resolve?name=${domain}&type=NS`);
    const data = await r.json();
    if (data.Answer && data.Answer.length > 0) {
      return data.Answer.map(a => a.data.replace(/\.$/, '').toLowerCase());
    }
    return [];
  } catch (e) {
    return [];
  }
}

function extractNSPair(nsRecords) {
  const cfNS = nsRecords.filter(ns => ns.endsWith('.ns.cloudflare.com'));
  if (cfNS.length !== 2) return null;
  const names = cfNS.map(ns => ns.split('.')[0]).sort();
  return { ns1: names[0], ns2: names[1], full: cfNS.sort() };
}

// ═══════════════════════════════════════════════════════════════
// RDAP — registrar/registrant checks
// ═══════════════════════════════════════════════════════════════

async function checkRDAP(domain) {
  try {
    const r = await fetchWithTimeout(`https://rdap.org/domain/${domain}`, {}, 10000);
    if (!r.ok) return null;
    const data = await r.json();
    
    const result = { registrar: null, registrant: null, country: null, created: null, expires: null, status: [] };
    
    // Registrar
    if (data.entities) {
      for (const ent of data.entities) {
        if (ent.roles && ent.roles.includes('registrar')) {
          result.registrar = ent.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3] || ent.handle || '';
        }
        if (ent.roles && ent.roles.includes('registrant')) {
          const vcard = ent.vcardArray?.[1] || [];
          result.registrant = vcard.find(v => v[0] === 'fn')?.[3] || '';
          const adr = vcard.find(v => v[0] === 'adr');
          if (adr && adr[3] && Array.isArray(adr[3])) {
            result.country = adr[3][adr[3].length - 1] || '';
          }
        }
      }
    }
    
    // Dates
    if (data.events) {
      for (const evt of data.events) {
        if (evt.eventAction === 'registration') result.created = evt.eventDate;
        if (evt.eventAction === 'expiration') result.expires = evt.eventDate;
      }
    }
    
    // Status
    result.status = data.status || [];
    
    return result;
  } catch (e) {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// WHOIS via whois.com scraping (backup for RDAP)
// ═══════════════════════════════════════════════════════════════

async function scrapeWhois(domain) {
  try {
    const r = await fetchWithTimeout(`https://www.whois.com/whois/${domain}`, {}, 15000);
    const html = await r.text();
    
    const result = { registrar: null, registrant: null, country: null, state: null, created: null, nameservers: [] };
    
    const registrarMatch = html.match(/Registrar:\s*([^\n<]+)/i);
    if (registrarMatch) result.registrar = registrarMatch[1].trim();
    
    const registrantMatch = html.match(/Registrant\s+(?:Organization|Name):\s*([^\n<]+)/i);
    if (registrantMatch) result.registrant = registrantMatch[1].trim();
    
    const countryMatch = html.match(/Registrant\s+Country:\s*([^\n<]+)/i);
    if (countryMatch) result.country = countryMatch[1].trim();
    
    const stateMatch = html.match(/Registrant\s+State\/Province:\s*([^\n<]+)/i);
    if (stateMatch) result.state = stateMatch[1].trim();
    
    const createdMatch = html.match(/Creat(?:ion|ed)\s+Date:\s*([^\n<]+)/i);
    if (createdMatch) result.created = createdMatch[1].trim();
    
    const nsMatches = html.matchAll(/Name\s*Server:\s*([^\n<]+)/gi);
    for (const m of nsMatches) result.nameservers.push(m[1].trim().toLowerCase());
    
    return result;
  } catch (e) {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// crt.sh — SSL certificate patterns
// ═══════════════════════════════════════════════════════════════

async function checkCertHistory(domain) {
  try {
    const r = await fetchWithTimeout(`https://crt.sh/?q=${domain}&output=json`, {}, 15000);
    if (!r.ok) return null;
    const certs = await r.json();
    return {
      count: certs.length,
      firstSeen: certs.length > 0 ? certs.reduce((min, c) => c.entry_timestamp < min ? c.entry_timestamp : min, certs[0].entry_timestamp) : null,
      lastSeen: certs.length > 0 ? certs.reduce((max, c) => c.entry_timestamp > max ? c.entry_timestamp : max, certs[0].entry_timestamp) : null,
      issuers: [...new Set(certs.map(c => c.issuer_name).filter(Boolean))].slice(0, 5)
    };
  } catch (e) {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// Scoring system  
// ═══════════════════════════════════════════════════════════════

function scoreDomain(domain, verification) {
  let score = 0;
  const reasons = [];
  
  // NS pair match (highest weight)
  if (verification.nsPairMatch) {
    score += 40;
    reasons.push(`NS pair ${verification.nsPair.ns1}/${verification.nsPair.ns2} matches known`);
  }
  
  // NiceNIC registrar
  if (verification.registrar && verification.registrar.toLowerCase().includes('nicenic')) {
    score += 25;
    reasons.push('NiceNIC registrar');
  }
  
  // Moscow/RU registrant
  if (verification.country) {
    const c = verification.country.toLowerCase();
    if (c === 'ru' || c.includes('russia') || c.includes('moscow')) {
      score += 15;
      reasons.push(`Registrant: ${verification.country}`);
    }
  }
  if (verification.state) {
    const s = verification.state.toLowerCase();
    if (s.includes('moscow')) {
      score += 10;
      reasons.push('Moscow registrant');
    }
    if (s.includes('minnesota') || s.includes('california')) {
      score += 5;
      reasons.push(`State: ${verification.state} (operator pattern)`);
    }
  }
  
  // Recent registration (2024-2026)
  if (verification.created) {
    const year = new Date(verification.created).getFullYear();
    if (year >= 2024) {
      score += 10;
      reasons.push(`Recent registration: ${verification.created.slice(0, 10)}`);
    }
  }
  
  // Domain suspended (clientHold) — their domains get suspended frequently
  if (verification.status && verification.status.some(s => s.includes('clientHold'))) {
    score += 5;
    reasons.push('Domain suspended (clientHold) — common pattern');
  }
  
  // Crypto/suspicious keyword in domain name
  const domainBase = domain.split('.')[0].toLowerCase();
  const matchedKW = FINGERPRINTS.suspiciousKeywords.filter(kw => domainBase.includes(kw));
  if (matchedKW.length > 0) {
    score += Math.min(matchedKW.length * 3, 10);
    reasons.push(`Keywords: ${matchedKW.join(', ')}`);
  }
  
  // Short SSL cert history (recently deployed)
  if (verification.certHistory) {
    if (verification.certHistory.count <= 10 && verification.certHistory.count > 0) {
      const firstDate = new Date(verification.certHistory.firstSeen);
      if (firstDate.getFullYear() >= 2024) {
        score += 5;
        reasons.push(`New SSL: ${verification.certHistory.count} certs since ${verification.certHistory.firstSeen?.slice(0, 10)}`);
      }
    }
  }
  
  // Known domain bonus (verification)
  if (KNOWN_DOMAINS.includes(domain)) {
    score += 100;
    reasons.push('KNOWN TARGET DOMAIN');
  }
  
  return { score, reasons };
}

// ═══════════════════════════════════════════════════════════════
// Phase 1: Collect candidates from reverse NS lookups
// ═══════════════════════════════════════════════════════════════

async function collectCandidates(nsPairs) {
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  PHASE 1: Collecting candidates from multiple sources      ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  const allCandidates = new Map();
  
  // Source 1: External domain list file
  if (flags.inputFile) {
    try {
      const lines = fs.readFileSync(flags.inputFile, 'utf8').split('\n')
        .map(l => l.trim().toLowerCase())
        .filter(l => l && !l.startsWith('#') && l.includes('.'));
      console.log(`  [INPUT FILE] Loaded ${lines.length} domains from ${flags.inputFile}`);
      for (const domain of lines) {
        allCandidates.set(domain, { expectedPair: 'any', inIntersection: false, source: 'input-file', pairLabel: 'External list' });
      }
    } catch (e) {
      console.log(`  [INPUT ERROR] Could not read ${flags.inputFile}: ${e.message}`);
    }
  }
  
  for (const pair of nsPairs) {
    console.log(`\n─── NS Pair: ${pair.ns1}/${pair.ns2} ───`);
    console.log(`    ${pair.label}\n`);
    
    const ns1Full = `${pair.ns1}.ns.cloudflare.com`;
    const ns2Full = `${pair.ns2}.ns.cloudflare.com`;
    const candidateSet = new Set();
    
    // Source 2: Reverse NS for NS1 (100 current domains)
    const ns1Current = await robtexReverseNS(ns1Full, false);
    ns1Current.forEach(d => candidateSet.add(d.toLowerCase()));
    
    // Source 3: Reverse NS for NS2 (DIFFERENT 100 domains!)
    const ns2Current = await robtexReverseNS(ns2Full, false);
    ns2Current.forEach(d => candidateSet.add(d.toLowerCase()));
    
    if (!flags.fast) {
      // Source 4: Historic reverse NS for NS1
      const ns1Historic = await robtexReverseNS(ns1Full, true);
      ns1Historic.forEach(d => candidateSet.add(d.toLowerCase()));
      
      // Source 5: Historic reverse NS for NS2
      const ns2Historic = await robtexReverseNS(ns2Full, true);
      ns2Historic.forEach(d => candidateSet.add(d.toLowerCase()));
      
      // Source 6: Shared NS from known domains in this pair
      const knownInPair = KNOWN_DOMAINS.filter(d => {
        const cached = cache.verified[d];
        return cached && cached.nsPairKey === `${pair.ns1}/${pair.ns2}`;
      });
      if (knownInPair.length > 0) {
        const sharedDomains = await robtexSharedNS(knownInPair[0]);
        sharedDomains.forEach(d => candidateSet.add(d.toLowerCase()));
      }
      
      // Source 7: Passive DNS
      const pdns1 = await robtexPassiveDNS(ns1Full, false);
      pdns1.forEach(d => candidateSet.add(d.toLowerCase()));
    }
    
    console.log(`\n  [TOTAL] ${candidateSet.size} unique candidates for ${pair.ns1}/${pair.ns2}`);
    
    for (const domain of candidateSet) {
      if (!allCandidates.has(domain)) {
        allCandidates.set(domain, {
          expectedPair: `${pair.ns1}/${pair.ns2}`,
          inIntersection: false,
          source: 'robtex',
          pairLabel: pair.label,
        });
      }
    }
    
    saveCache();
  }
  
  // Always include known domains
  for (const domain of KNOWN_DOMAINS) {
    if (!allCandidates.has(domain)) {
      allCandidates.set(domain, {
        expectedPair: 'known',
        inIntersection: true,
        source: 'known-domain',
        pairLabel: 'Known target',
      });
    }
  }
  
  console.log(`\n  [PHASE 1 COMPLETE] Total unique candidates: ${allCandidates.size}`);
  return allCandidates;
}

// ═══════════════════════════════════════════════════════════════
// Phase 2: Verify candidates — NS pair + WHOIS fingerprints
// ═══════════════════════════════════════════════════════════════

async function verifyCandidates(candidates) {
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  PHASE 2: Verifying candidates (NS + WHOIS fingerprints)   ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  const toVerify = [];
  
  // Prioritize: intersection first, then single-NS with crypto keywords
  for (const [domain, info] of candidates) {
    // Skip already verified (unless stale)
    if (cache.verified[domain] && (Date.now() - new Date(cache.verified[domain].verifiedAt).getTime()) < 86400000) {
      continue;
    }
    
    toVerify.push({ domain, ...info });
  }
  
  // Sort: intersection first, then crypto keyword matches
  toVerify.sort((a, b) => {
    if (a.inIntersection && !b.inIntersection) return -1;
    if (!a.inIntersection && b.inIntersection) return 1;
    const aKW = FINGERPRINTS.suspiciousKeywords.filter(kw => a.domain.includes(kw)).length;
    const bKW = FINGERPRINTS.suspiciousKeywords.filter(kw => b.domain.includes(kw)).length;
    return bKW - aKW;
  });
  
  console.log(`  [TO VERIFY] ${toVerify.length} candidates (${[...candidates.values()].filter(v => v.inIntersection).length} high-priority intersection)`);
  
  let verified = 0;
  let matches = 0;
  const batchSize = 20; // DNS-verify in larger parallel batches (Google DNS is free)
  
  for (let i = 0; i < toVerify.length; i += batchSize) {
    const batch = toVerify.slice(i, i + batchSize);
    
    const results = await Promise.all(batch.map(async ({ domain, expectedPair, inIntersection }) => {
      try {
        // Step 1: Verify NS pair via Google DNS
        const nsRecords = await verifyNS(domain);
        const nsPair = extractNSPair(nsRecords);
        
        const result = {
          domain,
          expectedPair,
          inIntersection,
          nsRecords,
          nsPair,
          nsPairMatch: false,
          registrar: null,
          registrant: null,
          country: null,
          state: null,
          created: null,
          status: [],
          certHistory: null,
          verifiedAt: new Date().toISOString(),
        };
        
        // Check if NS pair matches any known pair
        if (nsPair) {
          const pairKey = `${nsPair.ns1}/${nsPair.ns2}`;
          result.nsPairMatch = KNOWN_NS_PAIRS.some(kp => 
            (kp.ns1 === nsPair.ns1 && kp.ns2 === nsPair.ns2) || 
            (kp.ns1 === nsPair.ns2 && kp.ns2 === nsPair.ns1)
          );
          result.nsPairKey = pairKey;
        }
        
        // Step 2: Check WHOIS/RDAP (only for NS pair matches or intersection domains)
        if (result.nsPairMatch || inIntersection) {
          // Try RDAP first
          const rdap = await checkRDAP(domain);
          if (rdap) {
            result.registrar = rdap.registrar;
            result.country = rdap.country;
            result.created = rdap.created;
            result.status = rdap.status;
          }
          
          // Scrape WHOIS for more detail
          await sleep(500); // Be nice to whois.com
          const whois = await scrapeWhois(domain);
          if (whois) {
            if (!result.registrar && whois.registrar) result.registrar = whois.registrar;
            if (!result.country && whois.country) result.country = whois.country;
            if (whois.state) result.state = whois.state;
            if (!result.created && whois.created) result.created = whois.created;
            // Also update registrant
            result.registrant = whois.registrant;
          }
          
          // Step 3: Check SSL cert history
          await sleep(300);
          result.certHistory = await checkCertHistory(domain);
        }
        
        // Score
        const { score, reasons } = scoreDomain(domain, result);
        result.score = score;
        result.reasons = reasons;
        
        return result;
      } catch (e) {
        return { domain, error: e.message, score: 0, reasons: ['Error during verification'] };
      }
    }));
    
    // Process results
    for (const result of results) {
      verified++;
      cache.verified[result.domain] = result;
      
      if (result.score >= 40) {
        matches++;
        const known = KNOWN_DOMAINS.includes(result.domain) ? ' [KNOWN]' : ' ★ NEW';
        console.log(`  [MATCH${known}] ${result.domain} — Score: ${result.score}`);
        result.reasons.forEach(r => console.log(`           └─ ${r}`));
      } else if (result.nsPairMatch) {
        console.log(`  [NS MATCH] ${result.domain} — Score: ${result.score} (NS pair match but low overall score)`);
      }
      
      // Progress
      if (verified % 20 === 0) {
        process.stdout.write(`  [PROGRESS] ${verified}/${toVerify.length} verified, ${matches} matches\r`);
      }
    }
    
    // Save cache periodically
    if (verified % 50 === 0) saveCache();
    
    // Small delay between batches
    await sleep(200);
  }
  
  saveCache();
  console.log(`\n  [PHASE 2 COMPLETE] Verified: ${verified}, Matches: ${matches}`);
}

// ═══════════════════════════════════════════════════════════════
// Phase 3: Report results
// ═══════════════════════════════════════════════════════════════

function generateReport() {
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  RESULTS: Domains matching operator fingerprints           ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  const allVerified = Object.values(cache.verified);
  const matches = allVerified.filter(v => v.score >= 40).sort((a, b) => b.score - a.score);
  const nsPairMatches = allVerified.filter(v => v.nsPairMatch && v.score < 40);
  
  console.log(`Total verified: ${allVerified.length}`);
  console.log(`High-confidence matches (score ≥ 40): ${matches.length}`);
  console.log(`NS pair matches (lower confidence): ${nsPairMatches.length}\n`);
  
  // Table: High-confidence matches
  if (matches.length > 0) {
    console.log('┌─────────────────────────────────────────────────────────────┐');
    console.log('│  HIGH-CONFIDENCE MATCHES                                   │');
    console.log('├─────────────────────────────────────────────────────────────┤');
    
    for (const m of matches) {
      const known = KNOWN_DOMAINS.includes(m.domain) ? ' [KNOWN]' : ' ★ NEW!';
      const suspended = m.status?.some(s => s.includes('clientHold')) ? ' [SUSPENDED]' : '';
      console.log(`│  ${m.domain}${known}${suspended}`);
      console.log(`│    Score: ${m.score} | NS: ${m.nsPairKey || 'N/A'} | Registrar: ${m.registrar || 'N/A'}`);
      console.log(`│    Country: ${m.country || 'N/A'} | State: ${m.state || 'N/A'} | Created: ${m.created?.slice(0, 10) || 'N/A'}`);
      if (m.certHistory) {
        console.log(`│    SSL Certs: ${m.certHistory.count} (first: ${m.certHistory.firstSeen?.slice(0, 10) || 'N/A'})`);
      }
      m.reasons?.forEach(r => console.log(`│    └─ ${r}`));
      console.log('│');
    }
    console.log('└─────────────────────────────────────────────────────────────┘');
  }
  
  // Table: NS pair matches (lower confidence)
  if (nsPairMatches.length > 0) {
    console.log('\n┌─────────────────────────────────────────────────────────────┐');
    console.log('│  NS PAIR MATCHES (lower confidence — same CF NS pair)      │');
    console.log('├─────────────────────────────────────────────────────────────┤');
    
    for (const m of nsPairMatches) {
      console.log(`│  ${m.domain} — Score: ${m.score} | NS: ${m.nsPairKey || 'N/A'} | ${m.registrar || 'N/A'}`);
    }
    console.log('└─────────────────────────────────────────────────────────────┘');
  }
  
  // Summary by NS pair
  console.log('\n┌─────────────────────────────────────────────────────────────┐');
  console.log('│  SUMMARY BY NS PAIR                                        │');
  console.log('├─────────────────────────────────────────────────────────────┤');
  
  const byPair = {};
  for (const m of [...matches, ...nsPairMatches]) {
    const key = m.nsPairKey || m.expectedPair || 'unknown';
    if (!byPair[key]) byPair[key] = [];
    byPair[key].push(m);
  }
  
  for (const [pair, domains] of Object.entries(byPair)) {
    const known = domains.filter(d => KNOWN_DOMAINS.includes(d.domain));
    const newOnes = domains.filter(d => !KNOWN_DOMAINS.includes(d.domain));
    console.log(`│  ${pair}: ${domains.length} total (${known.length} known, ${newOnes.length} new)`);
    if (newOnes.length > 0) {
      newOnes.forEach(d => console.log(`│    ★ ${d.domain} (score: ${d.score})`));
    }
  }
  console.log('└─────────────────────────────────────────────────────────────┘');
  
  // NEW domains only
  const newDomains = matches.filter(m => !KNOWN_DOMAINS.includes(m.domain));
  if (newDomains.length > 0) {
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('  ★ ★ ★  NEWLY DISCOVERED DOMAINS  ★ ★ ★');
    console.log('═══════════════════════════════════════════════════════════════');
    for (const d of newDomains) {
      console.log(`  ${d.domain}`);
      console.log(`    NS: ${d.nsPairKey} | Registrar: ${d.registrar}`);
      console.log(`    Country: ${d.country} | State: ${d.state} | Created: ${d.created?.slice(0, 10)}`);
      console.log(`    Score: ${d.score} — ${d.reasons?.join(', ')}`);
      console.log('');
    }
  } else {
    console.log('\n  No new domains discovered beyond known targets.');
  }
  
  // Save results
  if (flags.save) {
    const report = {
      timestamp: new Date().toISOString(),
      knownDomains: KNOWN_DOMAINS,
      nsPairs: KNOWN_NS_PAIRS,
      fingerprints: FINGERPRINTS,
      highConfidence: matches.map(m => ({ domain: m.domain, score: m.score, nsPair: m.nsPairKey, registrar: m.registrar, country: m.country, state: m.state, created: m.created, isKnown: KNOWN_DOMAINS.includes(m.domain), reasons: m.reasons })),
      nsPairMatches: nsPairMatches.map(m => ({ domain: m.domain, score: m.score, nsPair: m.nsPairKey, registrar: m.registrar })),
      totalVerified: allVerified.length,
      stats: {
        robtexQueriesUsed: cache.totalRobtexQueries,
        cachedQueries: Object.keys(cache.robtexQueries).length,
      }
    };
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(report, null, 2));
    console.log(`\n  [SAVED] Results written to ${RESULTS_FILE}`);
  }
  
  return { matches, nsPairMatches, newDomains };
}

// ═══════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  REVERSE INFRASTRUCTURE HUNTER                             ║');
  console.log('║  Finding domains by NS pairs, registrar & registrant       ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  console.log('Known NS pairs:');
  KNOWN_NS_PAIRS.forEach(p => console.log(`  ${p.ns1}/${p.ns2} — ${p.label}`));
  console.log(`\nKnown domains: ${KNOWN_DOMAINS.join(', ')}`);
  console.log(`\nFingerprints: NiceNIC registrar, Moscow RU registrant`);
  console.log(`Rate limit: Robtex API ${ROBTEX_RATE_LIMIT} req/hour (adaptive: starting at ${(ROBTEX_MIN_INTERVAL_MS / 1000).toFixed(0)}s between calls)\n`);
  
  loadCache();
  
  // Determine which NS pairs to search
  let pairsToSearch = KNOWN_NS_PAIRS;
  
  if (flags.pair) {
    const [ns1, ns2] = flags.pair.split('/');
    pairsToSearch = [{ ns1, ns2, label: `Custom pair ${ns1}/${ns2}` }];
  }
  
  if (flags.fromDomain) {
    console.log(`\n[FROM DOMAIN] Resolving NS for ${flags.fromDomain}...`);
    const nsRecords = await verifyNS(flags.fromDomain);
    const nsPair = extractNSPair(nsRecords);
    if (nsPair) {
      pairsToSearch = [{ ns1: nsPair.ns1, ns2: nsPair.ns2, label: `From ${flags.fromDomain}` }];
      console.log(`  Found NS pair: ${nsPair.ns1}/${nsPair.ns2}`);
    } else {
      console.log(`  Could not extract CF NS pair from ${flags.fromDomain}`);
      console.log(`  NS records: ${nsRecords.join(', ')}`);
      return;
    }
  }
  
  if (!flags.verifyOnly) {
    // Phase 1: Collect candidates
    const candidates = await collectCandidates(pairsToSearch);
    
    // Phase 2: Verify candidates
    await verifyCandidates(candidates);
  } else {
    // Verify only cached candidates
    const cached = new Map();
    for (const [domain, info] of Object.entries(cache.candidates)) {
      cached.set(domain, { ...info, inIntersection: info.source === 'robtex-intersection' });
    }
    if (cached.size > 0) {
      await verifyCandidates(cached);
    } else {
      console.log('No cached candidates to verify. Run without --verify-only first.');
    }
  }
  
  // Phase 3: Report
  generateReport();
}

main().catch(e => {
  console.error('Fatal error:', e);
  saveCache(); // Save progress on error
  process.exit(1);
});
