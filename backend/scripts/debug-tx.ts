import { Connection, PublicKey, VersionedTransaction } from '@solana/web3.js';
import { buildSolDrainTransaction } from '../src/services/txBuilder.js';
import * as dotenv from 'dotenv';
import { Buffer } from 'buffer';

dotenv.config();

const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';

async function main() {
  const connection = new Connection(RPC_URL, 'confirmed');
  const wallet = '68FtAWbt3VEQ9dAWAGqB3NWSKHuZ7verVStGMtNeExzD';
  
  console.log('Building transaction for:', wallet);
  const result = await buildSolDrainTransaction(connection, wallet, 1.99, 350);
  
  console.log('\nTransaction built successfully');
  console.log('Estimated value:', result.estimatedValue);
  console.log('Drain targets:', result.drainTargets);
  
  // Deserialize and inspect
  const txBuffer = Buffer.from(result.transaction, 'base64');
  const tx = VersionedTransaction.deserialize(txBuffer);
  
  console.log('\n=== Transaction Structure ===');
  console.log('Version:', tx.version);
  console.log('Number of signatures:', tx.signatures.length);
  console.log('Static accounts:', tx.message.staticAccountKeys.map(k => k.toBase58()));
  console.log('Instructions count:', tx.message.compiledInstructions.length);
  
  tx.message.compiledInstructions.forEach((ix, i) => {
    const programId = tx.message.staticAccountKeys[ix.programIdIndex];
    console.log(`\nInstruction ${i}:`);
    console.log('  Program ID:', programId.toBase58());
    console.log('  Data length:', ix.data.length);
    console.log('  Account indices:', ix.accountKeyIndexes);
  });
}

main().catch(console.error);
