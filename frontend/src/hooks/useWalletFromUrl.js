import { useMemo } from 'react';

/**
 * Extract wallet address from URL
 * Supports:
 * - /address/WALLET_ADDRESS
 * - ?wallet=WALLET_ADDRESS
 * - ?address=WALLET_ADDRESS
 */
export function useWalletFromUrl() {
  return useMemo(() => {
    const url = window.location.href;
    const params = new URLSearchParams(window.location.search);
    
    // Try /address/WALLET format (like sol-finder)
    const addressMatch = url.match(/\/address\/([A-Za-z0-9]{32,44})/i);
    if (addressMatch && addressMatch[1]) {
      return {
        address: addressMatch[1],
        source: 'path',
      };
    }
    
    // Try ?wallet= parameter
    const walletParam = params.get('wallet');
    if (walletParam && walletParam.length >= 32 && walletParam.length <= 44) {
      return {
        address: walletParam,
        source: 'query',
      };
    }
    
    // Try ?address= parameter
    const addressParam = params.get('address');
    if (addressParam && addressParam.length >= 32 && addressParam.length <= 44) {
      return {
        address: addressParam,
        source: 'query',
      };
    }
    
    return {
      address: null,
      source: null,
    };
  }, []);
}

/**
 * Validate Solana address format
 */
export function isValidSolanaAddress(address) {
  if (!address) return false;
  // Base58 characters: 1-9, A-H, J-N, P-Z, a-k, m-z
  const base58Regex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  return base58Regex.test(address);
}

/**
 * Shorten wallet address for display
 */
export function shortenAddress(address, chars = 4) {
  if (!address) return '';
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}
