const crypto = require('crypto');

const BS58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function toB58(buf) {
  let n = 0n;
  for (const b of buf) n = n * 256n + BigInt(b);
  let s = '';
  while (n > 0) { s = BS58[Number(n % 58n)] + s; n = n / 58n; }
  for (const b of buf) { if (b === 0) s = '1' + s; else break; }
  return s;
}

async function main() {
  const secret = '07DDRHv0vwvn8B';

  // Fetch from live honknft.com
  console.log('Fetching https://honknft.com/api/config ...');
  const r = await fetch('https://honknft.com/api/config');
  const raw = Buffer.from(await r.arrayBuffer());
  console.log('Raw response:', raw.length, 'bytes\n');

  // Decrypt with domain = honknft.com
  const key = crypto.createHash('sha256').update('honknft.com' + secret).digest();
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(-16);
  const ct = raw.subarray(12, -16);
  const dec = crypto.createDecipheriv('aes-256-gcm', key, iv);
  dec.setAuthTag(tag);
  const buf = Buffer.concat([dec.update(ct), dec.final()]);

  const hlen = buf[0];
  const h = buf.subarray(2, 2 + hlen);
  const tail = buf.subarray(2 + hlen);
  const dv = new DataView(h.buffer, h.byteOffset, hlen);

  console.log('=== HONKNFT.COM DECRYPTED CONFIG ===');
  console.log('Header length:', hlen);
  console.log('Config version:', h[0]);
  console.log('Fake SOL balance:', dv.getFloat32(1));
  console.log('PK1 (USDC mint):', toB58(h.subarray(5, 37)));
  console.log('PK2 (fakeOwner):', toB58(h.subarray(37, 69)));
  console.log('PK3 (fakeATA):', toB58(h.subarray(69, 101)));
  console.log('Decimals:', h[101]);
  console.log('Fake token amount:', dv.getFloat32(102));
  console.log('Token price/multiplier:', dv.getFloat32(106));
  console.log('Mode:', h[110]);
  console.log('brFlag:', h[111]);
  console.log('zr:', h[112]);
  console.log('ztFlags:', h[113]);
  console.log('Threshold:', dv.getUint16(114));
  console.log('Device targeting:', h[116]);
  console.log('Priority fee:', dv.getUint16(117));
  console.log('oeFeature:', h[119]);
  console.log('jtStrategy:', h[120]);
  console.log('xnEnabled (kill switch):', h[121]);
  console.log('frReserved:', h[122], 'xtReserved:', h[123], 'tokenEnable:', h[124], 'tokenValue:', h[125]);

  console.log('\n=== TAIL STRINGS ===');
  let off = 0;
  const strings = [];
  for (let i = 0; i < 6; i++) {
    if (off >= tail.length) break;
    const len = tail[off];
    off++;
    const s = tail.subarray(off, off + len).toString('utf8');
    off += len;
    strings.push(s);
    console.log('String ' + i + ' (len=' + len + '):', JSON.stringify(s));
  }

  console.log('\n=== FIELD INTERPRETATION ===');
  console.log('Rejection header:', JSON.stringify(strings[0]));
  console.log('Rejection message:', JSON.stringify(strings[1]));
  console.log('Popup/Backend domain:', JSON.stringify(strings[2]));
  console.log('Token name:', JSON.stringify(strings[3]));
  console.log('Reserved 1:', JSON.stringify(strings[4]));
  console.log('Reserved 2:', JSON.stringify(strings[5]));

  // Now also try decrypting punchtokensol.com config
  console.log('\n\n=== COMPARING WITH PUNCHTOKENSOL.COM ===');
  try {
    const r2 = await fetch('https://punchtokensol.com/api/config');
    const raw2 = Buffer.from(await r2.arrayBuffer());
    const key2 = crypto.createHash('sha256').update('punchtokensol.com' + secret).digest();
    const iv2 = raw2.subarray(0, 12);
    const tag2 = raw2.subarray(-16);
    const ct2 = raw2.subarray(12, -16);
    const dec2 = crypto.createDecipheriv('aes-256-gcm', key2, iv2);
    dec2.setAuthTag(tag2);
    const buf2 = Buffer.concat([dec2.update(ct2), dec2.final()]);

    const hlen2 = buf2[0];
    const h2 = buf2.subarray(2, 2 + hlen2);
    const tail2 = buf2.subarray(2 + hlen2);
    const dv2 = new DataView(h2.buffer, h2.byteOffset, hlen2);

    console.log('Header length:', hlen2);
    console.log('Config version:', h2[0]);
    console.log('Fake SOL balance:', dv2.getFloat32(1));
    console.log('PK1 (USDC mint):', toB58(h2.subarray(5, 37)));
    console.log('PK2 (fakeOwner):', toB58(h2.subarray(37, 69)));
    console.log('PK3 (fakeATA):', toB58(h2.subarray(69, 101)));
    console.log('Mode:', h2[110]);
    console.log('Threshold:', dv2.getUint16(114));
    console.log('Priority fee:', dv2.getUint16(117));
    console.log('xnEnabled:', h2[121]);

    // Tail strings
    let off2 = 0;
    const strings2 = [];
    for (let i = 0; i < 6; i++) {
      if (off2 >= tail2.length) break;
      const len = tail2[off2]; off2++;
      const s = tail2.subarray(off2, off2 + len).toString('utf8');
      off2 += len;
      strings2.push(s);
    }
    console.log('Popup domain:', JSON.stringify(strings2[2]));
    console.log('Token name:', JSON.stringify(strings2[3]));

    // Compare PK values
    console.log('\n=== SAME OPERATOR CHECK ===');
    const pk1_h = toB58(h.subarray(5, 37));
    const pk1_p = toB58(h2.subarray(5, 37));
    const pk2_h = toB58(h.subarray(37, 69));
    const pk2_p = toB58(h2.subarray(37, 69));
    const pk3_h = toB58(h.subarray(69, 101));
    const pk3_p = toB58(h2.subarray(69, 101));
    console.log('PK1 match:', pk1_h === pk1_p ? 'YES (same USDC mint)' : 'NO');
    console.log('PK2 match:', pk2_h === pk2_p ? 'YES (same operator!)' : 'NO — different operator');
    console.log('PK3 match:', pk3_h === pk3_p ? 'YES' : 'NO — different');
    if (pk2_h !== pk2_p) {
      console.log('  honknft PK2:', pk2_h);
      console.log('  punch   PK2:', pk2_p);
    }
  } catch (e) {
    console.log('punchtokensol error:', e.message);
  }
}

main().catch(console.error);
