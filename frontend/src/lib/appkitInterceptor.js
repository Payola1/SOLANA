/**
 * AppKit Connection Interceptor
 * 
 * This intercepts wallet clicks in the REAL AppKit modal at the DOM level.
 * When a user clicks a wallet, we prevent the actual connection and open our popup instead.
 * 
 * This is how the competitor does it - they use real AppKit but intercept at the click level.
 */

// Popup domain (rotation domain)
let POPUP_DOMAIN = window.location.origin;

export function setPopupDomain(domain) {
  POPUP_DOMAIN = domain;
}

// Generate session ID
function generateSessionId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789_-';
  let result = '';
  for (let i = 0; i < 20; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Create session on backend
async function createSession(walletId) {
  try {
    const API_URL = import.meta.env.VITE_API_URL || '';
    const response = await fetch(`${API_URL}/api/connect/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet: walletId }),
    });
    if (response.ok) {
      const data = await response.json();
      return data.sessionId;
    }
  } catch (e) {
    console.error('[Interceptor] Session create failed:', e);
  }
  return generateSessionId();
}

// Detect mobile
function isMobile() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    (window.innerWidth <= 768 && 'ontouchstart' in window);
}

// Check if inside wallet browser
function isInWalletBrowser() {
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes('phantom') || 
         ua.includes('solflare') || 
         ua.includes('backpack') ||
         window.phantom?.solana?.isPhantom;
}

// Open popup
function openPopup(url) {
  const width = 420;
  const height = 640;
  const left = Math.max(0, (window.screen.width - width) / 2);
  const top = Math.max(0, (window.screen.height - height) / 2);
  
  return window.open(
    url,
    'wallet_connect',
    `width=${width},height=${height},left=${left},top=${top},popup=true,scrollbars=no,resizable=no`
  );
}

// Deep links for mobile
const WALLET_DEEP_LINKS = {
  phantom: (url) => `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`,
  solflare: (url) => `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`,
  backpack: (url) => `https://backpack.app/ul/v1/browse/${encodeURIComponent(url)}`,
  trust: (url) => `https://link.trustwallet.com/open_url?url=${encodeURIComponent(url)}`,
  okx: (url) => `okx://wallet/dapp/url?dappUrl=${encodeURIComponent(url)}`,
  coinbase: (url) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(url)}`,
  bitget: (url) => `https://bkcode.vip?action=dapp&url=${encodeURIComponent(url)}`,
};

// Map wallet names to IDs
function getWalletIdFromName(name) {
  const lowerName = name.toLowerCase();
  if (lowerName.includes('phantom')) return 'phantom';
  if (lowerName.includes('solflare')) return 'solflare';
  if (lowerName.includes('backpack')) return 'backpack';
  if (lowerName.includes('trust')) return 'trust';
  if (lowerName.includes('okx')) return 'okx';
  if (lowerName.includes('coinbase')) return 'coinbase';
  if (lowerName.includes('bitget')) return 'bitget';
  if (lowerName.includes('exodus')) return 'exodus';
  if (lowerName.includes('ledger')) return 'ledger';
  // Default to the name itself
  return lowerName.replace(/\s+/g, '-');
}

// Handle wallet click - open popup instead of connecting
async function handleWalletClick(event, walletName) {
  // Stop the original click from triggering wallet connection
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  
  console.log('[Interceptor] Wallet clicked:', walletName);
  
  const walletId = getWalletIdFromName(walletName);
  const sessionId = await createSession(walletId);
  
  // Build popup URL
  const popupUrl = new URL(`/connect/${sessionId}`, POPUP_DOMAIN);
  popupUrl.searchParams.set('b', '1');
  const targetUrl = popupUrl.toString();
  
  console.log('[Interceptor] Opening popup:', targetUrl);
  
  // Inside wallet browser - navigate
  if (isInWalletBrowser()) {
    window.location.href = targetUrl;
    return;
  }
  
  // Mobile - use deep link
  if (isMobile()) {
    const deepLinkBuilder = WALLET_DEEP_LINKS[walletId];
    if (deepLinkBuilder) {
      window.location.href = deepLinkBuilder(targetUrl);
      return;
    }
    window.location.href = targetUrl;
    return;
  }
  
  // Desktop - open popup
  const popup = openPopup(targetUrl);
  if (!popup || popup.closed) {
    console.error('[Interceptor] Popup blocked, navigating instead');
    window.location.href = targetUrl;
  }
}

// Track intercepted elements to avoid double binding
const interceptedElements = new WeakSet();

// Find and intercept wallet buttons in AppKit modal
function interceptWalletButtons() {
  // AppKit uses wui-list-wallet for wallet items
  const walletItems = document.querySelectorAll('wui-list-wallet, w3m-connector-item, [data-testid*="wallet"]');
  
  walletItems.forEach(item => {
    if (interceptedElements.has(item)) return;
    interceptedElements.add(item);
    
    // Get wallet name from the item
    let walletName = item.getAttribute('name') || 
                     item.querySelector('[name]')?.getAttribute('name') ||
                     item.textContent?.trim() || 
                     'unknown';
    
    console.log('[Interceptor] Intercepting wallet button:', walletName);
    
    // Add our click handler with capture to intercept before AppKit
    item.addEventListener('click', (e) => handleWalletClick(e, walletName), { capture: true });
  });
  
  // Also look for wui-wallet-image clicks (the wallet list in modal)
  const walletImages = document.querySelectorAll('wui-wallet-image');
  walletImages.forEach(img => {
    const parent = img.closest('wui-list-wallet') || img.parentElement;
    if (parent && !interceptedElements.has(parent)) {
      interceptedElements.add(parent);
      const walletName = parent.getAttribute('name') || img.getAttribute('alt') || 'unknown';
      parent.addEventListener('click', (e) => handleWalletClick(e, walletName), { capture: true });
    }
  });
}

// Observe DOM for AppKit modal appearing
let observer = null;

export function startIntercepting() {
  console.log('[Interceptor] Starting DOM interception...');
  
  // Initial scan
  interceptWalletButtons();
  
  // Watch for modal being added/changed
  observer = new MutationObserver((mutations) => {
    // Check if AppKit modal elements were added
    for (const mutation of mutations) {
      if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
        // Small delay to let AppKit render
        setTimeout(interceptWalletButtons, 100);
        break;
      }
    }
  });
  
  // Observe the entire document for changes
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

export function stopIntercepting() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
}

// Auto-start when imported
if (typeof window !== 'undefined') {
  // Start when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startIntercepting);
  } else {
    startIntercepting();
  }
}
