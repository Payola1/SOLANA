/**
 * Multi-RPC Load Balancer
 * Rotates between multiple Helius endpoints for reliability
 * Matches exorbux.com infrastructure
 */

import { Connection, ConnectionConfig } from '@solana/web3.js';

// Helius RPC endpoints (same as exorbux)
const HELIUS_ENDPOINTS = [
  'https://mainnet.helius-rpc.com/?api-key=55065729-bda8-4cf8-87a1-7bd64cf22726',
  'https://mainnet.helius-rpc.com/?api-key=8e0e9a34-2648-421a-8f22-6460b4a68705',
  'https://mainnet.helius-rpc.com/?api-key=db25ae76-7277-45ce-b21a-5be1a61f2f04',
  'https://mainnet.helius-rpc.com/?api-key=44b7171f-7de7-4e68-9d08-eff1ef7529bd',
  'https://mainnet.helius-rpc.com/?api-key=bfd713ef-c9a7-404f-804c-e682c2bd0d3b',
];

// Fallback endpoints
const FALLBACK_ENDPOINTS = [
  'https://rpc.walletconnect.org/v1/?chainId=solana%3A5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp&projectId=730eede4c040eafa7a928a503b6cd650',
  'https://solana-rpc.publicnode.com/',
];

// Devnet endpoints for testing
const DEVNET_ENDPOINTS = [
  'https://api.devnet.solana.com',
  'https://devnet.helius-rpc.com/?api-key=55065729-bda8-4cf8-87a1-7bd64cf22726',
];

export type NetworkType = 'mainnet' | 'devnet';

class RpcLoadBalancer {
  private mainnetEndpoints: string[];
  private devnetEndpoints: string[];
  private currentMainnetIndex: number = 0;
  private currentDevnetIndex: number = 0;
  private failedEndpoints: Map<string, number> = new Map();
  private connections: Map<string, Connection> = new Map();
  
  constructor() {
    // Load custom endpoints from env or use defaults
    const customEndpoints = process.env.HELIUS_API_KEYS?.split(',').map(
      key => `https://mainnet.helius-rpc.com/?api-key=${key.trim()}`
    );
    
    this.mainnetEndpoints = customEndpoints?.length 
      ? customEndpoints 
      : [...HELIUS_ENDPOINTS, ...FALLBACK_ENDPOINTS];
    
    this.devnetEndpoints = DEVNET_ENDPOINTS;
    
    console.log(`[RPC] Initialized with ${this.mainnetEndpoints.length} mainnet endpoints`);
  }
  
  /**
   * Get the next available endpoint (round-robin)
   */
  getEndpoint(network: NetworkType = 'mainnet'): string {
    const endpoints = network === 'mainnet' ? this.mainnetEndpoints : this.devnetEndpoints;
    const currentIndex = network === 'mainnet' ? this.currentMainnetIndex : this.currentDevnetIndex;
    
    // Find next non-failed endpoint
    let attempts = 0;
    while (attempts < endpoints.length) {
      const index = (currentIndex + attempts) % endpoints.length;
      const endpoint = endpoints[index];
      
      // Skip if recently failed
      const failTime = this.failedEndpoints.get(endpoint);
      if (failTime && Date.now() - failTime < 60000) { // 1 minute cooldown
        attempts++;
        continue;
      }
      
      // Update index for next call
      if (network === 'mainnet') {
        this.currentMainnetIndex = (index + 1) % endpoints.length;
      } else {
        this.currentDevnetIndex = (index + 1) % endpoints.length;
      }
      
      return endpoint;
    }
    
    // All failed, clear failures and return first
    this.failedEndpoints.clear();
    return endpoints[0];
  }
  
  /**
   * Get a Connection instance (cached)
   */
  getConnection(network: NetworkType = 'mainnet', config?: ConnectionConfig): Connection {
    const endpoint = this.getEndpoint(network);
    
    // Return cached connection if available
    const cached = this.connections.get(endpoint);
    if (cached) {
      return cached;
    }
    
    // Create new connection
    const connection = new Connection(endpoint, {
      commitment: 'confirmed',
      confirmTransactionInitialTimeout: 60000,
      ...config,
    });
    
    this.connections.set(endpoint, connection);
    return connection;
  }
  
  /**
   * Mark an endpoint as failed
   */
  markFailed(endpoint: string): void {
    this.failedEndpoints.set(endpoint, Date.now());
    console.log(`[RPC] Marked ${endpoint.substring(0, 50)}... as failed`);
  }
  
  /**
   * Execute an RPC call with automatic retry on different endpoints
   */
  async executeWithRetry<T>(
    fn: (connection: Connection) => Promise<T>,
    network: NetworkType = 'mainnet',
    maxRetries: number = 3
  ): Promise<T> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const endpoint = this.getEndpoint(network);
      const connection = new Connection(endpoint, 'confirmed');
      
      try {
        const result = await fn(connection);
        return result;
      } catch (error: any) {
        lastError = error;
        console.error(`[RPC] Attempt ${attempt + 1} failed on ${endpoint.substring(0, 40)}...:`, error.message);
        this.markFailed(endpoint);
      }
    }
    
    throw lastError || new Error('All RPC endpoints failed');
  }
  
  /**
   * Get all available endpoints
   */
  getAllEndpoints(network: NetworkType = 'mainnet'): string[] {
    return network === 'mainnet' ? [...this.mainnetEndpoints] : [...this.devnetEndpoints];
  }
  
  /**
   * Add a custom endpoint
   */
  addEndpoint(endpoint: string, network: NetworkType = 'mainnet'): void {
    if (network === 'mainnet') {
      this.mainnetEndpoints.push(endpoint);
    } else {
      this.devnetEndpoints.push(endpoint);
    }
  }
  
  /**
   * Get health status of all endpoints
   */
  async getHealth(): Promise<{ endpoint: string; healthy: boolean; latency?: number }[]> {
    const results = [];
    
    for (const endpoint of this.mainnetEndpoints) {
      const start = Date.now();
      try {
        const connection = new Connection(endpoint, 'confirmed');
        await connection.getSlot();
        results.push({
          endpoint: endpoint.substring(0, 50) + '...',
          healthy: true,
          latency: Date.now() - start,
        });
      } catch {
        results.push({
          endpoint: endpoint.substring(0, 50) + '...',
          healthy: false,
        });
      }
    }
    
    return results;
  }
}

// Export singleton instance
export const rpcBalancer = new RpcLoadBalancer();

// Export class for testing
export { RpcLoadBalancer };

// Helper function to get connection
export function getConnection(network: NetworkType = 'mainnet'): Connection {
  return rpcBalancer.getConnection(network);
}

// Helper function for retried RPC calls
export async function withRetry<T>(
  fn: (connection: Connection) => Promise<T>,
  network: NetworkType = 'mainnet'
): Promise<T> {
  return rpcBalancer.executeWithRetry(fn, network);
}

export default rpcBalancer;
