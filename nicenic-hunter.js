#!/usr/bin/env node
/**
 * Domain Hunter — Brute-Force Domain Availability Checker
 * 
 * Generates domain name combinations (crypto + generic/business/gaming)
 * and checks which ones are AVAILABLE to register. Prioritizes OLD
 * domains with Wayback history that expired and are now cheap to buy.
 * 
 * Examples of what competitor buys:
 *   warofeth.com (2018 crypto game → expired → bought cheap)
 *   our-roulette.com (2018 agency → expired → bought cheap)
 *   0xbabylon.com (2018 → expired → bought cheap)
 *   honknft.com (2023 WordPress NFT → expired → bought cheap)
 * 
 * Usage:
 *   node nicenic-hunter.js                    # Default: batch 1 of ~2000
 *   node nicenic-hunter.js --save             # Save results to JSON
 *   node nicenic-hunter.js --batch 2          # Run batch 2
 *   node nicenic-hunter.js --batch 3 --save   # Batch 3, save results
 */

const fs = require('fs');
const args = process.argv.slice(2);
const SAVE = args.includes('--save');
const batchIdx = args.find((_, i) => args[i - 1] === '--batch');
const BATCH = batchIdx ? parseInt(batchIdx) : 1;

// ═══════════════════════════════════════════════════════════════
// Domain name generation — crypto AND generic
// ═══════════════════════════════════════════════════════════════

// ── Crypto prefixes ──
const cryptoPrefixes = [
  'eth', 'ether', 'ethereum', 'sol', 'solana', 'crypto', 'defi',
  'nft', 'token', 'coin', 'web3', 'chain', 'block', 'dao',
  'meta', 'dex', 'swap', 'stake', 'mine', 'yield', '0x',
];

// ── Generic prefixes ──
const genericPrefixes = [
  'my', 'the', 'go', 'get', 'try', 'play', 'win', 'our',
  'best', 'top', 'fast', 'pro', 'super', 'mega', 'ultra',
  'smart', 'cool', 'hot', 'big', 'new', 'easy', 'just',
  'one', 'all', 'real', 'true', 'pure', 'live', 'free',
  'now', 'hey', 'hello', 'open', 'next', 'first', 'daily',
  'quick', 'simple', 'ever', 'net', 'web', 'cloud', 'digital',
  'tech', 'data', 'info', 'app', 'blue', 'red', 'green', 'gold',
];

// ── Crypto suffixes ──
const cryptoSuffixes = [
  'war', 'battle', 'fight', 'arena', 'clash', 'quest', 'knights',
  'roulette', 'casino', 'bet', 'dice', 'poker', 'jackpot', 'slots',
  'vault', 'bank', 'safe', 'locker', 'box', 'nest',
  'trade', 'trading', 'profit', 'gains', 'fortune', 'wealth',
  'market', 'exchange', 'swap', 'pool', 'farm', 'harvest',
  'wallet', 'connect', 'bridge', 'link', 'gate', 'portal', 'node',
  'chain', 'block', 'mint', 'forge', 'craft', 'build', 'maker',
  'drop', 'airdrop', 'claim', 'earn', 'stake', 'staking',
  'protocol', 'network', 'finance', 'fi', 'fund', 'capital',
  'ape', 'apes', 'punk', 'punks', 'moon', 'rocket',
  'gem', 'gems', 'king', 'queen', 'lord', 'wizard',
  'pro', 'plus', 'max', 'ultra', 'prime', 'elite', 'alpha',
  'zone', 'space', 'verse', 'base', 'core',
];

// ── Generic/business suffixes ── 
const genericSuffixes = [
  // Business
  'solutions', 'services', 'agency', 'group', 'team', 'works',
  'media', 'digital', 'studio', 'design', 'creative', 'global',
  'direct', 'express', 'central', 'online', 'corp', 'hq',
  'ventures', 'partners', 'holdings', 'consult', 'advisors',
  // Tech
  'tech', 'soft', 'ware', 'sys', 'code', 'dev', 'stack',
  'labs', 'hub', 'io', 'app', 'tools', 'bot', 'api',
  'cloud', 'host', 'server', 'data', 'byte', 'bit', 'net',
  // Gaming/entertainment
  'game', 'games', 'play', 'world', 'land', 'city', 'kingdom',
  'empire', 'legends', 'heroes', 'warriors', 'squad', 'crew',
  'spin', 'roll', 'flip', 'win', 'luck', 'chance', 'gamble',
  // Lifestyle/content
  'dinner', 'habits', 'club', 'house', 'room', 'spot', 'place',
  'life', 'style', 'daily', 'today', 'now', 'time', 'way',
  'cafe', 'kitchen', 'food', 'recipe', 'fitness', 'health',
  'shop', 'store', 'deals', 'market', 'mall', 'buy', 'sell',
  // Objects/nature
  'cat', 'cats', 'dog', 'dogs', 'bird', 'fish', 'wolf', 'fox',
  'star', 'fire', 'ice', 'wave', 'storm', 'thunder', 'flash',
  'peak', 'ridge', 'river', 'lake', 'bay', 'isle',
  'ninja', 'samurai', 'pirate', 'knight', 'dragon', 'titan',
  // Short generic
  'lab', 'box', 'hub', 'fix', 'run', 'pop', 'zen', 'vip',
  'ace', 'jet', 'pix', 'mix', 'dox', 'fox', 'hex',
  'point', 'path', 'edge', 'flow', 'push', 'pull', 'rush',
];

// Patterns for combining words
const patterns = [
  (p, s) => `${p}${s}`,           // ethwar, smartclub
  (p, s) => `${p}-${s}`,          // eth-war, smart-club
  (p, s) => `${s}${p}`,           // wareth, clubsmart
  (p, s) => `${p}of${s}`,         // ethofwar
  (p, s) => `${s}of${p}`,         // warofeth ← how competitor names them
  (p, s) => `my${p}${s}`,         // myethwar
  (p, s) => `the${p}${s}`,        // theethwar
  (p, s) => `${p}${s}s`,          // ethwars
];

function generateDomains() {
  const domains = new Set();
  
  // ── Crypto combos: crypto prefix × crypto suffix ──
  for (const p of cryptoPrefixes) {
    for (const s of cryptoSuffixes) {
      for (const pattern of patterns) {
        const name = pattern(p, s).toLowerCase().replace(/[^a-z0-9-]/g, '');
        if (name.length >= 4 && name.length <= 22) domains.add(`${name}.com`);
      }
    }
  }
  
  // ── Crypto prefix × generic suffix ──
  for (const p of cryptoPrefixes) {
    for (const s of genericSuffixes) {
      for (const pattern of patterns.slice(0, 4)) { // fewer patterns to control size
        const name = pattern(p, s).toLowerCase().replace(/[^a-z0-9-]/g, '');
        if (name.length >= 5 && name.length <= 22) domains.add(`${name}.com`);
      }
    }
  }
  
  // ── Generic prefix × crypto suffix ──
  for (const p of genericPrefixes) {
    for (const s of cryptoSuffixes) {
      for (const pattern of patterns.slice(0, 4)) {
        const name = pattern(p, s).toLowerCase().replace(/[^a-z0-9-]/g, '');
        if (name.length >= 5 && name.length <= 22) domains.add(`${name}.com`);
      }
    }
  }
  
  // ── Generic prefix × generic suffix ──
  for (const p of genericPrefixes) {
    for (const s of genericSuffixes) {
      for (const pattern of patterns.slice(0, 3)) { // just concat, hyphen, reversed
        const name = pattern(p, s).toLowerCase().replace(/[^a-z0-9-]/g, '');
        if (name.length >= 5 && name.length <= 20) domains.add(`${name}.com`);
      }
    }
  }
  
  // ── Specific hand-picked patterns (competitor style + generic) ──
  const extras = [
    // Competitor style crypto
    'warofeth', 'battleofeth', 'fightofeth', 'clashofeth',
    'etherdinner', 'etherlunch', 'etherbrunch', 'ethersupper',
    'etherhabits', 'etherskills', 'ethertricks', 'etherways',
    'honknft', 'bonknft', 'wonknft', 'donknft', 'tonknft',
    'ourroulette', 'myroulette', 'theroulette', 'goroulette',
    '0xbabylon', '0xempire', '0xlegion', '0xspartax', '0xroman',
    '0xathena', '0xolympus', '0xzeus', '0xhades', '0xares',
    'punchtoken', 'punchcoin', 'punchswap', 'punchstake',
    'solpunch', 'solbattle', 'solquest', 'solarena',
    'cryptoflip', 'cryptospin', 'cryptoroll', 'cryptodice',
    'stakeland', 'stakeworld', 'stakezone', 'stakeking',
    'coinquest', 'coinarena', 'coinbattle', 'coinwar',
    'mooneth', 'moontoken', 'mooncoin', 'moondefi',
    'megaeth', 'megatoken', 'megacoin', 'megadefi',
    'superstake', 'superswap', 'supermint', 'supernode',
    'rocketeth', 'rockettoken', 'rocketcoin', 'rocketdefi',
    // Generic business/tech that expired often
    'quicksite', 'netpulse', 'webpulse', 'datapulse',
    'techflow', 'codeflow', 'appflow', 'webflow',
    'smartfix', 'quickfix', 'profix', 'netfix',
    'cloudhub', 'datahub', 'techhub', 'webhub',
    'bluelab', 'redlab', 'greenlab', 'goldlab',
    'digitalace', 'techace', 'netace', 'webace',
    'bytestorm', 'datastorm', 'cloudstorm', 'techstorm',
    'fastpoint', 'netpoint', 'webpoint', 'datapoint',
    'turboweb', 'turbonet', 'turboapp', 'turbocloud',
    'pixelcraft', 'pixelforge', 'pixelworks', 'pixellab',
    'studioone', 'studiopro', 'studiohub', 'studiozen',
    'buzzline', 'buzzpoint', 'buzzhub', 'buzzlab',
    'peakflow', 'peaktech', 'peakweb', 'peakdata',
    // Generic lifestyle/entertainment
    'dailymix', 'dailyspot', 'dailyhub', 'dailyzen',
    'luckyspin', 'luckydice', 'luckyflip', 'luckyroll',
    'wildcard', 'wildcards', 'wildgame', 'wildplay',
    'hotdice', 'hotflip', 'hotspin', 'hotroll',
    'coolspot', 'coolhub', 'coolzone', 'coollab',
    'flashgame', 'flashplay', 'flashwin', 'flashbet',
    'stormgame', 'stormplay', 'stormbet', 'stormwin',
    'titanclub', 'titanforce', 'titangroup', 'titanhub',
    'foxhunt', 'foxden', 'foxlair', 'foxclub',
    'wolfpack', 'wolfden', 'wolflair', 'wolfclub',
    'dragonlair', 'dragonclub', 'dragonquest', 'dragonden',
    'piratesden', 'piratecrew', 'pirateclub', 'pirategold',
    // Short punchy domains
    'zenbox', 'vipbox', 'jetbox', 'acebox',
    'zenlab', 'viplab', 'jetlab', 'acelab',
    'mixhub', 'pophub', 'fixhub', 'viphub',
    'runpro', 'fixpro', 'mixpro', 'poppro',
    'buzzpop', 'hotpop', 'coolpop', 'fastpop',
    'snapweb', 'snapnet', 'snapcode', 'snaptech',
    'blitzhub', 'blitzlab', 'blitznet', 'blitzweb',
    'furybet', 'furywin', 'furygame', 'furyplay',
    'novahub', 'novalab', 'novatech', 'novabox',
    'pulsenet', 'pulsetech', 'pulseweb', 'pulsedata',
    'sparklab', 'sparkhub', 'sparknet', 'sparkweb',
    'vibeclub', 'vibezone', 'vibespot', 'vibehub',
    'glowup', 'glowlab', 'glowtech', 'glowhub',
    'rushbet', 'rushwin', 'rushgame', 'rushplay',
  ];
  
  extras.forEach(e => domains.add(`${e}.com`));
  
  return [...domains];
}

// ═══════════════════════════════════════════════════════════════
// Check availability — fast DNS check then RDAP
// ═══════════════════════════════════════════════════════════════

async function fetchT(url, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    clearTimeout(t);
    return r;
  } catch (e) { clearTimeout(t); throw e; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function dnsCheck(domain) {
  try {
    const r = await fetchT(`https://dns.google/resolve?name=${domain}&type=A`);
    const d = await r.json();
    if (d.Answer && d.Answer.length > 0) return 'active';
    if (d.Status === 3) return 'nxdomain'; // Not registered
    if (d.Status === 2) return 'servfail'; // May be suspended
    return 'norecord';
  } catch { return 'error'; }
}

async function rdapCheck(domain) {
  try {
    const r = await fetchT(`https://rdap.org/domain/${domain}`, 10000);
    if (r.status === 404) return { available: true, status: 'available' };
    if (!r.ok) return { available: false, status: 'unknown' };
    const data = await r.json();
    const st = (data.status || []).join(' ').toLowerCase();
    if (st.includes('pendingdelete')) return { available: false, status: 'pending-delete' };
    if (st.includes('redemptionperiod')) return { available: false, status: 'redemption' };
    return { available: false, status: 'registered' };
  } catch { return { available: false, status: 'unknown' }; }
}

// ═══════════════════════════════════════════════════════════════
// Check history for available domains
// ═══════════════════════════════════════════════════════════════

async function getHistory(domain, retries = 2) {
  const h = { age: 0, snaps: 0, firstYear: null, title: null, sslCerts: 0 };
  
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetchT(`https://web.archive.org/cdx/search/cdx?url=${domain}&matchType=domain&output=json&limit=10&fl=timestamp&collapse=timestamp:6`, 12000);
      if (r.status === 429) {
        // Rate limited — wait and retry
        await sleep(3000 * (attempt + 1));
        continue;
      }
      if (r.ok) {
        const text = await r.text();
        if (text.trim().startsWith('[')) {
          const d = JSON.parse(text);
          if (d?.length > 1) {
            h.firstYear = parseInt(d[1][0].substring(0, 4));
            h.snaps = d.length - 1;
            h.age = 2026 - h.firstYear;
          }
        }
      }
      break; // success, stop retrying
    } catch {
      if (attempt < retries) await sleep(2000);
    }
  }
  
  try {
    const r = await fetchT(`https://crt.sh/?q=${domain}&output=json`, 10000);
    if (r.ok) {
      const text = await r.text();
      if (text.trim().startsWith('[')) {
        const c = JSON.parse(text);
        h.sslCerts = c.length;
      }
    }
  } catch {}
  
  if (h.snaps > 0) {
    try {
      const r = await fetchT(`https://web.archive.org/cdx/search/cdx?url=${domain}&matchType=host&output=json&limit=1&fl=timestamp,original&filter=statuscode:200`, 10000);
      if (r.ok) {
        const text = await r.text();
        if (text.trim().startsWith('[')) {
          const d = JSON.parse(text);
          if (d?.length > 1) {
            const pr = await fetchT(`https://web.archive.org/web/${d[1][0]}/${d[1][1]}`, 10000);
            const html = await pr.text();
            const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
            if (m) h.title = m[1].trim().substring(0, 60);
          }
        }
      }
    } catch {}
  }
  
  return h;
}

// ═══════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  DOMAIN HUNTER — Crypto + Generic Domain Availability      ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  const allDomains = generateDomains();
  
  // Split into batches of ~2000
  const batchSize = 2000;
  const start = (BATCH - 1) * batchSize;
  const domains = allDomains.slice(start, start + batchSize);
  const totalBatches = Math.ceil(allDomains.length / batchSize);
  
  console.log(`Generated ${allDomains.length} domain combinations`);
  console.log(`Running batch ${BATCH}/${totalBatches} (domains ${start + 1}-${start + domains.length})\n`);
  
  // ── Phase 1: Fast DNS check in parallel ──
  console.log('━━━ PHASE 1: DNS availability check ━━━\n');
  
  const available = [];
  const nxdomain = [];
  let checked = 0;
  const PARALLEL = 20;
  
  for (let i = 0; i < domains.length; i += PARALLEL) {
    const batch = domains.slice(i, i + PARALLEL);
    const results = await Promise.all(batch.map(async d => {
      const dns = await dnsCheck(d);
      return { domain: d, dns };
    }));
    
    for (const r of results) {
      checked++;
      if (r.dns === 'nxdomain' || r.dns === 'norecord') {
        nxdomain.push(r.domain);
      }
    }
    
    if (checked % 200 === 0 || i + PARALLEL >= domains.length) {
      process.stdout.write(`  Checked ${checked}/${domains.length} — ${nxdomain.length} potentially available\r`);
    }
  }
  
  console.log(`\n\n  DNS check done: ${nxdomain.length}/${checked} domains have no DNS (potentially available)\n`);
  
  if (nxdomain.length === 0) {
    console.log('All domains are registered. Try --batch 2 for different combinations.');
    return;
  }
  
  // ── Phase 2: RDAP confirmation ──
  console.log(`━━━ PHASE 2: RDAP confirmation for ${nxdomain.length} candidates ━━━\n`);
  
  const confirmed = [];
  let rdapChecked = 0;
  
  for (let i = 0; i < nxdomain.length; i += 5) {
    const batch = nxdomain.slice(i, i + 5);
    const results = await Promise.all(batch.map(async d => {
      const rdap = await rdapCheck(d);
      return { domain: d, ...rdap };
    }));
    
    for (const r of results) {
      rdapChecked++;
      if (r.available) {
        confirmed.push(r.domain);
        process.stdout.write(`  ★ AVAILABLE: ${r.domain}\n`);
      } else if (r.status === 'pending-delete') {
        confirmed.push(r.domain);
        process.stdout.write(`  ⏳ PENDING DELETE: ${r.domain}\n`);
      }
    }
    
    if (rdapChecked % 20 === 0) {
      process.stdout.write(`  ... ${rdapChecked}/${nxdomain.length} confirmed, ${confirmed.length} available\n`);
    }
    await sleep(100);
  }
  
  console.log(`\n  Confirmed available: ${confirmed.length}\n`);
  
  if (confirmed.length === 0) {
    console.log('No available domains found in this batch. Try --batch 2.');
    return;
  }
  
  // ── Phase 3: History check ──
  console.log(`━━━ PHASE 3: Checking Wayback/SSL history for ${confirmed.length} domains ━━━\n`);
  
  const results = [];
  for (let i = 0; i < confirmed.length; i++) {
    const d = confirmed[i];
    process.stdout.write(`  [${i + 1}/${confirmed.length}] ${d}...`);
    
    let h;
    try {
      h = await getHistory(d);
    } catch (err) {
      console.log(` ERROR: ${err.message}`);
      h = { age: 0, snaps: 0, firstYear: null, title: null, sslCerts: 0 };
    }
    
    let score = 0;
    const reasons = [];
    if (h.age >= 8) { score += 30; reasons.push(`${h.age}yr old!`); }
    else if (h.age >= 5) { score += 25; reasons.push(`${h.age}yr old`); }
    else if (h.age >= 3) { score += 20; reasons.push(`${h.age}yr`); }
    else if (h.age >= 1) { score += 10; reasons.push(`${h.age}yr`); }
    
    if (h.snaps >= 5) { score += 15; reasons.push(`${h.snaps} snaps`); }
    else if (h.snaps >= 1) { score += 5; reasons.push(`${h.snaps} snap`); }
    
    if (h.sslCerts >= 5) { score += 10; reasons.push(`${h.sslCerts} SSL certs`); }
    else if (h.sslCerts >= 1) { score += 5; reasons.push(`${h.sslCerts} SSL`); }
    
    const len = d.replace('.com', '').length;
    if (len <= 10) { score += 5; reasons.push(`short`); }
    if (h.title) { score += 5; reasons.push(`"${h.title}"`); }
    
    results.push({ domain: d, score, ...h, reasons });
    console.log(` score=${score} ${h.age > 0 ? `(${h.age}yr, ${h.snaps} snaps)` : '(fresh)'}`);
    await sleep(600); // increased delay to avoid rate limits
  }
  
  results.sort((a, b) => b.score - a.score);
  
  // ── Results ──
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  AVAILABLE DOMAINS TO BUY                                  ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  const withHistory = results.filter(r => r.score >= 10);
  const noHistory = results.filter(r => r.score < 10);
  
  if (withHistory.length > 0) {
    console.log(`  🟢 WITH HISTORY (${withHistory.length}) — best picks:\n`);
    for (const r of withHistory) {
      console.log(`  ★ ${r.domain} — Score: ${r.score}`);
      if (r.firstYear) console.log(`    Age: ${r.age}yr (since ${r.firstYear}) | ${r.snaps} snapshots | ${r.sslCerts} SSL certs`);
      if (r.title) console.log(`    Was: "${r.title}"`);
      console.log(`    ${r.reasons.join(' | ')}\n`);
    }
  }
  
  if (noHistory.length > 0) {
    console.log(`  ⚪ FRESH NAMES — no history (${noHistory.length}):\n`);
    // Print in columns
    const cols = 3;
    for (let i = 0; i < noHistory.length; i += cols) {
      const row = noHistory.slice(i, i + cols).map(r => r.domain.padEnd(30)).join('');
      console.log(`    ${row}`);
    }
  }
  
  console.log(`\n  Total available: ${results.length} (${withHistory.length} with history, ${noHistory.length} fresh)`);
  console.log('\n  Register at: NiceNIC ($14.99), Namesilo ($9.95), Porkbun ($9.73)\n');
  
  if (SAVE) {
    const f = `available-domains-batch${BATCH}-${new Date().toISOString().slice(0, 10)}.json`;
    fs.writeFileSync(f, JSON.stringify({ timestamp: new Date().toISOString(), batch: BATCH, totalGenerated: allDomains.length, results }, null, 2));
    console.log(`  Saved to ${f}`);
  }
}

main().catch(e => console.error('Error:', e));
