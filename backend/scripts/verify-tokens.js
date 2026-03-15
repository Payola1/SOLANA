/**
 * Verify test tokens exist in target wallet
 */
const { Connection, PublicKey, clusterApiUrl } = require('@solana/web3.js');
const { TOKEN_PROGRAM_ID } = require('@solana/spl-token');

const TARGET = process.argv[2] || '6YdgzBTZwskaWfyfsuWEf1orvV3KGYp2PZKAtShwnRxU';

async function main() {
  const connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
  const owner = new PublicKey(TARGET);
  
  // Get SOL balance
  const sol = await connection.getBalance(owner);
  console.log(`Wallet: ${TARGET}`);
  console.log(`SOL: ${sol / 1e9}\n`);
  
  // Get all token accounts
  const tokenAccounts = await connection.getParsedTokenAccountsByOwner(owner, {
    programId: TOKEN_PROGRAM_ID,
  });
  
  console.log(`Token accounts: ${tokenAccounts.value.length}`);
  tokenAccounts.value.forEach(ta => {
    const info = ta.account.data.parsed.info;
    const mint = info.mint;
    const amount = info.tokenAmount.uiAmount;
    const decimals = info.tokenAmount.decimals;
    console.log(`  Mint: ${mint}  |  Balance: ${amount}  |  Decimals: ${decimals}`);
  });
}

main().catch(console.error);
