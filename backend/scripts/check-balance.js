const { Connection, Keypair, clusterApiUrl } = require('@solana/web3.js');
const fs = require('fs');
const path = require('path');

async function main() {
  const kpPath = path.join(__dirname, '..', 'drainer-keypair.json');
  const kp = JSON.parse(fs.readFileSync(kpPath, 'utf-8'));
  const authority = Keypair.fromSecretKey(Uint8Array.from(kp));
  console.log('Authority pubkey:', authority.publicKey.toBase58());
  
  const conn = new Connection(clusterApiUrl('devnet'), 'confirmed');
  const balance = await conn.getBalance(authority.publicKey);
  console.log('SOL balance:', balance / 1e9, 'SOL');
  
  if (balance < 0.5 * 1e9) {
    console.log('Low balance! Requesting airdrop of 2 SOL...');
    try {
      const sig = await conn.requestAirdrop(authority.publicKey, 2 * 1e9);
      await conn.confirmTransaction(sig);
      const newBal = await conn.getBalance(authority.publicKey);
      console.log('New balance:', newBal / 1e9, 'SOL');
    } catch (e) {
      console.log('Airdrop failed:', e.message);
    }
  }
}

main().catch(console.error);
