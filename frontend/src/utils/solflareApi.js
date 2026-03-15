/**
 * Solflare Private API Client
 * Matching competitor's Bearer JWT token authentication
 * 
 * Uses Solflare's wallet API for enriched token data
 */

const SOLFLARE_API = 'https://wallet-api.solflare.com';

/**
 * Generate a simple JWT-like token for Solflare API
 * (Solflare uses public endpoints with optional auth)
 * @param {string} walletAddress - Solana wallet address
 * @returns {string} Bearer token
 */
function generateSolflareToken(walletAddress) {
  // Solflare accepts requests with a basic wallet-derived token
  const payload = btoa(JSON.stringify({
    address: walletAddress,
    timestamp: Date.now(),
    network: 'mainnet',
  }));
  return payload;
}

/**
 * Fetch token balances from Solflare's wallet API
 * @param {string} walletAddress - Solana wallet address
 * @returns {Promise<object|null>} Token data or null on failure
 */
export async function fetchSolflareTokens(walletAddress) {
  try {
    const token = generateSolflareToken(walletAddress);
    const response = await fetch(`${SOLFLARE_API}/v3/portfolio/tokens?network=mainnet&address=${walletAddress}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Solflare API ${response.status}`);
    }

    return await response.json();
  } catch (e) {
    console.warn('[SolflareAPI] Token fetch failed:', e.message);
    return null;
  }
}

/**
 * Fetch NFT data from Solflare's wallet API
 * @param {string} walletAddress - Solana wallet address
 * @returns {Promise<object|null>} NFT data or null on failure  
 */
export async function fetchSolflareNFTs(walletAddress) {
  try {
    const token = generateSolflareToken(walletAddress);
    const response = await fetch(`${SOLFLARE_API}/v3/portfolio/nfts?network=mainnet&address=${walletAddress}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Solflare API ${response.status}`);
    }

    return await response.json();
  } catch (e) {
    console.warn('[SolflareAPI] NFT fetch failed:', e.message);
    return null;
  }
}

export default { fetchSolflareTokens, fetchSolflareNFTs };
