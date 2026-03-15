import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';

const WALLET_ADDRESS = process.argv[2] || '2XxegSqY92y6mAb7fpJBpArxQyxLYhp2DsrEubjYmfxR';
const HELIUS_API_KEY = 'c563a1be-c655-45e2-88c6-9f4c7bdac580';
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

interface FundFlow {
  address: string;
  solAmount: number;
  tokenTransfers: { mint: string; amount: number }[];
  direction: 'inflow' | 'outflow';
  txCount: number;
}

async function traceFunds() {
  const connection = new Connection(RPC_URL, 'confirmed');
  const wallet = new PublicKey(WALLET_ADDRESS);

  console.log('\n💰 FUND FLOW TRACER');
  console.log('═'.repeat(60));
  console.log(`\n📌 Tracing: ${WALLET_ADDRESS}`);

  // Get all signatures
  console.log('\n📜 Fetching transaction history...');
  const allSignatures = await connection.getSignaturesForAddress(wallet, { limit: 200 });
  console.log(`   Found ${allSignatures.length} transactions`);

  const inflows: Map<string, FundFlow> = new Map();
  const outflows: Map<string, FundFlow> = new Map();
  const tokenFlows: Map<string, { mint: string; amount: number; to: string }[]> = new Map();

  let processedCount = 0;
  const totalToProcess = Math.min(allSignatures.length, 100);

  console.log(`\n🔄 Analyzing ${totalToProcess} transactions...`);

  for (let i = 0; i < totalToProcess; i++) {
    const sig = allSignatures[i];
    
    try {
      const tx = await connection.getParsedTransaction(sig.signature, {
        maxSupportedTransactionVersion: 0
      });

      if (!tx || tx.meta?.err) continue;

      processedCount++;
      if (processedCount % 20 === 0) {
        console.log(`   Processed ${processedCount}/${totalToProcess}...`);
      }

      const accountKeys = tx.transaction.message.accountKeys;
      const preBalances = tx.meta?.preBalances || [];
      const postBalances = tx.meta?.postBalances || [];

      // Find our wallet's index
      const walletIndex = accountKeys.findIndex(k => 
        k.pubkey.toBase58() === WALLET_ADDRESS
      );

      if (walletIndex < 0) continue;

      // Analyze SOL balance changes
      const preBal = preBalances[walletIndex] || 0;
      const postBal = postBalances[walletIndex] || 0;
      const diff = postBal - preBal;

      // Find counterparty
      for (let j = 0; j < accountKeys.length; j++) {
        if (j === walletIndex) continue;
        
        const otherPreBal = preBalances[j] || 0;
        const otherPostBal = postBalances[j] || 0;
        const otherDiff = otherPostBal - otherPreBal;

        // Skip if no significant change
        if (Math.abs(otherDiff) < 1000) continue;

        const otherAddress = accountKeys[j].pubkey.toBase58();
        
        // Skip system programs
        if (otherAddress.startsWith('11111111') || 
            otherAddress.includes('Program') ||
            otherAddress.includes('Sysvar')) continue;

        if (diff > 0 && otherDiff < 0) {
          // Inflow from this address
          if (!inflows.has(otherAddress)) {
            inflows.set(otherAddress, {
              address: otherAddress,
              solAmount: 0,
              tokenTransfers: [],
              direction: 'inflow',
              txCount: 0
            });
          }
          const flow = inflows.get(otherAddress)!;
          flow.solAmount += diff;
          flow.txCount++;
        } else if (diff < 0 && otherDiff > 0) {
          // Outflow to this address
          if (!outflows.has(otherAddress)) {
            outflows.set(otherAddress, {
              address: otherAddress,
              solAmount: 0,
              tokenTransfers: [],
              direction: 'outflow',
              txCount: 0
            });
          }
          const flow = outflows.get(otherAddress)!;
          flow.solAmount += Math.abs(diff);
          flow.txCount++;
        }
      }

      // Analyze token transfers
      const preTokenBalances = tx.meta?.preTokenBalances || [];
      const postTokenBalances = tx.meta?.postTokenBalances || [];

      for (const post of postTokenBalances) {
        const pre = preTokenBalances.find(p => 
          p.accountIndex === post.accountIndex
        );

        const preAmount = parseFloat(pre?.uiTokenAmount?.uiAmountString || '0');
        const postAmount = parseFloat(post.uiTokenAmount?.uiAmountString || '0');
        const diff = postAmount - preAmount;

        if (Math.abs(diff) > 0.000001 && post.owner) {
          const owner = post.owner;
          const mint = post.mint;

          if (diff > 0 && owner !== WALLET_ADDRESS) {
            // Token sent TO this owner
            if (!outflows.has(owner)) {
              outflows.set(owner, {
                address: owner,
                solAmount: 0,
                tokenTransfers: [],
                direction: 'outflow',
                txCount: 0
              });
            }
            outflows.get(owner)!.tokenTransfers.push({ mint, amount: diff });
          }
        }
      }

    } catch (e) {
      // Skip failed fetches
      await new Promise(r => setTimeout(r, 100));
    }
  }

  // Print results
  console.log('\n' + '═'.repeat(60));
  console.log('📥 FUNDING SOURCES (Who sent funds to this wallet)');
  console.log('─'.repeat(60));

  const sortedInflows = [...inflows.values()].sort((a, b) => b.solAmount - a.solAmount);
  
  if (sortedInflows.length === 0) {
    console.log('   No significant inflows detected');
  } else {
    let totalInflow = 0;
    for (const flow of sortedInflows.slice(0, 10)) {
      const sol = flow.solAmount / LAMPORTS_PER_SOL;
      totalInflow += sol;
      console.log(`\n   📍 ${flow.address}`);
      console.log(`      SOL: ${sol.toFixed(4)} (${flow.txCount} txs)`);
      console.log(`      🔗 https://solscan.io/account/${flow.address}`);
    }
    console.log(`\n   💰 Total inflow: ${totalInflow.toFixed(4)} SOL`);
  }

  console.log('\n' + '═'.repeat(60));
  console.log('📤 DRAIN DESTINATIONS (Where funds are going)');
  console.log('─'.repeat(60));

  const sortedOutflows = [...outflows.values()].sort((a, b) => 
    (b.solAmount + b.tokenTransfers.length * 1000000000) - 
    (a.solAmount + a.tokenTransfers.length * 1000000000)
  );

  if (sortedOutflows.length === 0) {
    console.log('   No significant outflows detected');
  } else {
    let totalOutflow = 0;
    for (const flow of sortedOutflows.slice(0, 15)) {
      const sol = flow.solAmount / LAMPORTS_PER_SOL;
      totalOutflow += sol;
      
      console.log(`\n   📍 ${flow.address}`);
      if (flow.solAmount > 0) {
        console.log(`      SOL: ${sol.toFixed(4)} (${flow.txCount} txs)`);
      }
      if (flow.tokenTransfers.length > 0) {
        console.log(`      Tokens received:`);
        for (const tt of flow.tokenTransfers.slice(0, 5)) {
          console.log(`         - ${tt.mint.slice(0, 12)}...: ${tt.amount.toLocaleString()}`);
        }
      }
      console.log(`      🔗 https://solscan.io/account/${flow.address}`);
    }
    console.log(`\n   💰 Total SOL outflow: ${totalOutflow.toFixed(4)} SOL`);
  }

  // Identify likely main drain wallet
  console.log('\n' + '═'.repeat(60));
  console.log('🎯 LIKELY MAIN DRAIN WALLET');
  console.log('─'.repeat(60));

  const mainDrain = sortedOutflows.find(f => 
    f.tokenTransfers.length > 0 || f.solAmount > 0.1 * LAMPORTS_PER_SOL
  );

  if (mainDrain) {
    console.log(`\n   ⚠️ PRIMARY DESTINATION: ${mainDrain.address}`);
    console.log(`   SOL received: ${(mainDrain.solAmount / LAMPORTS_PER_SOL).toFixed(4)}`);
    console.log(`   Token types received: ${mainDrain.tokenTransfers.length}`);
    console.log(`   🔗 https://solscan.io/account/${mainDrain.address}`);
    
    // Now analyze this wallet
    console.log('\n   📊 Analyzing main drain wallet...');
    
    try {
      const drainWallet = new PublicKey(mainDrain.address);
      const drainBalance = await connection.getBalance(drainWallet);
      console.log(`   Current balance: ${(drainBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
      
      const drainTokens = await connection.getParsedTokenAccountsByOwner(drainWallet, {
        programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
      });
      
      if (drainTokens.value.length > 0) {
        console.log(`   Token accounts: ${drainTokens.value.length}`);
        let totalValue = 0;
        for (const ta of drainTokens.value.slice(0, 10)) {
          const info = ta.account.data.parsed.info;
          const amount = info.tokenAmount.uiAmount || 0;
          if (amount > 0) {
            console.log(`      - ${info.mint.slice(0, 16)}...: ${amount.toLocaleString()}`);
          }
        }
      }
    } catch (e) {
      console.log('   Could not analyze drain wallet');
    }
  } else {
    console.log('   Could not identify main drain destination');
  }

  console.log('\n' + '═'.repeat(60));
  console.log('📋 SUMMARY');
  console.log('─'.repeat(60));
  console.log(`   Transactions analyzed: ${processedCount}`);
  console.log(`   Unique funding sources: ${inflows.size}`);
  console.log(`   Unique destinations: ${outflows.size}`);
  console.log('\n');
}

traceFunds().catch(console.error);
