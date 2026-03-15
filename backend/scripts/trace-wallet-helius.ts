/**
 * Solana Wallet Fund Tracer (Helius Edition)
 * Uses Helius API for better rate limits and enriched data
 * 
 * Usage: npx ts-node scripts/trace-wallet-helius.ts <WALLET_ADDRESS> [limit]
 */

import axios from 'axios';

// Get Helius API key from env or use default
const HELIUS_API_KEY = process.env.HELIUS_API_KEY || 'YOUR_API_KEY_HERE';
const HELIUS_RPC = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;
const HELIUS_API = `https://api.helius.xyz/v0`;

// Known CEX deposit addresses
const KNOWN_WALLETS: Record<string, string> = {
  // Binance
  '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9': 'Binance',
  '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM': 'Binance Hot',
  'AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2': 'Binance 2',
  '2ojv9BAiHUrvsm9gxDe7fJSzbNZSJcxZvf8dqmWGHG8S': 'Binance 3',
  // Coinbase
  'GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE': 'Coinbase',
  'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS': 'Coinbase Prime',
  // OKX
  '5VCwKtCXgCJ6kit5FybXjvriW3xELsFDhYrPSqtJNmcD': 'OKX',
  'JBGUGPkgEJPrDsUDjvhSqT7zpbxPzJHkRqZMYSjfaf4s': 'OKX 2',
  // Kraken
  'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5': 'Kraken',
  // KuCoin
  'BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6': 'KuCoin',
  // Gate.io
  'u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w': 'Gate.io',
  // MEXC
  'ASTyfSima4LLAdDgoFGkgqoKowG1LZFDr9fAQrg7iaJZ': 'MEXC',
  // Bybit
  'BQFe4W4bXJ7RFpVo4Ld7FZuPKN8kcTaThLNw2R7f9jd1': 'Bybit',
  // Jupiter
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4': 'Jupiter',
  '45ruCyfdRkWpRNGEqWzjCiXRHkZs8WXCLQ67Pnpq7DKB': 'Jupiter Fee',
  // Raydium
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': 'Raydium AMM',
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1': 'Raydium Authority',
};

interface Transfer {
  signature: string;
  timestamp: number;
  type: 'SOL' | 'TOKEN';
  direction: 'in' | 'out';
  amount: number;
  symbol?: string;
  mint?: string;
  counterparty: string;
  counterpartyLabel?: string;
}

interface WalletStats {
  address: string;
  label?: string;
  solIn: number;
  solOut: number;
  tokenTxs: number;
  txCount: number;
  firstSeen: Date;
  lastSeen: Date;
}

async function getEnhancedTransactions(address: string, limit: number = 100): Promise<any[]> {
  const allTxs: any[] = [];
  let before: string | undefined = undefined;
  const perPage = Math.min(limit, 100); // Helius max is 100 per request
  
  try {
    while (allTxs.length < limit) {
      const url = `${HELIUS_API}/addresses/${address}/transactions?api-key=${HELIUS_API_KEY}`;
      const params: any = { limit: perPage };
      if (before) params.before = before;
      
      const response = await axios.get(url, { params });
      const txs = response.data || [];
      
      if (txs.length === 0) break;
      
      allTxs.push(...txs);
      before = txs[txs.length - 1].signature;
      
      console.log(`  Fetched ${allTxs.length}/${limit} transactions...`);
      
      if (txs.length < perPage) break; // No more pages
      
      // Small delay to avoid rate limiting
      await new Promise(r => setTimeout(r, 200));
    }
    
    return allTxs.slice(0, limit);
  } catch (e: any) {
    console.error('Helius API Error:', e.response?.data || e.message);
    return allTxs; // Return what we got so far
  }
}

async function getTransactionHistory(address: string, limit: number = 100): Promise<any[]> {
  try {
    // Use parsed transaction history endpoint
    const response = await axios.post(
      `${HELIUS_API}/addresses/${address}/transactions?api-key=${HELIUS_API_KEY}`,
      { limit }
    );
    return response.data || [];
  } catch {
    // Fallback to signatures
    const sigResponse = await axios.post(HELIUS_RPC, {
      jsonrpc: '2.0',
      id: 1,
      method: 'getSignaturesForAddress',
      params: [address, { limit }],
    });
    return sigResponse.data?.result || [];
  }
}

async function getBalanceChanges(address: string, before?: string): Promise<any[]> {
  try {
    const params: any = {
      query: {
        accounts: [address],
        types: ['TRANSFER', 'SWAP'],
      },
      options: {
        limit: 100,
      }
    };
    
    if (before) {
      params.options.before = before;
    }

    const response = await axios.post(
      `${HELIUS_API}/v1/transactions?api-key=${HELIUS_API_KEY}`,
      params
    );
    return response.data || [];
  } catch (e) {
    return [];
  }
}

function getLabel(address: string): string | undefined {
  return KNOWN_WALLETS[address];
}

async function traceWallet(walletAddress: string, limit: number = 100) {
  console.log('\n' + '='.repeat(70));
  console.log('🔍 SOLANA WALLET FUND TRACER (Helius Edition)');
  console.log('='.repeat(70));
  console.log(`Target: ${walletAddress}`);
  console.log(`API Key: ${HELIUS_API_KEY.slice(0, 8)}...`);
  console.log(`Fetching last ${limit} transactions...\n`);

  // Get enhanced transactions from Helius
  const transactions = await getEnhancedTransactions(walletAddress, limit);
  
  if (!transactions.length) {
    console.log('No transactions found or API error. Check your API key.');
    return;
  }

  console.log(`Found ${transactions.length} transactions\n`);

  const transfers: Transfer[] = [];
  const walletStats = new Map<string, WalletStats>();
  
  let totalSolIn = 0;
  let totalSolOut = 0;
  let totalTokenValue = 0;

  // Process each transaction
  for (const tx of transactions) {
    const timestamp = tx.timestamp * 1000;
    const date = new Date(timestamp);
    
    // Process native SOL transfers
    if (tx.nativeTransfers) {
      for (const transfer of tx.nativeTransfers) {
        const amount = transfer.amount / 1e9; // lamports to SOL
        
        if (transfer.toUserAccount === walletAddress) {
          // Incoming SOL
          totalSolIn += amount;
          transfers.push({
            signature: tx.signature,
            timestamp,
            type: 'SOL',
            direction: 'in',
            amount,
            counterparty: transfer.fromUserAccount,
            counterpartyLabel: getLabel(transfer.fromUserAccount),
          });
          updateStats(walletStats, transfer.fromUserAccount, amount, 0, 0, date, 'sender');
        } else if (transfer.fromUserAccount === walletAddress) {
          // Outgoing SOL
          totalSolOut += amount;
          transfers.push({
            signature: tx.signature,
            timestamp,
            type: 'SOL',
            direction: 'out',
            amount,
            counterparty: transfer.toUserAccount,
            counterpartyLabel: getLabel(transfer.toUserAccount),
          });
          updateStats(walletStats, transfer.toUserAccount, 0, amount, 0, date, 'receiver');
        }
      }
    }

    // Process token transfers
    if (tx.tokenTransfers) {
      for (const transfer of tx.tokenTransfers) {
        const amount = transfer.tokenAmount || 0;
        
        if (transfer.toUserAccount === walletAddress) {
          transfers.push({
            signature: tx.signature,
            timestamp,
            type: 'TOKEN',
            direction: 'in',
            amount,
            symbol: transfer.symbol || 'Unknown',
            mint: transfer.mint,
            counterparty: transfer.fromUserAccount || 'Unknown',
            counterpartyLabel: getLabel(transfer.fromUserAccount || ''),
          });
          updateStats(walletStats, transfer.fromUserAccount || 'Unknown', 0, 0, 1, date, 'sender');
        } else if (transfer.fromUserAccount === walletAddress) {
          transfers.push({
            signature: tx.signature,
            timestamp,
            type: 'TOKEN',
            direction: 'out',
            amount,
            symbol: transfer.symbol || 'Unknown',
            mint: transfer.mint,
            counterparty: transfer.toUserAccount || 'Unknown',
            counterpartyLabel: getLabel(transfer.toUserAccount || ''),
          });
          updateStats(walletStats, transfer.toUserAccount || 'Unknown', 0, 0, 1, date, 'receiver');
        }
      }
    }
  }

  // Print results
  printResults(walletAddress, walletStats, transfers, totalSolIn, totalSolOut, transactions.length);
}

function updateStats(
  stats: Map<string, WalletStats>,
  address: string,
  solIn: number,
  solOut: number,
  tokenTxs: number,
  date: Date,
  type: 'sender' | 'receiver'
) {
  if (!address || address === 'Unknown') return;
  
  const existing = stats.get(address);
  if (existing) {
    existing.solIn += solIn;
    existing.solOut += solOut;
    existing.tokenTxs += tokenTxs;
    existing.txCount++;
    if (date < existing.firstSeen) existing.firstSeen = date;
    if (date > existing.lastSeen) existing.lastSeen = date;
  } else {
    stats.set(address, {
      address,
      label: getLabel(address),
      solIn,
      solOut,
      tokenTxs,
      txCount: 1,
      firstSeen: date,
      lastSeen: date,
    });
  }
}

function printResults(
  target: string,
  walletStats: Map<string, WalletStats>,
  transfers: Transfer[],
  totalSolIn: number,
  totalSolOut: number,
  txCount: number
) {
  console.log('\n' + '='.repeat(70));
  console.log('📊 ANALYSIS RESULTS');
  console.log('='.repeat(70));

  // Summary
  console.log('\n💰 FUND FLOW SUMMARY');
  console.log('-'.repeat(50));
  console.log(`Total Transactions:  ${txCount}`);
  console.log(`SOL Received:        ${totalSolIn.toFixed(4)} SOL`);
  console.log(`SOL Sent Out:        ${totalSolOut.toFixed(4)} SOL`);
  console.log(`Net SOL Flow:        ${(totalSolIn - totalSolOut).toFixed(4)} SOL`);
  
  // Calculate approximate USD
  const solPrice = 100; // Approximate
  console.log(`Est. USD In:         $${(totalSolIn * solPrice).toFixed(2)}`);
  console.log(`Est. USD Out:        $${(totalSolOut * solPrice).toFixed(2)}`);

  // Top senders (victims)
  const senders = Array.from(walletStats.values())
    .filter(w => w.solIn > 0)
    .sort((a, b) => b.solIn - a.solIn);

  console.log('\n🎯 TOP SENDERS (Victims)');
  console.log('-'.repeat(70));
  console.log('Address                                         SOL     TXs  Label');
  for (const s of senders.slice(0, 20)) {
    const addr = s.address.slice(0, 44);
    const label = s.label ? `[${s.label}]` : '';
    console.log(`${addr}  ${s.solIn.toFixed(4).padStart(8)}  ${String(s.txCount).padStart(4)}  ${label}`);
  }

  // Top receivers (where funds go)
  const receivers = Array.from(walletStats.values())
    .filter(w => w.solOut > 0)
    .sort((a, b) => b.solOut - a.solOut);

  console.log('\n📤 TOP RECEIVERS (Where Funds Go)');
  console.log('-'.repeat(70));
  console.log('Address                                         SOL     TXs  Label');
  for (const r of receivers.slice(0, 20)) {
    const addr = r.address.slice(0, 44);
    const label = r.label ? `[${r.label}]` : '';
    console.log(`${addr}  ${r.solOut.toFixed(4).padStart(8)}  ${String(r.txCount).padStart(4)}  ${label}`);
  }

  // CEX deposits
  const cexDeposits = receivers.filter(r => r.label);
  if (cexDeposits.length > 0) {
    console.log('\n🏦 CEX/PROTOCOL DEPOSITS DETECTED');
    console.log('-'.repeat(50));
    for (const c of cexDeposits) {
      console.log(`${c.label}: ${c.solOut.toFixed(4)} SOL (${c.txCount} txs)`);
    }
  }

  // Recent large SOL transfers
  const largeSolTransfers = transfers
    .filter(t => t.type === 'SOL' && t.amount > 0.5)
    .sort((a, b) => b.timestamp - a.timestamp);

  console.log('\n📜 LARGE SOL TRANSFERS (>0.5 SOL)');
  console.log('-'.repeat(70));
  for (const t of largeSolTransfers.slice(0, 25)) {
    const date = new Date(t.timestamp).toISOString().slice(0, 16);
    const dir = t.direction === 'in' ? '⬅️ IN ' : '➡️ OUT';
    const label = t.counterpartyLabel ? ` [${t.counterpartyLabel}]` : '';
    console.log(`${date} ${dir} ${t.amount.toFixed(4).padStart(10)} SOL  ${t.counterparty.slice(0, 30)}...${label}`);
  }

  // Token transfers summary
  const tokenTransfers = transfers.filter(t => t.type === 'TOKEN');
  if (tokenTransfers.length > 0) {
    console.log('\n🪙 TOKEN TRANSFERS');
    console.log('-'.repeat(50));
    
    // Group by symbol
    const bySymbol = new Map<string, { in: number; out: number }>();
    for (const t of tokenTransfers) {
      const sym = t.symbol || 'Unknown';
      const existing = bySymbol.get(sym) || { in: 0, out: 0 };
      if (t.direction === 'in') {
        existing.in += t.amount;
      } else {
        existing.out += t.amount;
      }
      bySymbol.set(sym, existing);
    }
    
    for (const [sym, data] of bySymbol) {
      if (data.in > 0 || data.out > 0) {
        console.log(`${sym}: In=${data.in.toFixed(2)}, Out=${data.out.toFixed(2)}`);
      }
    }
  }

  // Wallets to investigate
  console.log('\n🔗 WALLETS TO INVESTIGATE (Large receivers without label)');
  console.log('-'.repeat(70));
  const suspicious = receivers
    .filter(r => r.solOut > 1 && !r.label)
    .sort((a, b) => b.solOut - a.solOut)
    .slice(0, 10);

  for (const s of suspicious) {
    console.log(`${s.address}`);
    console.log(`   ↳ ${s.solOut.toFixed(4)} SOL sent, ${s.txCount} txs, last: ${s.lastSeen.toISOString().slice(0, 10)}`);
  }

  console.log('\n' + '='.repeat(70));
  console.log('💡 TIP: Run this script on "Top Receivers" to trace further!');
  console.log('='.repeat(70) + '\n');
}

// CLI
async function main() {
  const wallet = process.argv[2];
  const limit = parseInt(process.argv[3]) || 100;

  if (!wallet) {
    console.log('Usage: HELIUS_API_KEY=xxx npx ts-node scripts/trace-wallet-helius.ts <WALLET_ADDRESS> [limit]');
    console.log('');
    console.log('Or set HELIUS_API_KEY in your .env file');
    console.log('');
    console.log('Example:');
    console.log('  HELIUS_API_KEY=your-key npx ts-node scripts/trace-wallet-helius.ts BG16WcdLpy5wpUNPUVBP7iQnfPYtSc56r1b8h9G3vjds 200');
    process.exit(1);
  }

  if (HELIUS_API_KEY === 'YOUR_API_KEY_HERE') {
    console.log('❌ Please set your Helius API key!');
    console.log('   Export HELIUS_API_KEY=your-key or edit the script');
    process.exit(1);
  }

  await traceWallet(wallet, limit);
}

main().catch(console.error);
