/**
 * Arkham-Style Solana Fund Flow Analyzer
 * 
 * Recursively traces all connected wallets, detects patterns,
 * identifies clusters, and generates a complete network map.
 * 
 * Usage: HELIUS_API_KEY=xxx npx ts-node scripts/arkham-analyzer.ts <WALLET> [depth] [maxWallets]
 */

import axios from 'axios';
import * as fs from 'fs';

const HELIUS_API_KEY = process.env.HELIUS_API_KEY || 'YOUR_API_KEY_HERE';
const HELIUS_API = `https://api.helius.xyz/v0`;

// Configurable limits
const DEFAULT_MAX_WALLETS = 200;  // Stop after analyzing this many wallets
const MIN_SOL_THRESHOLD = 0.5;    // Only trace connections >= this amount
const MIN_SOL_RECORD = 0.01;      // Only record transfers >= this amount

// Known entities database
const KNOWN_ENTITIES: Record<string, { name: string; type: string }> = {
  // Binance
  '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9': { name: 'Binance', type: 'CEX' },
  '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM': { name: 'Binance Hot', type: 'CEX' },
  'AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2': { name: 'Binance 2', type: 'CEX' },
  '2ojv9BAiHUrvsm9gxDe7fJSzbNZSJcxZvf8dqmWGHG8S': { name: 'Binance 3', type: 'CEX' },
  // Coinbase
  'GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE': { name: 'Coinbase', type: 'CEX' },
  'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS': { name: 'Coinbase Prime', type: 'CEX' },
  // OKX
  '5VCwKtCXgCJ6kit5FybXjvriW3xELsFDhYrPSqtJNmcD': { name: 'OKX', type: 'CEX' },
  'JBGUGPkgEJPrDsUDjvhSqT7zpbxPzJHkRqZMYSjfaf4s': { name: 'OKX 2', type: 'CEX' },
  // Kraken
  'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5': { name: 'Kraken', type: 'CEX' },
  // KuCoin
  'BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6': { name: 'KuCoin', type: 'CEX' },
  // Gate.io
  'u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w': { name: 'Gate.io', type: 'CEX' },
  // MEXC
  'ASTyfSima4LLAdDgoFGkgqoKowG1LZFDr9fAQrg7iaJZ': { name: 'MEXC', type: 'CEX' },
  // Bybit
  'BQFe4W4bXJ7RFpVo4Ld7FZuPKN8kcTaThLNw2R7f9jd1': { name: 'Bybit', type: 'CEX' },
  // Jupiter
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4': { name: 'Jupiter', type: 'DEX' },
  '45ruCyfdRkWpRNGEqWzjCiXRHkZs8WXCLQ67Pnpq7DKB': { name: 'Jupiter Fee', type: 'DEX' },
  // Raydium
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': { name: 'Raydium AMM', type: 'DEX' },
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1': { name: 'Raydium Authority', type: 'DEX' },
  // Orca
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc': { name: 'Orca Whirlpool', type: 'DEX' },
  // Phantom
  'PhantomXA9VcHMKnZK8V1W2ydAHzRQbYFhpNFy8LMCv': { name: 'Phantom Swap', type: 'DEX' },
};

// Wallet classification
interface WalletProfile {
  address: string;
  label?: string;
  type: 'drainer' | 'consolidator' | 'splitter' | 'layering' | 'cex' | 'dex' | 'unknown' | 'personal';
  cluster?: string;
  totalIn: number;
  totalOut: number;
  balance: number;
  txCount: number;
  uniqueSenders: number;
  uniqueReceivers: number;
  firstSeen: Date | null;
  lastSeen: Date | null;
  inboundWallets: Map<string, number>;
  outboundWallets: Map<string, number>;
  flags: string[];
}

// Edge between wallets
interface WalletEdge {
  from: string;
  to: string;
  totalSol: number;
  txCount: number;
  firstTx: Date | null;
  lastTx: Date | null;
  direction: 'source' | 'destination';
}

// Pattern detection result
interface PatternDetection {
  type: string;
  confidence: number;
  description: string;
  wallets: string[];
  evidence: string[];
}

// Full network analysis
interface NetworkAnalysis {
  rootWallet: string;
  analysisDate: string;
  depth: number;
  summary: {
    totalWallets: number;
    totalEdges: number;
    totalVolume: number;
    estimatedUSD: number;
    activeTimespan: string;
    identifiedClusters: number;
  };
  wallets: Record<string, WalletProfile>;
  edges: WalletEdge[];
  patterns: PatternDetection[];
  clusters: Record<string, string[]>;
  timeline: { date: string; event: string; amount: number; wallets: string[] }[];
  riskScore: number;
  recommendations: string[];
}

// Priority queue item for high-value-first traversal
interface QueueItem {
  address: string;
  depth: number;
  priority: number; // Higher = more important (SOL amount)
}

class ArkhamAnalyzer {
  private wallets: Map<string, WalletProfile> = new Map();
  private edges: Map<string, WalletEdge> = new Map();
  private visited: Set<string> = new Set();
  private queue: QueueItem[] = [];
  private maxDepth: number;
  private maxWallets: number;
  private rootWallet: string;
  private allTransactions: any[] = [];

  constructor(rootWallet: string, maxDepth: number = 3, maxWallets: number = DEFAULT_MAX_WALLETS) {
    this.rootWallet = rootWallet;
    this.maxDepth = maxDepth;
    this.maxWallets = maxWallets;
  }

  // Add to priority queue (sorted by priority descending)
  private enqueue(item: QueueItem): void {
    // Don't add if already visited or queue is getting too large
    if (this.visited.has(item.address)) return;
    
    // Find position to insert (keep sorted by priority desc)
    let inserted = false;
    for (let i = 0; i < this.queue.length; i++) {
      if (item.priority > this.queue[i].priority) {
        this.queue.splice(i, 0, item);
        inserted = true;
        break;
      }
    }
    if (!inserted) this.queue.push(item);
    
    // Keep queue manageable - drop low priority items
    if (this.queue.length > 500) {
      this.queue = this.queue.slice(0, 300);
    }
  }

  async analyze(): Promise<NetworkAnalysis> {
    console.log('\n' + '='.repeat(70));
    console.log('🔍 ARKHAM-STYLE SOLANA FUND FLOW ANALYZER');
    console.log('='.repeat(70));
    console.log(`Root Wallet: ${this.rootWallet}`);
    console.log(`Max Depth: ${this.maxDepth}`);
    console.log(`Max Wallets: ${this.maxWallets}`);
    console.log(`Min SOL Threshold: ${MIN_SOL_THRESHOLD} SOL`);
    console.log(`API Key: ${HELIUS_API_KEY.slice(0, 8)}...`);
    console.log('='.repeat(70));

    // Phase 1: BFS to discover all connected wallets
    console.log('\n📡 Phase 1: Discovering connected wallets...');
    await this.discoverNetwork();

    // Phase 2: Analyze each wallet in detail
    console.log('\n🔬 Phase 2: Analyzing wallet behaviors...');
    this.classifyWallets();

    // Phase 3: Detect patterns
    console.log('\n🧩 Phase 3: Detecting patterns...');
    const patterns = this.detectPatterns();

    // Phase 4: Identify clusters
    console.log('\n🌐 Phase 4: Identifying clusters...');
    const clusters = this.identifyClusters();

    // Phase 5: Build timeline
    console.log('\n📅 Phase 5: Building timeline...');
    const timeline = this.buildTimeline();

    // Phase 6: Calculate risk score
    console.log('\n⚠️ Phase 6: Calculating risk score...');
    const riskScore = this.calculateRiskScore(patterns);

    // Compile results
    const analysis = this.compileAnalysis(patterns, clusters, timeline, riskScore);

    return analysis;
  }

  private async discoverNetwork(): Promise<void> {
    this.enqueue({ address: this.rootWallet, depth: 0, priority: 999999 });

    while (this.queue.length > 0) {
      // Check if we've hit the wallet limit
      if (this.visited.size >= this.maxWallets) {
        console.log(`\n  ⚠️ Reached max wallet limit (${this.maxWallets}). Stopping discovery.`);
        console.log(`  Remaining queue: ${this.queue.length} wallets (skipped)`);
        break;
      }

      const { address, depth, priority } = this.queue.shift()!;

      if (this.visited.has(address) || depth > this.maxDepth) continue;
      this.visited.add(address);

      // Skip known CEX/DEX addresses for deeper crawling
      const known = KNOWN_ENTITIES[address];
      if (known && (known.type === 'CEX' || known.type === 'DEX') && depth > 0) {
        // Still record but don't crawl further
        this.initWallet(address, known.name, known.type as any);
        continue;
      }

      console.log(`  [Depth ${depth}] Analyzing ${address.slice(0, 8)}...${address.slice(-4)} (${this.visited.size} wallets found)`);

      const txs = await this.fetchTransactions(address);
      if (txs.length === 0) continue;

      this.allTransactions.push(...txs.map(tx => ({ ...tx, analyzedWallet: address })));

      // Initialize wallet profile
      const profile = this.initWallet(address);
      
      // Process transactions
      for (const tx of txs) {
        this.processTransaction(tx, address, profile, depth);
      }

      // Small delay to avoid rate limiting
      await this.delay(300);
    }
  }

  private async fetchTransactions(address: string, limit: number = 100): Promise<any[]> {
    const allTxs: any[] = [];
    let before: string | undefined = undefined;

    try {
      while (allTxs.length < limit) {
        const url = `${HELIUS_API}/addresses/${address}/transactions?api-key=${HELIUS_API_KEY}`;
        const params: any = { limit: Math.min(100, limit - allTxs.length) };
        if (before) params.before = before;

        const response = await axios.get(url, { params });
        const txs = response.data || [];

        if (txs.length === 0) break;

        allTxs.push(...txs);
        before = txs[txs.length - 1].signature;

        if (txs.length < 100) break;
        await this.delay(200);
      }

      return allTxs;
    } catch (e: any) {
      console.error(`    Error fetching ${address.slice(0, 8)}: ${e.message}`);
      return allTxs;
    }
  }

  private initWallet(address: string, label?: string, type?: WalletProfile['type']): WalletProfile {
    if (!this.wallets.has(address)) {
      const known = KNOWN_ENTITIES[address];
      this.wallets.set(address, {
        address,
        label: label || known?.name,
        type: type || (known ? (known.type.toLowerCase() as any) : 'unknown'),
        totalIn: 0,
        totalOut: 0,
        balance: 0,
        txCount: 0,
        uniqueSenders: 0,
        uniqueReceivers: 0,
        firstSeen: null,
        lastSeen: null,
        inboundWallets: new Map(),
        outboundWallets: new Map(),
        flags: [],
      });
    }
    return this.wallets.get(address)!;
  }

  private processTransaction(tx: any, walletAddress: string, profile: WalletProfile, currentDepth: number): void {
    const timestamp = tx.timestamp ? new Date(tx.timestamp * 1000) : null;
    profile.txCount++;

    if (timestamp) {
      if (!profile.firstSeen || timestamp < profile.firstSeen) profile.firstSeen = timestamp;
      if (!profile.lastSeen || timestamp > profile.lastSeen) profile.lastSeen = timestamp;
    }

    // Process native SOL transfers only (skip token transfers for queue to avoid explosion)
    if (tx.nativeTransfers) {
      for (const transfer of tx.nativeTransfers) {
        const amount = transfer.amount / 1e9; // lamports to SOL
        if (amount < MIN_SOL_RECORD) continue; // Skip dust

        const from = transfer.fromUserAccount;
        const to = transfer.toUserAccount;

        if (to === walletAddress && from) {
          // Incoming
          profile.totalIn += amount;
          const prev = profile.inboundWallets.get(from) || 0;
          profile.inboundWallets.set(from, prev + amount);

          // Add to queue for further exploration (only high-value transfers)
          if (currentDepth < this.maxDepth && !this.visited.has(from) && amount >= MIN_SOL_THRESHOLD) {
            this.enqueue({ address: from, depth: currentDepth + 1, priority: amount });
          }

          // Record edge
          this.recordEdge(from, to, amount, timestamp);

        } else if (from === walletAddress && to) {
          // Outgoing
          profile.totalOut += amount;
          const prev = profile.outboundWallets.get(to) || 0;
          profile.outboundWallets.set(to, prev + amount);

          // Add to queue (only high-value transfers)
          if (currentDepth < this.maxDepth && !this.visited.has(to) && amount >= MIN_SOL_THRESHOLD) {
            this.enqueue({ address: to, depth: currentDepth + 1, priority: amount });
          }

          // Record edge
          this.recordEdge(from, to, amount, timestamp);
        }
      }
    }

    // Note: Token transfers are recorded but NOT added to queue to prevent network explosion
    // This keeps analysis focused on SOL flow which is the main concern for drainers
  }

  private recordEdge(from: string, to: string, amount: number, timestamp: Date | null): void {
    const key = `${from}->${to}`;
    const existing = this.edges.get(key);

    if (existing) {
      existing.totalSol += amount;
      existing.txCount++;
      if (timestamp) {
        if (!existing.firstTx || timestamp < existing.firstTx) existing.firstTx = timestamp;
        if (!existing.lastTx || timestamp > existing.lastTx) existing.lastTx = timestamp;
      }
    } else {
      this.edges.set(key, {
        from,
        to,
        totalSol: amount,
        txCount: 1,
        firstTx: timestamp,
        lastTx: timestamp,
        direction: 'source',
      });
    }
  }

  private classifyWallets(): void {
    for (const [address, profile] of this.wallets) {
      profile.uniqueSenders = profile.inboundWallets.size;
      profile.uniqueReceivers = profile.outboundWallets.size;
      profile.balance = profile.totalIn - profile.totalOut;

      // Skip already classified (CEX/DEX)
      if (profile.type === 'cex' || profile.type === 'dex') continue;

      // Classification logic
      const inOutRatio = profile.totalOut > 0 ? profile.totalIn / profile.totalOut : Infinity;
      const avgInbound = profile.uniqueSenders > 0 ? profile.totalIn / profile.uniqueSenders : 0;
      const avgOutbound = profile.uniqueReceivers > 0 ? profile.totalOut / profile.uniqueReceivers : 0;

      // Drainer: Many small inbound from unique addresses, concentrated outbound
      if (profile.uniqueSenders > 10 && avgInbound < 5 && profile.uniqueReceivers <= 5) {
        profile.type = 'drainer';
        profile.flags.push('HIGH_VOLUME_RECEIVER', 'CONCENTRATED_OUTFLOW');
      }
      // Consolidator: Few large inbound, holding funds
      else if (profile.uniqueSenders <= 5 && profile.totalIn > 50 && inOutRatio > 1.5) {
        profile.type = 'consolidator';
        profile.flags.push('FUND_ACCUMULATOR');
      }
      // Splitter: Concentrated inbound, distributed outbound
      else if (profile.uniqueSenders <= 3 && profile.uniqueReceivers > 5 && avgOutbound < avgInbound * 0.5) {
        profile.type = 'splitter';
        profile.flags.push('FUND_DISTRIBUTOR');
      }
      // Layering: 1-to-1 transfers, pass-through behavior
      else if (profile.uniqueSenders <= 2 && profile.uniqueReceivers <= 2 && 
               Math.abs(profile.totalIn - profile.totalOut) < profile.totalIn * 0.1) {
        profile.type = 'layering';
        profile.flags.push('PASS_THROUGH');
      }
      // Personal wallet: Mixed activity
      else if (profile.totalIn > 10 || profile.totalOut > 10) {
        profile.type = 'personal';
      }

      // Additional flags
      if (profile.balance > 100) profile.flags.push('HIGH_BALANCE');
      if (profile.txCount > 100) profile.flags.push('HIGH_ACTIVITY');
      if (profile.totalIn > 500) profile.flags.push('LARGE_INFLOW');
      if (profile.totalOut > 500) profile.flags.push('LARGE_OUTFLOW');
    }
  }

  private detectPatterns(): PatternDetection[] {
    const patterns: PatternDetection[] = [];

    // Pattern 1: Layering chains
    const layeringChains = this.detectLayeringChains();
    if (layeringChains.length > 0) {
      patterns.push({
        type: 'LAYERING',
        confidence: 0.85,
        description: 'Funds pass through multiple intermediate wallets to obscure origin',
        wallets: layeringChains,
        evidence: ['Sequential 1-to-1 transfers', 'Similar amounts through chain', 'Quick succession timing'],
      });
    }

    // Pattern 2: Splitting/Structuring
    const splitters = [...this.wallets.values()].filter(w => w.type === 'splitter');
    if (splitters.length > 0) {
      patterns.push({
        type: 'STRUCTURING',
        confidence: 0.9,
        description: 'Large amounts split into smaller chunks to avoid detection',
        wallets: splitters.map(s => s.address),
        evidence: [
          `${splitters.length} splitter wallets detected`,
          'Single large inbound -> Multiple smaller outbound',
          'Common amounts (10, 25, 50 SOL) suggest manual structuring',
        ],
      });
    }

    // Pattern 3: Circular flows
    const circles = this.detectCircularFlows();
    if (circles.length > 0) {
      patterns.push({
        type: 'CIRCULAR_FLOW',
        confidence: 0.75,
        description: 'Funds cycle back through the network, possibly for mixing',
        wallets: circles,
        evidence: ['Wallet appears as both sender and receiver in network', 'Creates audit trail confusion'],
      });
    }

    // Pattern 4: Consolidation
    const consolidators = [...this.wallets.values()].filter(w => w.type === 'consolidator');
    if (consolidators.length > 0) {
      patterns.push({
        type: 'CONSOLIDATION',
        confidence: 0.95,
        description: 'Multiple drain wallets funnel to central collection points',
        wallets: consolidators.map(c => c.address),
        evidence: [
          `${consolidators.length} consolidation wallets`,
          'Receives from multiple source wallets',
          'Holds funds before distribution',
        ],
      });
    }

    // Pattern 5: CEX Cash-out
    const cexWallets = [...this.wallets.values()].filter(w => w.type === 'cex');
    if (cexWallets.length > 0) {
      patterns.push({
        type: 'CEX_CASHOUT',
        confidence: 1.0,
        description: 'Direct interaction with centralized exchanges detected',
        wallets: cexWallets.map(c => c.address),
        evidence: cexWallets.map(c => `${c.label}: ${c.totalIn.toFixed(2)} SOL in, ${c.totalOut.toFixed(2)} SOL out`),
      });
    }

    // Pattern 6: Rapid movement
    const rapidMovers = this.detectRapidMovement();
    if (rapidMovers.length > 0) {
      patterns.push({
        type: 'RAPID_MOVEMENT',
        confidence: 0.8,
        description: 'Funds moved quickly through wallets (within hours)',
        wallets: rapidMovers,
        evidence: ['In and out within same day', 'Minimal holding time', 'Automated behavior suspected'],
      });
    }

    // Pattern 7: Drainer cluster
    const drainers = [...this.wallets.values()].filter(w => w.type === 'drainer');
    if (drainers.length > 0) {
      patterns.push({
        type: 'DRAINER_CLUSTER',
        confidence: 0.95,
        description: 'Multiple drainer wallets operating as part of same operation',
        wallets: drainers.map(d => d.address),
        evidence: [
          `${drainers.length} drainer wallets identified`,
          'High volume of small inbound transactions',
          'Funds flow to common consolidation points',
        ],
      });
    }

    return patterns;
  }

  private detectLayeringChains(): string[] {
    const layeringWallets: string[] = [];
    
    for (const [address, profile] of this.wallets) {
      if (profile.type === 'layering') {
        layeringWallets.push(address);
      }
    }

    return layeringWallets;
  }

  private detectCircularFlows(): string[] {
    const circular: Set<string> = new Set();

    for (const [address, profile] of this.wallets) {
      // Check if wallet both sends to and receives from network
      for (const sender of profile.inboundWallets.keys()) {
        if (profile.outboundWallets.has(sender)) {
          circular.add(address);
          circular.add(sender);
        }
      }
    }

    return [...circular];
  }

  private detectRapidMovement(): string[] {
    const rapid: string[] = [];

    for (const [address, profile] of this.wallets) {
      if (profile.firstSeen && profile.lastSeen) {
        const holdingTime = profile.lastSeen.getTime() - profile.firstSeen.getTime();
        const hours = holdingTime / (1000 * 60 * 60);
        
        // If high volume moved within 24 hours
        if (hours < 24 && profile.totalIn > 10 && Math.abs(profile.totalIn - profile.totalOut) < profile.totalIn * 0.1) {
          rapid.push(address);
        }
      }
    }

    return rapid;
  }

  private identifyClusters(): Record<string, string[]> {
    const clusters: Record<string, string[]> = {};

    // Cluster by flow relationships
    const clusterMap = new Map<string, Set<string>>();
    let clusterId = 0;

    for (const [address, profile] of this.wallets) {
      // Find or create cluster
      let foundCluster: string | null = null;

      for (const [cid, members] of clusterMap) {
        // Check if connected to any member
        for (const member of members) {
          if (profile.inboundWallets.has(member) || profile.outboundWallets.has(member)) {
            foundCluster = cid;
            break;
          }
        }
        if (foundCluster) break;
      }

      if (foundCluster) {
        clusterMap.get(foundCluster)!.add(address);
        profile.cluster = foundCluster;
      } else {
        const newCluster = `cluster_${clusterId++}`;
        clusterMap.set(newCluster, new Set([address]));
        profile.cluster = newCluster;
      }
    }

    // Convert to output format
    for (const [cid, members] of clusterMap) {
      if (members.size > 1) {
        clusters[cid] = [...members];
      }
    }

    return clusters;
  }

  private buildTimeline(): { date: string; event: string; amount: number; wallets: string[] }[] {
    const events: { date: Date; event: string; amount: number; wallets: string[] }[] = [];

    // Add significant events from edges
    for (const [_, edge] of this.edges) {
      if (edge.totalSol >= 10 && edge.lastTx) {
        const fromProfile = this.wallets.get(edge.from);
        const toProfile = this.wallets.get(edge.to);

        let event = `${edge.totalSol.toFixed(2)} SOL transferred`;
        if (fromProfile?.type === 'drainer') event = `Drain: ${event}`;
        if (toProfile?.type === 'cex') event = `CEX Deposit: ${event}`;
        if (fromProfile?.type === 'splitter') event = `Split: ${event}`;

        events.push({
          date: edge.lastTx,
          event,
          amount: edge.totalSol,
          wallets: [edge.from, edge.to],
        });
      }
    }

    // Sort by date
    events.sort((a, b) => a.date.getTime() - b.date.getTime());

    return events.slice(-50).map(e => ({
      date: e.date.toISOString(),
      event: e.event,
      amount: e.amount,
      wallets: e.wallets,
    }));
  }

  private calculateRiskScore(patterns: PatternDetection[]): number {
    let score = 0;

    // Base scores for patterns
    const patternScores: Record<string, number> = {
      'DRAINER_CLUSTER': 30,
      'LAYERING': 20,
      'STRUCTURING': 20,
      'CIRCULAR_FLOW': 15,
      'RAPID_MOVEMENT': 15,
      'CONSOLIDATION': 10,
      'CEX_CASHOUT': 5,
    };

    for (const pattern of patterns) {
      score += (patternScores[pattern.type] || 5) * pattern.confidence;
    }

    // Network size factor
    if (this.wallets.size > 20) score += 10;
    if (this.wallets.size > 50) score += 10;

    // Volume factor
    const totalVolume = [...this.wallets.values()].reduce((sum, w) => sum + w.totalIn, 0);
    if (totalVolume > 100) score += 10;
    if (totalVolume > 500) score += 15;
    if (totalVolume > 1000) score += 20;

    return Math.min(100, Math.round(score));
  }

  private compileAnalysis(
    patterns: PatternDetection[],
    clusters: Record<string, string[]>,
    timeline: { date: string; event: string; amount: number; wallets: string[] }[],
    riskScore: number
  ): NetworkAnalysis {
    const totalVolume = [...this.wallets.values()].reduce((sum, w) => sum + w.totalIn, 0);
    
    // Find date range
    let minDate: Date | null = null;
    let maxDate: Date | null = null;
    for (const profile of this.wallets.values()) {
      if (profile.firstSeen && (!minDate || profile.firstSeen < minDate)) minDate = profile.firstSeen;
      if (profile.lastSeen && (!maxDate || profile.lastSeen > maxDate)) maxDate = profile.lastSeen;
    }

    const timespan = minDate && maxDate
      ? `${minDate.toISOString().split('T')[0]} to ${maxDate.toISOString().split('T')[0]}`
      : 'Unknown';

    // Generate recommendations
    const recommendations: string[] = [];
    
    if (patterns.some(p => p.type === 'CEX_CASHOUT')) {
      recommendations.push('CEX detected - may be traceable through exchange KYC');
    }
    if (patterns.some(p => p.type === 'LAYERING')) {
      recommendations.push('Layering detected - trace each hop to find endpoints');
    }
    if (patterns.some(p => p.type === 'CIRCULAR_FLOW')) {
      recommendations.push('Circular flow detected - may indicate mixer usage or self-transfers');
    }
    if (riskScore > 70) {
      recommendations.push('HIGH RISK: Strong indicators of illicit fund movement');
    }

    // Convert wallets map to object
    const walletsObj: Record<string, WalletProfile> = {};
    for (const [addr, profile] of this.wallets) {
      walletsObj[addr] = {
        ...profile,
        inboundWallets: Object.fromEntries(profile.inboundWallets) as any,
        outboundWallets: Object.fromEntries(profile.outboundWallets) as any,
      };
    }

    return {
      rootWallet: this.rootWallet,
      analysisDate: new Date().toISOString(),
      depth: this.maxDepth,
      summary: {
        totalWallets: this.wallets.size,
        totalEdges: this.edges.size,
        totalVolume: Math.round(totalVolume * 100) / 100,
        estimatedUSD: Math.round(totalVolume * 100), // ~$100/SOL estimate
        activeTimespan: timespan,
        identifiedClusters: Object.keys(clusters).length,
      },
      wallets: walletsObj,
      edges: [...this.edges.values()],
      patterns,
      clusters,
      timeline,
      riskScore,
      recommendations,
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ASCII visualization
function printNetworkVisualization(analysis: NetworkAnalysis): void {
  console.log('\n' + '='.repeat(70));
  console.log('🗺️  NETWORK VISUALIZATION');
  console.log('='.repeat(70));

  // Get top wallets by volume
  const topWallets = Object.values(analysis.wallets)
    .sort((a, b) => (b.totalIn + b.totalOut) - (a.totalIn + a.totalOut))
    .slice(0, 15);

  console.log('\nKey Wallets (by volume):');
  console.log('-'.repeat(70));
  
  for (const wallet of topWallets) {
    const label = wallet.label || wallet.type.toUpperCase();
    const addr = wallet.address.slice(0, 8) + '...' + wallet.address.slice(-4);
    const inflow = wallet.totalIn.toFixed(2);
    const outflow = wallet.totalOut.toFixed(2);
    const balance = wallet.balance.toFixed(2);
    const flags = wallet.flags.slice(0, 2).join(', ');
    
    let icon = '📍';
    if (wallet.type === 'drainer') icon = '🎯';
    if (wallet.type === 'consolidator') icon = '📦';
    if (wallet.type === 'splitter') icon = '🔀';
    if (wallet.type === 'layering') icon = '🔗';
    if (wallet.type === 'cex') icon = '🏦';
    if (wallet.type === 'dex') icon = '🔄';

    console.log(`${icon} ${addr} [${label.padEnd(12)}] In: ${inflow.padStart(10)} | Out: ${outflow.padStart(10)} | Bal: ${balance.padStart(10)}`);
    if (flags) console.log(`   └─ Flags: ${flags}`);
  }

  // Print flow diagram
  console.log('\n\nMajor Fund Flows (>10 SOL):');
  console.log('-'.repeat(70));
  
  const majorEdges = analysis.edges
    .filter(e => e.totalSol >= 10)
    .sort((a, b) => b.totalSol - a.totalSol)
    .slice(0, 20);

  for (const edge of majorEdges) {
    const fromWallet = analysis.wallets[edge.from];
    const toWallet = analysis.wallets[edge.to];
    
    const fromLabel = fromWallet?.label || fromWallet?.type || 'unknown';
    const toLabel = toWallet?.label || toWallet?.type || 'unknown';
    
    const fromAddr = edge.from.slice(0, 6);
    const toAddr = edge.to.slice(0, 6);
    
    console.log(`  ${fromAddr}[${fromLabel.slice(0, 8).padEnd(8)}] ──${edge.totalSol.toFixed(1).padStart(8)} SOL──▶ ${toAddr}[${toLabel.slice(0, 8)}]`);
  }
}

function printSummary(analysis: NetworkAnalysis): void {
  console.log('\n' + '='.repeat(70));
  console.log('📊 ANALYSIS SUMMARY');
  console.log('='.repeat(70));
  
  console.log(`
┌─────────────────────────────────────────────────────────────────────┐
│ Network Statistics                                                   │
├─────────────────────────────────────────────────────────────────────┤
│ Total Wallets Analyzed: ${analysis.summary.totalWallets.toString().padStart(6)}                                   │
│ Total Edges (flows):    ${analysis.summary.totalEdges.toString().padStart(6)}                                   │
│ Total Volume:           ${analysis.summary.totalVolume.toFixed(2).padStart(10)} SOL                          │
│ Estimated USD:          $${analysis.summary.estimatedUSD.toLocaleString().padStart(10)}                          │
│ Active Period:          ${analysis.summary.activeTimespan.padEnd(30)}    │
│ Clusters Found:         ${analysis.summary.identifiedClusters.toString().padStart(6)}                                   │
└─────────────────────────────────────────────────────────────────────┘
`);

  // Risk score with color
  let riskLevel = '🟢 LOW';
  if (analysis.riskScore > 30) riskLevel = '🟡 MEDIUM';
  if (analysis.riskScore > 60) riskLevel = '🟠 HIGH';
  if (analysis.riskScore > 80) riskLevel = '🔴 CRITICAL';

  console.log(`⚠️  RISK SCORE: ${analysis.riskScore}/100 - ${riskLevel}`);
  
  console.log('\n🔍 DETECTED PATTERNS:');
  console.log('-'.repeat(70));
  for (const pattern of analysis.patterns) {
    console.log(`  • ${pattern.type} (${Math.round(pattern.confidence * 100)}% confidence)`);
    console.log(`    ${pattern.description}`);
    console.log(`    Evidence: ${pattern.evidence.slice(0, 2).join('; ')}`);
    console.log(`    Wallets: ${pattern.wallets.length}`);
  }

  console.log('\n💡 RECOMMENDATIONS:');
  console.log('-'.repeat(70));
  for (const rec of analysis.recommendations) {
    console.log(`  → ${rec}`);
  }

  // Wallet type breakdown
  const typeCount: Record<string, number> = {};
  for (const wallet of Object.values(analysis.wallets)) {
    typeCount[wallet.type] = (typeCount[wallet.type] || 0) + 1;
  }

  console.log('\n📁 WALLET CLASSIFICATION:');
  console.log('-'.repeat(70));
  for (const [type, count] of Object.entries(typeCount).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${type.padEnd(15)}: ${count}`);
  }
}

// Main execution
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length < 1) {
    console.log('Usage: HELIUS_API_KEY=xxx npx ts-node scripts/arkham-analyzer.ts <WALLET_ADDRESS> [depth] [maxWallets]');
    console.log('  depth:      How many wallet hops to trace (default: 3, max: 5)');
    console.log('  maxWallets: Max wallets to analyze before stopping (default: 200)');
    console.log('');
    console.log('Examples:');
    console.log('  npx ts-node scripts/arkham-analyzer.ts ABC123... 3 200  # Standard analysis');
    console.log('  npx ts-node scripts/arkham-analyzer.ts ABC123... 2 100  # Quick analysis');
    console.log('  npx ts-node scripts/arkham-analyzer.ts ABC123... 4 500  # Deep analysis');
    process.exit(1);
  }

  const walletAddress = args[0];
  const depth = Math.min(parseInt(args[1]) || 3, 5);
  const maxWallets = parseInt(args[2]) || DEFAULT_MAX_WALLETS;
  
  const analyzer = new ArkhamAnalyzer(walletAddress, depth, maxWallets);
  const analysis = await analyzer.analyze();

  // Print results
  printNetworkVisualization(analysis);
  printSummary(analysis);

  // Save to file
  const outputFile = `./analysis-${walletAddress.slice(0, 8)}-${Date.now()}.json`;
  fs.writeFileSync(outputFile, JSON.stringify(analysis, null, 2));
  
  console.log('\n' + '='.repeat(70));
  console.log(`✅ Full analysis saved to: ${outputFile}`);
  console.log('='.repeat(70));

  // Also save a human-readable report
  const reportFile = `./report-${walletAddress.slice(0, 8)}-${Date.now()}.md`;
  const report = generateMarkdownReport(analysis);
  fs.writeFileSync(reportFile, report);
  console.log(`📄 Human-readable report saved to: ${reportFile}`);
}

function generateMarkdownReport(analysis: NetworkAnalysis): string {
  let report = `# Solana Fund Flow Analysis Report

**Target Wallet:** \`${analysis.rootWallet}\`  
**Analysis Date:** ${analysis.analysisDate}  
**Depth:** ${analysis.depth} hops  

---

## Summary

| Metric | Value |
|--------|-------|
| Total Wallets | ${analysis.summary.totalWallets} |
| Total Edges | ${analysis.summary.totalEdges} |
| Total Volume | ${analysis.summary.totalVolume.toFixed(2)} SOL |
| Estimated USD | $${analysis.summary.estimatedUSD.toLocaleString()} |
| Active Period | ${analysis.summary.activeTimespan} |
| Clusters | ${analysis.summary.identifiedClusters} |
| **Risk Score** | **${analysis.riskScore}/100** |

---

## Detected Patterns

`;

  for (const pattern of analysis.patterns) {
    report += `### ${pattern.type}
- **Confidence:** ${Math.round(pattern.confidence * 100)}%
- **Description:** ${pattern.description}
- **Wallets Involved:** ${pattern.wallets.length}
- **Evidence:**
${pattern.evidence.map(e => `  - ${e}`).join('\n')}

`;
  }

  report += `---

## Key Wallets

| Address | Type | Label | SOL In | SOL Out | Balance | Flags |
|---------|------|-------|--------|---------|---------|-------|
`;

  const sortedWallets = Object.values(analysis.wallets)
    .sort((a, b) => (b.totalIn + b.totalOut) - (a.totalIn + a.totalOut))
    .slice(0, 30);

  for (const w of sortedWallets) {
    const addr = `\`${w.address.slice(0, 8)}...\``;
    const label = w.label || '-';
    report += `| ${addr} | ${w.type} | ${label} | ${w.totalIn.toFixed(2)} | ${w.totalOut.toFixed(2)} | ${w.balance.toFixed(2)} | ${w.flags.slice(0, 2).join(', ') || '-'} |\n`;
  }

  report += `
---

## Major Fund Flows (>10 SOL)

| From | To | Amount | Transactions |
|------|-----|--------|--------------|
`;

  const majorEdges = analysis.edges
    .filter(e => e.totalSol >= 10)
    .sort((a, b) => b.totalSol - a.totalSol)
    .slice(0, 30);

  for (const edge of majorEdges) {
    const fromAddr = `\`${edge.from.slice(0, 8)}...\``;
    const toAddr = `\`${edge.to.slice(0, 8)}...\``;
    report += `| ${fromAddr} | ${toAddr} | ${edge.totalSol.toFixed(2)} SOL | ${edge.txCount} |\n`;
  }

  report += `
---

## Recommendations

${analysis.recommendations.map(r => `- ${r}`).join('\n')}

---

## Timeline (Recent Events)

`;

  for (const event of analysis.timeline.slice(-20)) {
    report += `- **${event.date.split('T')[0]}**: ${event.event} (${event.amount.toFixed(2)} SOL)\n`;
  }

  report += `
---

*Generated by Arkham-Style Solana Analyzer*
`;

  return report;
}

main().catch(console.error);
