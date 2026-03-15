#!/usr/bin/env node
/**
 * Quick History Checker
 * Reads available domains from hunt-output.txt, checks Wayback/SSL 
 * history with fast timeouts and NO retries. Skips on any error.
 */

const fs = require('fs');

// Extract available domains from hunt output
const raw = fs.readFileSync('hunt-output.txt', 'utf8');
const matches = raw.match(/AVAILABLE: (\S+)/g) || [];
const domains = [...new Set(matches.map(m => m.replace('AVAILABLE: ', '').trim()))];

console.log(`\nFound ${domains.length} available domains to check\n`);

// Also extract any Phase 3 results already done
const doneMatches = raw.match(/\[\d+\/\d+\] (\S+)\.\.\. score=(\d+)/g) || [];
const alreadyDone = new Set();
const existingResults = [];
for (const m of doneMatches) {
  const parts = m.match(/\[\d+\/\d+\] (\S+)\.\.\. score=(\d+)/);
  if (parts) {
    alreadyDone.add(parts[1]);
    existingResults.push({ domain: parts[1], score: parseInt(parts[2]) });
  }
}
console.log(`Already checked: ${alreadyDone.size} domains from previous run`);

const remaining = domains.filter(d => !alreadyDone.has(d));
console.log(`Remaining to check: ${remaining.length}\n`);

async function fetchT(url, ms = 5000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    clearTimeout(t);
    return r;
  } catch (e) { clearTimeout(t); throw e; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getHistoryFast(domain) {
  const h = { age: 0, snaps: 0, firstYear: null, sslCerts: 0, title: null };
  
  // Wayback check - short timeout, no retry
  try {
    const r = await fetchT(`https://web.archive.org/cdx/search/cdx?url=${domain}&matchType=domain&output=json&limit=10&fl=timestamp&collapse=timestamp:6`, 6000);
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
  } catch {}
  
  // SSL cert count - short timeout
  try {
    const r = await fetchT(`https://crt.sh/?q=${domain}&output=json`, 5000);
    if (r.ok) {
      const text = await r.text();
      if (text.trim().startsWith('[')) {
        h.sslCerts = JSON.parse(text).length;
      }
    }
  } catch {}
  
  return h;
}

async function main() {
  const allResults = [...existingResults];
  
  // Check remaining domains in parallel batches of 3
  const BATCH = 3;
  for (let i = 0; i < remaining.length; i += BATCH) {
    const batch = remaining.slice(i, i + BATCH);
    const results = await Promise.all(batch.map(async domain => {
      const h = await getHistoryFast(domain);
      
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
      
      const len = domain.replace('.com', '').length;
      if (len <= 10) { score += 5; reasons.push('short'); }
      
      return { domain, score, ...h, reasons };
    }));
    
    for (const r of results) {
      allResults.push(r);
      const tag = r.age > 0 ? `(${r.age}yr, ${r.snaps} snaps)` : '(fresh)';
      process.stdout.write(`  [${allResults.length - existingResults.length + alreadyDone.size}/${domains.length}] ${r.domain}... score=${r.score} ${tag}\n`);
    }
    
    await sleep(300);
  }
  
  // Sort by score
  allResults.sort((a, b) => b.score - a.score);
  
  // Print results
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  AVAILABLE DOMAINS — SORTED BY HISTORY SCORE               ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  const withHistory = allResults.filter(r => r.score >= 10);
  const fresh = allResults.filter(r => r.score < 10);
  
  if (withHistory.length > 0) {
    console.log(`  🟢 WITH HISTORY (${withHistory.length}) — best picks to buy:\n`);
    for (const r of withHistory) {
      const details = [];
      if (r.firstYear) details.push(`since ${r.firstYear} (${r.age}yr)`);
      if (r.snaps) details.push(`${r.snaps} Wayback snapshots`);
      if (r.sslCerts) details.push(`${r.sslCerts} SSL certs`);
      console.log(`  ★ ${r.domain.padEnd(30)} Score: ${r.score}  ${details.join(' | ')}`);
    }
  }
  
  console.log(`\n  ⚪ FRESH NAMES — never registered (${fresh.length}):\n`);
  const cols = 3;
  for (let i = 0; i < Math.min(fresh.length, 60); i += cols) {
    const row = fresh.slice(i, i + cols).map(r => r.domain.padEnd(30)).join('');
    console.log(`    ${row}`);
  }
  if (fresh.length > 60) console.log(`    ... and ${fresh.length - 60} more`);
  
  console.log(`\n  TOTAL: ${allResults.length} available domains (${withHistory.length} with history, ${fresh.length} fresh)`);
  console.log('  Register at: NiceNIC ($14.99), Namesilo ($9.95), Porkbun ($9.73)\n');
  
  // Save
  const fname = `available-domains-${new Date().toISOString().slice(0, 10)}.json`;
  fs.writeFileSync(fname, JSON.stringify({ 
    timestamp: new Date().toISOString(), 
    total: allResults.length,
    withHistory: withHistory.length,
    fresh: fresh.length,
    results: allResults 
  }, null, 2));
  console.log(`  Saved to ${fname}\n`);
}

main().catch(e => console.error('Error:', e.message));
