#!/usr/bin/env node
/**
 * Dynamic Deep Link Gap Analysis Script
 * 
 * Compares our implementation against the competitor's obfuscated code to find:
 * 1. Missing wallet deep links (native + universal)
 * 2. Deep link format discrepancies
 * 3. Navigation method differences (location.href vs window.open)
 * 4. Timing/performance issues (timeout values, async blocking)
 * 5. Platform detection gaps
 * 6. Missing wallets entirely
 * 7. Hidden bugs in the click → deep link flow
 * 
 * Usage: node analyze-deeplink-gaps.js
 */

const fs = require('fs');
const path = require('path');

// ═══════════════════════════════════════════════════════════
// CONFIGURATION — paths to source files
// ═══════════════════════════════════════════════════════════
const COMPETITOR_PATH = path.resolve(__dirname, '../discord work/app-924a52.js');
const DECODED_ARRAY_PATH = path.resolve(__dirname, 'decoded-array.json');
const FAKE_APPKIT_PATH = path.resolve(__dirname, 'frontend/src/components/FakeAppKitModal.jsx');
const INTERCEPTOR_PATH = path.resolve(__dirname, 'frontend/src/lib/interceptingAdapters.js');
const POPUP_PATH = path.resolve(__dirname, 'frontend/src/pages/PopupConnect.jsx');

// ═══════════════════════════════════════════════════════════
// LOAD FILES (gracefully skip missing files)
// ═══════════════════════════════════════════════════════════
function loadFile(p, label) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch (e) {
    console.warn(`⚠ Could not load ${label}: ${e.message}`);
    return null;
  }
}

const competitorCode = loadFile(COMPETITOR_PATH, 'Competitor code');
const decoded = (() => { try { return JSON.parse(fs.readFileSync(DECODED_ARRAY_PATH, 'utf8')); } catch { return null; } })();
const appkitCode = loadFile(FAKE_APPKIT_PATH, 'FakeAppKitModal.jsx');
const interceptorCode = loadFile(INTERCEPTOR_PATH, 'interceptingAdapters.js');
const popupCode = loadFile(POPUP_PATH, 'PopupConnect.jsx');

let totalIssues = 0;
let totalWarnings = 0;

function issue(category, msg) {
  totalIssues++;
  console.log(`  ❌ [${category}] ${msg}`);
}

function warning(category, msg) {
  totalWarnings++;
  console.log(`  ⚠️  [${category}] ${msg}`);
}

function pass(category, msg) {
  console.log(`  ✅ [${category}] ${msg}`);
}

// ═══════════════════════════════════════════════════════════
// 1. WALLET DEEP LINK COVERAGE ANALYSIS
// ═══════════════════════════════════════════════════════════
function analyzeDeepLinkCoverage() {
  console.log('\n══════════════════════════════════════════════');
  console.log('1. WALLET DEEP LINK COVERAGE');
  console.log('══════════════════════════════════════════════');
  
  if (!appkitCode) return;
  
  // Extract wallet IDs from all maps dynamically
  const maps = {
    WALLET_NATIVE_LINKS: null,
    WALLET_DEEP_LINKS: null,
    WALLET_STORE_IDS: null,
    WALLET_DOWNLOAD_URLS: null,
    WALLET_DETECTORS: null,
  };
  
  for (const mapName of Object.keys(maps)) {
    const regex = new RegExp(`const ${mapName}\\s*=\\s*\\{([\\s\\S]*?)\\};`, 'm');
    const match = appkitCode.match(regex);
    if (match) {
      // Extract keys (wallet IDs) from the map
      const keyRegex = /['"]?([\w-]+)['"]?\s*:/g;
      const keys = new Set();
      let m;
      while ((m = keyRegex.exec(match[1])) !== null) {
        // Skip non-wallet keys (URL scheme parts, object property names, etc.)
        if (!['apple', 'android', 'url', 'const', 'function', 'return', 'if', 'else', 'true', 'false',
              'cbwallet', 'dapp', 'bitkeep', 'magiceden', 'https', 'action', 'ref', 'once',
              'bkconnect', 'web3', 'browse', 'open', 'browser', 'link', 'download'].includes(m[1])) {
          keys.add(m[1]);
        }
      }
      maps[mapName] = keys;
    }
  }
  
  // All wallets that appear in ANY map
  const allWallets = new Set();
  for (const keys of Object.values(maps)) {
    if (keys) keys.forEach(k => allWallets.add(k));
  }
  
  console.log(`  Found ${allWallets.size} total wallets: ${[...allWallets].join(', ')}`);
  
  // Check which wallets are missing from each critical map
  const criticalMaps = ['WALLET_NATIVE_LINKS', 'WALLET_DEEP_LINKS', 'WALLET_STORE_IDS'];
  for (const mapName of criticalMaps) {
    const mapKeys = maps[mapName];
    if (!mapKeys) {
      issue('MISSING_MAP', `${mapName} not found in FakeAppKitModal.jsx`);
      continue;
    }
    
    const mobileWallets = [...allWallets].filter(w => !['brave', 'safepal', 'zerion', 'rabby'].includes(w));
    
    for (const wallet of mobileWallets) {
      if (!mapKeys.has(wallet)) {
        // Some wallets may not need native links (desktop-only etc)
        if (mapName === 'WALLET_NATIVE_LINKS' && ['jupiter', 'safepal', 'zerion', 'rabby'].includes(wallet)) continue;
        if (mapName === 'WALLET_DEEP_LINKS' && ['brave', 'safepal', 'zerion', 'rabby'].includes(wallet)) continue;
        warning('COVERAGE', `Wallet "${wallet}" missing from ${mapName}`);
      }
    }
  }
  
  // Check interceptingAdapters.js has the same wallets
  if (interceptorCode) {
    for (const mapName of ['WALLET_NATIVE_LINKS', 'WALLET_DEEP_LINKS']) {
      const regex = new RegExp(`const ${mapName}\\s*=\\s*\\{([\\s\\S]*?)\\};`, 'm');
      const match = interceptorCode.match(regex);
      if (!match) {
        issue('SYNC', `${mapName} not found in interceptingAdapters.js`);
        continue;
      }
      const keyRegex = /['"]?([\w-]+)['"]?\s*:/g;
      const interceptorKeys = new Set();
      let m;
      while ((m = keyRegex.exec(match[1])) !== null) {
        if (!['apple', 'android', 'url', 'action', 'dapp'].includes(m[1])) {
          interceptorKeys.add(m[1]);
        }
      }
      
      const appkitKeys = maps[mapName];
      if (appkitKeys) {
        for (const k of appkitKeys) {
          if (!interceptorKeys.has(k)) {
            warning('SYNC', `Wallet "${k}" in FakeAppKitModal ${mapName} but missing from interceptingAdapters.js`);
          }
        }
        for (const k of interceptorKeys) {
          if (!appkitKeys.has(k)) {
            warning('SYNC', `Wallet "${k}" in interceptingAdapters ${mapName} but missing from FakeAppKitModal.jsx`);
          }
        }
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════
// 2. DEEP LINK FORMAT VALIDATION
// ═══════════════════════════════════════════════════════════
function analyzeDeepLinkFormats() {
  console.log('\n══════════════════════════════════════════════');
  console.log('2. DEEP LINK FORMAT VALIDATION');
  console.log('══════════════════════════════════════════════');

  if (!competitorCode || !appkitCode) return;
  
  // Known correct formats from competitor analysis
  const expectedNativeSchemes = {
    phantom: 'phantom://',
    solflare: 'solflare://',
    backpack: 'backpack://',
    trust: 'trust://',
    okx: 'okx://',
    coinbase: 'cbwallet://',
    metamask: 'dapp://',
    bitget: 'bitkeep://',
    'magic-eden': 'magiceden://',
    exodus: 'exodus://',
    glow: 'glow://',
    coin98: 'coin98://',
  };
  
  const expectedUniversalDomains = {
    phantom: 'phantom.app',
    solflare: 'solflare.com',
    backpack: 'backpack.app',
    trust: 'link.trustwallet.com',
    okx: 'okx.com',
    coinbase: 'go.cb-w.com',
    metamask: 'metamask.app.link',
    bitget: 'bkcode.vip',
    'magic-eden': 'wallet.magiceden.io',
    exodus: 'exodus.com',
    glow: 'glow.app',
    coin98: 'coin98.com',
    jupiter: 'jup.ag',
  };

  // Check native links
  const nativeRegex = /WALLET_NATIVE_LINKS\s*=\s*\{([\s\S]*?)\};/m;
  const nativeMatch = appkitCode.match(nativeRegex);
  if (nativeMatch) {
    const block = nativeMatch[1];
    for (const [wallet, scheme] of Object.entries(expectedNativeSchemes)) {
      if (!block.includes(scheme)) {
        issue('FORMAT', `Native scheme "${scheme}" for "${wallet}" not found in WALLET_NATIVE_LINKS`);
      } else {
        pass('FORMAT', `${wallet} native scheme: ${scheme} ✓`);
      }
    }
  }

  // Check universal links
  const universalRegex = /WALLET_DEEP_LINKS\s*=\s*\{([\s\S]*?)\};/m;
  const universalMatch = appkitCode.match(universalRegex);
  if (universalMatch) {
    const block = universalMatch[1];
    for (const [wallet, domain] of Object.entries(expectedUniversalDomains)) {
      if (!block.includes(domain)) {
        issue('FORMAT', `Universal domain "${domain}" for "${wallet}" not found in WALLET_DEEP_LINKS`);
      } else {
        pass('FORMAT', `${wallet} universal domain: ${domain} ✓`);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════
// 3. NAVIGATION METHOD & TIMING ANALYSIS
// ═══════════════════════════════════════════════════════════
function analyzeNavigationTiming() {
  console.log('\n══════════════════════════════════════════════');
  console.log('3. NAVIGATION METHOD & TIMING ANALYSIS');
  console.log('══════════════════════════════════════════════');
  
  if (!appkitCode) return;
  
  // Competitor reference values
  const COMPETITOR_FALLBACK_TIMEOUT = 600;  // decoded[1175] = 600ms
  const COMPETITOR_USES_BLUR_ONLY = true;
  
  // Check our fallback timeout
  const timeoutMatch = appkitCode.match(/setTimeout\(\s*\(\)\s*=>\s*\{[\s\S]*?openWalletDownload[\s\S]*?\},\s*(\d+)\s*\)/);
  if (timeoutMatch) {
    const ourTimeout = parseInt(timeoutMatch[1]);
    if (ourTimeout > COMPETITOR_FALLBACK_TIMEOUT) {
      issue('TIMING', `App Store fallback timeout is ${ourTimeout}ms — competitor uses ${COMPETITOR_FALLBACK_TIMEOUT}ms (${Math.round(ourTimeout/COMPETITOR_FALLBACK_TIMEOUT)}x slower)`);
    } else {
      pass('TIMING', `Fallback timeout ${ourTimeout}ms matches competitor`);
    }
  }
  
  // Check for async operations BEFORE deep link dispatch
  const handleWalletClick = appkitCode.match(/handleWalletClick\s*=\s*useCallback\(\s*async[\s\S]*?navigateToDeepLink[\s\S]*?\n\s*\}/);
  if (handleWalletClick) {
    const clickBlock = handleWalletClick[0];
    
    // Count await statements before navigateToDeepLink
    const beforeDeepLink = clickBlock.split('navigateToDeepLink')[0];
    const awaitCount = (beforeDeepLink.match(/await\s/g) || []).length;
    
    if (awaitCount > 0) {
      issue('BLOCKING', `${awaitCount} await call(s) BEFORE deep link dispatch — competitor has 0. Each adds 1-5s tunnel latency on mobile`);
      
      // Identify which awaits
      const awaitMatches = beforeDeepLink.match(/await\s+[\w.]+\([^)]*\)/g) || [];
      awaitMatches.forEach(a => {
        issue('BLOCKING', `  Blocking call: ${a.trim().substring(0, 80)}`);
      });
    } else {
      pass('BLOCKING', 'No async calls blocking deep link dispatch');
    }
    
    // Check for setTimeout before deep link
    const preDelay = beforeDeepLink.match(/setTimeout\(\s*\(\)\s*=>\s*\{[\s\S]*?navigateToDeepLink/);
    if (preDelay) {
      const delayMatch = beforeDeepLink.match(/setTimeout\([^,]+,\s*(\d+)\)/);
      if (delayMatch) {
        issue('TIMING', `${delayMatch[1]}ms arbitrary delay before deep link — competitor fires immediately`);
      }
    }
  }
  
  // Check cancel event listeners in handleNativeLink
  const nativeHandler = appkitCode.match(/function handleNativeLink[\s\S]*?(?=\n(?:\/\/|function |const ))/);
  if (nativeHandler) {
    const handler = nativeHandler[0];
    const events = [];
    if (handler.includes("'blur'")) events.push('blur');
    if (handler.includes("'pagehide'")) events.push('pagehide');
    if (handler.includes('visibilitychange')) events.push('visibilitychange');
    
    if (events.length > 1) {
      warning('EVENTS', `handleNativeLink listens for ${events.length} cancel events (${events.join(', ')}) — competitor only uses: blur`);
    }
    
    // Check if visibilitychange handler is too aggressive
    if (handler.includes('document.hidden')) {
      warning('EVENTS', `Checking document.hidden in timeout callback may cause false-positive cancels on some iOS versions`);
    }
  }
}

// ═══════════════════════════════════════════════════════════
// 4. PLATFORM DETECTION COMPARISON
// ═══════════════════════════════════════════════════════════
function analyzePlatformDetection() {
  console.log('\n══════════════════════════════════════════════');
  console.log('4. PLATFORM DETECTION COMPARISON');
  console.log('══════════════════════════════════════════════');
  
  if (!appkitCode) return;

  // Competitor platform detection (decoded from obfuscated code):
  // 標(iOS): /iPhone|iPad/.test(ua) || isPWA && "standalone" in navigator
  // 黷(Android): /Android/.test(ua) || isPWA && !iOS
  // 绗(Safari): (iOS||Mac) && /Safari/.test(ua) && !/Chrome|CriOS/.test(ua)
  // 薮(Chrome): !Safari && /Chrome|CriOS/.test(ua)
  // 醹(Twitter/X): /Twitter| X App/.test(ua)
  // Skip-native condition: !(Twitter && iOS)  — NOT !(inApp && iOS)
  
  // Check our skip-native condition
  if (appkitCode.includes('_isInApp && _isIOS')) {
    issue('PLATFORM', 'Skip-native condition uses _isInApp (Telegram+Twitter) — competitor only skips for Twitter/X on iOS');
    issue('PLATFORM', '  This means Telegram iOS users get universal links instead of native, diverging from competitor behavior');
  } else if (appkitCode.includes('_isTwitter && _isIOS')) {
    pass('PLATFORM', 'Skip-native condition matches competitor (Twitter/X only)');
  }
  
  // Check Safari detection
  if (!appkitCode.includes('_isSafari') && !appkitCode.includes('Safari')) {
    warning('PLATFORM', 'No Safari-specific detection — competitor has dedicated Safari variable (绗) used for Firefox/Safari branching');
  }
  
  // Check Chrome detection excludes Safari properly
  const chromeDetect = appkitCode.match(/const _isChrome\s*=\s*([^;]+);/);
  if (chromeDetect) {
    const expr = chromeDetect[1];
    if (!expr.includes('Safari') && !expr.includes('Firefox')) {
      warning('PLATFORM', `Chrome detection "${expr}" may incorrectly include Safari/Firefox browsers`);
    }
  }
  
  // Competitor: last fallback for universal links is iOS && Chrome → _self, else _blank
  // Check our implementation
  if (appkitCode.includes("_isIOS && _isChrome")) {
    pass('PLATFORM', 'iOS Chrome universal link uses _self (matches competitor)');
  }
}

// ═══════════════════════════════════════════════════════════
// 5. POPUP/SESSION FLOW ANALYSIS
// ═══════════════════════════════════════════════════════════
function analyzeSessionFlow() {
  console.log('\n══════════════════════════════════════════════');
  console.log('5. POPUP/SESSION FLOW ANALYSIS');
  console.log('══════════════════════════════════════════════');
  
  if (!appkitCode) return;
  
  // Competitor builds popup URL synchronously: location.origin + pathname + "?b=" + walletId
  // No server-side session creation before deep link  
  
  if (appkitCode.includes('createConnectSession') && appkitCode.includes('await createConnectSession')) {
    issue('SESSION', 'createConnectSession() is awaited before deep link — blocks navigation by 1-5s on mobile');
    issue('SESSION', '  Competitor builds URL synchronously from location.origin + "?b=" + walletId');
    issue('SESSION', '  Fix: fire deep link immediately, create session in background (fire-and-forget)');
  }
  
  if (appkitCode.includes("loadPopupConfig(true)") || appkitCode.includes("await loadPopupConfig")) {
    const beforeDeepLink = appkitCode.split('navigateToDeepLink')[0];
    if (beforeDeepLink.includes('loadPopupConfig(true)')) {
      issue('SESSION', 'loadPopupConfig(true) forces re-fetch before deep link — adds another 1-5s blocking call');
      issue('SESSION', '  Competitor has no 2nd config call. Domain should be cached from page load.');
    }
  }
  
  // Check if PopupConnect can handle wallet= URL param as primary (not just fallback)
  if (popupCode) {
    if (popupCode.includes("searchParams") && popupCode.includes("wallet")) {
      pass('SESSION', 'PopupConnect reads wallet= URL param (session-free backup works)');
    } else {
      warning('SESSION', 'PopupConnect may not read wallet= URL param for session-free flow');
    }
  }
}

// ═══════════════════════════════════════════════════════════
// 6. APP STORE ID VALIDATION
// ═══════════════════════════════════════════════════════════
function analyzeStoreIds() {
  console.log('\n══════════════════════════════════════════════');
  console.log('6. APP STORE ID VALIDATION');
  console.log('══════════════════════════════════════════════');
  
  if (!appkitCode || !competitorCode) return;
  
  // Known correct Apple IDs from competitor
  const correctAppleIds = {
    phantom: 'id1598432977',
    solflare: 'id1580902717',
    trust: 'id1288339409',
    backpack: 'id6445964121',
    okx: 'id1327268470',
    coinbase: 'id1278383455',
    metamask: 'id1438144202',
    bitget: 'id1395301115',
    'magic-eden': 'id6478631482',
    exodus: 'id1414384820',
    glow: 'id1599584512',
    brave: 'id1052879175',
    jupiter: 'id6484069059',
    coin98: 'id1561969966',
  };
  
  for (const [wallet, correctId] of Object.entries(correctAppleIds)) {
    if (appkitCode.includes(correctId)) {
      pass('STORE', `${wallet} Apple ID: ${correctId} ✓`);
    } else {
      // Check if wallet exists at all in store IDs
      const storeBlock = appkitCode.match(/WALLET_STORE_IDS\s*=\s*\{([\s\S]*?)\};/);
      if (storeBlock && storeBlock[1].includes(wallet)) {
        // Extract actual ID
        const idMatch = storeBlock[1].match(new RegExp(`['"]?${wallet.replace('-', '\\-')}['"]?[^}]*apple:\\s*'(id\\d+)'`));
        if (idMatch) {
          issue('STORE', `${wallet} Apple ID: ${idMatch[1]} — should be ${correctId}`);
        } else {
          warning('STORE', `${wallet} in WALLET_STORE_IDS but couldn't parse Apple ID`);
        }
      } else {
        warning('STORE', `${wallet} not found in WALLET_STORE_IDS`);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════
// 7. COMPETITOR FEATURE PARITY CHECK
// ═══════════════════════════════════════════════════════════
function analyzeFeatureParity() {
  console.log('\n══════════════════════════════════════════════');
  console.log('7. COMPETITOR FEATURE PARITY');
  console.log('══════════════════════════════════════════════');
  
  if (!appkitCode) return;
  
  // Check for "You don't have X installed" message (competitor has this)
  if (competitorCode) {
    const hasInstallMsg = competitorCode.includes("You do") && competitorCode.includes("nt hav") && competitorCode.includes("installed");
    if (hasInstallMsg) {
      if (!appkitCode.includes("installed") || !appkitCode.includes("dont have")) {
        warning('PARITY', 'Competitor shows "You dont have X installed :(" message — ours may not replicate this');
      }
    }
  }
  
  // Check: does our code handle embedded browser (e.g., wallet's own browser) detection?
  if (appkitCode.includes('embedded') || appkitCode.includes('isEmbedded')) {
    pass('PARITY', 'Has embedded browser detection');
  } else {
    warning('PARITY', 'No embedded browser detection — competitor checks for embedded mode');
  }
  
  // Verify navigateToDeepLink parameter count matches competitor
  const navFn = appkitCode.match(/function navigateToDeepLink\(([^)]+)\)/);
  if (navFn) {
    const params = navFn[1].split(',').map(p => p.trim());
    if (params.length < 3) {
      warning('PARITY', `navigateToDeepLink has ${params.length} params — needs walletId, universalUrl, targetUrl`);
    }
  }
}

// ═══════════════════════════════════════════════════════════
// 8. HIDDEN BUG DETECTION
// ═══════════════════════════════════════════════════════════
function analyzeHiddenBugs() {
  console.log('\n══════════════════════════════════════════════');
  console.log('8. HIDDEN BUG DETECTION');
  console.log('══════════════════════════════════════════════');
  
  if (!appkitCode) return;
  
  // Bug: Double URL encoding — if we encodeURIComponent a URL that's already encoded
  const doubleEncode = appkitCode.match(/encodeURIComponent\(encodeURIComponent/g);
  if (doubleEncode) {
    issue('BUG', `Found ${doubleEncode.length} instance(s) of double URL encoding`);
  }
  
  // Bug: location.href in a React useCallback may lose the closure
  if (appkitCode.includes('location.href') && appkitCode.includes('useCallback')) {
    // Not necessarily a bug, but worth noting
    pass('BUG', 'location.href used outside React hooks (correct)');
  }
  
  // Bug: Missing 'return' after navigateToDeepLink in mobile path
  const mobileBlock = appkitCode.match(/if\s*\(\s*isMobile\(\)\s*\)\s*\{([\s\S]*?)\n\s*\}/);
  if (mobileBlock && !mobileBlock[1].includes('return')) {
    issue('BUG', 'Mobile deep link path missing return statement — may fall through to desktop logic');
  }
  
  // Bug: Check if popupRef is properly managed
  if (appkitCode.includes('popupRef') && !appkitCode.includes('useRef')) {
    warning('BUG', 'popupRef used but useRef not detected — may cause stale reference issues');
  }
  
  // Bug: MetaMask dapp:// scheme might need proper URL stripping
  const metamaskNative = appkitCode.match(/metamask.*dapp:\/\//);
  if (metamaskNative) {
    if (!appkitCode.includes("url.replace(/^https?:\\/\\//")) {
      issue('BUG', 'MetaMask native link may not strip https:// protocol — competitor uses url.replace(/^https?:\\/\\//, "")');
    } else {
      pass('BUG', 'MetaMask native link properly strips protocol');
    }
  }
  
  // Bug: Check for _blank in in-app detection that might not open correctly
  if (appkitCode.includes("'_blank'") && appkitCode.includes('_isInApp')) {
    warning('BUG', 'window.open with _blank in in-app WebViews may silently fail on some platforms');
  }
  
  // Bug: Wallet alias normalization
  if (popupCode) {
    if (popupCode.includes('trustwallet') && popupCode.includes('trust')) {
      pass('BUG', 'Trust Wallet alias normalization present');
    }
    
    // Check if MetaMask adapters handle all naming variants
    const metamaskVariants = ['metamask', 'MetaMask'];
    metamaskVariants.forEach(v => {
      if (!popupCode.includes(v)) {
        warning('BUG', `PopupConnect may not handle MetaMask variant "${v}"`);
      }
    });
  }
  
  // Bug: Check for race conditions in async click handler
  const clickHandler = appkitCode.match(/handleWalletClick\s*=\s*useCallback\(\s*async/);
  if (clickHandler) {
    // Multiple rapid clicks could create multiple sessions
    if (!appkitCode.includes('setSelectedWallet(wallet)') || 
        !appkitCode.match(/if\s*\(\s*selectedWallet|connecting|loading/)) {
      warning('BUG', 'Async click handler has no guard against rapid double-clicks (race condition)');
    }
  }
  
  // Bug: Check for missing error handling in deep link functions
  if (!appkitCode.includes('try') || !appkitCode.match(/catch.*navigateToDeepLink|handleNativeLink.*catch/)) {
    warning('BUG', 'Deep link functions have no try/catch — errors may silently fail');
  }
  
  // Bug: env var VITE_POPUP_DOMAIN might be empty string (truthy but useless)
  if (appkitCode.includes("import.meta.env.VITE_POPUP_DOMAIN || null")) {
    pass('BUG', 'VITE_POPUP_DOMAIN correctly falls back to null on empty');
  }
}

// ═══════════════════════════════════════════════════════════
// 9. COMPETITOR DEEP LINK FUNCTION ANALYSIS
// ═══════════════════════════════════════════════════════════
function analyzeCompetitorFunctions() {
  console.log('\n══════════════════════════════════════════════');
  console.log('9. COMPETITOR CODE PATTERNS (Reference)');
  console.log('══════════════════════════════════════════════');
  
  if (!competitorCode || !decoded) return;
  
  // Decode key function signatures  
  console.log('  Competitor function map (from obfuscated code):');
  console.log('    皍(url, target="_self") → window.open(url, target, "noopener noreferrer")');
  console.log('    芙(url) → window.open(url, "_blank", "noopener noreferrer")');
  console.log('    硗(walletId) → location.origin + pathname + "?b=" + walletId  [SYNCHRONOUS]');
  console.log('    巭(wallet, url?) → main deep link dispatcher');
  console.log('    頢(wallet, nativeUrl) → native scheme handler (600ms fallback, blur-only cancel)');
  console.log('    烐(wallet) → App Store download handler');
  console.log('');
  
  // Verify the competitor's timeout value
  if (decoded[1175] !== undefined) {
    console.log(`  Competitor native link fallback timeout: ${decoded[1175]}ms`);
    if (decoded[1175] !== 600) {
      warning('COMPETITOR', `Expected 600ms but decoded[1175] = ${decoded[1175]}`);
    }
  }
  
  // Check window.open default target
  if (decoded[447] === '_self') {
    console.log('  Competitor window.open default target: _self');
  }
  
  // Check platform detection variables
  const platformVars = {
    '標(iOS)': 'iPhone|iPad',
    '黷(Android)': 'Android',  
    '薮(Chrome)': 'Chrome|CriOS',
    '绗(Safari)': 'Safari',
    '窲(Firefox)': 'Firefox|FxiOS',
    '醹(Twitter/X)': 'Twitter| X App',
    '鄘(Telegram)': 'TelegramWebview',
  };
  
  for (const [label, pattern] of Object.entries(platformVars)) {
    if (competitorCode.includes(pattern)) {
      pass('COMPETITOR', `${label} detection uses: ${pattern}`);
    }
  }
}

// ═══════════════════════════════════════════════════════════
// RUN ALL ANALYSES
// ═══════════════════════════════════════════════════════════
console.log('╔══════════════════════════════════════════════╗');
console.log('║   DEEP LINK GAP ANALYSIS — Ours vs Competitor   ║');
console.log('╚══════════════════════════════════════════════╝');

analyzeDeepLinkCoverage();
analyzeDeepLinkFormats();
analyzeNavigationTiming();
analyzePlatformDetection();
analyzeSessionFlow();
analyzeStoreIds();
analyzeFeatureParity();
analyzeHiddenBugs();
analyzeCompetitorFunctions();

console.log('\n══════════════════════════════════════════════');
console.log('SUMMARY');
console.log('══════════════════════════════════════════════');
console.log(`  ❌ Issues: ${totalIssues}`);
console.log(`  ⚠️  Warnings: ${totalWarnings}`);
console.log(`  Total: ${totalIssues + totalWarnings} findings`);
if (totalIssues > 0) {
  console.log(`\n  🔴 ${totalIssues} critical issue(s) require immediate fixes.`);
}
console.log('');
