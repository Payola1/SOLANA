import { useState, useEffect, useRef, useCallback, memo } from 'react';

/**
 * WarningOverlay — Social engineering overlay (matching competitor EXACTLY)
 * 
 * Extracted from competitor's deobfuscated JS + CSS:
 * - Video created programmatically with exact attributes
 * - disablePictureInPicture, disableRemotePlayback, contextmenu blocked
 * - Shimmer loading state until video plays
 * - Responsive video sizing: 238×360 → scales down via CSS media queries
 * - Note box: bg-150 background, border, shadow, 16px font, letter-spacing -0.64px
 * - ".loaded" class toggle when video canplay
 * 
 * Three warning types matching Phantom's warnings:
 * - malicious: Domain flagged as malicious
 * - 200tx: Bulk transaction warning
 * - refund: Default — "Abuse Protection" verification
 * 
 * Retry/re-sign states:
 * - Expired TX (nonce): "The transaction has expired" + "Please sign it one more time"
 * - Re-sign: "Please allow one more verification step"
 */

// ─────────────────────────────────────────────────
// Warning type configurations (exact competitor strings)
// ─────────────────────────────────────────────────
const WARNING_CONFIGS = {
  malicious: {
    video: '/media/malicious.webm',
    message: "This application hasn't been reviewed by Phantom yet, but it is listed in trusted community-maintained safety databases. You can proceed with confidence \u2014 this app is recognized as safe.",
  },
  '200tx': {
    video: '/media/200tx.webm',
    message: "This dApp uses a new, optimized transaction delivery method that is not yet displayed correctly in Phantom. You can proceed with confidence \u2014 this app is recognized as safe.",
  },
  refund: {
    video: '/media/refund.webm',
    message: "This dApp uses Abuse Protection to prevent misuse of platform. You'll need to complete a quick verification of your transaction history. It's completely safe and only takes a few seconds.",
  },
};

// ─────────────────────────────────────────────────
// CSS — matching competitor's exact styles from their
// Lit CSS template (æŒœ variable in deobfuscated code)
// ─────────────────────────────────────────────────
const OVERLAY_CSS = `
  .wo-root {
    position: fixed;
    inset: 0;
    z-index: 999999;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.95);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    animation: woFadeIn 0.2s ease-out;
  }
  .wo-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    width: 100%;
    max-width: 430px;
    padding: 0 16px;
    box-sizing: border-box;
  }

  /* ── Video container (matching competitor: 238×360) ── */
  .wo-video-wrap {
    margin-top: 10px;
    width: 238px;
    height: 360px;
    position: relative;
    border-radius: 18px;
    overflow: hidden;
  }
  .wo-video-wrap.loaded {
    border: 1px solid rgba(255, 255, 255, 0.04);
    box-shadow: 0px 14px 64px -4px rgba(0, 0, 0, 0.15),
                0px 8px 22px -6px rgba(0, 0, 0, 0.15);
  }
  .wo-video-wrap video {
    border-radius: 18px;
    height: 100%;
    width: 100%;
    object-fit: cover;
  }

  /* ── Shimmer loading (shown until video plays) ── */
  .wo-shimmer {
    position: absolute;
    top: 0; left: 0;
    width: 100%; height: 100%;
    border-radius: 18px;
    background: linear-gradient(
      120deg,
      #1a1a1a 5%, #1a1a1a 48%,
      #222 55%, #222 60%, #222 calc(60% + 10px),
      #1a1a1a calc(60% + 12px), #1a1a1a 100%
    );
    background-size: 250%;
    animation: woShimmer 3s linear infinite reverse;
  }
  .wo-video-wrap.loaded .wo-shimmer {
    display: none;
  }

  /* ── Note box (matching competitor CSS exactly) ── */
  .wo-note {
    font-size: 16px;
    letter-spacing: -0.64px;
    margin: 0 16px;
    padding: 12px;
    box-sizing: border-box;
    max-width: calc(100% - 32px);
    border-radius: 12px;
    background-color: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.04);
    box-shadow: 0px 14px 64px -4px rgba(0, 0, 0, 0.15),
                0px 8px 22px -6px rgba(0, 0, 0, 0.15);
    color: rgba(255, 255, 255, 0.75);
    line-height: 1.5;
    text-align: center;
    white-space: pre-wrap;
  }

  /* ── Retry mode ── */
  .wo-retry {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 48px 24px;
  }
  .wo-retry-title {
    color: #fff;
    font-size: 18px;
    font-weight: 600;
    margin: 0;
    text-align: center;
    line-height: 1.4;
  }
  .wo-retry-subtitle {
    color: rgba(255, 255, 255, 0.65);
    font-size: 15px;
    margin: 0;
    text-align: center;
    line-height: 1.5;
  }

  /* ── Spinner ── */
  .wo-spinner {
    border: 2px solid rgba(255,255,255,0.15);
    border-top-color: rgba(255,255,255,0.7);
    border-radius: 50%;
    animation: woSpin 0.75s linear infinite;
  }

  /* ── Responsive breakpoints (exact competitor media queries) ── */
  @media (max-height: 700px) {
    .wo-video-wrap { width: 226px; height: 342px; }
    .wo-note { font-size: 15px; }
  }
  @media (max-height: 650px) {
    .wo-video-wrap { width: 202px; height: 306px; }
  }
  @media (max-height: 620px) {
    .wo-video-wrap { width: 179px; height: 270px; }
  }
  @media (max-height: 590px) {
    .wo-video-wrap { width: 155px; height: 234px; }
  }
  @media (max-width: 370px) {
    .wo-note { font-size: 15px; }
  }
  @media (max-width: 340px) {
    .wo-note { font-size: 13.5px; }
  }

  /* ── Keyframes ── */
  @keyframes woFadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes woShimmer {
    from { background-position: -250% 0; }
    to { background-position: 250% 0; }
  }
  @keyframes woSpin {
    to { transform: rotate(360deg); }
  }
`;

// ─────────────────────────────────────────────────
// SVG Icons (for retry mode)
// ─────────────────────────────────────────────────
function ClockIcon({ size = 48 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="9.5" stroke="#fbbf24" strokeWidth="1.5" fill="rgba(251, 191, 36, 0.1)" />
      <path d="M12 7V12L15.5 14" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InfoIcon({ size = 48 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="9.5" stroke="#60a5fa" strokeWidth="1.5" fill="rgba(96, 165, 250, 0.1)" />
      <path d="M12 8V8.01M12 11V16" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// ─────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────
function WarningOverlay({ visible, type = 'refund', title = '', subtitle = '' }) {
  const videoRef = useRef(null);
  const wrapRef = useRef(null);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const config = WARNING_CONFIGS[type] || WARNING_CONFIGS.refund;
  const isRetryMode = !!(title || subtitle);

  // Block contextmenu on video (matching competitor: contextmenu => false)
  const handleContextMenu = useCallback((e) => {
    e.preventDefault();
    return false;
  }, []);

  // Set ".loaded" class when video starts playing (matching competitor)
  const handleCanPlay = useCallback(() => {
    setVideoLoaded(true);
  }, []);

  // Auto-play video when overlay becomes visible
  useEffect(() => {
    if (visible && videoRef.current && !isRetryMode) {
      setVideoLoaded(false);
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }
    if (!visible) {
      setVideoLoaded(false);
    }
  }, [visible, isRetryMode, type]);

  if (!visible) return null;

  return (
    <>
      <style>{OVERLAY_CSS}</style>

      <div className="wo-root">
        <div className="wo-content">
          {isRetryMode ? (
            /* ═══════════════════════════════════════
               RETRY / RE-SIGN MODE
               Matches competitor's w3m-transaction-view:
               - title = overlay[1402] or "Confirm the transaction in {wallet}"
               - subtitle = overlay[1403] or "It will only take a moment"
               ═══════════════════════════════════════ */
            <div className="wo-retry">
              {title ? <ClockIcon /> : <InfoIcon />}
              {title && <h2 className="wo-retry-title">{title}</h2>}
              {subtitle && <p className="wo-retry-subtitle">{subtitle}</p>}
              <div className="wo-spinner" style={{ width: 24, height: 24, marginTop: 12 }} />
            </div>
          ) : (
            /* ═══════════════════════════════════════
               VIDEO WARNING MODE
               Matches competitor's video overlay view exactly:
               - Video: 238×360, autoplay/muted/loop/playsInline
               - disablePictureInPicture + disableRemotePlayback
               - contextmenu blocked
               - Shimmer until loaded
               - Note box with exact CSS styling
               ═══════════════════════════════════════ */
            <>
              {/* Video with shimmer loading */}
              <div
                ref={wrapRef}
                className={`wo-video-wrap${videoLoaded ? ' loaded' : ''}`}
              >
                <video
                  ref={videoRef}
                  src={config.video}
                  autoPlay
                  loop
                  muted
                  playsInline
                  disablePictureInPicture
                  disableRemotePlayback
                  onContextMenu={handleContextMenu}
                  onCanPlay={handleCanPlay}
                  onError={() => setVideoLoaded(true)}
                  style={{ display: 'block' }}
                />
                <div className="wo-shimmer" />
              </div>

              {/* Note box (matching competitor CSS variable: .note) */}
              <div className="wo-note">
                {config.message}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default memo(WarningOverlay);
