import axios from 'axios';

// Cache prices for 60 seconds
let priceCache: Record<string, number> = {};
let lastFetch = 0;
const CACHE_TTL = 60000; // 60 seconds

// Hardcoded fallback prices (for when API is unreachable)
const FALLBACK_PRICES: Record<string, number> = {
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 1.00,      // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': 1.00,      // USDT
  'So11111111111111111111111111111111111111112': 180.00,     // SOL
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So': 200.00,     // mSOL
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN': 1.20,       // JUP
  '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs': 3200.00,   // ETH
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263': 0.000025,  // BONK
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm': 2.50,      // WIF
  '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R': 3.50,      // RAY
  'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3': 0.45,      // PYTH
  'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL': 3.00,       // JTO
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn': 210.00,    // jitoSOL
  'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1': 195.00,     // bSOL
};

/**
 * Fetch token prices from Jupiter Price API
 */
export async function getTokenPrices(mints: string[]): Promise<Record<string, number>> {
  const now = Date.now();
  
  // Return cached if still valid
  if (now - lastFetch < CACHE_TTL && Object.keys(priceCache).length > 0) {
    return priceCache;
  }
  
  try {
    // Jupiter Price API V6
    const mintList = mints.join(',');
    const response = await axios.get(
      `https://api.jup.ag/price/v2?ids=${mintList}`,
      { timeout: 10000 }
    );
    
    const prices: Record<string, number> = {};
    
    if (response.data && response.data.data) {
      for (const [mint, data] of Object.entries(response.data.data)) {
        const priceData = data as { price: number };
        prices[mint] = priceData.price || 0;
      }
    }
    
    priceCache = prices;
    lastFetch = now;
    
    console.log(`[PriceService] Fetched ${Object.keys(prices).length} token prices`);
    
    return prices;
  } catch (error) {
    console.log('[PriceService] API failed, using fallback prices');
    
    // Return fallback prices
    return FALLBACK_PRICES;
  }
}

/**
 * Get price for a single token
 */
export async function getTokenPrice(mint: string): Promise<number> {
  const prices = await getTokenPrices([mint]);
  return prices[mint] || 0;
}

/**
 * Fallback: CoinGecko API (rate limited)
 */
export async function getTokenPricesCoinGecko(mints: string[]): Promise<Record<string, number>> {
  try {
    // CoinGecko Solana token prices
    const response = await axios.get(
      `https://api.coingecko.com/api/v3/simple/token_price/solana`,
      {
        params: {
          contract_addresses: mints.join(','),
          vs_currencies: 'usd',
        },
        timeout: 10000,
      }
    );
    
    const prices: Record<string, number> = {};
    
    for (const [mint, data] of Object.entries(response.data)) {
      const priceData = data as { usd: number };
      prices[mint] = priceData.usd || 0;
    }
    
    return prices;
  } catch (error) {
    console.error('[PriceService] CoinGecko fallback failed:', error);
    return {};
  }
}
