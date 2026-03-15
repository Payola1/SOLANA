import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';

const WALLET_ADDRESS = process.argv[2] || '2XxegSqY92y6mAb7fpJBpArxQyxLYhp2DsrEubjYmfxR';
const HELIUS_API_KEY = 'c563a1be-c655-45e2-88c6-9f4c7bdac580';
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

interface WalletProfile {
  address: string;
  balance: number;
  age: string;
  totalTxCount: number;
  recentActivity: any[];
  connectedWallets: string[];
  tokenAccounts: any[];
  fundingSources: string[];
  drainDestinations: string[];
}

async function analyzeWallet() {
  const connection = new Connection(RPC_URL, 'confirmed');
  const wallet = new PublicKey(WALLET_ADDRESS);

  console.log('\n👤 WALLET PROFILE ANALYZER');
  console.log('═'.repeat(60));
  console.log(`\n📌 Wallet: ${WALLET_ADDRESS}`);
  console.log(`🔗 Solscan: https://solscan.io/account/${WALLET_ADDRESS}`);

  // Get balance
  const balance = await connection.getBalance(wallet);
  console.log(`\n💰 BALANCE`);
  console.log('─'.repeat(40));
  console.log(`   SOL Balance: ${(balance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
  console.log(`   USD Value: ~$${((balance / LAMPORTS_PER_SOL) * 100).toFixed(2)} (est.)`);

  // Get token accounts
  console.log(`\n🪙 TOKEN HOLDINGS`);
  console.log('─'.repeat(40));
  
  try {
    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(wallet, {
      programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
    });

    if (tokenAccounts.value.length > 0) {
      console.log(`   Found ${tokenAccounts.value.length} token accounts:`);
      for (const ta of tokenAccounts.value.slice(0, 10)) {
        const info = ta.account.data.parsed.info;
        const amount = info.tokenAmount.uiAmount || 0;
        if (amount > 0) {
          console.log(`   - ${info.mint.slice(0, 12)}...: ${amount.toLocaleString()}`);
        }
      }
    } else {
      console.log('   No SPL tokens held');
    }

    // Check Token-2022 as well
    const token2022Accounts = await connection.getParsedTokenAccountsByOwner(wallet, {
      programId: new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
    });

    if (token2022Accounts.value.length > 0) {
      console.log(`\n   Token-2022 accounts: ${token2022Accounts.value.length}`);
      for (const ta of token2022Accounts.value.slice(0, 5)) {
        const info = ta.account.data.parsed.info;
        const amount = info.tokenAmount.uiAmount || 0;
        if (amount > 0) {
          console.log(`   - ${info.mint.slice(0, 12)}...: ${amount.toLocaleString()}`);
        }
      }
    }
  } catch (e) {
    console.log('   Could not fetch token accounts');
  }

  // Analyze transaction history
  console.log(`\n📜 TRANSACTION HISTORY`);
  console.log('─'.repeat(40));

  const signatures = await connection.getSignaturesForAddress(wallet, { limit: 100 });
  console.log(`   Recent transactions: ${signatures.length}`);

  if (signatures.length > 0) {
    const first = signatures[0];
    const last = signatures[signatures.length - 1];
    
    if (first.blockTime) {
      console.log(`   Most recent: ${new Date(first.blockTime * 1000).toISOString()}`);
    }
    if (last.blockTime) {
      console.log(`   Oldest (in sample): ${new Date(last.blockTime * 1000).toISOString()}`);
      
      const ageSeconds = Date.now() / 1000 - last.blockTime;
      const ageDays = Math.floor(ageSeconds / 86400);
      console.log(`   Activity span: ${ageDays}+ days`);
    }
  }

  // Analyze SOL flows
  console.log(`\n💸 SOL FLOW ANALYSIS`);
  console.log('─'.repeat(40));

  const inflows: Map<string, number> = new Map();
  const outflows: Map<string, number> = new Map();
  let totalReceived = 0;
  let totalSent = 0;

  for (let i = 0; i < Math.min(signatures.length, 50); i++) {
    try {
      const tx = await connection.getParsedTransaction(signatures[i].signature, {
        maxSupportedTransactionVersion: 0
      });

      if (!tx || tx.meta?.err) continue;

      const accountKeys = tx.transaction.message.accountKeys;
      const preBalances = tx.meta?.preBalances || [];
      const postBalances = tx.meta?.postBalances || [];

      // Find our wallet's index
      const walletIndex = accountKeys.findIndex(k => 
        k.pubkey.toBase58() === WALLET_ADDRESS
      );

      if (walletIndex >= 0) {
        const preBal = preBalances[walletIndex] || 0;
        const postBal = postBalances[walletIndex] || 0;
        const diff = postBal - preBal;

        if (diff > 0) {
          totalReceived += diff;
          // Try to find source
          for (let j = 0; j < accountKeys.length; j++) {
            if (j !== walletIndex) {
              const otherPreBal = preBalances[j] || 0;
              const otherPostBal = postBalances[j] || 0;
              if (otherPostBal < otherPreBal) {
                const source = accountKeys[j].pubkey.toBase58();
                inflows.set(source, (inflows.get(source) || 0) + diff);
                break;
              }
            }
          }
        } else if (diff < 0) {
          totalSent += Math.abs(diff);
          // Try to find destination
          for (let j = 0; j < accountKeys.length; j++) {
            if (j !== walletIndex) {
              const otherPreBal = preBalances[j] || 0;
              const otherPostBal = postBalances[j] || 0;
              if (otherPostBal > otherPreBal) {
                const dest = accountKeys[j].pubkey.toBase58();
                outflows.set(dest, (outflows.get(dest) || 0) + Math.abs(diff));
                break;
              }
            }
          }
        }
      }
    } catch (e) {
      // Skip failed fetches
    }
  }

  console.log(`   Total received (sample): ${(totalReceived / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
  console.log(`   Total sent (sample): ${(totalSent / LAMPORTS_PER_SOL).toFixed(4)} SOL`);

  // Top funding sources
  if (inflows.size > 0) {
    console.log(`\n   📥 Top Funding Sources:`);
    const sortedInflows = [...inflows.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    
    for (const [addr, amount] of sortedInflows) {
      console.log(`      ${addr.slice(0, 12)}... : ${(amount / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
    }
  }

  // Top destinations
  if (outflows.size > 0) {
    console.log(`\n   📤 Top Destinations:`);
    const sortedOutflows = [...outflows.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    
    for (const [addr, amount] of sortedOutflows) {
      console.log(`      ${addr.slice(0, 12)}... : ${(amount / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
    }
  }

  // Check for program deployments
  console.log(`\n🔧 PROGRAM DEPLOYMENTS`);
  console.log('─'.repeat(40));

  try {
    // Search for BPF Loader instructions from this wallet
    let programCount = 0;
    for (let i = 0; i < Math.min(signatures.length, 30); i++) {
      try {
        const tx = await connection.getParsedTransaction(signatures[i].signature, {
          maxSupportedTransactionVersion: 0
        });
        
        if (!tx) continue;
        
        const instructions = tx.transaction.message.instructions;
        for (const ix of instructions) {
          if ('programId' in ix) {
            const programId = (ix as any).programId?.toBase58();
            if (programId === 'BPFLoaderUpgradeab1e11111111111111111111111') {
              programCount++;
              console.log(`   Found program deployment in TX: ${signatures[i].signature.slice(0, 20)}...`);
            }
          }
        }
      } catch (e) {
        // Skip
      }
    }
    
    if (programCount === 0) {
      console.log('   No recent program deployments found');
    }
  } catch (e) {
    console.log('   Could not analyze deployments');
  }

  // Risk assessment
  console.log(`\n⚠️ WALLET RISK PROFILE`);
  console.log('─'.repeat(40));

  const risks: string[] = [];
  
  if (signatures.length < 20) {
    risks.push('🔴 Low transaction count - possibly new/burner wallet');
  }
  
  if (balance < 0.1 * LAMPORTS_PER_SOL) {
    risks.push('🔴 Low balance - may have already drained funds elsewhere');
  }
  
  if (totalSent > totalReceived * 0.8) {
    risks.push('🟡 Mostly outbound transfers - typical drain pattern');
  }

  if (risks.length === 0) {
    console.log('   ✅ No obvious risk indicators');
  } else {
    for (const risk of risks) {
      console.log(`   ${risk}`);
    }
  }

  // Print links
  console.log(`\n🔗 INVESTIGATION LINKS`);
  console.log('─'.repeat(40));
  console.log(`   Solscan: https://solscan.io/account/${WALLET_ADDRESS}`);
  console.log(`   Solana FM: https://solana.fm/address/${WALLET_ADDRESS}`);
  console.log(`   Explorer: https://explorer.solana.com/address/${WALLET_ADDRESS}`);
  console.log('\n');
}

analyzeWallet().catch(console.error);
