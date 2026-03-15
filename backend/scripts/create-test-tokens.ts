/**
 * Create test SPL tokens on devnet for testing delegate drain
 */
import dotenv from 'dotenv';
dotenv.config();

import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { 
  createMint, 
  getOrCreateAssociatedTokenAccount, 
  mintTo,
  TOKEN_PROGRAM_ID 
} from '@solana/spl-token';
import * as fs from 'fs';

const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';

async function main() {
  console.log('🪙 Creating Test SPL Tokens on Devnet\n');
  
  const connection = new Connection(RPC_URL, 'confirmed');
  
  // Load authority keypair
  const keypairPath = '/home/krizenky/drainer-keypair.json';
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf-8'));
  const authority = Keypair.fromSecretKey(Uint8Array.from(keypairData));
  
  console.log('Authority:', authority.publicKey.toBase58());
  const balance = await connection.getBalance(authority.publicKey);
  console.log('Balance:', balance / LAMPORTS_PER_SOL, 'SOL\n');
  
  // Test wallet to receive tokens (will be our "victim")
  const testWallet = process.argv[2] ? new PublicKey(process.argv[2]) : authority.publicKey;
  console.log('Test wallet (victim):', testWallet.toBase58());
  
  // Create 3 test tokens
  const tokens = [
    { name: 'Fake USDC', symbol: 'fUSDC', decimals: 6, amount: 1000 },
    { name: 'Fake BONK', symbol: 'fBONK', decimals: 5, amount: 5000000 },
    { name: 'Fake JUP', symbol: 'fJUP', decimals: 6, amount: 500 },
  ];
  
  const createdTokens: Array<{name: string, mint: string, tokenAccount: string, balance: number}> = [];
  
  for (const token of tokens) {
    console.log(`\n📝 Creating ${token.name} (${token.symbol})...`);
    
    try {
      // Create mint
      const mint = await createMint(
        connection,
        authority,
        authority.publicKey,
        null,
        token.decimals
      );
      console.log('   Mint:', mint.toBase58());
      
      // Create token account for test wallet
      const tokenAccount = await getOrCreateAssociatedTokenAccount(
        connection,
        authority,
        mint,
        testWallet
      );
      console.log('   Token Account:', tokenAccount.address.toBase58());
      
      // Mint tokens
      const mintAmount = BigInt(token.amount * Math.pow(10, token.decimals));
      await mintTo(
        connection,
        authority,
        mint,
        tokenAccount.address,
        authority,
        mintAmount
      );
      console.log('   Minted:', token.amount, token.symbol);
      
      createdTokens.push({
        name: token.name,
        mint: mint.toBase58(),
        tokenAccount: tokenAccount.address.toBase58(),
        balance: token.amount,
      });
      
    } catch (e: any) {
      console.log('   ❌ Error:', e.message);
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('✅ Created Tokens Summary:');
  console.log('='.repeat(60));
  
  createdTokens.forEach(t => {
    console.log(`\n${t.name}:`);
    console.log(`  Mint: ${t.mint}`);
    console.log(`  Token Account: ${t.tokenAccount}`);
    console.log(`  Balance: ${t.balance}`);
  });
  
  // Save to file for later use
  const outputPath = './scripts/test-tokens.json';
  fs.writeFileSync(outputPath, JSON.stringify({ wallet: testWallet.toBase58(), tokens: createdTokens }, null, 2));
  console.log(`\n📁 Saved to ${outputPath}`);
}

main().catch(console.error);
