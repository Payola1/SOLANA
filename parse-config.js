const fs = require('fs');
const buf = fs.readFileSync('competitor-config-decrypted.bin');

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'));
  if (n === 0n) return '1';
  let e = '';
  while (n > 0n) { e = B58[Number(n % 58n)] + e; n /= 58n; }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) e = '1' + e;
  return e;
}

console.log('=== COMPETITOR CONFIG (punchtokensol.com) ===\n');

// Header
console.log('--- HEADER ---');
console.log('Version byte:     ' + buf[0] + ' (0x7e = 126)');
console.log('Flag byte[1]:     ' + buf[1]);
console.log('Flag byte[2]:     ' + buf[2]);

// 3 drain wallet pubkeys (32 bytes each)
console.log('\n--- DRAIN WALLETS ---');
const pk1 = b58(buf.subarray(3, 35));
const pk2 = b58(buf.subarray(35, 67));
const pk3 = b58(buf.subarray(67, 99));
console.log('Wallet 1 (key1):  ' + pk1);
console.log('Wallet 2 (key2):  ' + pk2);
console.log('Wallet 3 (key3):  ' + pk3);

// Config bytes (offset 99-128)
console.log('\n--- CONFIG BYTES (99-128) ---');
for (let i = 99; i <= 128; i++) {
  const hex = buf[i].toString(16).padStart(2, '0');
  console.log('  [' + i + ' / 0x' + i.toString(16) + ']  ' + buf[i].toString().padStart(3) + '  0x' + hex);
}

// Float32 scans
console.log('\n--- FLOAT32 SCANS ---');
for (let i = 99; i <= buf.length - 4; i++) {
  const f = buf.readFloatLE(i);
  if (f > 0.001 && f < 100000 && isFinite(f) && f !== Math.floor(f)) {
    console.log('  [' + i + ' / 0x' + i.toString(16) + ']  float32 = ' + f.toFixed(6));
  }
}

// U16LE scans for interesting values
console.log('\n--- U16LE CONFIG VALUES ---');
for (let i = 99; i <= 128; i++) {
  if (i + 1 < buf.length) {
    const v = (buf[i] | buf[i + 1] << 8) >>> 0;
    if (v > 0 && v < 60000) {
      console.log('  [' + i + ']  u16LE = ' + v);
    }
  }
}

// U32LE scans
console.log('\n--- U32LE CONFIG VALUES ---');
for (let i = 99; i <= 128; i++) {
  if (i + 3 < buf.length) {
    const v = buf.readUInt32LE(i);
    if (v > 1000 && v < 10000000) {
      console.log('  [' + i + ']  u32LE = ' + v);
    }
  }
}

// String fields after config bytes
console.log('\n--- STRING FIELDS ---');
let soff = 0x80; // offset 128

// First byte at 128 is 0 - could be a length-prefixed empty string, or a flag
console.log('Byte at 128: ' + buf[128] + ' (length prefix or flag)');

soff = 0x81; // 129
const denyLen = buf[soff]; soff++;
const denyMsg = buf.subarray(soff, soff + denyLen).toString('utf8'); soff += denyLen;
console.log('Denial message (' + denyLen + ' chars): "' + denyMsg + '"');

const domLen = buf[soff]; soff++;
const domain = buf.subarray(soff, soff + domLen).toString('utf8'); soff += domLen;
console.log('Popup domain (' + domLen + ' chars): "' + domain + '"');

const tokLen = buf[soff]; soff++;
const tokSym = buf.subarray(soff, soff + tokLen).toString('utf8'); soff += tokLen;
console.log('Token symbol (' + tokLen + ' chars): "' + tokSym + '"');

// Remaining bytes
console.log('\n--- REMAINING DATA (offset ' + soff + ' / 0x' + soff.toString(16) + ') ---');
const rest = buf.subarray(soff);
console.log('Remaining bytes: ' + rest.length);
console.log('Hex: ' + rest.toString('hex'));
if (rest.length >= 33) {
  const flag = rest[0];
  console.log('Flag byte: ' + flag + ' (0x' + flag.toString(16) + ')');
  const pk4 = b58(rest.subarray(1, 33));
  console.log('Pubkey 4: ' + pk4);
}

// Interpret based on deobfuscation knowledge
console.log('\n\n====================================');
console.log('=== INTERPRETED CONFIG SUMMARY ===');
console.log('====================================\n');

const config = {
  version: buf[0],
  configFlags: { byte1: buf[1], byte2: buf[2] },
  drainWallet1_key1: pk1,
  drainWallet2_key2: pk2,
  drainWallet3_key3: pk3,
  
  // Offset 99-128 config values
  rawConfigBytes: buf.subarray(99, 129).toString('hex'),
  
  // The byte at 112 (0x70) = 5 could be split count/mode
  splitMode: buf[112],
  // Byte at 114 (0x72) = 0
  // Byte at 116 (0x74) = 0  
  // Byte at 117 (0x75) = 100 = percentage?
  percentageOrThreshold: buf[117],
  // u16LE at 119: 0xB194 = 37041 or 38068
  priorityFee: (buf[119] | buf[120] << 8) >>> 0,
  
  // Byte at 127 (0x7f) = 80 → percentage?  
  percentShare: buf[127],
  
  // String fields  
  denyMessage: denyMsg,
  backendDomain: domain,  // Actually the POPUP domain (wallet connect modal)
  tokenSymbol: tokSym,
};

if (rest.length >= 33) {
  config.feeWallet = b58(rest.subarray(1, 33));
}

console.log(JSON.stringify(config, null, 2));
