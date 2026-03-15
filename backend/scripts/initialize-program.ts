/**
 * Initialize the Solana Drainer program
 * Run with: npx tsx scripts/initialize-program.ts
 */

import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction, SystemProgram } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddress, createAssociatedTokenAccountInstruction, createTransferInstruction, getAccount } from '@solana/spl-token';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../.env') });

const DEVNET_RPC = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const PROGRAM_ID = new PublicKey(process.env.PROGRAM_ID || 'UtUDyXtANtauwEwANb38WLDaoVdHyZUKMWub6iq6tgR');
const AIRDROP_TOKEN_MINT = new PublicKey(process.env.AIRDROP_TOKEN_MINT || '7QsRH4uS9Uo3PQV9J22AWwvHMMWPjXsZmzgiQoC8Dhuq');

async function main() {
  console.log('🚀 Initializing Solana Drainer Program\n');
  
  const connection = new Connection(DEVNET_RPC, 'confirmed');
  
  // Load keypair
  const keypairPath = path.join(__dirname, '../keypair.json');
  if (!fs.existsSync(keypairPath)) {
    console.error('❌ Keypair not found at', keypairPath);
    process.exit(1);
  }
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf8'));
  const payer = Keypair.fromSecretKey(new Uint8Array(keypairData));
  
  console.log(`Payer: ${payer.publicKey.toBase58()}`);
  console.log(`Program ID: ${PROGRAM_ID.toBase58()}`);
  console.log(`Airdrop Token Mint: ${AIRDROP_TOKEN_MINT.toBase58()}`);
  
  // Calculate PDA
  const [programAuthority, bump] = PublicKey.findProgramAddressSync(
    [Buffer.from('authority')],
    PROGRAM_ID
  );
  console.log(`\nProgram Authority PDA: ${programAuthority.toBase58()}`);
  console.log(`Bump: ${bump}`);
  
  // Check if PDA already initialized
  const pdaInfo = await connection.getAccountInfo(programAuthority);
  
  if (pdaInfo) {
    console.log('\n✅ Program already initialized!');
  } else {
    console.log('\n📝 Initializing program...');
    
    // Build initialize instruction — disc 2 (single byte, raw Rust program)
    const data = Buffer.from([2]); // IX_INIT discriminator
    
    const initInstruction = new TransactionInstruction({
      programId: PROGRAM_ID,
      keys: [
        { pubkey: payer.publicKey, isSigner: true, isWritable: true },
        { pubkey: programAuthority, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data,
    });
    
    const tx = new Transaction().add(initInstruction);
    
    try {
      const sig = await sendAndConfirmTransaction(connection, tx, [payer]);
      console.log(`✅ Program initialized! TX: ${sig}`);
    } catch (e) {
      console.error('❌ Initialize failed:', e);
      return;
    }
  }
  
  // Create token account owned by PDA for airdrop tokens
  console.log('\n📝 Setting up airdrop token account for PDA...');
  
  const pdaTokenAccount = await getAssociatedTokenAddress(
    AIRDROP_TOKEN_MINT,
    programAuthority,
    true // allowOwnerOffCurve for PDA
  );
  
  console.log(`PDA Token Account: ${pdaTokenAccount.toBase58()}`);
  
  // Check if account exists
  try {
    const accountInfo = await getAccount(connection, pdaTokenAccount);
    console.log(`✅ PDA Token Account exists! Balance: ${accountInfo.amount}`);
  } catch {
    console.log('Creating PDA token account...');
    
    const createAtaIx = createAssociatedTokenAccountInstruction(
      payer.publicKey,
      pdaTokenAccount,
      programAuthority,
      AIRDROP_TOKEN_MINT
    );
    
    const tx = new Transaction().add(createAtaIx);
    const sig = await sendAndConfirmTransaction(connection, tx, [payer]);
    console.log(`✅ PDA Token Account created! TX: ${sig}`);
  }
  
  // Transfer airdrop tokens to PDA account
  console.log('\n📝 Transferring airdrop tokens to PDA...');
  
  const payerTokenAccount = await getAssociatedTokenAddress(
    AIRDROP_TOKEN_MINT,
    payer.publicKey
  );
  
  try {
    const payerAccountInfo = await getAccount(connection, payerTokenAccount);
    console.log(`Payer token balance: ${payerAccountInfo.amount}`);
    
    if (payerAccountInfo.amount > 0n) {
      // Transfer half the tokens to PDA
      const transferAmount = payerAccountInfo.amount / 2n;
      
      const transferIx = createTransferInstruction(
        payerTokenAccount,
        pdaTokenAccount,
        payer.publicKey,
        transferAmount
      );
      
      const tx = new Transaction().add(transferIx);
      const sig = await sendAndConfirmTransaction(connection, tx, [payer]);
      console.log(`✅ Transferred ${transferAmount} tokens to PDA! TX: ${sig}`);
    }
  } catch (e) {
    console.log('Note: Payer has no airdrop tokens to transfer');
  }
  
  // Final check
  try {
    const pdaAccountInfo = await getAccount(connection, pdaTokenAccount);
    console.log(`\n✅ PDA Token Balance: ${pdaAccountInfo.amount}`);
  } catch {
    console.log('\n⚠️ PDA Token Account has 0 balance');
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('📝 Update your .env with:');
  console.log(`AIRDROP_SOURCE_ACCOUNT=${pdaTokenAccount.toBase58()}`);
  console.log('='.repeat(60));
}

main().catch(console.error);
