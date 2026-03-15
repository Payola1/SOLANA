/**
 * Solana Wallet Fund Tracer
 * Traces fund flows, identifies connected wallets, and detects CEX deposits
 * 
 * Usage: npx ts-node scripts/trace-wallet.ts <WALLET_ADDRESS>
 */

import { Connection, PublicKey, ParsedTransactionWithMeta, LAMPORTS_PER_SOL } from '@solana/web3.js';

const RPC_URL = 'https://api.mainnet-beta.solana.com';
const connection = new Connection(RPC_URL, 'confirmed');

// Known CEX deposit addresses (partial list)
const KNOWN_CEX_WALLETS: Record<string, string> = {
  // Binance
  '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9': 'Binance',
  '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM': 'Binance Hot',
  'AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2': 'Binance 2',
  // Coinbase
  'GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE': 'Coinbase',
  'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS': 'Coinbase Prime',
  // FTX (defunct but historical)
  'CuieVDEDtLo7FypA9SbLM9saXFdb1dsshEkyErMqkRQq': 'FTX',
  // OKX
  '5VCwKtCXgCJ6kit5FybXjvriW3xELsFDhYrPSqtJNmcD': 'OKX',
  // Kraken
  'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5': 'Kraken',
  // Bybit
  'BQFe4W4bXJ7RFpVo4Ld7FZuPKN8kcTaThLNw2R7f9jd1': 'Bybit',
  // KuCoin
  'BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6': 'KuCoin',
  // Gate.io
  'u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w': 'Gate.io',
  // MEXC
  'ASTyfSima4LLAdDgoFGkgqoKowG1LZFDr9fAQrg7iaJZ': 'MEXC',
};

// Known DEX/Protocol addresses
const KNOWN_PROTOCOLS: Record<string, string> = {
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4': 'Jupiter Aggregator',
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc': 'Orca Whirlpool',
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': 'Raydium AMM',
  '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin': 'Serum DEX',
  'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK': 'Raydium CLAMM',
};

interface WalletConnection {
  address: string;
  label: string;
  type: 'sender' | 'receiver';
  totalSol: number;
  totalTokens: number;
  txCount: number;
  firstSeen: Date;
  lastSeen: Date;
}

interface TransferAnalysis {
  signature: string;
  timestamp: Date;
  type: 'SOL' | 'SPL';
  direction: 'in' | 'out';
  amount: number;
  mint?: string;
  counterparty: string;
  counterpartyLabel?: string;
}

async function getTransactionDetails(signature: string): Promise<ParsedTransactionWithMeta | null> {
  try {
    return await connection.getParsedTransaction(signature, {
      maxSupportedTransactionVersion: 0,
    });
  } catch (e) {
    return null;
  }
}

async function traceWallet(walletAddress: string, limit: number = 100) {
  console.log('\n' + '='.repeat(70));
  console.log('🔍 SOLANA WALLET FUND TRACER');
  console.log('='.repeat(70));
  console.log(`Target: ${walletAddress}`);
  console.log(`Analyzing last ${limit} transactions...\n`);

  const pubkey = new PublicKey(walletAddress);
  
  // Get transaction signatures
  const signatures = await connection.getSignaturesForAddress(pubkey, { limit });
  console.log(`Found ${signatures.length} transactions\n`);

  const connections = new Map<string, WalletConnection>();
  const transfers: TransferAnalysis[] = [];
  
  let totalSolIn = 0;
  let totalSolOut = 0;
  let totalTokensIn = 0;
  let totalTokensOut = 0;

  // Process each transaction
  let processed = 0;
  for (const sig of signatures) {
    processed++;
    if (processed % 20 === 0) {
      console.log(`Processing ${processed}/${signatures.length}...`);
    }

    const tx = await getTransactionDetails(sig.signature);
    if (!tx || !tx.meta) continue;

    const timestamp = new Date((sig.blockTime || 0) * 1000);

    // Analyze SOL balance changes
    const preBalances = tx.meta.preBalances;
    const postBalances = tx.meta.postBalances;
    const accountKeys = tx.transaction.message.accountKeys;

    for (let i = 0; i < accountKeys.length; i++) {
      const account = accountKeys[i].pubkey.toString();
      const balanceChange = (postBalances[i] - preBalances[i]) / LAMPORTS_PER_SOL;
      
      if (Math.abs(balanceChange) > 0.001 && account !== walletAddress) {
        const isIncoming = balanceChange < 0; // If other account lost SOL, it's incoming to us
        
        if (account === walletAddress) continue;

        // Check if target wallet gained or lost SOL
        const targetIndex = accountKeys.findIndex(k => k.pubkey.toString() === walletAddress);
        if (targetIndex >= 0) {
          const targetChange = (postBalances[targetIndex] - preBalances[targetIndex]) / LAMPORTS_PER_SOL;
          
          if (Math.abs(targetChange) > 0.001) {
            const direction = targetChange > 0 ? 'in' : 'out';
            const counterparty = account;
            
            transfers.push({
              signature: sig.signature,
              timestamp,
              type: 'SOL',
              direction,
              amount: Math.abs(targetChange),
              counterparty,
              counterpartyLabel: getLabel(counterparty),
            });

            if (direction === 'in') {
              totalSolIn += Math.abs(targetChange);
            } else {
              totalSolOut += Math.abs(targetChange);
            }

            // Track connection
            updateConnection(connections, counterparty, direction === 'in' ? 'sender' : 'receiver', 
              Math.abs(targetChange), 0, timestamp);
          }
        }
      }
    }

    // Analyze token transfers
    const preTokenBalances = tx.meta.preTokenBalances || [];
    const postTokenBalances = tx.meta.postTokenBalances || [];

    // Create balance map
    const tokenChanges = new Map<string, { account: string; mint: string; change: number }>();
    
    for (const pre of preTokenBalances) {
      const key = `${pre.accountIndex}-${pre.mint}`;
      const owner = pre.owner || accountKeys[pre.accountIndex].pubkey.toString();
      tokenChanges.set(key, {
        account: owner,
        mint: pre.mint,
        change: -parseFloat(pre.uiTokenAmount.uiAmountString || '0'),
      });
    }
    
    for (const post of postTokenBalances) {
      const key = `${post.accountIndex}-${post.mint}`;
      const existing = tokenChanges.get(key);
      const owner = post.owner || accountKeys[post.accountIndex].pubkey.toString();
      if (existing) {
        existing.change += parseFloat(post.uiTokenAmount.uiAmountString || '0');
      } else {
        tokenChanges.set(key, {
          account: owner,
          mint: post.mint,
          change: parseFloat(post.uiTokenAmount.uiAmountString || '0'),
        });
      }
    }

    // Find transfers involving target wallet
    for (const [, change] of tokenChanges) {
      if (change.account === walletAddress && Math.abs(change.change) > 0.001) {
        const direction = change.change > 0 ? 'in' : 'out';
        
        // Find counterparty (account with opposite change for same mint)
        let counterparty = 'Unknown';
        for (const [, other] of tokenChanges) {
          if (other.mint === change.mint && other.account !== walletAddress && 
              Math.sign(other.change) !== Math.sign(change.change)) {
            counterparty = other.account;
            break;
          }
        }

        transfers.push({
          signature: sig.signature,
          timestamp,
          type: 'SPL',
          direction,
          amount: Math.abs(change.change),
          mint: change.mint,
          counterparty,
          counterpartyLabel: getLabel(counterparty),
        });

        if (direction === 'in') {
          totalTokensIn++;
        } else {
          totalTokensOut++;
        }

        updateConnection(connections, counterparty, direction === 'in' ? 'sender' : 'receiver',
          0, Math.abs(change.change), timestamp);
      }
    }

    // Rate limit
    await sleep(100);
  }

  // Print results
  printResults(walletAddress, connections, transfers, totalSolIn, totalSolOut, totalTokensIn, totalTokensOut);
}

function getLabel(address: string): string | undefined {
  return KNOWN_CEX_WALLETS[address] || KNOWN_PROTOCOLS[address];
}

function updateConnection(
  connections: Map<string, WalletConnection>,
  address: string,
  type: 'sender' | 'receiver',
  sol: number,
  tokens: number,
  timestamp: Date
) {
  const existing = connections.get(address);
  if (existing) {
    existing.totalSol += sol;
    existing.totalTokens += tokens;
    existing.txCount++;
    if (timestamp < existing.firstSeen) existing.firstSeen = timestamp;
    if (timestamp > existing.lastSeen) existing.lastSeen = timestamp;
  } else {
    connections.set(address, {
      address,
      label: getLabel(address) || '',
      type,
      totalSol: sol,
      totalTokens: tokens,
      txCount: 1,
      firstSeen: timestamp,
      lastSeen: timestamp,
    });
  }
}

function printResults(
  target: string,
  connections: Map<string, WalletConnection>,
  transfers: TransferAnalysis[],
  totalSolIn: number,
  totalSolOut: number,
  totalTokensIn: number,
  totalTokensOut: number
) {
  console.log('\n' + '='.repeat(70));
  console.log('📊 ANALYSIS RESULTS');
  console.log('='.repeat(70));

  console.log('\n💰 FUND FLOW SUMMARY');
  console.log('-'.repeat(40));
  console.log(`SOL Received:  ${totalSolIn.toFixed(4)} SOL`);
  console.log(`SOL Sent Out:  ${totalSolOut.toFixed(4)} SOL`);
  console.log(`Net SOL:       ${(totalSolIn - totalSolOut).toFixed(4)} SOL`);
  console.log(`Token TXs In:  ${totalTokensIn}`);
  console.log(`Token TXs Out: ${totalTokensOut}`);

  // Top senders (victims)
  const senders = Array.from(connections.values())
    .filter(c => c.type === 'sender')
    .sort((a, b) => b.totalSol - a.totalSol);

  console.log('\n🎯 TOP SENDERS (Likely Victims)');
  console.log('-'.repeat(70));
  console.log('Address                                        SOL      TXs  Label');
  for (const s of senders.slice(0, 15)) {
    const addr = s.address.slice(0, 44);
    const label = s.label ? `[${s.label}]` : '';
    console.log(`${addr}  ${s.totalSol.toFixed(4).padStart(8)}  ${String(s.txCount).padStart(4)}  ${label}`);
  }

  // Top receivers (where funds go)
  const receivers = Array.from(connections.values())
    .filter(c => c.type === 'receiver')
    .sort((a, b) => b.totalSol - a.totalSol);

  console.log('\n📤 TOP RECEIVERS (Where Funds Go)');
  console.log('-'.repeat(70));
  console.log('Address                                        SOL      TXs  Label');
  for (const r of receivers.slice(0, 15)) {
    const addr = r.address.slice(0, 44);
    const label = r.label ? `[${r.label}]` : '';
    console.log(`${addr}  ${r.totalSol.toFixed(4).padStart(8)}  ${String(r.txCount).padStart(4)}  ${label}`);
  }

  // CEX deposits
  const cexDeposits = receivers.filter(r => r.label);
  if (cexDeposits.length > 0) {
    console.log('\n🏦 CEX DEPOSITS DETECTED');
    console.log('-'.repeat(40));
    for (const c of cexDeposits) {
      console.log(`${c.label}: ${c.totalSol.toFixed(4)} SOL (${c.txCount} txs)`);
    }
  }

  // Recent transfers
  console.log('\n📜 RECENT LARGE TRANSFERS');
  console.log('-'.repeat(70));
  const recentLarge = transfers
    .filter(t => t.type === 'SOL' && t.amount > 0.1)
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, 20);

  for (const t of recentLarge) {
    const dir = t.direction === 'in' ? '⬅️ IN ' : '➡️ OUT';
    const label = t.counterpartyLabel ? `[${t.counterpartyLabel}]` : '';
    console.log(`${t.timestamp.toISOString().slice(0, 16)} ${dir} ${t.amount.toFixed(4)} SOL  ${t.counterparty.slice(0, 20)}... ${label}`);
  }

  // Connected wallets for further investigation
  console.log('\n🔗 WALLETS TO INVESTIGATE FURTHER');
  console.log('-'.repeat(70));
  const suspicious = receivers
    .filter(r => r.totalSol > 1 && !r.label)
    .slice(0, 10);
  
  for (const s of suspicious) {
    console.log(`${s.address}`);
    console.log(`   → ${s.totalSol.toFixed(4)} SOL received, ${s.txCount} txs`);
  }

  console.log('\n' + '='.repeat(70));
  console.log('Tip: Run this script on "receivers" to trace further!');
  console.log('='.repeat(70) + '\n');
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// CLI
async function main() {
  const wallet = process.argv[2];
  const limit = parseInt(process.argv[3]) || 100;

  if (!wallet) {
    console.log('Usage: npx ts-node scripts/trace-wallet.ts <WALLET_ADDRESS> [limit]');
    console.log('Example: npx ts-node scripts/trace-wallet.ts BG16WcdLpy5wpUNPUVBP7iQnfPYtSc56r1b8h9G3vjds 200');
    process.exit(1);
  }

  await traceWallet(wallet, limit);
}

main().catch(console.error);
