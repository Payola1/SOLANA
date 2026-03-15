/**
 * Re-decrypt fresh config from punchtokensol.com and properly map ALL strings
 * to confirm the current popup domain is still etherdinner.com
 */
const crypto = require('crypto');
const https = require('https');
const fs = require('fs');

const SALT = "07DDRHv0vwvn8B";

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'));
  if (n === 0n) return '1';
  let e = '';
  while (n > 0n) { e = B58[Number(n % 58n)] + e; n /= 58n; }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) e = '1' + e;
  return e;
}

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': '*/*' },
      timeout: 15000
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

async function main() {
  console.log('=== FRESH CONFIG DECRYPT & PARSE ===\n');
  
  // Fetch fresh config
  const res = await fetch('https://punchtokensol.com/api/config');
  console.log(`Config fetch: HTTP ${res.status}, ${res.body.length} bytes`);
  
  if (res.status !== 200) {
    console.log('FAILED to fetch config');
    return;
  }
  
  // Decrypt
  const key = crypto.createHash('sha256').update('punchtokensol.com' + SALT).digest();
  const iv = res.body.subarray(0, 12);
  const tag = res.body.subarray(res.body.length - 16);
  const ct = res.body.subarray(12, res.body.length - 16);
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const buf = Buffer.concat([decipher.update(ct), decipher.final()]);
  
  console.log(`Decrypted: ${buf.length} bytes\n`);
  
  // Save fresh binary
  fs.writeFileSync('fresh-config-decrypted.bin', buf);
  
  // Full hex dump
  console.log('--- FULL HEX DUMP ---');
  for (let i = 0; i < buf.length; i += 16) {
    const hex = Array.from(buf.subarray(i, Math.min(i+16, buf.length)))
      .map(b => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = Array.from(buf.subarray(i, Math.min(i+16, buf.length)))
      .map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '.').join('');
    console.log(`  ${i.toString(16).padStart(4, '0')}: ${hex.padEnd(48)} ${ascii}`);
  }
  
  // Compare with saved old config
  console.log('\n--- COMPARISON WITH SAVED CONFIG ---');
  try {
    const old = fs.readFileSync('competitor-config-decrypted.bin');
    console.log(`Old config: ${old.length} bytes`);
    console.log(`New config: ${buf.length} bytes`);
    console.log(`Same length: ${old.length === buf.length}`);
    
    if (old.length === buf.length) {
      let diffCount = 0;
      for (let i = 0; i < buf.length; i++) {
        if (old[i] !== buf[i]) {
          console.log(`  DIFF at offset 0x${i.toString(16)}: old=0x${old[i].toString(16).padStart(2,'0')} new=0x${buf[i].toString(16).padStart(2,'0')}`);
          diffCount++;
        }
      }
      console.log(`Total differences: ${diffCount} bytes`);
      if (diffCount === 0) console.log('*** CONFIGS ARE IDENTICAL ***');
    }
  } catch(e) {
    console.log('No saved old config to compare');
  }
  
  // Parse with same logic as parse-config.js
  console.log('\n--- PARSED CONFIG ---');
  console.log('Version:', buf[0]);
  console.log('Flags:', buf[1], buf[2]);
  
  const pk1 = b58(buf.subarray(3, 35));
  const pk2 = b58(buf.subarray(35, 67));
  const pk3 = b58(buf.subarray(67, 99));
  console.log('Key1:', pk1);
  console.log('Key2:', pk2);
  console.log('Key3:', pk3);
  
  // Config bytes 99-128
  console.log('\nConfig bytes 99-128:');
  for (let i = 99; i <= 128; i++) {
    console.log(`  [${i} / 0x${i.toString(16)}] = ${buf[i]} (0x${buf[i].toString(16).padStart(2,'0')})`);
  }
  
  // String fields starting at 0x81 (129)
  console.log('\n--- STRING FIELDS (starting at offset 0x81 = 129) ---');
  let soff = 0x81;
  
  // String 1: denial message
  const denyLen = buf[soff]; soff++;
  console.log(`String 1 length byte at ${soff-1}: ${denyLen}`);
  const denyMsg = buf.subarray(soff, soff + denyLen).toString('utf8'); soff += denyLen;
  console.log(`String 1 (denial): "${denyMsg}"`);
  
  // String 2: popup domain
  const domLen = buf[soff]; soff++;
  console.log(`\nString 2 length byte at ${soff-1}: ${domLen}`);
  const domain = buf.subarray(soff, soff + domLen).toString('utf8'); soff += domLen;
  console.log(`String 2 (popup domain): "${domain}"`);
  
  // String 3: token symbol
  const tokLen = buf[soff]; soff++;
  console.log(`\nString 3 length byte at ${soff-1}: ${tokLen}`);
  const tokSym = buf.subarray(soff, soff + tokLen).toString('utf8'); soff += tokLen;
  console.log(`String 3 (token symbol): "${tokSym}"`);
  
  // Remaining
  console.log(`\n--- REMAINING (offset ${soff} / 0x${soff.toString(16)}) ---`);
  const rest = buf.subarray(soff);
  console.log(`Remaining: ${rest.length} bytes`);
  console.log(`Hex: ${rest.toString('hex')}`);
  if (rest.length >= 33) {
    console.log(`Flag: ${rest[0]}`);
    console.log(`Pubkey 4: ${b58(rest.subarray(1, 33))}`);
  }
  
  // Now scan ALL printable strings in the entire buffer
  console.log('\n--- ALL PRINTABLE STRINGS (min 3 chars) ---');
  let curr = '';
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b >= 32 && b <= 126) {
      curr += String.fromCharCode(b);
    } else {
      if (curr.length >= 3) console.log(`  [0x${(i - curr.length).toString(16).padStart(4,'0')}] "${curr}"`);
      curr = '';
    }
  }
  if (curr.length >= 3) console.log(`  [0x${(buf.length - curr.length).toString(16).padStart(4,'0')}] "${curr}"`);
  
  // Check if `efficient-firewall.sbs` appears anywhere
  console.log('\n--- SEARCHING FOR "efficient-firewall.sbs" ---');
  const needle = 'efficient-firewall.sbs';
  const idx = buf.toString('utf8').indexOf(needle);
  if (idx >= 0) {
    console.log(`FOUND at byte offset ${idx} (0x${idx.toString(16)})`);
  } else {
    console.log('NOT FOUND in decrypted config');
  }
  
  // Also search for etherdinner
  const idx2 = buf.toString('utf8').indexOf('etherdinner');
  if (idx2 >= 0) {
    console.log(`"etherdinner" FOUND at byte offset ${idx2} (0x${idx2.toString(16)})`);
  } else {
    console.log('"etherdinner" NOT FOUND');
  }
}

main().catch(e => console.error('Error:', e.message));
