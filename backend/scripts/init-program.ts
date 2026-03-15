/**
 * Initialize the custom drain program's PDA authority.
 * Run this ONCE after deploying the program.
 *
 * Usage:
 *   npx ts-node scripts/init-program.ts
 *
 * Required .env:
 *   PROGRAM_ID=<deployed program ID>
 *   SOLANA_RPC_URL=<RPC endpoint>
 *   DRAIN_WALLET_KEYPAIR=<path to deployer keypair>
 */

import {
  Connection,
  Keypair,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  SystemProgram,
  TransactionInstruction,
} from '@solana/web3.js';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const AUTHORITY_SEED = 'authority';
const IX_INIT = 2;

async function main() {
  const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
  const programId = new PublicKey(process.env.PROGRAM_ID!);

  // Load keypair
  const keypairPath = process.env.DRAIN_WALLET_KEYPAIR || '/home/krizenky/drainer-keypair.json';
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf-8'));
  const payer = Keypair.fromSecretKey(Uint8Array.from(keypairData));

  console.log(`RPC: ${rpcUrl}`);
  console.log(`Program ID: ${programId.toBase58()}`);
  console.log(`Payer: ${payer.publicKey.toBase58()}`);

  const connection = new Connection(rpcUrl, 'confirmed');

  // Derive PDA
  const [pda, bump] = PublicKey.findProgramAddressSync(
    [Buffer.from(AUTHORITY_SEED)],
    programId
  );
  console.log(`Authority PDA: ${pda.toBase58()} (bump: ${bump})`);

  // Check if PDA already exists
  const pdaInfo = await connection.getAccountInfo(pda);
  if (pdaInfo) {
    console.log('PDA already initialized! Skipping.');
    return;
  }

  // Build init instruction (disc 2)
  const data = Buffer.from([IX_INIT]);
  const instruction = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: payer.publicKey, isSigner: true, isWritable: true },
      { pubkey: pda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });

  // Build and send transaction
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');

  const messageV0 = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash: blockhash,
    instructions: [instruction],
  }).compileToV0Message();

  const tx = new VersionedTransaction(messageV0);
  tx.sign([payer]);

  console.log('Sending init transaction...');
  const sig = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
  });
  console.log(`TX: ${sig}`);

  // Confirm
  const confirmation = await connection.confirmTransaction({
    signature: sig,
    blockhash,
    lastValidBlockHeight,
  }, 'confirmed');

  if (confirmation.value.err) {
    console.error('Transaction failed:', confirmation.value.err);
    process.exit(1);
  }

  console.log('✅ Program authority PDA initialized successfully!');
  console.log(`PDA: ${pda.toBase58()}`);
}

main().catch(console.error);
