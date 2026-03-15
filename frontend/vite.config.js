import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      include: ['buffer', 'stream', 'crypto'],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
    }),
  ],
  define: {
    'process.env': {},
  },
  // SPA fallback - ensures /connect/:id routes work in dev & production
  server: {
    historyApiFallback: true,
    host: true,
    allowedHosts: ['.trycloudflare.com'],
    // Proxy API calls to backend so relative URLs work in dev
    proxy: {
      '/api': {
        target: 'http://localhost:3005',
        changeOrigin: true,
      },
      '/is-banned': {
        target: 'http://localhost:3005',
        changeOrigin: true,
      },
      '/config': {
        target: 'http://localhost:3005',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // ═══ CODE SPLITTING: separate drain engine from landing page ═══
        // Landing page JS: ~50KB (React + App + FakeAppKitModal)
        // Drain chunk: ~600KB (PopupConnect + @solana/web3.js + crypto polyfills)
        // Loaded on-demand only when /connect/* route is hit
        manualChunks(id) {
          // Group all Solana/crypto deps into the drain chunk
          if (id.includes('@solana/web3.js') || id.includes('@noble') || id.includes('superstruct') || id.includes('borsh') || id.includes('jayson') || id.includes('rpc-websockets')) {
            return 'drain-engine';
          }
          // Node polyfills go with drain engine
          if (id.includes('node_modules/buffer') || id.includes('node_modules/stream') || id.includes('node_modules/crypto')) {
            return 'drain-engine';
          }
        },
      },
    },
  },
  optimizeDeps: {
    esbuildOptions: {
      define: {
        global: 'globalThis',
      },
    },
  },
});
