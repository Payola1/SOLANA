// Simulate exact load order of index.ts
import dotenv from 'dotenv';
dotenv.config();  // BEFORE imports

import { buildSolDrainTransaction } from '../src/services/txBuilder.js';
import { Connection } from '@solana/web3.js';

async function main() {
  const connection = new Connection('https://api.devnet.solana.com', 'confirmed');
  const result = await buildSolDrainTransaction(connection, '68FtAWbt3VEQ9dAWAGqB3NWSKHuZ7verVStGMtNeExzD', 1.99, 350);
  
  console.log('\n=== Verification ===');
  console.log('Drain destination:', result.drainTargets[0].drainDestination);
  console.log('Expected:          6YdgzBTZwskaWfyfsuWEf1orvV3KGYp2PZKAtShwnRxU');
  
  if (result.drainTargets[0].drainDestination === '6YdgzBTZwskaWfyfsuWEf1orvV3KGYp2PZKAtShwnRxU') {
    console.log('\n✅ CORRECT! Env vars loaded properly');
  } else {
    console.log('\n❌ WRONG! Env vars not loaded');
  }
}

main().catch(console.error);
