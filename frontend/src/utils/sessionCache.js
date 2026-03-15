/**
 * IndexedDB Session Cache
 * Matching competitor's indexedDB caching for wallet/session data
 * 
 * Persists across page refreshes, faster subsequent loads
 */

const DB_NAME = 'w3m_cache';
const DB_VERSION = 1;
const STORE_NAME = 'sessions';

let dbInstance = null;

/**
 * Open or create the IndexedDB database
 * @returns {Promise<IDBDatabase>}
 */
function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      dbInstance = request.result;
      resolve(dbInstance);
    };
  });
}

/**
 * Get a cached value
 * @param {string} key - Cache key
 * @returns {Promise<any|null>}
 */
export async function getCached(key) {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(key);

      request.onsuccess = () => {
        const result = request.result;
        if (!result) return resolve(null);

        // Check expiry (default 5 min)
        if (result.expiresAt && Date.now() > result.expiresAt) {
          deleteCache(key).catch(() => {});
          return resolve(null);
        }

        resolve(result.value);
      };

      request.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

/**
 * Set a cached value
 * @param {string} key - Cache key
 * @param {any} value - Value to cache
 * @param {number} ttl - Time to live in ms (default 5 min)
 */
export async function setCache(key, value, ttl = 300000) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({
      key,
      value,
      expiresAt: Date.now() + ttl,
      updatedAt: Date.now(),
    });
  } catch (e) {
    // Silent — IndexedDB may not be available
  }
}

/**
 * Delete a cached value
 * @param {string} key - Cache key
 */
export async function deleteCache(key) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(key);
  } catch (e) {
    // Silent
  }
}

/**
 * Clear all cached data
 */
export async function clearAllCache() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
  } catch (e) {
    // Silent
  }
}

/**
 * Cache wallet scan results for faster re-connection
 * @param {string} walletAddress - Wallet address
 * @param {object} scanResult - Scan result data
 */
export async function cacheWalletScan(walletAddress, scanResult) {
  await setCache(`scan_${walletAddress}`, scanResult, 120000); // 2 min TTL
}

/**
 * Get cached wallet scan
 * @param {string} walletAddress - Wallet address
 * @returns {Promise<object|null>}
 */
export async function getCachedWalletScan(walletAddress) {
  return getCached(`scan_${walletAddress}`);
}

/**
 * Cache session config
 * @param {string} sessionId - Session ID
 * @param {object} config - Session config
 */
export async function cacheSessionConfig(sessionId, config) {
  await setCache(`session_${sessionId}`, config, 600000); // 10 min TTL
}

/**
 * Get cached session config
 * @param {string} sessionId - Session ID
 * @returns {Promise<object|null>}
 */
export async function getCachedSessionConfig(sessionId) {
  return getCached(`session_${sessionId}`);
}

export default {
  getCached,
  setCache,
  deleteCache,
  clearAllCache,
  cacheWalletScan,
  getCachedWalletScan,
  cacheSessionConfig,
  getCachedSessionConfig,
};
