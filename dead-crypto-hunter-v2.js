const dns = require('dns').promises;
const https = require('https');
const fs = require('fs');

// FLAGGED - skip these (lawsuits, SEC, FBI, major news)
const FLAGGED = [
  'ftx', 'alameda', 'celsius', 'terra-luna', 'terraluna', 'three-arrows', 'threearrows',
  'voyager', 'blockfi', 'mango-markets', 'mangomarkets', 'wormhole', 'olympusdao',
  'mt-gox', 'mtgox', 'bitgrail', 'quadrigacx', 'cryptopia',
];

// Small dead projects nobody cares about
const OBSCURE_DEAD = [
  'ironfinance', 'swerve-finance', 'swervefinance', 'grim-finance', 'grimfinance',
  'popsicle-finance', 'popsiclefinance', 'polonidex', 'rari-capital', 'raricapital',
  'harvest-finance', 'harvestfinance', 'cream-finance', 'creamfinance',
  'badger-dao', 'badgerdao', 'vulcan-forged', 'vulcanforged',
  'beanstalk-farms', 'beanstalkfarms', 'babel-finance', 'babelfinance',
  'hodlnaut', 'zipmex', 'vauld-crypto', 'vauldcrypto', 'cashio-dollar', 'cashiodollar',
  'safemars', 'safegalaxy', 'safeearth', 'moontoken', 'moonpirate',
  'bonfire-token', 'bonfiretoken', 'aquagoat', 'fairsafe',
  'polywhale', 'merlinlab', 'merlin-lab', 'belt-finance', 'beltfinance',
  'bunny-finance', 'bunnyfinance', 'autoshark', 'jetswap', 'cafeswap',
  'goosedefi', 'pantherswap', 'dinoswap', 'cryptoblades',
  'nftart-finance', 'nftartfinance', 'saturna-token', 'saturnatoken',
  'pig-finance', 'pigfinance', 'dragonslair', 'bartertrade',
  'tomb-finance', 'tombfinance', 'based-finance', 'basedfinance',
  'solidex', 'spirit-swap', 'spiritswap', 'paint-swap', 'paintswap',
  'spooky-swap', 'spookyswap', 'dfyn-network', 'dfynnetwork',
  'polycat-finance', 'polycatfinance', 'cometh-swap', 'comethswap',
];

// Generic crypto-adjacent names (the good stuff - like what competitor uses)
const GENERIC = [
  // DeFi sounding
  'swapzone', 'yieldvault', 'stakepools', 'liquidswap', 'flashlend',
  'defipool', 'farmchain', 'yieldcraft', 'stakecraft', 'poolcraft',
  'swapcraft', 'lendcraft', 'vaultcraft', 'bridgecraft', 'chaincraft',
  'defiforge', 'yieldforge', 'stakeforge', 'swapforge', 'lendforge',
  'chainpulse', 'definode', 'yieldnode', 'stakenode', 'swapnode',
  'chainvault', 'defivault', 'yieldgate', 'stakegate', 'swapgate',
  // Exchange sounding
  'tradeaxis', 'swapaxis', 'coinaxis', 'tokenaxis', 'cryptoaxis',
  'tradeprime', 'swapprime', 'coinprime', 'tokenprime',
  'tradecore', 'swapcore', 'coincore', 'tokencore',
  'tradeedge', 'swapedge', 'coinedge', 'tokenedge',
  'tradelink', 'swaplink', 'coinlink', 'tokenlink',
  // Web3/chain sounding
  'chainplex', 'webplex', 'nodeplex', 'netplex',
  'chainsync', 'websync', 'nodesync', 'netsync',
  'chainlabs', 'weblabs', 'nodelabs', 'netlabs',
  'chainbase', 'webbase', 'nodebase', 'netbase',
  'chainport', 'webport', 'nodeport', 'netport',
  // Finance/fintech sounding
  'finpulse', 'finvault', 'fincraft', 'finforge', 'finnode',
  'capitalflow', 'capitalpulse', 'capitaledge', 'capitalprime',
  'assetflow', 'assetgate', 'assetpulse', 'assetforge',
  'fundgate', 'fundpulse', 'fundforge', 'fundvault',
  // Neutral tech
  'nexuslabs', 'apexlabs', 'vertexlabs', 'zenithnet',
  'prismnet', 'echonet', 'pulsenet', 'novachain',
  'orbitalnet', 'spectranet', 'quantumgate', 'fusiongate',
];

const TLDS = ['.finance', '.io', '.network', '.com'];

function makeDomains(names) {
  const domains = [];
  for (const name of names) {
    const clean = name.replace(/[^a-z0-9-]/g, '');
    for (const tld of TLDS) {
      domains.push(clean + tld);
    }
  }
  return [...new Set(domains)];
}

async function checkDNS(domain) {
  try {
    await dns.resolve4(domain);
    return true; // has records = registered
  } catch {
    return false; // no records = likely available
  }
}

function rdapCheck(domain) {
  return new Promise((resolve) => {
    const tld = domain.split('.').pop();
    const servers = {
      'com': 'rdap.verisign.com/com/v1/domain/',
      'io': 'rdap.nic.io/domain/',
      'finance': 'rdap.donuts.co/rdap/domain/',
      'network': 'rdap.donuts.co/rdap/domain/',
    };
    const server = servers[tld];
    if (!server) return resolve(null);
    
    const req = https.get(`https://${server}${domain}`, { timeout: 10000 }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode === 404 || res.statusCode === 400) {
          resolve({ available: true });
        } else if (res.statusCode === 200) {
          try {
            const j = JSON.parse(data);
            const exp = j.events?.find(e => e.eventAction === 'expiration')?.eventDate;
            const reg = j.events?.find(e => e.eventAction === 'registration')?.eventDate;
            const registrar = j.entities?.[0]?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3] || '?';
            resolve({ available: false, registrar, expires: exp?.split('T')[0], registered: reg?.split('T')[0] });
          } catch { resolve({ available: false }); }
        } else {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

function waybackCheck(domain) {
  return new Promise((resolve) => {
    const url = `https://web.archive.org/cdx/search/cdx?url=${domain}&output=json&fl=timestamp,statuscode&collapse=timestamp:6`;
    const req = https.get(url, { timeout: 12000 }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(data);
          if (j.length > 1) {
            const rows = j.slice(1);
            const first = rows[0][0].substring(0, 4);
            const last = rows[rows.length - 1][0].substring(0, 4);
            resolve({ snapshots: rows.length, firstYear: first, lastYear: last });
          } else {
            resolve({ snapshots: 0 });
          }
        } catch { resolve({ snapshots: 0 }); }
      });
    });
    req.on('error', () => resolve({ snapshots: 0 }));
    req.on('timeout', () => { req.destroy(); resolve({ snapshots: 0 }); });
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  // Build domain lists
  const deadDomains = makeDomains(OBSCURE_DEAD);
  const genericDomains = makeDomains(GENERIC);
  const allDomains = [...deadDomains, ...genericDomains];
  
  console.log('🔍 Domain Hunter v2 — Dead Crypto + Generic');
  console.log(`   Dead projects: ${OBSCURE_DEAD.length} names → ${deadDomains.length} domains`);  
  console.log(`   Generic names: ${GENERIC.length} names → ${genericDomains.length} domains`);
  console.log(`   Total: ${allDomains.length} to check\n`);

  // Phase 1: Fast DNS check
  console.log('═══ Phase 1: DNS check ═══\n');
  const noDNS = [];
  const BATCH = 20;
  
  for (let i = 0; i < allDomains.length; i += BATCH) {
    const batch = allDomains.slice(i, i + BATCH);
    const results = await Promise.all(batch.map(async d => ({ d, reg: await checkDNS(d) })));
    
    for (const { d, reg } of results) {
      if (!reg) noDNS.push(d);
    }
    
    if ((i + BATCH) % 200 === 0 || i + BATCH >= allDomains.length) {
      process.stdout.write(`  [${Math.min(i + BATCH, allDomains.length)}/${allDomains.length}] ${noDNS.length} available\n`);
    }
    await sleep(100);
  }
  
  console.log(`\n✅ Phase 1: ${noDNS.length} domains with no DNS\n`);

  // Phase 2: RDAP confirm (skip .io — their RDAP times out)
  console.log('═══ Phase 2: RDAP confirm ═══\n');
  const confirmed = [];
  
  for (const domain of noDNS) {
    const tld = domain.split('.').pop();
    if (tld === 'io') {
      // .io RDAP is unreliable, keep if no DNS
      confirmed.push(domain);
      continue;
    }
    
    const r = await rdapCheck(domain);
    if (r === null || r.available) {
      confirmed.push(domain);
    }
    // Tiny delay for non-.io
    await sleep(150);
  }
  
  console.log(`✅ Phase 2: ${confirmed.length} confirmed\n`);

  // Save Phase 2 results immediately
  const phase2Data = confirmed.map(d => {
    const type = OBSCURE_DEAD.some(n => d.startsWith(n.replace(/-/g, ''))) || 
                 OBSCURE_DEAD.some(n => d.startsWith(n)) ? 'dead-crypto' : 'generic';
    return { domain: d, type };
  });
  fs.writeFileSync('domain-phase2.json', JSON.stringify(phase2Data, null, 2));
  console.log(`💾 Saved phase 2 to domain-phase2.json\n`);

  // Phase 3: Wayback history (with retry + save)
  console.log('═══ Phase 3: Wayback history ═══\n');
  const results = [];
  
  for (let i = 0; i < confirmed.length; i++) {
    const domain = confirmed[i];
    let wb = { snapshots: 0 };
    try {
      wb = await waybackCheck(domain);
    } catch (e) {
      // swallow — mark as 0 snapshots
    }
    const type = OBSCURE_DEAD.some(n => domain.startsWith(n.replace(/-/g, ''))) || 
                 OBSCURE_DEAD.some(n => domain.startsWith(n)) ? 'dead-crypto' : 'generic';
    
    results.push({ domain, ...wb, type });
    
    if (wb.snapshots > 0) {
      console.log(`  ⭐ ${domain} — ${wb.snapshots} snaps (${wb.firstYear}-${wb.lastYear}) [${type}]`);
    }
    
    await sleep(600);
    
    if ((i + 1) % 50 === 0) {
      console.log(`  ... ${i + 1}/${confirmed.length} checked`);
      // Save intermediate results
      fs.writeFileSync('domain-results.json', JSON.stringify(results, null, 2));
    }
  }
  
  // Save final
  fs.writeFileSync('domain-results.json', JSON.stringify(results, null, 2));
  
  // Final report
  console.log('\n═══════════════════════════════════════════');
  console.log('📋 FINAL RESULTS');
  console.log('═══════════════════════════════════════════\n');
  
  const withHistory = results.filter(r => r.snapshots > 0).sort((a, b) => b.snapshots - a.snapshots);
  const noHistory = results.filter(r => r.snapshots === 0);
  
  if (withHistory.length > 0) {
    console.log(`⭐ WITH HISTORY (${withHistory.length}):\n`);
    console.log('   Domain                          | Snaps | Years      | Type');
    console.log('   ────────────────────────────────┼───────┼────────────┼──────────');
    for (const r of withHistory) {
      const pad = r.domain.padEnd(33);
      console.log(`   ${pad}| ${String(r.snapshots).padStart(5)} | ${r.firstYear}-${r.lastYear}    | ${r.type}`);
    }
  }
  
  console.log(`\n📦 NO HISTORY BUT AVAILABLE (${noHistory.length}):\n`);
  
  // Group by TLD
  for (const tld of TLDS) {
    const group = noHistory.filter(r => r.domain.endsWith(tld));
    if (group.length > 0) {
      console.log(`   ${tld}: ${group.map(r => r.domain).join(', ')}`);
    }
  }
  
  console.log(`\n📊 Total: ${results.length} available (${withHistory.length} with history)`);
}

main().catch(console.error);
