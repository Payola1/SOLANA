/**
 * Setup Durable Nonce Account
 *
 * Creates a durable nonce account so drain transactions never expire.
 * With regular recent blockhash, the TX expires in ~60 seconds.
 * With durable nonces, the TX is valid indefinitely until the nonce is advanced.
 *
 * Competitor uses: AdvanceNonce at start of TX, nonce value as blockhash.
 *
 * Run with: npx tsx scripts/setup-nonce.ts
 */

import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  NONCE_ACCOUNT_LENGTH,
  NonceAccount,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import * as fs from 'fs';
import * as path from 'path';

const DEVNET_RPC = 'https://api.devnet.solana.com';

async function main() {
  console.log('🔐 Durable Nonce Account Setup\n');

  const connection = new Connection(DEVNET_RPC, 'confirmed');

  // Load authority keypair (nonce authority = our authority keypair)
  const keypairPath = path.join(__dirname, '../keypair.json');
  if (!fs.existsSync(keypairPath)) {
    console.error('❌ Keypair not found at', keypairPath);
    console.error('   Run setup-token.ts first or place keypair.json in backend/');
    process.exit(1);
  }

  const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf8'));
  const authority = Keypair.fromSecretKey(new Uint8Array(keypairData));
  console.log(`Authority: ${authority.publicKey.toBase58()}`);

  // Check balance
  const balance = await connection.getBalance(authority.publicKey);
  console.log(`Balance: ${balance / 1e9} SOL`);
  if (balance < 0.01 * 1e9) {
    console.error('❌ Insufficient balance. Need at least 0.01 SOL');
    process.exit(1);
  }

  // Check if existing nonce config exists
  const configDir = path.join(__dirname, '../config');
  const configPath = path.join(configDir, 'nonce.json');

  if (fs.existsSync(configPath)) {
    const existing = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    console.log(`\n📂 Existing nonce account found: ${existing.nonceAccount}`);
    
    // Verify it's still valid on chain
    try {
      const accountInfo = await connection.getAccountInfo(new PublicKey(existing.nonceAccount));
      if (accountInfo) {
        const nonceAccount = NonceAccount.fromAccountData(accountInfo.data);
        console.log(`   Nonce value: ${nonceAccount.nonce}`);
        console.log(`   Authority: ${nonceAccount.authorizedPubkey.toBase58()}`);
        console.log('✅ Nonce account is still valid on chain');
        
        // Update nonce value in config
        existing.nonceValue = nonceAccount.nonce;
        fs.writeFileSync(configPath, JSON.stringify(existing, null, 2));
        console.log('Updated nonce value in config');
        return;
      }
    } catch (e) {
      console.log('   ⚠️  Existing nonce account invalid, creating new one...');
    }
  }

  // Generate a new keypair for the nonce account
  const nonceKeypair = Keypair.generate();
  console.log(`\nNonce account: ${nonceKeypair.publicKey.toBase58()}`);

  // Calculate rent for nonce account
  const rentExempt = await connection.getMinimumBalanceForRentExemption(NONCE_ACCOUNT_LENGTH);
  console.log(`Rent exempt: ${rentExempt / 1e9} SOL`);

  // Create nonce account
  const tx = new Transaction().add(
    // 1. Create account
    SystemProgram.createAccount({
      fromPubkey: authority.publicKey,
      newAccountPubkey: nonceKeypair.publicKey,
      lamports: rentExempt,
      space: NONCE_ACCOUNT_LENGTH,
      programId: SystemProgram.programId,
    }),
    // 2. Initialize nonce
    SystemProgram.nonceInitialize({
      noncePubkey: nonceKeypair.publicKey,
      authorizedPubkey: authority.publicKey,  // our authority can advance the nonce
    })
  );

  console.log('\nCreating nonce account...');
  const sig = await sendAndConfirmTransaction(connection, tx, [authority, nonceKeypair], {
    commitment: 'confirmed',
  });
  console.log(`✅ Created: ${sig}`);

  // Wait a moment then read the nonce value
  await new Promise(r => setTimeout(r, 2000));

  const accountInfo = await connection.getAccountInfo(nonceKeypair.publicKey);
  if (!accountInfo) {
    console.error('❌ Failed to read nonce account after creation');
    process.exit(1);
  }

  const nonceAccount = NonceAccount.fromAccountData(accountInfo.data);
  console.log(`\nNonce value: ${nonceAccount.nonce}`);
  console.log(`Authority: ${nonceAccount.authorizedPubkey.toBase58()}`);

  // Save config
  if (!fs.existsSync(configDir)) {
    fs.mkdirSync(configDir, { recursive: true });
  }

  const config = {
    nonceAccount: nonceKeypair.publicKey.toBase58(),
    nonceAuthority: authority.publicKey.toBase58(),
    nonceValue: nonceAccount.nonce,
    nonceKeypair: Array.from(nonceKeypair.secretKey),  // Save for backup
    createdAt: new Date().toISOString(),
  };

  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  console.log(`\n💾 Saved to ${configPath}`);

  console.log('\n' + '='.repeat(50));
  console.log(`Nonce Account: ${nonceKeypair.publicKey.toBase58()}`);
  console.log(`Authority:     ${authority.publicKey.toBase58()}`);
  console.log(`Nonce Value:   ${nonceAccount.nonce}`);
  console.log('='.repeat(50));
  console.log('\nDurable nonce is ready. Drain TXs will now never expire.');
}

main().catch(console.error);
