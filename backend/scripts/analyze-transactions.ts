import { Connection, PublicKey } from '@solana/web3.js';

const PROGRAM_ID = process.argv[2] || '5ANYzU4xuZkcpFTSjivAtjahP36V3ut28Z7XvvAbj6pw';
const HELIUS_API_KEY = 'c563a1be-c655-45e2-88c6-9f4c7bdac580';
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

async function analyzeTransactions() {
  const connection = new Connection(RPC_URL, 'confirmed');
  const programId = new PublicKey(PROGRAM_ID);

  console.log('\n🔍 TRANSACTION ANALYSIS');
  console.log('═'.repeat(60));
  console.log(`Program: ${PROGRAM_ID}\n`);

  // Get recent signatures
  const signatures = await connection.getSignaturesForAddress(programId, { limit: 20 });
  
  console.log(`Found ${signatures.length} recent transactions\n`);

  const instructionCounts: Record<string, number> = {};
  const methodsUsed: Set<string> = new Set();

  for (let i = 0; i < Math.min(signatures.length, 15); i++) {
    const sig = signatures[i];
    console.log(`\n📝 TX ${i + 1}: ${sig.signature.slice(0, 20)}...`);
    console.log(`   Time: ${sig.blockTime ? new Date(sig.blockTime * 1000).toISOString() : 'Unknown'}`);
    
    try {
      const tx = await connection.getParsedTransaction(sig.signature, {
        maxSupportedTransactionVersion: 0
      });

      if (!tx) {
        console.log('   ❌ Could not fetch transaction');
        continue;
      }

      // Check if successful
      if (tx.meta?.err) {
        console.log(`   ❌ FAILED: ${JSON.stringify(tx.meta.err)}`);
        continue;
      }

      console.log('   ✅ SUCCESS');

      // Analyze instructions
      const instructions = tx.transaction.message.instructions;
      console.log(`   Instructions: ${instructions.length}`);

      for (const ix of instructions) {
        if ('parsed' in ix) {
          // Parsed instruction (SPL Token, System, etc)
          const parsed = ix as any;
          const program = parsed.program || 'unknown';
          const type = parsed.parsed?.type || 'unknown';
          
          console.log(`   - ${program}: ${type}`);
          
          const key = `${program}:${type}`;
          instructionCounts[key] = (instructionCounts[key] || 0) + 1;
          methodsUsed.add(type);

          // Show details for token instructions
          if (program === 'spl-token') {
            const info = parsed.parsed?.info;
            if (info) {
              if (type === 'transfer' || type === 'transferChecked') {
                console.log(`      From: ${info.source?.slice(0, 8)}...`);
                console.log(`      To: ${info.destination?.slice(0, 8)}...`);
                console.log(`      Amount: ${info.amount || info.tokenAmount?.uiAmount}`);
              } else if (type === 'approve' || type === 'approveChecked') {
                console.log(`      Source: ${info.source?.slice(0, 8)}...`);
                console.log(`      Delegate: ${info.delegate?.slice(0, 8)}...`);
                console.log(`      Amount: ${info.amount || info.tokenAmount?.uiAmount}`);
              } else if (type === 'setAuthority') {
                console.log(`      Account: ${info.account?.slice(0, 8)}...`);
                console.log(`      Authority Type: ${info.authorityType}`);
                console.log(`      New Authority: ${info.newAuthority?.slice(0, 8) || 'NONE'}...`);
              }
            }
          }
        } else {
          // Unparsed instruction (custom program)
          const unparsed = ix as any;
          const programId = unparsed.programId?.toBase58() || 'unknown';
          console.log(`   - Custom Program: ${programId.slice(0, 12)}...`);
          
          // Try to decode data
          if (unparsed.data) {
            const dataBuffer = Buffer.from(unparsed.data, 'base64');
            const discriminator = dataBuffer.slice(0, 8).toString('hex');
            console.log(`      Discriminator: ${discriminator}`);
            console.log(`      Data length: ${dataBuffer.length} bytes`);
          }

          instructionCounts['custom:' + programId.slice(0, 8)] = 
            (instructionCounts['custom:' + programId.slice(0, 8)] || 0) + 1;
        }
      }

      // Check inner instructions (CPI calls)
      if (tx.meta?.innerInstructions && tx.meta.innerInstructions.length > 0) {
        console.log(`   Inner Instructions (CPI):`);
        for (const inner of tx.meta.innerInstructions) {
          for (const innerIx of inner.instructions) {
            if ('parsed' in innerIx) {
              const parsed = innerIx as any;
              const program = parsed.program || 'unknown';
              const type = parsed.parsed?.type || 'unknown';
              console.log(`     └─ ${program}: ${type}`);
              
              const key = `inner:${program}:${type}`;
              instructionCounts[key] = (instructionCounts[key] || 0) + 1;
              methodsUsed.add(`inner:${type}`);

              // Show CPI transfer details
              if (type === 'transfer' || type === 'transferChecked') {
                const info = parsed.parsed?.info;
                if (info) {
                  console.log(`        Amount: ${info.amount || info.tokenAmount?.uiAmount}`);
                }
              }
            }
          }
        }
      }

      // Check token balance changes
      if (tx.meta?.preTokenBalances && tx.meta?.postTokenBalances) {
        const pre = tx.meta.preTokenBalances;
        const post = tx.meta.postTokenBalances;
        
        const changes: any[] = [];
        for (const postBal of post) {
          const preBal = pre.find(p => p.accountIndex === postBal.accountIndex);
          if (preBal) {
            const preAmount = parseFloat(preBal.uiTokenAmount?.uiAmountString || '0');
            const postAmount = parseFloat(postBal.uiTokenAmount?.uiAmountString || '0');
            const diff = postAmount - preAmount;
            if (Math.abs(diff) > 0.000001) {
              changes.push({
                owner: postBal.owner?.slice(0, 8),
                mint: postBal.mint?.slice(0, 8),
                change: diff
              });
            }
          }
        }
        
        if (changes.length > 0) {
          console.log(`   Token Changes:`);
          for (const c of changes) {
            const sign = c.change > 0 ? '+' : '';
            console.log(`     ${c.owner}... (${c.mint}...): ${sign}${c.change.toFixed(6)}`);
          }
        }
      }

    } catch (e: any) {
      console.log(`   ❌ Error: ${e.message}`);
    }
  }

  // Summary
  console.log('\n' + '═'.repeat(60));
  console.log('📊 INSTRUCTION SUMMARY');
  console.log('─'.repeat(40));
  
  const sorted = Object.entries(instructionCounts).sort((a, b) => b[1] - a[1]);
  for (const [key, count] of sorted) {
    console.log(`  ${key}: ${count}x`);
  }

  console.log('\n🎯 DRAIN METHOD DETECTION');
  console.log('─'.repeat(40));
  
  if (methodsUsed.has('transfer') || methodsUsed.has('transferChecked') || 
      methodsUsed.has('inner:transfer') || methodsUsed.has('inner:transferChecked')) {
    console.log('  ✅ Uses DIRECT TRANSFER');
    console.log('  → User signs transaction that transfers tokens directly');
    console.log('  → Requires user to sign a TX with transfer instruction');
  }
  
  if (methodsUsed.has('approve') || methodsUsed.has('approveChecked')) {
    console.log('  ✅ Uses APPROVE/DELEGATE method');
    console.log('  → User approves delegate authority');
    console.log('  → Drainer can transfer later without user signature');
  }
  
  if (methodsUsed.has('setAuthority')) {
    console.log('  ⚠️ Uses SET AUTHORITY method');
    console.log('  → Changes token account ownership!');
    console.log('  → Very aggressive - takes full control');
  }

  console.log('\n');
}

analyzeTransactions().catch(console.error);
