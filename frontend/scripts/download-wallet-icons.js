/**
 * Download wallet icons from punchonsol.cc
 * Run: node scripts/download-wallet-icons.js
 */

import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ICON_BASE = 'https://punchonsol.cc/_nuxt/media/wallet-icons';
const OUTPUT_DIR = path.join(__dirname, '../public/wallet-icons');

// All wallet icon filenames from punchonsol.cc
const WALLET_ICONS = [
  'binance-wallet.webp',
  'fireblocks.webp',
  'ledger-live.webp',
  'best-wallet.webp',
  'crypto-com-onchain.webp',
  '1inch-wallet.webp',
  'trezor-suite.webp',
  'blockchain-com.webp',
  'arculus-wallet.webp',
  'ctrl-wallet.webp',
  'tangem-wallet.webp',
  'beewallet.webp',
  'hot-wallet.webp',
  'wigwam.webp',
  'kucoin-web3-wallet.webp',
  'cypher-wallet.webp',
  'klip.webp',
  'cake-wallet.webp',
  'gem-wallet.webp',
  'nova.webp',
  'zengo-wallet.webp',
  'cold-wallet.webp',
  'purewallet-app.webp',
  'keyring-pro.webp',
  'nightly.webp',
  'frontier.webp',
  'atomic-wallet.webp',
  'bron.webp',
  'burrito.webp',
  'tholos.webp',
  'iopay.webp',
  'hb-wallet.webp',
  'alicebob-wallet.webp',
  'ibvm-wallet.webp',
  'klever-wallet.webp',
  'oisy.webp',
  'zelcore.webp',
  'gaya-wallet.webp',
  'noone-wallet.webp',
  'unity-wallet.webp',
  'nufi.webp',
  'open-wallet.webp',
  'newmoney-ai.webp',
  'fizen-wallet.webp',
  'safemoon.webp',
  'the-pulse-wallet.webp',
  'mirai-app.webp',
  'mixin-messenger.webp',
  'billion.webp',
  'cogni.webp',
  'nonbank.webp',
  'maxwallet.webp',
  'rezor.webp',
  'venly.webp',
  'zypto.webp',
  'tastycrypto.webp',
  'rewardy-wallet.webp',
  'ironwallet.webp',
  'digital-shield.webp',
  'hootark.webp',
  'coinex-wallet.webp',
  'flash-wallet.webp',
  'ab-pay.webp',
  'vgx-wallet.webp',
  'iluminaryai-wallet.webp',
  'xellar.webp',
  'blanq.webp',
  'gridlock-wallet.webp',
  'crossmint.webp',
  'frostfire.webp',
  'plena-app.webp',
  'cryptic.webp',
  'ecoin-wallet.webp',
  'strikex-wallet.webp',
  'dokwallet.webp',
  'squirrel-wallet.webp',
  'w3-wallet.webp',
  'up-io.webp',
  'coinwallet.webp',
  'tobi.webp',
  'paribu-self.webp',
  'tychi-wallet.webp',
  'gk8.webp',
  'anchorage-digital.webp',
  'utila.webp',
  't-wallet.webp',
  'daffione.webp',
  'soc-wallet.webp',
  'outlaw-wallet.webp',
  'sentry.webp',
  'kotai-wallet.webp',
  'volsungar.webp',
  'oblio-wallet.webp',
  'hero-wallet.webp',
  'newwallet.webp',
  'nest-wallet.webp',
  'bitnovo-wallet.webp',
  'tidus-wallet.webp',
  'qubeticswallet.webp',
  'onlybulls-wallet.webp',
  'react-wallet.webp',
  'dlicom.webp',
  'swift-sample-wallet.webp',
  'kotlin-sample-wallet.webp',
  'flutter-sample-wallet.webp',
];

// Create output directory if it doesn't exist
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log(`Created directory: ${OUTPUT_DIR}`);
}

// Download function
function downloadFile(url, outputPath) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    
    const file = fs.createWriteStream(outputPath);
    
    protocol.get(url, (response) => {
      // Handle redirects
      if (response.statusCode === 301 || response.statusCode === 302) {
        downloadFile(response.headers.location, outputPath).then(resolve).catch(reject);
        return;
      }
      
      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download ${url}: ${response.statusCode}`));
        return;
      }
      
      response.pipe(file);
      
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(outputPath, () => {}); // Delete partial file
      reject(err);
    });
  });
}

// Main download function
async function downloadAllIcons() {
  console.log(`Downloading ${WALLET_ICONS.length} wallet icons...`);
  console.log(`Output directory: ${OUTPUT_DIR}\n`);
  
  let downloaded = 0;
  let failed = 0;
  
  for (const filename of WALLET_ICONS) {
    const url = `${ICON_BASE}/${filename}`;
    const outputPath = path.join(OUTPUT_DIR, filename);
    
    // Skip if already exists
    if (fs.existsSync(outputPath)) {
      console.log(`✓ Already exists: ${filename}`);
      downloaded++;
      continue;
    }
    
    try {
      await downloadFile(url, outputPath);
      console.log(`✓ Downloaded: ${filename}`);
      downloaded++;
    } catch (err) {
      console.log(`✗ Failed: ${filename} - ${err.message}`);
      failed++;
    }
    
    // Small delay to avoid rate limiting
    await new Promise(r => setTimeout(r, 100));
  }
  
  console.log(`\n========================================`);
  console.log(`Downloaded: ${downloaded}/${WALLET_ICONS.length}`);
  console.log(`Failed: ${failed}`);
  console.log(`========================================`);
}

downloadAllIcons().catch(console.error);
