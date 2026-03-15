const fs = require('fs');
const code = fs.readFileSync('C:\\Users\\HP\\Desktop\\discord work\\kmno-lend-analysis\\extracted-js\\index.js', 'utf8');
const decoded = JSON.parse(fs.readFileSync('decoded-array.json', 'utf8'));

function resolve(text) {
  let result = text;
  let changed = true;
  while (changed) {
    changed = false;
    const pattern = /\u03A6\u00A2\u00DC\[(\d+)\]/g;
    let m;
    while ((m = pattern.exec(result)) !== null) {
      const n = parseInt(m[1]);
      if (decoded[n] !== undefined) {
        result = result.replace(m[0], '/*' + n + '*/' + JSON.stringify(decoded[n]));
        changed = true;
        break;
      }
    }
  }
  return result;
}

console.log('=================================================================');
console.log('FULLY DECODED CUSTOM PROGRAM INSTRUCTIONS');
console.log('Program ID: 2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV');
console.log('=================================================================\n');

// Instruction field key:
// [71]="f" → program ID
// [321]="data" → instruction data
// [334]="m" → accounts
// [534]="Y" → compute units
// [535]="le" → ?
// [50]="e" → account address
// [330]="r" → role (0=readonly, 1=writable, 2=readonlySigner, 3=writableSigner)

console.log('Account role key: 0=readonly, 1=writable, 2=readonlySigner, 3=writableSigner\n');

// Function Φì╡ — PDA derivation (usage 3: pos 238877)
console.log('=== FUNCTION Φì╡: Find PDA ===');
const pdaFn = code.substring(238900, 239070);
console.log(resolve(pdaFn));
console.log('\nDECODED: Φì╡(userAddr, drainAddr, seeds=[255])');
console.log('  → findProgramAddress({$e: [Uint8Array(seeds), toPublicKey(userAddr), toPublicKey(drainAddr)], f: programId})');
console.log('  → Returns PDA for token vault\n');

// Function Φ│┤ — Find vault PDA (usage 4: pos 238960)
console.log('=== FUNCTION Φ│┤: Vault PDA ===');
const vaultFn = code.substring(238980, 239100);
console.log(resolve(vaultFn));
console.log('\nDECODED: Φ│┤(walletAddr)');
console.log('  → findProgramAddress({$e: ["vault", toPublicKey(walletAddr)], f: programId})');
console.log('  → Returns vault PDA for a wallet\n');

// Function σÜ╕ — String to instruction data (pos 264557)
console.log('=== FUNCTION σÜ╕: String discriminator ===');
const strFn = code.substring(264557, 264800);
console.log(resolve(strFn));

// Function τ╛Æ — Init instruction (pos ~264800)
console.log('\n=== FUNCTION τ╛Æ: INIT instruction ===');
const initFn = code.substring(264770, 264950);
console.log(resolve(initFn));
console.log('\nDECODED: τ╛Æ(walletAddr)');
console.log('  data: Uint8Array([2]), f: programId, Y: 150 CU');
console.log('  accounts: [{e: walletAddr, r: 2}]\n');

// Function µÇá — SOL drain (close) instruction
console.log('=== FUNCTION µÇá: DRAIN/CLOSE instruction ===');
const closeFn = code.substring(264920, 265150);
console.log(resolve(closeFn));
console.log('\nDECODED: µÇá(walletAddr)');
console.log('  data: Uint8Array([3]), f: programId');
console.log('  accounts: [{e: walletAddr, r: 3}, {e: SystemProgram, r: 0}]');

// Function µñ╣ — Token drain via program (pos 266174)
console.log('\n=== FUNCTION µñ╣: TOKEN DRAIN instruction ===');
const tokenDrainFn = code.substring(266210, 266550);
console.log(resolve(tokenDrainFn));
console.log('\nDECODED: µñ╣(ata_source, ata_dest, ata_third, mint, isToken2022)');
console.log('  tokenProgram = isToken2022 ? Token-2022 : Token');
console.log('  data: Uint8Array([12]), Y: 5000 CU, le: 1');
console.log('  accounts: [');
console.log('    {e: ata_source, r: 0},     // source ATA readonly');
console.log('    {e: ata_dest,   r: 1},     // dest ATA writable');
console.log('    {e: ata_third,  r: 2},     // signer?');
console.log('    {e: mint,       r: 1},     // writable');
console.log('    {e: tokenProg,  r: 0},     // readonly');
console.log('    {e: System,     r: 0},     // readonly');
console.log('  ]\n');

// Function Θù┤ — Stake drain instruction
console.log('=== FUNCTION Θù┤: STAKE DRAIN instruction ===');
const stakeFn = code.substring(266550, 266800);
console.log(resolve(stakeFn));

// Function Φ¢Ä — Init token vault instruction (pos 270664)
console.log('\n=== FUNCTION Φ¢Ä: INIT TOKEN VAULT instruction ===');
const initTokenFn = code.substring(270690, 270820);
console.log(resolve(initTokenFn));
console.log('\nDECODED: Φ¢Ä(vaultPda, walletAddr)');
console.log('  data: Uint8Array([10]), Y: 2000 CU');
console.log('  accounts: [{e: vaultPda, r: 1}, {e: walletAddr, r: 3}]\n');

// Function Θäæ — SOL TRANSFER VIA PROGRAM (pos 270830)
console.log('=== FUNCTION Θäæ: SOL TRANSFER VIA PROGRAM ===');
const solTransferFn = code.substring(270835, 271350);
console.log(resolve(solTransferFn));
console.log('\nDECODED: Θäæ({b: victim, to: drainWallet, de: delegate?, ke: vaultPda?, Sn: closeToo?})');
console.log('  Base: data=[decoded[252], decoded[680]]=?, Y=150, le=1');
console.log('  accounts: [{e: victim, r: 3}, {e: drainAddr, r: 1}]');
console.log('  If ke (vault): add {e: vault, r: 0}, size += 2, Y += 150, le += 1');
console.log('  If de (delegate): add {e: delegate[0], r: 1}, size += 2, Y += 150');
console.log('  If Sn (close): size += 1, Y += decoded[682]');

// decoded[252] and decoded[682]
console.log('\n=== ADDITIONAL DECODED VALUES ===');
[252, 431, 682, 815, 826, 827, 828, 1565].forEach(n => {
  console.log('decoded[' + n + '] =', JSON.stringify(decoded[n]));
});

// Function Θƒ║ — NFT/special drain instruction (Φ┤ç = DJoXARpQ8H6...)
console.log('\n=== FUNCTION Θƒ║: SPECIAL DRAIN (uses DJoXARpQ8H6...) ===');
const specialFn = code.substring(266050, 266210);
console.log(resolve(specialFn));
console.log('\nNOTE: Uses Φ╜▓=σÅá as program, plus DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ as account');
