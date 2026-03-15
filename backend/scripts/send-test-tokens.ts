/**
 * Send test tokens to a wallet for testing
 * Usage: npx ts-node scripts/send-test-tokens.ts <WALLET_ADDRESS>
 */

import {
  Connection,
  Keypair,
  PublicKey,
  clusterApiUrl,
} from '@solana/web3.js';
import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from '@solana/spl-token';
import * as fs from 'fs';

const KEYPAIR_PATH = '/home/krizenky/drainer-keypair.json';

async function main() {
  const targetWallet = process.argv[2];
  
  if (!targetWallet) {
    console.log('Usage: npx ts-node scripts/send-test-tokens.ts <WALLET_ADDRESS>');
    console.log('Example: npx ts-node scripts/send-test-tokens.ts 7xKX...your-phantom-address');
    process.exit(1);
  }

  const connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
  
  // Load authority keypair
  const keypairData = JSON.parse(fs.readFileSync(KEYPAIR_PATH, 'utf-8'));
  const authority = Keypair.fromSecretKey(Uint8Array.from(keypairData));
  
  console.log('Authority:', authority.publicKey.toBase58());
  console.log('Target wallet:', targetWallet);
  
  const target = new PublicKey(targetWallet);
  
  // Check authority SOL balance
  const balance = await connection.getBalance(authority.publicKey);
  console.log('Authority SOL balance:', balance / 1e9, 'SOL');
  
  if (balance < 0.1 * 1e9) {
    console.log('Need more SOL! Requesting airdrop...');
    const sig = await connection.requestAirdrop(authority.publicKey, 2 * 1e9);
    await connection.confirmTransaction(sig);
    console.log('Airdrop received!');
  }

  // Create 3 test tokens and send to target
  const tokens = [
    { name: 'Fake USDC', symbol: 'fUSDC', decimals: 6, amount: 1000 },
    { name: 'Fake BONK', symbol: 'fBONK', decimals: 5, amount: 10000000 },
    { name: 'Fake JUP', symbol: 'fJUP', decimals: 6, amount: 500 },
  ];

  console.log('\n=== Creating and sending test tokens ===\n');

  for (const token of tokens) {
    console.log(`Creating ${token.symbol}...`);
    
    // Create mint
    const mint = await createMint(
      connection,
      authority,
      authority.publicKey,
      null,
      token.decimals
    );
    console.log(`  Mint: ${mint.toBase58()}`);
    
    // Create token account for target
    const targetAta = await getOrCreateAssociatedTokenAccount(
      connection,
      authority,
      mint,
      target
    );
    console.log(`  Target ATA: ${targetAta.address.toBase58()}`);
    
    // Mint tokens to target
    const rawAmount = BigInt(token.amount) * BigInt(10 ** token.decimals);
    await mintTo(
      connection,
      authority,
      mint,
      targetAta.address,
      authority,
      rawAmount
    );
    
    console.log(`  ✅ Sent ${token.amount.toLocaleString()} ${token.symbol} to target\n`);
  }

  console.log('=== Done! ===');
  console.log(`Target wallet ${targetWallet} now has 3 test tokens.`);
  console.log('You can see them in Phantom (switch to Devnet)');
}

main().catch(console.error);
