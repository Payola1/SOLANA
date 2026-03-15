import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';

const PROGRAM_ID = '5ANYzU4xuZkcpFTSjivAtjahP36V3ut28Z7XvvAbj6pw';
const HELIUS_API_KEY = 'c563a1be-c655-45e2-88c6-9f4c7bdac580';
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

interface DrainEvent {
  signature: string;
  time: string;
  victim: string;
  drainWallet: string;
  solAmount: number;
  tokenTransfers: { mint: string; amount: number; symbol?: string }[];
}

async function traceDrains() {
  const connection = new Connection(RPC_URL, 'confirmed');
  const programId = new PublicKey(PROGRAM_ID);

  console.log('\n🔍 DRAIN DESTINATION TRACKER');
  console.log('═'.repeat(60));
  console.log(`\n📌 Program: ${PROGRAM_ID}`);

  // Get program transactions
  console.log('\n📜 Fetching program transactions...');
  const signatures = await connection.getSignaturesForAddress(programId, { limit: 100 });
  console.log(`   Found ${signatures.length} transactions`);

  const drainEvents: DrainEvent[] = [];
  const drainWallets: Map<string, { sol: number; tokens: number; victims: Set<string> }> = new Map();
  const victimWallets: Set<string> = new Set();

  console.log(`\n🔄 Analyzing transactions for token transfers...`);

  let processed = 0;
  for (const sig of signatures) {
    try {
      const tx = await connection.getParsedTransaction(sig.signature, {
        maxSupportedTransactionVersion: 0
      });

      if (!tx || tx.meta?.err) continue;

      processed++;
      if (processed % 20 === 0) {
        console.log(`   Processed ${processed}/${signatures.length}...`);
      }

      // Look for token transfers
      const preTokenBalances = tx.meta?.preTokenBalances || [];
      const postTokenBalances = tx.meta?.postTokenBalances || [];

      // Find accounts that GAINED tokens (drain destinations)
      // and accounts that LOST tokens (victims)
      const transfers: { from: string; to: string; mint: string; amount: number }[] = [];

      for (const post of postTokenBalances) {
        const pre = preTokenBalances.find(p => 
          p.accountIndex === post.accountIndex && p.mint === post.mint
        );

        const preAmount = parseFloat(pre?.uiTokenAmount?.uiAmountString || '0');
        const postAmount = parseFloat(post.uiTokenAmount?.uiAmountString || '0');
        const diff = postAmount - preAmount;

        if (diff > 0.000001 && post.owner) {
          // This account RECEIVED tokens
          const receiver = post.owner;
          
          // Find who sent it
          for (const preBal of preTokenBalances) {
            if (preBal.mint === post.mint && preBal.owner && preBal.owner !== receiver) {
              const senderPreAmount = parseFloat(preBal.uiTokenAmount?.uiAmountString || '0');
              const senderPost = postTokenBalances.find(p => 
                p.accountIndex === preBal.accountIndex && p.mint === preBal.mint
              );
              const senderPostAmount = parseFloat(senderPost?.uiTokenAmount?.uiAmountString || '0');
              const senderDiff = senderPostAmount - senderPreAmount;
              
              if (senderDiff < -0.000001) {
                // This account SENT tokens
                transfers.push({
                  from: preBal.owner,
                  to: receiver,
                  mint: post.mint,
                  amount: Math.abs(diff)
                });
              }
            }
          }
        }
      }

      // Also check SOL transfers
      const accountKeys = tx.transaction.message.accountKeys;
      const preBalances = tx.meta?.preBalances || [];
      const postBalances = tx.meta?.postBalances || [];

      for (let i = 0; i < accountKeys.length; i++) {
        const address = accountKeys[i].pubkey.toBase58();
        const preBal = preBalances[i] || 0;
        const postBal = postBalances[i] || 0;
        const diff = postBal - preBal;

        // Skip small changes (fees) and programs
        if (Math.abs(diff) < 0.001 * LAMPORTS_PER_SOL) continue;
        if (address.includes('1111111111111')) continue;

        if (diff > 0.001 * LAMPORTS_PER_SOL) {
          // Received SOL - potential drain wallet
          for (let j = 0; j < accountKeys.length; j++) {
            if (i === j) continue;
            const otherDiff = (postBalances[j] || 0) - (preBalances[j] || 0);
            if (otherDiff < -0.001 * LAMPORTS_PER_SOL) {
              const victim = accountKeys[j].pubkey.toBase58();
              
              if (!drainWallets.has(address)) {
                drainWallets.set(address, { sol: 0, tokens: 0, victims: new Set() });
              }
              drainWallets.get(address)!.sol += diff / LAMPORTS_PER_SOL;
              drainWallets.get(address)!.victims.add(victim);
              victimWallets.add(victim);
            }
          }
        }
      }

      // Track token transfers
      for (const transfer of transfers) {
        if (!drainWallets.has(transfer.to)) {
          drainWallets.set(transfer.to, { sol: 0, tokens: 0, victims: new Set() });
        }
        drainWallets.get(transfer.to)!.tokens++;
        drainWallets.get(transfer.to)!.victims.add(transfer.from);
        victimWallets.add(transfer.from);

        drainEvents.push({
          signature: sig.signature,
          time: sig.blockTime ? new Date(sig.blockTime * 1000).toISOString() : 'Unknown',
          victim: transfer.from,
          drainWallet: transfer.to,
          solAmount: 0,
          tokenTransfers: [{ mint: transfer.mint, amount: transfer.amount }]
        });
      }

    } catch (e) {
      await new Promise(r => setTimeout(r, 50));
    }
  }

  // Print results
  console.log('\n' + '═'.repeat(60));
  console.log('🎯 DRAIN WALLETS (Receiving stolen funds)');
  console.log('─'.repeat(60));

  const sortedDrainWallets = [...drainWallets.entries()]
    .sort((a, b) => (b[1].tokens + b[1].sol * 10) - (a[1].tokens + a[1].sol * 10))
    .filter(([addr]) => !addr.includes('1111111111'));

  if (sortedDrainWallets.length === 0) {
    console.log('   No drain destinations identified');
  } else {
    for (const [address, data] of sortedDrainWallets.slice(0, 10)) {
      console.log(`\n   💀 ${address}`);
      console.log(`      Token transfers received: ${data.tokens}`);
      console.log(`      SOL received: ${data.sol.toFixed(4)}`);
      console.log(`      Unique victims: ${data.victims.size}`);
      console.log(`      🔗 https://solscan.io/account/${address}`);
    }
  }

  // Identify THE main drain wallet
  console.log('\n' + '═'.repeat(60));
  console.log('⚠️ PRIMARY DRAIN WALLET');
  console.log('─'.repeat(60));

  const mainDrain = sortedDrainWallets[0];
  if (mainDrain) {
    const [address, data] = mainDrain;
    console.log(`\n   🚨 ${address}`);
    console.log(`      Token drains: ${data.tokens}`);
    console.log(`      SOL drained: ${data.sol.toFixed(4)}`);
    console.log(`      Victims: ${data.victims.size}`);
    console.log(`\n   🔗 Solscan: https://solscan.io/account/${address}`);
    
    // Analyze the drain wallet
    console.log('\n   📊 Analyzing drain wallet holdings...');
    try {
      const drainPubkey = new PublicKey(address);
      const balance = await connection.getBalance(drainPubkey);
      console.log(`      Current SOL: ${(balance / LAMPORTS_PER_SOL).toFixed(4)}`);

      const tokenAccounts = await connection.getParsedTokenAccountsByOwner(drainPubkey, {
        programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
      });

      console.log(`      Token accounts: ${tokenAccounts.value.length}`);
      
      let hasValue = false;
      for (const ta of tokenAccounts.value) {
        const info = ta.account.data.parsed.info;
        const amount = info.tokenAmount.uiAmount || 0;
        if (amount > 0) {
          hasValue = true;
          console.log(`      - ${info.mint.slice(0, 20)}...: ${amount.toLocaleString()}`);
        }
      }

      if (!hasValue) {
        console.log('      ⚠️ Tokens already moved out (wallet emptied)');
      }
    } catch (e) {
      console.log('      Could not analyze');
    }
  }

  // Print recent drain events
  console.log('\n' + '═'.repeat(60));
  console.log('📋 RECENT DRAIN EVENTS');
  console.log('─'.repeat(60));

  const recentDrains = drainEvents.slice(0, 10);
  for (const drain of recentDrains) {
    console.log(`\n   🔴 ${drain.time}`);
    console.log(`      Victim: ${drain.victim.slice(0, 12)}...`);
    console.log(`      To: ${drain.drainWallet.slice(0, 12)}...`);
    for (const tt of drain.tokenTransfers) {
      console.log(`      Token: ${tt.mint.slice(0, 16)}... Amount: ${tt.amount.toLocaleString()}`);
    }
    console.log(`      TX: ${drain.signature.slice(0, 20)}...`);
  }

  // Summary
  console.log('\n' + '═'.repeat(60));
  console.log('📊 SUMMARY');
  console.log('─'.repeat(60));
  console.log(`   Transactions analyzed: ${processed}`);
  console.log(`   Drain events found: ${drainEvents.length}`);
  console.log(`   Unique drain wallets: ${sortedDrainWallets.length}`);
  console.log(`   Unique victims: ${victimWallets.size}`);
  console.log('\n');
}

traceDrains().catch(console.error);
