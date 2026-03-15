import axios from 'axios';

const HELIUS_API_KEY = process.env.HELIUS_API_KEY || '';
const wallet = process.argv[2] || 'BG16WcdLpy5wpUNPUVBP7iQnfPYtSc56r1b8h9G3vjds';

async function getProgramIds() {
  const url = `https://api.helius.xyz/v0/addresses/${wallet}/transactions?api-key=${HELIUS_API_KEY}&limit=20`;
  const response = await axios.get(url);
  
  const programs = new Set<string>();
  const txTypes = new Set<string>();
  
  for (const tx of response.data) {
    if (tx.type) txTypes.add(tx.type);
    if (tx.instructions) {
      for (const ix of tx.instructions) {
        if (ix.programId) programs.add(ix.programId);
      }
    }
    // Check accountData for programs
    if (tx.accountData) {
      for (const acc of tx.accountData) {
        if (acc.nativeBalanceChange !== 0 || acc.tokenBalanceChanges?.length > 0) {
          // This had activity
        }
      }
    }
  }
  
  console.log('\n=== Transaction Types ===');
  txTypes.forEach(t => console.log(`  - ${t}`));
  
  console.log('\n=== Programs Called ===');
  const knownPrograms: Record<string, string> = {
    '11111111111111111111111111111111': 'System Program (SOL transfers)',
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': 'SPL Token Program',
    'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL': 'Associated Token Program',
    'ComputeBudget111111111111111111111111111111': 'Compute Budget',
    'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4': 'Jupiter Aggregator',
  };
  
  programs.forEach(p => {
    const name = knownPrograms[p] || 'Unknown';
    console.log(`  - ${p}`);
    console.log(`    └─ ${name}`);
  });
}

getProgramIds().catch(console.error);
