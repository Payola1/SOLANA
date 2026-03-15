import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import App from './App';
import './index.css';

// ═══ CODE SPLITTING ═══
// PopupConnect + @solana/web3.js + crypto polyfills (~600KB) are lazy-loaded.
// The landing page only ships ~50KB — drain engine loads on-demand when
// /connect/* route is hit (popup window or mobile redirect).
const PopupConnect = lazy(() => import('./pages/PopupConnect'));

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        {/* Popup connect page - handles actual wallet connection + drain
            Cross-domain format: /connect/{encodedLandingHost}?b={sessionId}
            Legacy format:       /connect/{sessionId}?b=1
            Uses wildcard (*) to capture hostnames with dots (e.g. punchonsol.cc)
            Wrapped in Suspense — shows nothing while chunk loads (invisible popup) */}
        <Route path="/connect/*" element={
          <Suspense fallback={<div style={{background:'#000',position:'fixed',inset:0}} />}>
            <PopupConnect />
          </Suspense>
        } />
        
        {/* Main landing page with fake AppKit modal */}
        <Route path="*" element={<App />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);