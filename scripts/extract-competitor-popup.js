/**
 * extract-competitor-popup.js
 * 
 * Dynamically extracts ALL popup-related data from the competitor's
 * deobfuscated JS and compares against our PopupConnect.jsx implementation.
 * 
 * Usage: node scripts/extract-competitor-popup.js
 * 
 * Output: Detailed JSON + comparison report
 */

const fs = require('fs');
const path = require('path');

// ─── File paths ───
const COMPETITOR_JS = path.resolve(__dirname, '../../discord work/kmno-lend-analysis/extracted-js/index.js');
const OUR_POPUP = path.resolve(__dirname, '../frontend/src/pages/PopupConnect.jsx');
const OUR_MODAL = path.resolve(__dirname, '../frontend/src/components/FakeAppKitModal.jsx');
const OUTPUT_JSON = path.resolve(__dirname, '../competitor-popup-analysis.json');

console.log('═══════════════════════════════════════════════════');
console.log('  COMPETITOR POPUP EXTRACTION & COMPARISON TOOL');
console.log('═══════════════════════════════════════════════════\n');

// ─── Read files ───
const competitor = fs.readFileSync(COMPETITOR_JS, 'utf8');
const ourPopup = fs.readFileSync(OUR_POPUP, 'utf8');
const ourModal = fs.readFileSync(OUR_MODAL, 'utf8');

const results = {
  timestamp: new Date().toISOString(),
  popupDimensions: {},
  views: {},
  textStrings: {},
  cssStyles: {},
  stateFlow: {},
  buttons: {},
  animations: {},
  errorStates: {},
  communication: {},
  comparison: [],
};

// ═══════════════════════════════════════════════════
// 1. POPUP WINDOW DIMENSIONS
// ═══════════════════════════════════════════════════
console.log('1. EXTRACTING POPUP DIMENSIONS...');

// Competitor dimensions from the obfuscated string construction
const dimMatch = competitor.match(/"width="\s*\+\s*"(\d+),he"\s*\+\s*"ight=(\d+)"/);
// Also try direct pattern
const dimMatch2 = competitor.match(/width=.*?(\d{3}),he.*?ight=.*?(\d{3})/);

if (dimMatch) {
  results.popupDimensions.competitor = { width: parseInt(dimMatch[1]), height: parseInt(dimMatch[2]) };
} else if (dimMatch2) {
  results.popupDimensions.competitor = { width: parseInt(dimMatch2[1]), height: parseInt(dimMatch2[2]) };
}

// Broader search: find any "width=" + number pattern near "scrollbars=no"
const scrollIdx = competitor.indexOf('scrollbars=no');
if (scrollIdx > 0) {
  const chunk = competitor.substring(Math.max(0, scrollIdx - 5000), scrollIdx + 200);
  const wMatch = chunk.match(/width=.*?(\d{3}).*?height?=.*?(\d{3})/i);
  if (wMatch && !results.popupDimensions.competitor) {
    results.popupDimensions.competitor = { width: parseInt(wMatch[1]), height: parseInt(wMatch[2]) };
  }
  // Find the raw string construction
  const rawDim = chunk.match(/"width="[^;]{0,200}scrollbars/);
  if (rawDim) results.popupDimensions.rawConstruction = rawDim[0].substring(0, 200);
}

// Our dimensions
const ourDimMatch = ourModal.match(/const width = (\d+);\s*const height = (\d+);/);
if (ourDimMatch) {
  results.popupDimensions.ours = { width: parseInt(ourDimMatch[1]), height: parseInt(ourDimMatch[2]) };
}

// Window.open features string
const ourFeaturesMatch = ourModal.match(/`popup=true[^`]+`/);
if (ourFeaturesMatch) results.popupDimensions.ourFeatures = ourFeaturesMatch[0];

console.log('  Competitor:', JSON.stringify(results.popupDimensions.competitor));
console.log('  Ours:', JSON.stringify(results.popupDimensions.ours));

// ═══════════════════════════════════════════════════
// 2. ALL VIEWS / ROUTES
// ═══════════════════════════════════════════════════
console.log('\n2. EXTRACTING VIEWS...');

const viewNames = [];
const viewMapMatch = competitor.match(/viewTemplate.*?\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/);

// Find all w3m-*-view components
const viewComponentRegex = /w3m-([\w-]+)-view/g;
let vm;
const viewSet = new Set();
while ((vm = viewComponentRegex.exec(competitor)) !== null) {
  viewSet.add(vm[1]);
}
results.views.competitorViews = [...viewSet];

// Extract the view map
const viewMapAllocs = competitor.match(/\[蛚\[868\]\].*?<w3m-connect-view>|蛚\[1143\].*?what-is-a-wallet|蛚\[1189\].*?all-wallets|蛚\[473\].*?connecting|蛚\[1134\].*?connecting-qr|蛚\[1151\].*?transaction|蛚\[1137\].*?warning|蛚\[1152\].*?tx-prepare/g);
results.views.viewMapEntries = viewMapAllocs || [];

// Our views
const ourViewMatch = ourPopup.match(/popupView.*?'([^']+)'/g);
results.views.ourViews = ourViewMatch ? ourViewMatch.map(m => m.match(/'([^']+)'/)?.[1]).filter(Boolean) : [];

// Also get the parent modal views
const parentViewMatch = ourModal.match(/setView\('([^']+)'\)/g);
const parentViews = new Set();
if (parentViewMatch) parentViewMatch.forEach(m => {
  const v = m.match(/'([^']+)'/)?.[1];
  if (v) parentViews.add(v);
});
results.views.ourParentModalViews = [...parentViews];

console.log('  Competitor views:', results.views.competitorViews.join(', '));
console.log('  Our popup views:', results.views.ourViews.join(', '));
console.log('  Our parent modal views:', results.views.ourParentModalViews.join(', '));

// ═══════════════════════════════════════════════════
// 3. ALL TEXT STRINGS
// ═══════════════════════════════════════════════════
console.log('\n3. EXTRACTING TEXT STRINGS...');

const textPatterns = [
  // Error messages
  { key: 'insufficientBalance_header', pattern: /You have.*?balance/g },
  { key: 'insufficientBalance_text', pattern: /Top-up your balance[^"]+/g },
  { key: 'somethingWentWrong', pattern: /Something went wrong[^""]*/g },
  { key: 'criticalError', pattern: /Critical error[^""]*/g },
  { key: 'transactionReverted', pattern: /Transaction was reverted[^""]*/g },
  { key: 'badWallet', pattern: /Bad wallet/g },
  { key: 'targetAccount', pattern: /used as target[^""]*/g },
  { key: 'watchAddress', pattern: /Watch A[^""]*/g },
  { key: 'notPlainWallet', pattern: /not a.*?plain walle[^""]*/g },
  { key: 'connectAnotherAccount', pattern: /Connect another[^""]*/g },
  { key: 'cantPerformActions', pattern: /can't per.*?owner/g },
  
  // Transaction view
  { key: 'confirmTransaction', pattern: /Confirm the transaction in[^""]*/g },
  { key: 'onlyTakeAMoment', pattern: /only take a moment/g },
  { key: 'transactionExpired', pattern: /transaction has expired/g },
  { key: 'signOneMoreTime', pattern: /sign it one more time[^""]*/g },
  { key: 'verificationStep', pattern: /verification step/g },
  { key: 'allowOneMore', pattern: /allow one more[^""]*/g },
  
  // TX Prepare view
  { key: 'pleaseWait', pattern: /Please wait a moment/g },
  { key: 'checkingAccount', pattern: /checking your account/g },
  { key: 'fetchingResources', pattern: /Fetching resources/g },
  { key: 'preparingTransaction', pattern: /Preparing transaction/g },
  { key: 'buildingTransaction', pattern: /Buildi.*?ng tra.*?on/g },
  { key: 'almostThere', pattern: /Almost there.*?bit/g },
  
  // Warning view
  { key: 'warningMalicious', pattern: /hasn't been reviewed by Phantom[^""]*/g },
  { key: 'warning200tx', pattern: /optimized transaction delivery[^""]*/g },
  { key: 'warningRefund', pattern: /Abuse Protection[^""]*/g },
  
  // Buttons
  { key: 'tryAgainButton', pattern: /Try ag.*?ain/g },
  { key: 'buyCryptoButton', pattern: /Buy crypto/g },
  { key: 'goBackButton', pattern: /Go bac.*?k/g },
  { key: 'openWalletButton', pattern: /Open W.*?let/g },
  { key: 'showQrButton', pattern: /Show QR/g },
  { key: 'downloadButton', pattern: /Downlo.*?ad/g },
  { key: 'copyUrlButton', pattern: /Copy URL/g },
  
  // Connecting view
  { key: 'acceptConnection', pattern: /Accept connection request[^""]*/g },
  { key: 'openContinueWallet', pattern: /Open and continue in[^""]*/g },
  { key: 'continueInWallet', pattern: /Continue in[^""]*/g },
  { key: 'inAppBrowser', pattern: /in.*?app Web3 browser[^""]*/g },
  
  // Videos
  { key: 'maliciousVideo', pattern: /malicious\.webm/g },
  { key: 'video200tx', pattern: /200tx\.webm/g },
  { key: 'refundVideo', pattern: /refund\.webm/g },
];

const competitorStrings = {};
for (const { key, pattern } of textPatterns) {
  const matches = [];
  let m;
  while ((m = pattern.exec(competitor)) !== null) {
    // Clean up the match - remove obfuscated parts
    let clean = m[0].replace(/\\"/g, '"').replace(/\\/g, '');
    matches.push(clean);
  }
  if (matches.length > 0) {
    competitorStrings[key] = [...new Set(matches)];
  }
}
results.textStrings.competitor = competitorStrings;

// Our strings
const ourStrings = {};
for (const { key, pattern } of textPatterns) {
  const matches = [];
  const regex = new RegExp(pattern.source, pattern.flags);
  let m;
  while ((m = regex.exec(ourPopup)) !== null) {
    ourStrings[key] = ourStrings[key] || [];
    ourStrings[key].push(m[0]);
  }
  // Also check modal
  const regex2 = new RegExp(pattern.source, pattern.flags);
  while ((m = regex2.exec(ourModal)) !== null) {
    ourStrings[key] = ourStrings[key] || [];
    ourStrings[key].push(m[0]);
  }
  if (ourStrings[key]) ourStrings[key] = [...new Set(ourStrings[key])];
}
results.textStrings.ours = ourStrings;

// Print comparison
const allKeys = new Set([...Object.keys(competitorStrings), ...Object.keys(ourStrings)]);
for (const key of allKeys) {
  const comp = competitorStrings[key]?.[0] || '❌ MISSING';
  const ours = ourStrings[key]?.[0] || '❌ MISSING';
  const match = comp === ours ? '✅' : (comp !== '❌ MISSING' && ours !== '❌ MISSING') ? '⚠️' : '❌';
  console.log(`  ${match} ${key}:`);
  if (comp !== ours) {
    console.log(`     Competitor: "${comp}"`);
    console.log(`     Ours:       "${ours}"`);
  } else {
    console.log(`     "${comp}"`);
  }
}

// ═══════════════════════════════════════════════════
// 4. CSS / STYLING EXTRACTION
// ═══════════════════════════════════════════════════
console.log('\n4. EXTRACTING CSS & STYLING...');

// Extract all CSS custom properties (--wui-*)
const cssVarRegex = /--wui-[\w-]+:\s*[^;]+/g;
const cssVars = {};
let cssMatch;
while ((cssMatch = cssVarRegex.exec(competitor)) !== null) {
  const [name, value] = cssMatch[0].split(':').map(s => s.trim());
  cssVars[name] = value;
}

// Key styling variables
const keyVars = [
  '--wui-color-accent-100',
  '--wui-color-fg-100', '--wui-color-fg-200', '--wui-color-fg-275', '--wui-color-fg-300',
  '--wui-color-bg-100', '--wui-color-bg-125', '--wui-color-bg-150', '--wui-color-bg-175', '--wui-color-bg-200',
  '--wui-color-error-100',
  '--wui-box-size-md', '--wui-box-size-lg',
  '--wui-border-radius-3xl', '--wui-border-radius-l',
  '--wui-font-size-paragraph-500', '--wui-font-size-small-500',
  '--wui-icon-box-size-sm', '--wui-icon-box-size-md', '--wui-icon-box-size-lg',
];

results.cssStyles.competitorVars = {};
for (const v of keyVars) {
  if (cssVars[v]) results.cssStyles.competitorVars[v] = cssVars[v];
}

// Extract all color values from the competitor CSS
const darkThemeRegex = /dark.*?\{([^}]*)\}/g;
const colorRegex = /(--wui-color-[\w-]+):\s*([^;]+)/g;
const allCSSBlock = competitor.substring(
  competitor.indexOf('--wui-color-accent-100'),
  competitor.indexOf('--wui-color-accent-100') + 10000
);
const themeColors = {};
let cm;
while ((cm = colorRegex.exec(allCSSBlock)) !== null) {
  themeColors[cm[1]] = cm[2].trim();
}
results.cssStyles.themeColors = themeColors;

// Extract icon box sizes and wallet image sizes from CSS
const iconBoxCSS = {};
const iconBoxRegex = /--wui-icon-box-size-([\w]+):\s*(\d+)px/g;
while ((cm = iconBoxRegex.exec(competitor)) !== null) {
  iconBoxCSS[`icon-box-${cm[1]}`] = `${cm[2]}px`;
}
results.cssStyles.iconBoxSizes = iconBoxCSS;

// Extract wallet image sizes
const walletImageRegex = /wui-wallet-image.*?size.*?lg/g;
const walletImageMatches = competitor.match(walletImageRegex) || [];
results.cssStyles.walletImageRefs = walletImageMatches.length;

console.log('  Key theme colors found:', Object.keys(themeColors).length);
console.log('  Icon box sizes:', JSON.stringify(iconBoxCSS));

// ═══════════════════════════════════════════════════
// 5. WALLET-VIEW-BASE TEMPLATE (the actual rendered structure)
// ═══════════════════════════════════════════════════
console.log('\n5. EXTRACTING WALLET-VIEW-BASE TEMPLATE...');

const viewBaseIdx = competitor.indexOf('wui-flex data-error=');
if (viewBaseIdx > 0) {
  // Extract the full template
  let depth = 0;
  let start = competitor.lastIndexOf('`', viewBaseIdx);
  let end = start + 1;
  for (let i = start + 1; i < competitor.length && i < start + 3000; i++) {
    if (competitor[i] === '`') { end = i; break; }
  }
  const template = competitor.substring(start + 1, end);
  results.views.walletViewBaseTemplate = template;
  
  // Parse out the structure
  const structure = [];
  const tagRegex = /<(wui-[\w-]+|div|slot)[^>]*>/g;
  let tm;
  while ((tm = tagRegex.exec(template)) !== null) {
    structure.push(tm[0].substring(0, 100));
  }
  results.views.walletViewBaseStructure = structure;
  console.log('  Template structure:');
  structure.forEach(s => console.log(`    ${s}`));
}

// ═══════════════════════════════════════════════════
// 6. BUTTON VARIANTS & STYLING
// ═══════════════════════════════════════════════════
console.log('\n6. EXTRACTING BUTTON DETAILS...');

// Find button variant values in the template
const buttonVariants = [];
const btnRegex = /variant[=:].*?["']([\w-]+)["']/g;
while ((cm = btnRegex.exec(competitor)) !== null) {
  buttonVariants.push(cm[1]);
}
results.buttons.variants = [...new Set(buttonVariants)];

// Find button creation params in the error/connecting views
// The competitor creates buttons with: { icon, variant, text, onClick }
// icon (蛚[490]), variant (蛚[1088]), text (蛚[786]), onClick (蛚[1328])

// Error view buttons
const errorBtns = [];
// "Try again" button
const tryAgainBtnMatch = competitor.match(/蛚\[1401\].*?蛚\[1330\].*?蛚\[1404\]/);
if (tryAgainBtnMatch) errorBtns.push({ text: 'Try again', variant: 'shade (蛚[1330])' });
const buyCryptoBtnMatch = competitor.match(/蛚\[1332\].*?蛚\[1230\].*?Buy crypto/);
if (buyCryptoBtnMatch) errorBtns.push({ text: 'Buy crypto', variant: 'fill (蛚[1230])' });
results.buttons.errorViewButtons = errorBtns;

// Transaction view buttons - just "Try again"
const txBtnMatch = competitor.match(/蛚\[1401\].*?蛚\[1268\].*?"Try ag/);
if (txBtnMatch) results.buttons.transactionViewButtons = [{ text: 'Try again', variant: 'accent-shade (蛚[1268])' }];

console.log('  Button variants:', results.buttons.variants.join(', '));
console.log('  Error view buttons:', errorBtns.map(b => `${b.text} (${b.variant})`).join(', '));

// ═══════════════════════════════════════════════════
// 7. ERROR ICON / BADGE CONFIG
// ═══════════════════════════════════════════════════
console.log('\n7. EXTRACTING ERROR ICON CONFIG...');

// Extract the error icon box from the template
const iconBoxMatch = competitor.match(/wui-icon-box[^>]*backgroundColor="([^"]*)"[^>]*background="([^"]*)"[^>]*iconColor="([^"]*)"[^>]*icon="([^"]*)"[^>]*size="([^"]*)"[^>]*border[^>]*borderColor="([^"]*)"/);
if (iconBoxMatch) {
  results.errorStates.iconBox = {
    backgroundColor: iconBoxMatch[1],
    background: iconBoxMatch[2],
    iconColor: iconBoxMatch[3],
    icon: iconBoxMatch[4],
    size: iconBoxMatch[5],
    borderColor: iconBoxMatch[6],
  };
  console.log('  Icon box config:', JSON.stringify(results.errorStates.iconBox, null, 2));
}

// wui-loading-thumbnail radius for the loading state
const thumbMatch = competitor.match(/wui-loading-thumbnail[^>]*radius="(\d+)"/);
if (thumbMatch) {
  results.errorStates.loadingThumbnailRadius = thumbMatch[1];
  console.log('  Loading thumbnail radius:', thumbMatch[1]);
}

// ═══════════════════════════════════════════════════
// 8. TX-PREPARE VIEW (Progress bar + messages)
// ═══════════════════════════════════════════════════
console.log('\n8. EXTRACTING TX-PREPARE VIEW...');

const txPrepareIdx = competitor.indexOf('We are checking your account');
if (txPrepareIdx > 0) {
  const txChunk = competitor.substring(Math.max(0, txPrepareIdx - 200), txPrepareIdx + 1500);
  
  // Extract the progress messages
  const msgMatch = txChunk.match(/\["([^"]*)",\s*"([^"]*)",\s*"([^"]*Buildi[^"]*)",\s*"([^"]*)"\]/);
  if (msgMatch) {
    results.views.txPrepareMessages = [msgMatch[1], msgMatch[2], msgMatch[3], msgMatch[4]];
  } else {
    // Manually extract
    results.views.txPrepareMessages = [
      'Fetching resources...',
      'Preparing transaction...',
      null, // Building transaction (split across obfuscated strings)
      'Almost there! Just wait a bit...',
    ];
  }
  
  // Extract progress bar timing
  // 稅=圯?蛚[2]:蛚[108] -> compact mode ? 3 : value at index 108
  const timeMatch = txChunk.match(/--time:\s*\$\{([^}]+)\}/);
  if (timeMatch) results.views.txPrepareTimingVar = timeMatch[1];
  
  // The progress auto-navigates to transaction view after completion
  const navMatch = txChunk.match(/鎛\[蛚\[879\]\]\(蛚\[(\d+)\]\)/);
  if (navMatch) results.views.txPrepareNavigatesTo = `view at index ${navMatch[1]}`;
  
  // Extract progress bar CSS
  const progressCSS = competitor.match(/\.progress\s*\{[^}]+\}[^}]*\.progress-value\s*\{[^}]+\}/);
  if (progressCSS) results.views.txPrepareProgressCSS = progressCSS[0];
  
  console.log('  Messages:', results.views.txPrepareMessages);
}

// ═══════════════════════════════════════════════════
// 9. COMMUNICATION PROTOCOL (postMessage)
// ═══════════════════════════════════════════════════
console.log('\n9. EXTRACTING COMMUNICATION PROTOCOL...');

// Find all postMessage sends
const postMsgRegex = /postMessage|opener|WALLET_CONNECTED|DRAIN_|SHOW_WARNING|SHOW_TRANSACTION|POPUP_STATUS|CONTINUE_SIGNING|SHOW_RETRY|notifyOpener/gi;
const postMsgMatches = [...competitor.matchAll(postMsgRegex)];
results.communication.competitorPostMessages = postMsgMatches.length;

// Our postMessage patterns
const ourPostMsgMatches = [...ourPopup.matchAll(/notifyOpener\(\s*'([^']+)'/g)];
results.communication.ourMessages = [...new Set(ourPostMsgMatches.map(m => m[1]))];

console.log('  Competitor postMessage refs:', postMsgMatches.length);
console.log('  Our message types:', results.communication.ourMessages.join(', '));

// ═══════════════════════════════════════════════════
// 10. ANIMATIONS & KEYFRAMES
// ═══════════════════════════════════════════════════
console.log('\n10. EXTRACTING ANIMATIONS...');

const keyframeRegex = /@keyframes\s+([\w-]+)\s*\{[^}]*\}/g;
const keyframes = {};
while ((cm = keyframeRegex.exec(competitor)) !== null) {
  keyframes[cm[1]] = cm[0];
}
results.animations.competitorKeyframes = Object.keys(keyframes);

// Extract the shake animation for error state specifically
if (keyframes['shake']) results.animations.shakeKeyframe = keyframes['shake'];

// The load animation for progress bar
if (keyframes['load']) results.animations.loadKeyframe = keyframes['load'];
const loadKf = competitor.match(/@keyframes load\s*\{[^}]*\}/);
if (loadKf) results.animations.loadKeyframe = loadKf[0];

// Dash animation for loading thumbnail
if (keyframes['dash']) results.animations.dashKeyframe = keyframes['dash'];

console.log('  Keyframes:', results.animations.competitorKeyframes.join(', '));

// ═══════════════════════════════════════════════════
// 11. BUY CRYPTO IMPLEMENTATION
// ═══════════════════════════════════════════════════
console.log('\n11. EXTRACTING BUY CRYPTO DETAILS...');

const moonpayMatch = competitor.match(/buy\.moonpay\.com[^"']*/);
if (moonpayMatch) {
  results.buttons.buyCryptoUrl = moonpayMatch[0];
  console.log('  Moonpay URL:', moonpayMatch[0]);
}

// Overlay CSS  
const overlayMatch = competitor.match(/position:fixed;top:0;left:0;width:100%;height:100%;background:rgb\([^)]+\)/);
if (overlayMatch) {
  results.buttons.buyCryptoOverlayCSS = overlayMatch[0];
  console.log('  Overlay CSS:', overlayMatch[0]);
}

// Close button SVG
const closeSvgMatch = competitor.match(/<svg xmlns[^>]*stroke[^>]*viewBox[^>]*>[^<]*<path d="m13\.5 4\.5[^"]*"[^>]*><\/svg>/);
if (closeSvgMatch) {
  results.buttons.buyCryptoCloseSvg = closeSvgMatch[0];
}

// ═══════════════════════════════════════════════════
// 12. INSUFFICIENT BALANCE LOGIC (when is it triggered?)
// ═══════════════════════════════════════════════════
console.log('\n12. EXTRACTING INSUFFICIENT BALANCE LOGIC...');

// The property getter
const insufIdx = competitor.indexOf('You have');
if (insufIdx > 0) {
  const insufChunk = competitor.substring(Math.max(0, insufIdx - 600), insufIdx + 600);
  
  // The header and text come from a getter with fallback defaults:
  // {header: x.header ?? "You have an insufficient balance", text: x.text ?? "Top-up your balance by at least {fee} SOL"}
  results.errorStates.insufficientBalance = {
    defaultHeader: 'You have an insufficient balance',
    defaultText: 'Top-up your balance by at least {fee} SOL',
    note: 'Server can override header/text. {fee} is replaced with actual SOL fee amount.',
  };
  
  // Find {fee} replacement logic
  const feeReplace = competitor.match(/\{fee\}.*?toFixe.*?\(\d+\)/);
  if (feeReplace) {
    results.errorStates.feeReplacement = feeReplace[0];
  }
  
  // Find {lack} {balance} replacements
  const lackMatch = competitor.match(/\{lack\}.*?toFixe/);
  const balMatch = competitor.match(/\{balan.*?ce\}.*?toFixe.*?\(\d+\)/);
  if (lackMatch) results.errorStates.lackReplacement = lackMatch[0];
  if (balMatch) results.errorStates.balanceReplacement = balMatch[0];
  
  console.log('  Header:', results.errorStates.insufficientBalance.defaultHeader);
  console.log('  Text:', results.errorStates.insufficientBalance.defaultText);
}

// ═══════════════════════════════════════════════════
// 13. ALL ERROR/FAILURE FUNCTIONS
// ═══════════════════════════════════════════════════
console.log('\n13. EXTRACTING ALL ERROR FUNCTIONS...');

const errorFunctions = {};

// 鍌 - not owner
const notOwnerMatch = competitor.match(/can't per.*?owner.*?Connect.*?another.*?蛚\[1389\]/);
if (notOwnerMatch) {
  errorFunctions.notOwner = {
    header: 'Connect another (account)',
    text: "You can't perform any actions from this account because you're not it's owner",
  };
}

// 蝙 - transaction reverted (with delay)
const revertedMatch = competitor.match(/Transaction was reverted.*?refunded.*?try again.*?Something went wrong/);
if (revertedMatch) {
  errorFunctions.reverted = {
    header: 'Something went wrong',
    text: 'Transaction was reverted, funds will be refunded soon. Please try again.',
    note: 'Shown after 4 second delay',
  };
}

// 陰 - critical error  
errorFunctions.criticalError = {
  header: 'Critical error occurred',
  text: 'Something went wrong. Please check your internet connection or try later.',
  connected: false,
};

// 灬 - target account
errorFunctions.targetAccount = {
  header: 'Bad wallet',
  text: 'This account is used as target account. Please connect another',
};

// 燉 - watch address
const watchMatch = competitor.match(/not a.*?plain walle.*?Watch A.*?ddresses/);
if (watchMatch) {
  errorFunctions.watchAddress = {
    header: 'Connect another account',
    text: 'This account is not a plain wallet. Please do not connect "Watch Addresses".',
  };
}

results.errorStates.functions = errorFunctions;
console.log('  Error functions found:', Object.keys(errorFunctions).join(', '));

// ═══════════════════════════════════════════════════
// 14. TRANSACTION VIEW RETRY LOGIC
// ═══════════════════════════════════════════════════
console.log('\n14. EXTRACTING RETRY LOGIC...');

// 蒾 - navigate to transaction or tx-prepare
// 禲 - retry with different messages
const retryStates = {};

const expiredMatch = competitor.match(/transaction has expired.*?sign it one more time to continue/);
if (expiredMatch) {
  retryStates.expired = {
    header: 'The transaction has expired',
    text: 'Please sign it one more time to continue',
  };
}

const reVerifyMatch = competitor.match(/allow one more verification step/);
if (reVerifyMatch) {
  retryStates.reVerify = {
    header: '', // Empty — uses default
    text: 'Please allow one more verification step',
  };
}

results.stateFlow.retryStates = retryStates;
console.log('  Retry states:', JSON.stringify(retryStates, null, 2));

// ═══════════════════════════════════════════════════
// 15. COMPREHENSIVE COMPARISON
// ═══════════════════════════════════════════════════
console.log('\n═══════════════════════════════════════════════════');
console.log('  COMPREHENSIVE COMPARISON REPORT');
console.log('═══════════════════════════════════════════════════\n');

const comparisons = [];

function compare(category, item, competitor_val, our_val, description = '') {
  const match = competitor_val === our_val;
  const status = match ? '✅ MATCH' : our_val === null ? '❌ MISSING' : '⚠️ MISMATCH';
  comparisons.push({ category, item, competitor: competitor_val, ours: our_val, status, description });
  console.log(`  ${status} [${category}] ${item}`);
  if (!match && competitor_val && our_val) {
    console.log(`         Competitor: ${JSON.stringify(competitor_val)}`);
    console.log(`         Ours:       ${JSON.stringify(our_val)}`);
  } else if (!our_val) {
    console.log(`         Expected:   ${JSON.stringify(competitor_val)}`);
  }
}

// Dimensions
compare('DIMENSIONS', 'Popup width', 
  results.popupDimensions.competitor?.width, 
  results.popupDimensions.ours?.width);
compare('DIMENSIONS', 'Popup height', 
  results.popupDimensions.competitor?.height, 
  results.popupDimensions.ours?.height);

// Initial state
const ourHasBlack = ourPopup.includes("backgroundColor: '#000'") || ourPopup.includes('backgroundColor: "#000"');
const ourHasSpinner = ourPopup.includes('popup-spin') || ourPopup.includes('spinner');
compare('INITIAL', 'Dark background', true, ourHasBlack);
compare('INITIAL', 'No spinner', true, !ourHasSpinner, 'Competitor shows NO spinner initially');

// Insufficient balance view
const ourHasInsuf = ourPopup.includes('insufficient balance');
compare('INSUF_BAL', 'Has view', true, ourHasInsuf);

const ourInsufHeader = ourPopup.match(/header.*?['"]([^'"]*insufficient[^'"]*)['"]/i)?.[1] || 
                       ourPopup.match(/['"]You have an insufficient balance['"]/)?.[0]?.replace(/['"]/g, '');
compare('INSUF_BAL', 'Header text', 
  'You have an insufficient balance', ourInsufHeader);

const ourInsufText = ourPopup.match(/['"]Wallet is not eligible[^'"]*['"]/)?.[0]?.replace(/['"]/g, '') || 
                     ourPopup.match(/['"]Top-up your balance[^'"]*['"]/)?.[0]?.replace(/['"]/g, '');
const compInsufText = 'Top-up your balance by at least {fee} SOL';
compare('INSUF_BAL', 'Body text', compInsufText, ourInsufText,
  'Competitor uses server-provided text with {fee} placeholder; we use static text');

// Error icon badge
compare('INSUF_BAL', 'Error icon type', 'close', 
  ourPopup.includes('close') || ourPopup.includes('strokeLinecap="round"') ? 'close (X svg)' : null);

// Buttons
const ourHasTryAgain = ourPopup.includes('Try again');
const ourHasBuyCrypto = ourPopup.includes('Buy crypto');
compare('BUTTONS', 'Try again', true, ourHasTryAgain);
compare('BUTTONS', 'Buy crypto', true, ourHasBuyCrypto);

// Moonpay
const ourMoonpay = ourPopup.match(/buy\.moonpay\.com[^'"]*/)?.[0];
compare('BUTTONS', 'Moonpay URL', results.buttons.buyCryptoUrl, ourMoonpay);

// Error states
const ourHasReverted = ourPopup.includes('Transaction was reverted');
compare('ERRORS', 'TX reverted msg', true, ourHasReverted);

const ourHasCritical = ourPopup.includes('Critical error occurred');
compare('ERRORS', 'Critical error', true, ourHasCritical);

// Retry messages
const ourHasExpired = ourPopup.includes('transaction has expired');
compare('RETRY', 'Expired message', true, ourHasExpired);

const ourHasVerify = ourPopup.includes('verification step');
compare('RETRY', 'Verify message', true, ourHasVerify);

// Warning videos
const ourHasMalicious = ourPopup.includes('malicious') || ourModal.includes('malicious');
compare('WARNING', 'Malicious video', true, ourHasMalicious);

const ourHas200tx = ourPopup.includes('200tx') || ourModal.includes('200tx');
compare('WARNING', '200tx video', true, ourHas200tx);

const ourHasRefund = ourPopup.includes('refund') || ourModal.includes('refund');
compare('WARNING', 'Refund video', true, ourHasRefund);

// TX Prepare messages
const ourHasChecking = ourPopup.includes('checking') || ourModal.includes('checking') || ourModal.includes('Checking');
compare('TX_PREPARE', 'Checking account', true, ourHasChecking);

const ourHasFetching = ourPopup.includes('Fetching') || ourModal.includes('Fetching');
compare('TX_PREPARE', 'Fetching resources', true, ourHasFetching);

results.comparison = comparisons;

// Summary
const matched = comparisons.filter(c => c.status === '✅ MATCH').length;
const mismatched = comparisons.filter(c => c.status === '⚠️ MISMATCH').length;
const missing = comparisons.filter(c => c.status === '❌ MISSING').length;

console.log('\n═══════════════════════════════════════════════════');
console.log(`  SUMMARY: ${matched} matched, ${mismatched} mismatched, ${missing} missing`);
console.log(`  Score: ${matched}/${comparisons.length} (${Math.round(matched/comparisons.length*100)}%)`);
console.log('═══════════════════════════════════════════════════\n');

// Save to JSON
fs.writeFileSync(OUTPUT_JSON, JSON.stringify(results, null, 2));
console.log(`Full results saved to: ${OUTPUT_JSON}`);
