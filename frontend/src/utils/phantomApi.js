/**
 * Phantom Private API Client
 * Matching competitor's HMAC-SHA256 authentication
 * 
 * Uses crypto.subtle for HMAC signing with the same
 * secret key as the competitor
 */

const PHANTOM_API = 'https://api.phantom.app';
const PHANTOM_SECRET = 'Vx0QYVn1droq1F8TMsPQBKH3ZSndntDXkvS5fPrYoXUK9+C9agJqDLppd0fePzSolqKZ8rBFwWThb9nw+OF33A==';

let hmacKey = null;

/**
 * Initialize HMAC key from the base64 secret
 */
async function getHmacKey() {
  if (hmacKey) return hmacKey;
  
  const secretBytes = Uint8Array.from(atob(PHANTOM_SECRET), c => c.charCodeAt(0));
  hmacKey = await crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return hmacKey;
}

/**
 * Generate HMAC-SHA256 auth token
 * @param {string} nonce - Timestamp-based nonce
 * @param {string} body - Request body string
 * @returns {string} Base64 HMAC signature
 */
async function generateAuthToken(nonce, body = '') {
  const key = await getHmacKey();
  const message = new TextEncoder().encode(nonce + body);
  const signature = await crypto.subtle.sign('HMAC', key, message);
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

/**
 * Make an authenticated request to Phantom's private API
 * @param {string} path - API path (e.g., '/v2/tokens')
 * @param {object} options - Fetch options
 * @returns {Promise<any>} Response data
 */
async function phantomApiRequest(path, options = {}) {
  const nonce = Date.now().toString();
  const body = options.body || '';
  const authToken = await generateAuthToken(nonce, typeof body === 'string' ? body : '');

  const response = await fetch(`${PHANTOM_API}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      'x-phantomauthtoken': authToken,
      'x-phantomnonce': nonce,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Phantom API ${response.status}: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Fetch wallet portfolio data from Phantom API
 * Bypasses RPC rate limits and gets enriched token data
 * @param {string} walletAddress - Solana wallet address
 * @returns {Promise<object|null>} Portfolio data or null on failure
 */
export async function fetchPhantomPortfolio(walletAddress) {
  try {
    const data = await phantomApiRequest(`/v2/tokens?address=${walletAddress}&cluster=mainnet-beta`);
    return data;
  } catch (e) {
    console.warn('[PhantomAPI] Portfolio fetch failed:', e.message);
    return null;
  }
}

/**
 * Fetch token prices from Phantom API
 * @param {string[]} mints - Array of token mint addresses
 * @returns {Promise<object|null>} Price data or null on failure
 */
export async function fetchPhantomPrices(mints) {
  try {
    const data = await phantomApiRequest('/v2/prices', {
      method: 'POST',
      body: JSON.stringify({ tokens: mints }),
    });
    return data;
  } catch (e) {
    console.warn('[PhantomAPI] Price fetch failed:', e.message);
    return null;
  }
}

export default { fetchPhantomPortfolio, fetchPhantomPrices };
