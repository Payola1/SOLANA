/**
 * AppKit QR Code Component
 * Exact port of @reown/appkit-ui's wui-qr-code to React
 * Uses the same circle-based rendering with connecting lines
 */
import { useMemo } from 'react';
import QRCodeUtil from 'qrcode';

// --- Constants from AppKit's QrCode.js ---
const CONNECTING_ERROR_MARGIN = 0.1;
const CIRCLE_SIZE_MODIFIER = 2.5;
const QRCODE_MATRIX_MARGIN = 7;

function isAdjacentDots(cy, otherCy, cellSize) {
  if (cy === otherCy) return false;
  const diff = cy - otherCy < 0 ? otherCy - cy : cy - otherCy;
  return diff <= cellSize + CONNECTING_ERROR_MARGIN;
}

function getMatrix(value, errorCorrectionLevel) {
  const arr = Array.prototype.slice.call(
    QRCodeUtil.create(value, { errorCorrectionLevel }).modules.data,
    0
  );
  const sqrt = Math.sqrt(arr.length);
  return arr.reduce(
    (rows, key, index) =>
      (index % sqrt === 0 ? rows.push([key]) : rows[rows.length - 1].push(key)) && rows,
    []
  );
}

/**
 * Generate QR code SVG elements (circles + lines + corner squares)
 * Exact port of AppKit's QrCodeUtil.generate()
 */
function generateQrDots({ uri, size, logoSize, dotColor = '#141414' }) {
  const edgeColor = 'transparent';
  const strokeWidth = 5;
  const dots = [];
  const matrix = getMatrix(uri, 'Q');
  const cellSize = size / matrix.length;

  // Three corner squares (top-left, top-right, bottom-left)
  const qrList = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ];

  qrList.forEach(({ x, y }, qIdx) => {
    const x1 = (matrix.length - QRCODE_MATRIX_MARGIN) * cellSize * x;
    const y1 = (matrix.length - QRCODE_MATRIX_MARGIN) * cellSize * y;
    const borderRadius = 0.45;

    for (let i = 0; i < 3; i += 1) {
      const dotSize = cellSize * (QRCODE_MATRIX_MARGIN - i * 2);
      dots.push(
        <rect
          key={`corner-${qIdx}-${i}`}
          fill={i === 2 ? dotColor : edgeColor}
          width={i === 0 ? dotSize - strokeWidth : dotSize}
          rx={i === 0 ? (dotSize - strokeWidth) * borderRadius : dotSize * borderRadius}
          ry={i === 0 ? (dotSize - strokeWidth) * borderRadius : dotSize * borderRadius}
          stroke={dotColor}
          strokeWidth={i === 0 ? strokeWidth : 0}
          height={i === 0 ? dotSize - strokeWidth : dotSize}
          x={i === 0 ? y1 + cellSize * i + strokeWidth / 2 : y1 + cellSize * i}
          y={i === 0 ? x1 + cellSize * i + strokeWidth / 2 : x1 + cellSize * i}
        />
      );
    }
  });

  // Calculate clear area for logo
  const clearArenaSize = Math.floor((logoSize + 25) / cellSize);
  const matrixMiddleStart = matrix.length / 2 - clearArenaSize / 2;
  const matrixMiddleEnd = matrix.length / 2 + clearArenaSize / 2 - 1;

  // Collect circle positions
  const circles = [];
  matrix.forEach((row, i) => {
    row.forEach((_, j) => {
      if (matrix[i][j]) {
        // Skip corner squares
        if (
          !(
            (i < QRCODE_MATRIX_MARGIN && j < QRCODE_MATRIX_MARGIN) ||
            (i > matrix.length - (QRCODE_MATRIX_MARGIN + 1) && j < QRCODE_MATRIX_MARGIN) ||
            (i < QRCODE_MATRIX_MARGIN && j > matrix.length - (QRCODE_MATRIX_MARGIN + 1))
          )
        ) {
          // Skip logo area
          if (
            !(
              i > matrixMiddleStart &&
              i < matrixMiddleEnd &&
              j > matrixMiddleStart &&
              j < matrixMiddleEnd
            )
          ) {
            const cx = i * cellSize + cellSize / 2;
            const cy = j * cellSize + cellSize / 2;
            circles.push([cx, cy]);
          }
        }
      }
    });
  });

  // Group circles by column (cx)
  const circlesToConnect = {};
  circles.forEach(([cx, cy]) => {
    if (circlesToConnect[cx]) {
      circlesToConnect[cx].push(cy);
    } else {
      circlesToConnect[cx] = [cy];
    }
  });

  // Render isolated dots (circles)
  let dotIdx = 0;
  Object.entries(circlesToConnect)
    .map(([cx, cys]) => {
      const newCys = cys.filter((cy) =>
        cys.every((otherCy) => !isAdjacentDots(cy, otherCy, cellSize))
      );
      return [Number(cx), newCys];
    })
    .forEach(([cx, cys]) => {
      cys.forEach((cy) => {
        dots.push(
          <circle
            key={`dot-${dotIdx++}`}
            cx={cx}
            cy={cy}
            fill={dotColor}
            r={cellSize / CIRCLE_SIZE_MODIFIER}
          />
        );
      });
    });

  // Render connected dots (lines with rounded caps)
  let lineIdx = 0;
  Object.entries(circlesToConnect)
    .filter(([_, cys]) => cys.length > 1)
    .map(([cx, cys]) => {
      const newCys = cys.filter((cy) =>
        cys.some((otherCy) => isAdjacentDots(cy, otherCy, cellSize))
      );
      return [Number(cx), newCys];
    })
    .map(([cx, cys]) => {
      cys.sort((a, b) => (a < b ? -1 : 1));
      const groups = [];
      for (const cy of cys) {
        const group = groups.find((item) =>
          item.some((otherCy) => isAdjacentDots(cy, otherCy, cellSize))
        );
        if (group) {
          group.push(cy);
        } else {
          groups.push([cy]);
        }
      }
      return [cx, groups.map((item) => [item[0], item[item.length - 1]])];
    })
    .forEach(([cx, groups]) => {
      groups.forEach(([y1, y2]) => {
        dots.push(
          <line
            key={`line-${lineIdx++}`}
            x1={cx}
            x2={cx}
            y1={y1}
            y2={y2}
            stroke={dotColor}
            strokeWidth={cellSize / (CIRCLE_SIZE_MODIFIER / 2)}
            strokeLinecap="round"
          />
        );
      });
    });

  return dots;
}

/**
 * AppKit QR Code Component
 * 
 * Props:
 * - uri: The URL to encode
 * - size: Total QR code size in px (including padding in dark theme)
 * - theme: 'dark' | 'light'
 * - imageSrc: Optional wallet icon URL for center overlay
 * - color: Optional dot color override
 */
export default function AppKitQrCode({ uri, size, theme = 'dark', imageSrc, color }) {
  const dotColor = color || (theme === 'dark' ? '#141414' : '#141414');
  
  // In dark theme, AppKit adds padding (16px each side) and white bg inside
  const svgSize = theme === 'dark' ? size - 16 * 2 : size;
  const logoSize = svgSize / 4;

  const dots = useMemo(() => {
    if (!uri) return [];
    return generateQrDots({ uri, size: svgSize, logoSize, dotColor });
  }, [uri, svgSize, logoSize, dotColor]);

  if (!uri) return null;

  const containerStyle = theme === 'dark'
    ? {
        position: 'relative',
        userSelect: 'none',
        display: 'block',
        overflow: 'hidden',
        aspectRatio: '1 / 1',
        width: `${size}px`,
        borderRadius: 'clamp(0px, var(--wui-border-radius-l, 36px), 40px)',
        backgroundColor: '#fff',
        padding: '16px',
      }
    : {
        position: 'relative',
        userSelect: 'none',
        display: 'block',
        overflow: 'hidden',
        aspectRatio: '1 / 1',
        width: `${size}px`,
        boxShadow: '0 0 0 1px rgba(255,255,255,0.05)',
        backgroundColor: 'rgba(255,255,255,0.05)',
      };

  const centerStyle = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translateY(-50%) translateX(-50%)',
  };

  return (
    <div style={containerStyle}>
      <svg
        height={svgSize}
        width={svgSize}
        style={{ display: 'block' }}
      >
        {dots}
      </svg>

      {/* Center overlay: wallet image or WalletConnect icon */}
      {imageSrc ? (
        <img
          src={imageSrc}
          alt="wallet"
          style={{
            ...centerStyle,
            width: '25%',
            height: '25%',
            borderRadius: 'clamp(0px, var(--wui-border-radius-xs, 8px), 12px)',
            objectFit: 'contain',
          }}
        />
      ) : (
        <svg
          style={{
            ...centerStyle,
            width: '25%',
            height: '25%',
            color: '#3396ff',
          }}
          viewBox="0 0 20 20"
          fill="none"
        >
          {/* WalletConnect logo */}
          <path
            d="M5.07 7.57c2.73-2.73 7.15-2.73 9.88 0l.33.33c.14.14.14.36 0 .49l-1.12 1.12c-.07.07-.18.07-.25 0l-.45-.45c-1.9-1.91-4.99-1.91-6.9 0l-.48.49c-.07.07-.18.07-.25 0L4.71 8.43a.35.35 0 010-.49l.36-.37zm12.21 2.32l1 1c.14.13.14.36 0 .49l-4.49 4.5c-.13.13-.36.13-.49 0l-3.19-3.2a.09.09 0 00-.12 0l-3.19 3.2c-.13.13-.36.13-.49 0L1.83 11.4a.35.35 0 010-.5l1-1c.13-.13.36-.13.49 0l3.19 3.2a.09.09 0 00.12 0l3.19-3.2c.13-.13.36-.13.49 0l3.19 3.2a.09.09 0 00.12 0l3.19-3.2c.14-.14.36-.14.5 0z"
            fill="currentColor"
          />
        </svg>
      )}
    </div>
  );
}
