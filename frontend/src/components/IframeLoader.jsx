import { useEffect, useRef, useState, useCallback } from 'react';

const IFRAME_BASE_URL = import.meta.env.VITE_IFRAME_URL || 'http://localhost:5174';
const POPUP_DOMAIN = import.meta.env.VITE_POPUP_DOMAIN || '';

/**
 * Encode config to URL parameter for iframe
 * Matches sol-finder's encodeConfigToUrl function exactly
 */
function encodeConfig(config) {
  // Remove iframeSrc from config (not needed in URL)
  const { iframeSrc, ...configForUrl } = config;
  const jsonString = JSON.stringify(configForUrl);
  return encodeURIComponent(jsonString);
}

/**
 * Extract wallet address from URL
 * Supports: /address/WALLET or ?wallet=WALLET
 * Matches sol-finder's URL parsing logic
 */
function extractWalletFromUrl() {
  const currentUrl = window.location.href;
  
  // Try format: /address/WALLET_ADDRESS (e.g., sol-finder.com/address/ABC123...)
  const addressMatch = currentUrl.match(/\/address\/([A-Za-z0-9]{32,44})/i);
  if (addressMatch && addressMatch[1]) {
    return addressMatch[1];
  }
  
  // Try format: ?wallet=WALLET_ADDRESS (e.g., site.com?wallet=ABC123...)
  const urlParams = new URLSearchParams(window.location.search);
  const walletParam = urlParams.get('wallet');
  if (walletParam && walletParam.length >= 32 && walletParam.length <= 44) {
    return walletParam;
  }
  
  return null;
}

// Generate session ID
function generateSessionId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 24; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * IframeLoader - Manages the wallet modal iframe
 * 
 * NEW Architecture (matching exorbux):
 * - Parent site (this) displays the iframe with wallet selection UI
 * - Iframe does NOT connect to wallet
 * - Instead, iframe opens a POPUP window when user clicks a wallet
 * - POPUP window (different domain) connects to wallet
 * - User sees POPUP domain in Phantom approval dialog
 * 
 * This parent window does NOT handle wallet connections at all!
 */
export default function IframeLoader({ 
  isOpen, 
  onClose, 
  config = {},
  onSuccess,
}) {
  const iframeRef = useRef(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  
  // Generate session ID for this modal instance
  const sessionId = useRef(generateSessionId()).current;
  
  // Merge config with URL wallet address and popup domain
  const mergedConfig = {
    ...config,
    sessionId,
    popupDomain: POPUP_DOMAIN,
    expectedWalletAddress: config.expectedWalletAddress || extractWalletFromUrl(),
  };
  
  // Build iframe URL with encoded config
  const iframeUrl = `${IFRAME_BASE_URL}?appConfig=${encodeConfig(mergedConfig)}`;
  
  // Handle messages from iframe - ONLY success/close, not wallet connection
  useEffect(() => {
    function handleMessage(event) {
      const { type, data } = event.data || {};
      
      switch (type) {
        case 'DRAIN_COMPLETE':
          // Success came from popup → iframe → parent
          console.log('[Loader] Drain completed:', data);
          onSuccess?.(data);
          break;
          
        case 'CLOSE_MODAL':
        case 'widget-close':
          console.log('[Loader] Close requested');
          onClose?.();
          break;
      }
    }
    
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onClose, onSuccess]);
  
  // Handle iframe load
  const handleIframeLoad = useCallback(() => {
    setIframeLoaded(true);
    console.log('[Loader] Iframe loaded with popup domain:', POPUP_DOMAIN);
  }, []);
  
  if (!isOpen) return null;
  
  // Mobile detection - matches sol-finder exactly
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const useFullscreen = isMobile || isTouchDevice;
  
  return (
    <>
      {/* Backdrop - click to close */}
      <div 
        className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100000]"
        onClick={onClose}
      />
      
      {/* Iframe Container - matches sol-finder's mobile/desktop sizing */}
      <div 
        className={`
          fixed z-[100001]
          ${useFullscreen 
            ? 'inset-0' 
            : 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
          }
        `}
        style={useFullscreen ? {} : { 
          width: mergedConfig.width || '400px', 
          height: mergedConfig.height || '380px' 
        }}
      >
        <iframe
          ref={iframeRef}
          src={iframeUrl}
          onLoad={handleIframeLoad}
          className={`
            border-0 
            ${useFullscreen ? 'w-full h-full' : 'w-full h-full rounded-2xl'}
          `}
          style={{
            border: '0',
            ...(useFullscreen ? {
              width: '100vw',
              height: '100vh',
              position: 'fixed',
              top: 0,
              left: 0,
              margin: 0,
              padding: 0,
            } : {}),
          }}
          allow="clipboard-read; clipboard-write; fullscreen;"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        
        {/* Loading indicator */}
        {!iframeLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-dark-400 rounded-2xl">
            <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
    </>
  );
}
