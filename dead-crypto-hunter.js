const dns = require('dns').promises;
const https = require('https');

// Dead/failed crypto projects, defunct DeFi protocols, abandoned tokens
// Sources: known rugs, dead ICOs, failed DeFi, shut down exchanges
const DEAD_PROJECTS = [
  // Failed DeFi protocols
  'ironfinance', 'wonderland-money', 'olympusdao', 'klima-dao', 'invictus-capital',
  'anchor-protocol', 'terra-luna', 'celsius-network', 'voyager-digital', 'blockfi-lending',
  'ftx-exchange', 'alameda-research', 'three-arrows', 'babel-finance', 'hodlnaut',
  'zipmex', 'vauld-crypto', 'mango-markets', 'cashio-dollar', 'wormhole-bridge',
  'beanstalk-farms', 'rari-capital', 'harvest-finance', 'cream-finance', 'badger-dao',
  'vulcan-forged', 'grim-finance', 'popsicle-finance', 'polonidex', 'swerve-finance',
  
  // Dead tokens / rugged projects
  'safemars', 'safegalaxy', 'safeearth', 'safespace-token', 'moontoken',
  'elongate-crypto', 'cummies-token', 'pig-finance', 'fairsafe', 'bonfire-token',
  'aquagoat', 'moonpirate', 'refinable-token', 'nftart-finance', 'saturna-token',
  'useless-crypto', 'fairmoon-token', 'bartertrade', 'dragonslair', 'cryptoblades',
  'polywhale', 'merlin-lab', 'impossiblefinance', 'belt-finance', 'bunny-finance',
  'autoshark', 'jetswap', 'cafeswap', 'goosedefi', 'pantherswap',
  
  // Defunct exchanges / platforms
  'cryptopia-exchange', 'bitgrail', 'quadrigacx', 'mt-gox', 'btc-exchange',
  'yobit-exchange', 'tradesatoshi', 'cryptobridge', 'etherdelta', 'forkdelta',
  'bancor-network', 'switchdex', 'idex-market', 'oasis-trade', 'deversifi',
  
  // Dead L1/L2 chains
  'basis-cash', 'empty-set-dollar', 'dynamic-set-dollar', 'mithcash', 'seigniorage',
  'tomb-finance', 'fantom-tomb', 'based-finance', 'magik-finance', 'ripae-finance',
  'solidex', 'solidly-exchange', 'spirit-swap', 'paint-swap', 'morpheus-swap',
  'spooky-swap', 'dfyn-network', 'polycat-finance', 'dinoswap', 'cometh-swap',
  
  // Failed NFT / GameFi
  'cryptozoo', 'pixelmon-nft', 'frosties-nft', 'squiggles-nft', 'evolved-apes',
  'mekaverse', 'iconics-nft', 'big-daddy-ape', 'baller-ape', 'solana-towers',
  'aurory-game', 'defi-kingdoms', 'crabada-game', 'pegaxy-game', 'thetan-arena',
  'elfin-kingdom', 'monsterra-game', 'kryptomon', 'dotmoovs', 'rainmaker-games',
];

// Clean name → domain variations
function generateDomains(name) {
  const clean = name.replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-');
  const noDash = clean.replace(/-/g, '');
  const tlds = ['.finance', '.io', '.network', '.com'];
  
  const domains = new Set();
  for (const tld of tlds) {
    domains.add(clean + tld);
    if (noDash !== clean) domains.add(noDash + tld);
  }
  return [...domains];
}

// Check if domain has DNS records
async function checkDNS(domain) {
  try {
    const records = await dns.resolve4(domain);
    return { registered: true, ips: records };
  } catch (e) {
    if (e.code === 'ENOTFOUND' || e.code === 'ENODATA') {
      return { registered: false };
    }
    return { registered: 'unknown', error: e.code };
  }
}

// RDAP check for registration status
function rdapCheck(domain) {
  return new Promise((resolve) => {
    const tld = domain.split('.').pop();
    
    // RDAP servers by TLD
    const rdapServers = {
      'com': 'rdap.verisign.com/com/v1/domain/',
      'io': 'rdap.nic.io/domain/',
      'finance': 'rdap.donuts.co/rdap/domain/',
      'network': 'rdap.donuts.co/rdap/domain/',
      'exchange': 'rdap.donuts.co/rdap/domain/',
      'org': 'rdap.org/domain/',
      'xyz': 'rdap.nic.xyz/domain/',
      'co': 'rdap.nic.co/domain/',
    };
    
    const server = rdapServers[tld];
    if (!server) return resolve({ available: 'unknown', reason: 'no RDAP server' });
    
    const url = `https://${server}${domain}`;
    const req = https.get(url, { timeout: 8000 }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode === 404 || res.statusCode === 400) {
          resolve({ available: true });
        } else if (res.statusCode === 200) {
          try {
            const j = JSON.parse(data);
            const events = j.events || [];
            const expiry = events.find(e => e.eventAction === 'expiration');
            const reg = events.find(e => e.eventAction === 'registration');
            resolve({ 
              available: false, 
              registrar: j.entities?.[0]?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3] || 'unknown',
              expires: expiry?.eventDate,
              registered: reg?.eventDate,
              status: j.status
            });
          } catch {
            resolve({ available: false });
          }
        } else {
          resolve({ available: 'unknown', reason: `HTTP ${res.statusCode}` });
        }
      });
    });
    req.on('error', () => resolve({ available: 'unknown', reason: 'request failed' }));
    req.on('timeout', () => { req.destroy(); resolve({ available: 'unknown', reason: 'timeout' }); });
  });
}

// Wayback quick check
function waybackCheck(domain) {
  return new Promise((resolve) => {
    const url = `https://web.archive.org/cdx/search/cdx?url=${domain}&output=json&limit=1&fl=timestamp`;
    const req = https.get(url, { timeout: 8000 }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(data);
          if (j.length > 1) {
            const ts = j[1][0];
            const year = ts.substring(0, 4);
            resolve({ hasHistory: true, firstSeen: year });
          } else {
            resolve({ hasHistory: false });
          }
        } catch {
          resolve({ hasHistory: false });
        }
      });
    });
    req.on('error', () => resolve({ hasHistory: false }));
    req.on('timeout', () => { req.destroy(); resolve({ hasHistory: false }); });
  });
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  console.log('🔍 Dead Crypto Domain Hunter');
  console.log(`📋 ${DEAD_PROJECTS.length} dead projects loaded\n`);
  
  // Generate all domain variations
  const allDomains = [];
  for (const project of DEAD_PROJECTS) {
    allDomains.push(...generateDomains(project));
  }
  console.log(`🌐 ${allDomains.length} domain variations to check\n`);
  
  const available = [];
  const withHistory = [];
  let checked = 0;
  
  // Phase 1: DNS check (fast)
  console.log('═══ Phase 1: DNS availability check ═══\n');
  
  const BATCH = 15;
  for (let i = 0; i < allDomains.length; i += BATCH) {
    const batch = allDomains.slice(i, i + BATCH);
    const results = await Promise.all(batch.map(async (domain) => {
      const dns = await checkDNS(domain);
      return { domain, dns };
    }));
    
    for (const { domain, dns } of results) {
      checked++;
      if (!dns.registered) {
        available.push(domain);
        process.stdout.write(`  ✅ ${domain} — AVAILABLE\n`);
      }
    }
    
    if ((i + BATCH) % 150 === 0 || i + BATCH >= allDomains.length) {
      console.log(`  ... ${Math.min(checked, allDomains.length)}/${allDomains.length} checked, ${available.length} available so far`);
    }
    
    await sleep(200);
  }
  
  console.log(`\n📊 Phase 1 done: ${available.length} domains with no DNS records\n`);
  
  if (available.length === 0) {
    console.log('No available domains found.');
    return;
  }
  
  // Phase 2: RDAP confirm availability
  console.log('═══ Phase 2: RDAP registration check ═══\n');
  
  const confirmed = [];
  for (let i = 0; i < available.length; i++) {
    const domain = available[i];
    const rdap = await rdapCheck(domain);
    
    if (rdap.available === true) {
      confirmed.push(domain);
      console.log(`  ✅ ${domain} — CONFIRMED AVAILABLE`);
    } else if (rdap.available === false) {
      console.log(`  ❌ ${domain} — registered (${rdap.registrar || 'unknown'}, expires ${rdap.expires || '?'})`);
    } else {
      // Unknown = might be available, keep it
      confirmed.push(domain);
      console.log(`  ❓ ${domain} — ${rdap.reason} (keeping)`);
    }
    
    await sleep(300);
  }
  
  console.log(`\n📊 Phase 2 done: ${confirmed.length} confirmed available\n`);
  
  if (confirmed.length === 0) {
    console.log('No confirmed available domains.');
    return;
  }
  
  // Phase 3: Wayback history check
  console.log('═══ Phase 3: Wayback history check ═══\n');
  
  for (let i = 0; i < confirmed.length; i++) {
    const domain = confirmed[i];
    const wb = await waybackCheck(domain);
    
    if (wb.hasHistory) {
      withHistory.push({ domain, firstSeen: wb.firstSeen });
      console.log(`  ⭐ ${domain} — has history (first seen: ${wb.firstSeen})`);
    } else {
      console.log(`  ○  ${domain} — no history`);
    }
    
    await sleep(500);
  }
  
  // Results
  console.log('\n═══════════════════════════════════════════');
  console.log('📋 RESULTS');
  console.log('═══════════════════════════════════════════\n');
  
  if (withHistory.length > 0) {
    console.log(`⭐ AVAILABLE WITH HISTORY (${withHistory.length}):`);
    withHistory.sort((a, b) => a.firstSeen - b.firstSeen);
    withHistory.forEach(d => console.log(`   ${d.domain} — first seen: ${d.firstSeen}`));
  }
  
  console.log(`\n📦 ALL AVAILABLE (${confirmed.length}):`);
  confirmed.forEach(d => console.log(`   ${d}`));
  
  console.log(`\n💡 Best picks: domains with .finance/.io/.com TLD + oldest history`);
}

main().catch(console.error);
