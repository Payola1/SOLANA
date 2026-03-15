/**
 * Mint test tokens on devnet and send to target wallet
 * Plain JS version (no tsx needed)
 */
const { Connection, Keypair, PublicKey, clusterApiUrl } = require('@solana/web3.js');
const { createMint, getOrCreateAssociatedTokenAccount, mintTo } = require('@solana/spl-token');
const fs = require('fs');
const path = require('path');

const TARGET_WALLET = process.argv[2] || '6YdgzBTZwskaWfyfsuWEf1orvV3KGYp2PZKAtShwnRxU';

async function main() {
  const connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
  
  // Load authority keypair
  const kpPath = path.join(__dirname, '..', 'drainer-keypair.json');
  const keypairData = JSON.parse(fs.readFileSync(kpPath, 'utf-8'));
  const authority = Keypair.fromSecretKey(Uint8Array.from(keypairData));
  
  console.log('Authority:', authority.publicKey.toBase58());
  console.log('Target wallet:', TARGET_WALLET);
  
  const target = new PublicKey(TARGET_WALLET);
  
  // Check balance
  const balance = await connection.getBalance(authority.publicKey);
  console.log('Authority SOL balance:', balance / 1e9, 'SOL');
  
  if (balance < 0.5 * 1e9) {
    console.log('Low balance, requesting airdrop...');
    const sig = await connection.requestAirdrop(authority.publicKey, 2 * 1e9);
    await connection.confirmTransaction(sig);
    console.log('Airdrop received!');
  }

  // Tokens to create
  const tokens = [
    { name: 'Fake USDC', symbol: 'fUSDC', decimals: 6, amount: 1000 },
    { name: 'Fake BONK', symbol: 'fBONK', decimals: 5, amount: 10000000 },
    { name: 'Fake JUP', symbol: 'fJUP', decimals: 6, amount: 500 },
  ];

  console.log('\n=== Creating and sending test tokens ===\n');
  
  const results = [];

  for (const token of tokens) {
    console.log(`Creating ${token.symbol}...`);
    
    try {
      // Create mint
      const mint = await createMint(
        connection,
        authority,
        authority.publicKey,
        null,
        token.decimals
      );
      console.log(`  Mint: ${mint.toBase58()}`);
      
      // Create ATA for target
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
      
      console.log(`  Sent ${token.amount.toLocaleString()} ${token.symbol} to target\n`);
      
      results.push({
        name: token.name,
        symbol: token.symbol,
        mint: mint.toBase58(),
        tokenAccount: targetAta.address.toBase58(),
        amount: token.amount,
        decimals: token.decimals,
      });
    } catch (e) {
      console.log(`  ERROR: ${e.message}\n`);
    }
  }

  console.log('\n=== Summary ===');
  results.forEach(r => {
    console.log(`${r.symbol}: mint=${r.mint}, amount=${r.amount}`);
  });
  
  // Save results
  const outputPath = path.join(__dirname, 'test-tokens.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    wallet: TARGET_WALLET,
    authority: authority.publicKey.toBase58(),
    tokens: results,
    createdAt: new Date().toISOString(),
  }, null, 2));
  console.log(`\nSaved to ${outputPath}`);
}

main().catch(console.error);
