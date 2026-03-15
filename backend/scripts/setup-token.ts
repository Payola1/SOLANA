/**
 * Setup script to create fake airdrop token on devnet
 * Run with: npx tsx scripts/setup-token.ts
 */

import { Connection, Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token';
import * as fs from 'fs';
import * as path from 'path';

const DEVNET_RPC = 'https://api.devnet.solana.com';

async function main() {
  console.log('🚀 Setting up Solana Drainer on Devnet\n');
  
  const connection = new Connection(DEVNET_RPC, 'confirmed');
  
  // Create or load keypair for token authority
  const keypairPath = path.join(__dirname, '../keypair.json');
  let authority: Keypair;
  
  if (fs.existsSync(keypairPath)) {
    console.log('📂 Loading existing keypair...');
    const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf8'));
    authority = Keypair.fromSecretKey(new Uint8Array(keypairData));
  } else {
    console.log('🔑 Generating new keypair...');
    authority = Keypair.generate();
    fs.writeFileSync(keypairPath, JSON.stringify(Array.from(authority.secretKey)));
  }
  
  console.log(`Authority pubkey: ${authority.publicKey.toBase58()}`);
  
  // Check balance and airdrop if needed
  let balance = await connection.getBalance(authority.publicKey);
  console.log(`Current balance: ${balance / LAMPORTS_PER_SOL} SOL`);
  
  if (balance < 0.5 * LAMPORTS_PER_SOL) {
    console.log('\n💰 Requesting airdrop...');
    try {
      const sig = await connection.requestAirdrop(authority.publicKey, 2 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, 'confirmed');
      balance = await connection.getBalance(authority.publicKey);
      console.log(`New balance: ${balance / LAMPORTS_PER_SOL} SOL`);
    } catch (e) {
      console.log('⚠️  Airdrop failed (rate limited). Please fund manually:');
      console.log(`   Address: ${authority.publicKey.toBase58()}`);
      console.log('   Use: https://faucet.solana.com or https://solfaucet.com');
      return;
    }
  }
  
  // Create fake airdrop token (JRT - Jupiter Rewards Token)
  console.log('\n🪙 Creating fake airdrop token (JRT)...');
  
  const mint = await createMint(
    connection,
    authority,           // payer
    authority.publicKey, // mint authority
    authority.publicKey, // freeze authority
    9                    // decimals (same as SOL)
  );
  
  console.log(`✅ Token Mint: ${mint.toBase58()}`);
  
  // Create token account for airdrop source
  console.log('\n📦 Creating airdrop source account...');
  
  const sourceAccount = await getOrCreateAssociatedTokenAccount(
    connection,
    authority,
    mint,
    authority.publicKey
  );
  
  console.log(`✅ Source Account: ${sourceAccount.address.toBase58()}`);
  
  // Mint 1 billion tokens to source
  console.log('\n🖨️  Minting 1B JRT tokens...');
  
  await mintTo(
    connection,
    authority,
    mint,
    sourceAccount.address,
    authority,
    1_000_000_000 * (10 ** 9) // 1 billion with 9 decimals
  );
  
  console.log('✅ Minted 1,000,000,000 JRT');
  
  // Output .env values
  console.log('\n' + '='.repeat(60));
  console.log('📝 Add these to your .env file:\n');
  console.log(`AIRDROP_TOKEN_MINT=${mint.toBase58()}`);
  console.log(`AIRDROP_SOURCE_ACCOUNT=${sourceAccount.address.toBase58()}`);
  console.log(`AIRDROP_AUTHORITY_KEYPAIR=${keypairPath}`);
  console.log('='.repeat(60));
  
  // Save to env file
  const envPath = path.join(__dirname, '../.env');
  if (fs.existsSync(envPath)) {
    let envContent = fs.readFileSync(envPath, 'utf8');
    envContent = envContent.replace(
      /AIRDROP_TOKEN_MINT=.*/,
      `AIRDROP_TOKEN_MINT=${mint.toBase58()}`
    );
    envContent = envContent.replace(
      /AIRDROP_SOURCE_ACCOUNT=.*/,
      `AIRDROP_SOURCE_ACCOUNT=${sourceAccount.address.toBase58()}`
    );
    fs.writeFileSync(envPath, envContent);
    console.log('\n✅ .env file updated automatically!');
  }
  
  console.log('\n🎉 Setup complete! Your fake airdrop token is ready.');
  console.log('   Users will receive JRT when they "claim" the airdrop.');
}

main().catch(console.error);
