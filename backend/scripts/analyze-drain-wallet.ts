import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';

const DRAIN_WALLET = process.argv[2] || 'BKVM59wJYMXnZfTkacKjnqNwChLFmbTcdFBsEc6UKUxx';
const HELIUS_API_KEY = 'c563a1be-c655-45e2-88c6-9f4c7bdac580';
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

async function analyzeDrainWallet() {
  const connection = new Connection(RPC_URL, 'confirmed');
  const wallet = new PublicKey(DRAIN_WALLET);

  console.log('\n💀 DRAIN WALLET DEEP ANALYSIS');
  console.log('═'.repeat(60));
  console.log(`\n📌 Wallet: ${DRAIN_WALLET}`);
  console.log(`🔗 https://solscan.io/account/${DRAIN_WALLET}`);

  // Get current balance
  const balance = await connection.getBalance(wallet);
  console.log(`\n💰 Current SOL Balance: ${(balance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);

  // Get ALL transaction history (up to 1000)
  console.log('\n📜 Fetching full transaction history...');
  
  let allSignatures: any[] = [];
  let lastSig: string | undefined = undefined;
  
  for (let i = 0; i < 10; i++) { // Max 10 pages = 1000 txs
    const sigs = await connection.getSignaturesForAddress(wallet, {
      limit: 100,
      before: lastSig
    });
    
    if (sigs.length === 0) break;
    
    allSignatures.push(...sigs);
    lastSig = sigs[sigs.length - 1].signature;
    
    console.log(`   Fetched ${allSignatures.length} signatures...`);
    
    if (sigs.length < 100) break;
  }

  console.log(`\n   Total transactions: ${allSignatures.length}`);

  // Find first and last transaction
  if (allSignatures.length > 0) {
    const newest = allSignatures[0];
    const oldest = allSignatures[allSignatures.length - 1];

    console.log('\n📅 TIMELINE');
    console.log('─'.repeat(40));
    
    if (oldest.blockTime) {
      const startDate = new Date(oldest.blockTime * 1000);
      const now = new Date();
      const ageMs = now.getTime() - startDate.getTime();
      const ageDays = Math.floor(ageMs / (1000 * 60 * 60 * 24));
      const ageHours = Math.floor((ageMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      
      console.log(`   🚀 Operation Started: ${startDate.toISOString()}`);
      console.log(`   ⏱️ Age: ${ageDays} days, ${ageHours} hours`);
      console.log(`   📝 First TX: ${oldest.signature.slice(0, 30)}...`);
    }

    if (newest.blockTime) {
      const lastDate = new Date(newest.blockTime * 1000);
      console.log(`   🔴 Last Activity: ${lastDate.toISOString()}`);
      console.log(`   📝 Latest TX: ${newest.signature.slice(0, 30)}...`);
    }

    // Calculate activity rate
    if (oldest.blockTime && newest.blockTime) {
      const durationHours = (newest.blockTime - oldest.blockTime) / 3600;
      const txPerHour = allSignatures.length / Math.max(durationHours, 1);
      console.log(`   📊 Activity Rate: ${txPerHour.toFixed(2)} txs/hour`);
    }
  }

  // Analyze where funds came FROM
  console.log('\n📥 FUNDING SOURCES (Who sent to this wallet)');
  console.log('─'.repeat(40));

  const fundingSources: Map<string, { sol: number; tokens: number; firstSeen: number }> = new Map();
  const outflowDests: Map<string, { sol: number; tokens: number; lastSeen: number }> = new Map();

  let analyzedCount = 0;
  for (const sig of allSignatures.slice(0, 200)) {
    try {
      const tx = await connection.getParsedTransaction(sig.signature, {
        maxSupportedTransactionVersion: 0
      });

      if (!tx || tx.meta?.err) continue;
      analyzedCount++;
      
      if (analyzedCount % 50 === 0) {
        console.log(`   Analyzing ${analyzedCount}/200...`);
      }

      const accountKeys = tx.transaction.message.accountKeys;
      const preBalances = tx.meta?.preBalances || [];
      const postBalances = tx.meta?.postBalances || [];

      // Find this wallet's index
      const walletIndex = accountKeys.findIndex(k => 
        k.pubkey.toBase58() === DRAIN_WALLET
      );

      if (walletIndex < 0) continue;

      const preBal = preBalances[walletIndex] || 0;
      const postBal = postBalances[walletIndex] || 0;
      const diff = postBal - preBal;

      // Find counterparty for SOL transfers
      for (let j = 0; j < accountKeys.length; j++) {
        if (j === walletIndex) continue;
        
        const addr = accountKeys[j].pubkey.toBase58();
        
        // Skip system programs
        if (addr.length < 40 || addr.includes('1111111111111')) continue;

        const otherPre = preBalances[j] || 0;
        const otherPost = postBalances[j] || 0;
        const otherDiff = otherPost - otherPre;

        if (diff > 0.001 * LAMPORTS_PER_SOL && otherDiff < -0.001 * LAMPORTS_PER_SOL) {
          // This address sent SOL to drain wallet
          if (!fundingSources.has(addr)) {
            fundingSources.set(addr, { sol: 0, tokens: 0, firstSeen: sig.blockTime || 0 });
          }
          fundingSources.get(addr)!.sol += diff / LAMPORTS_PER_SOL;
          if (sig.blockTime && sig.blockTime < fundingSources.get(addr)!.firstSeen) {
            fundingSources.get(addr)!.firstSeen = sig.blockTime;
          }
        }

        if (diff < -0.001 * LAMPORTS_PER_SOL && otherDiff > 0.001 * LAMPORTS_PER_SOL) {
          // This wallet sent SOL to this address (outflow)
          if (!outflowDests.has(addr)) {
            outflowDests.set(addr, { sol: 0, tokens: 0, lastSeen: sig.blockTime || 0 });
          }
          outflowDests.get(addr)!.sol += Math.abs(diff) / LAMPORTS_PER_SOL;
          if (sig.blockTime && sig.blockTime > outflowDests.get(addr)!.lastSeen) {
            outflowDests.get(addr)!.lastSeen = sig.blockTime;
          }
        }
      }

      // Track token transfers
      const preTokenBalances = tx.meta?.preTokenBalances || [];
      const postTokenBalances = tx.meta?.postTokenBalances || [];

      for (const post of postTokenBalances) {
        const pre = preTokenBalances.find(p => 
          p.accountIndex === post.accountIndex && p.mint === post.mint
        );

        const preAmount = parseFloat(pre?.uiTokenAmount?.uiAmountString || '0');
        const postAmount = parseFloat(post.uiTokenAmount?.uiAmountString || '0');
        const diff = postAmount - preAmount;

        if (Math.abs(diff) > 0.000001 && post.owner) {
          if (diff > 0 && post.owner === DRAIN_WALLET) {
            // Received tokens - find sender
            for (const preBal of preTokenBalances) {
              if (preBal.mint === post.mint && preBal.owner && preBal.owner !== DRAIN_WALLET) {
                if (!fundingSources.has(preBal.owner)) {
                  fundingSources.set(preBal.owner, { sol: 0, tokens: 0, firstSeen: sig.blockTime || 0 });
                }
                fundingSources.get(preBal.owner)!.tokens++;
              }
            }
          } else if (diff < 0 && post.owner === DRAIN_WALLET) {
            // Sent tokens - find receiver
            for (const postBal of postTokenBalances) {
              if (postBal.mint === post.mint && postBal.owner && postBal.owner !== DRAIN_WALLET) {
                const destPreAmount = parseFloat(preTokenBalances.find(p => 
                  p.accountIndex === postBal.accountIndex
                )?.uiTokenAmount?.uiAmountString || '0');
                const destPostAmount = parseFloat(postBal.uiTokenAmount?.uiAmountString || '0');
                
                if (destPostAmount > destPreAmount) {
                  if (!outflowDests.has(postBal.owner)) {
                    outflowDests.set(postBal.owner, { sol: 0, tokens: 0, lastSeen: sig.blockTime || 0 });
                  }
                  outflowDests.get(postBal.owner)!.tokens++;
                }
              }
            }
          }
        }
      }

    } catch (e) {
      await new Promise(r => setTimeout(r, 50));
    }
  }

  // Print funding sources (victims)
  const sortedSources = [...fundingSources.entries()]
    .sort((a, b) => (b[1].sol + b[1].tokens) - (a[1].sol + a[1].tokens))
    .slice(0, 15);

  console.log(`\n   Top ${sortedSources.length} victims/sources:`);
  for (const [addr, data] of sortedSources) {
    const date = data.firstSeen ? new Date(data.firstSeen * 1000).toISOString().slice(0, 10) : 'Unknown';
    console.log(`\n   🎯 ${addr}`);
    console.log(`      SOL sent: ${data.sol.toFixed(4)}`);
    console.log(`      Token transfers: ${data.tokens}`);
    console.log(`      First seen: ${date}`);
  }

  // Print outflow destinations (where profits go)
  console.log('\n📤 OUTFLOW DESTINATIONS (Where profits are sent)');
  console.log('─'.repeat(40));

  const sortedOutflows = [...outflowDests.entries()]
    .sort((a, b) => (b[1].sol + b[1].tokens) - (a[1].sol + a[1].tokens))
    .slice(0, 10);

  if (sortedOutflows.length === 0) {
    console.log('   ⚠️ No significant outflows detected - HOLDING funds');
  } else {
    for (const [addr, data] of sortedOutflows) {
      const date = data.lastSeen ? new Date(data.lastSeen * 1000).toISOString().slice(0, 10) : 'Unknown';
      console.log(`\n   💸 ${addr}`);
      console.log(`      SOL received: ${data.sol.toFixed(4)}`);
      console.log(`      Token transfers: ${data.tokens}`);
      console.log(`      Last transfer: ${date}`);
      console.log(`      🔗 https://solscan.io/account/${addr}`);
    }
  }

  // Get token holdings value estimate
  console.log('\n💎 TOKEN HOLDINGS ANALYSIS');
  console.log('─'.repeat(40));

  try {
    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(wallet, {
      programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
    });

    const token2022Accounts = await connection.getParsedTokenAccountsByOwner(wallet, {
      programId: new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
    });

    const allTokens = [...tokenAccounts.value, ...token2022Accounts.value];
    
    console.log(`   Total token accounts: ${allTokens.length}`);
    
    // Count tokens with non-zero balance
    let nonZeroCount = 0;
    const significantTokens: { mint: string; amount: number }[] = [];
    
    for (const ta of allTokens) {
      const info = ta.account.data.parsed.info;
      const amount = info.tokenAmount.uiAmount || 0;
      if (amount > 0) {
        nonZeroCount++;
        significantTokens.push({ mint: info.mint, amount });
      }
    }

    console.log(`   Non-zero balances: ${nonZeroCount}`);

    // Sort by amount and show top holdings
    significantTokens.sort((a, b) => b.amount - a.amount);
    
    console.log('\n   📊 Top 20 token holdings by amount:');
    for (const token of significantTokens.slice(0, 20)) {
      const amountStr = token.amount >= 1e9 
        ? `${(token.amount / 1e9).toFixed(2)}B`
        : token.amount >= 1e6 
          ? `${(token.amount / 1e6).toFixed(2)}M`
          : token.amount >= 1e3
            ? `${(token.amount / 1e3).toFixed(2)}K`
            : token.amount.toFixed(2);
      
      console.log(`      ${token.mint.slice(0, 20)}...: ${amountStr}`);
    }

  } catch (e) {
    console.log('   Could not fetch token holdings');
  }

  // Summary
  console.log('\n' + '═'.repeat(60));
  console.log('📋 OPERATION SUMMARY');
  console.log('─'.repeat(40));
  console.log(`   Total transactions: ${allSignatures.length}`);
  console.log(`   Unique victims: ${fundingSources.size}`);
  console.log(`   Current SOL holdings: ${(balance / LAMPORTS_PER_SOL).toFixed(4)}`);
  console.log(`   Outflow destinations: ${outflowDests.size}`);
  console.log('\n');
}

analyzeDrainWallet().catch(console.error);
