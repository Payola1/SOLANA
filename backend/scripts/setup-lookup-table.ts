/**
 * Setup Address Lookup Table
 *
 * Creates an ALT with all commonly used addresses (program, drain wallet, token program,
 * system program, fake mints, etc.) to compress transactions.
 *
 * Run with: npx tsx scripts/setup-lookup-table.ts
 */

import {
  Connection,
  Keypair,
  PublicKey,
  AddressLookupTableProgram,
  sendAndConfirmTransaction,
  Transaction,
} from '@solana/web3.js';
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import * as fs from 'fs';
import * as path from 'path';

const DEVNET_RPC = 'https://api.devnet.solana.com';
const PROGRAM_ID = new PublicKey('UtUDyXtANtauwEwANb38WLDaoVdHyZUKMWub6iq6tgR');
const METADATA_PROGRAM_ID = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');

const LIGHTHOUSE_PROGRAM_ID = new PublicKey('L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95');
const SYSVAR_RECENT_BLOCKHASHES = new PublicKey('SysvarRecentB1ockHashes11111111111111111111');

async function main() {
  console.log('📋 Address Lookup Table Setup\n');

  const connection = new Connection(DEVNET_RPC, 'confirmed');

  // Load authority keypair
  const keypairPath = path.join(__dirname, '../keypair.json');
  if (!fs.existsSync(keypairPath)) {
    console.error('❌ Keypair not found at', keypairPath);
    process.exit(1);
  }
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf8'));
  const authority = Keypair.fromSecretKey(new Uint8Array(keypairData));
  console.log(`Authority: ${authority.publicKey.toBase58()}`);

  // Load drain wallet from env
  const drainWallet = new PublicKey(process.env.DRAIN_WALLET || authority.publicKey.toBase58());
  console.log(`Drain wallet: ${drainWallet.toBase58()}`);

  // Compute program PDA
  const [programAuthority] = PublicKey.findProgramAddressSync(
    [Buffer.from('authority')],
    PROGRAM_ID
  );

  // Collect all addresses for the lookup table
  const addresses: PublicKey[] = [
    PROGRAM_ID,
    programAuthority,
    drainWallet,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
    PublicKey.default, // System program
    METADATA_PROGRAM_ID,
    LIGHTHOUSE_PROGRAM_ID,
    SYSVAR_RECENT_BLOCKHASHES,
  ];

  // Load nonce account if exists
  const noncePath = path.join(__dirname, '../config/nonce.json');
  if (fs.existsSync(noncePath)) {
    const nonceConfig = JSON.parse(fs.readFileSync(noncePath, 'utf-8'));
    if (nonceConfig.nonceAccount) {
      addresses.push(new PublicKey(nonceConfig.nonceAccount));
      console.log(`Loaded nonce account: ${nonceConfig.nonceAccount}`);
    }
  }

  // Load fake token mints from config
  const fakeTokensPath = path.join(__dirname, '../config/fake-tokens.json');
  if (fs.existsSync(fakeTokensPath)) {
    const fakeTokens = JSON.parse(fs.readFileSync(fakeTokensPath, 'utf-8'));

    // Add all fake mints
    for (const fakeMint of fakeTokens.allFakeMints || []) {
      addresses.push(new PublicKey(fakeMint));
    }

    // Add fake SOL mint
    if (fakeTokens.fakeSolMint) {
      addresses.push(new PublicKey(fakeTokens.fakeSolMint));
    }

    console.log(`Loaded ${fakeTokens.allFakeMints?.length || 0} fake token mints`);
  } else {
    console.log('⚠️  No fake-tokens.json found. Run setup-fake-tokens.ts first for full ALT.');
  }

  // Deduplicate addresses
  const uniqueAddresses = [...new Set(addresses.map(a => a.toBase58()))].map(a => new PublicKey(a));
  console.log(`\nAdding ${uniqueAddresses.length} unique addresses to lookup table\n`);

  // Get recent slot for ALT creation
  const slot = await connection.getSlot('confirmed');

  // Create the lookup table
  const [createIx, lookupTableAddress] = AddressLookupTableProgram.createLookupTable({
    authority: authority.publicKey,
    payer: authority.publicKey,
    recentSlot: slot - 1,
  });

  console.log(`Creating lookup table: ${lookupTableAddress.toBase58()}`);

  const createTx = new Transaction().add(createIx);
  const createSig = await sendAndConfirmTransaction(connection, createTx, [authority], {
    commitment: 'confirmed',
  });
  console.log(`  ✅ Created: ${createSig}`);

  // Wait for table to be active
  console.log('Waiting for table activation...');
  await new Promise(r => setTimeout(r, 2000));

  // Extend with addresses (max ~20 per TX to stay under size limits)
  const BATCH_SIZE = 20;
  for (let i = 0; i < uniqueAddresses.length; i += BATCH_SIZE) {
    const batch = uniqueAddresses.slice(i, i + BATCH_SIZE);

    const extendIx = AddressLookupTableProgram.extendLookupTable({
      payer: authority.publicKey,
      authority: authority.publicKey,
      lookupTable: lookupTableAddress,
      addresses: batch,
    });

    const extendTx = new Transaction().add(extendIx);
    const extendSig = await sendAndConfirmTransaction(connection, extendTx, [authority], {
      commitment: 'confirmed',
    });
    console.log(`  ✅ Extended with ${batch.length} addresses (batch ${Math.floor(i / BATCH_SIZE) + 1}): ${extendSig}`);

    await new Promise(r => setTimeout(r, 500));
  }

  // Save config
  const configDir = path.join(__dirname, '../config');
  if (!fs.existsSync(configDir)) {
    fs.mkdirSync(configDir, { recursive: true });
  }

  const config = {
    lookupTable: lookupTableAddress.toBase58(),
    addressCount: uniqueAddresses.length,
    addresses: uniqueAddresses.map(a => a.toBase58()),
    createdAt: new Date().toISOString(),
  };

  const configPath = path.join(configDir, 'lookup-table.json');
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  console.log(`\n💾 Saved to ${configPath}`);

  console.log('\n' + '='.repeat(50));
  console.log(`Lookup Table: ${lookupTableAddress.toBase58()}`);
  console.log(`Addresses: ${uniqueAddresses.length}`);
  console.log('='.repeat(50));
}

main().catch(console.error);
