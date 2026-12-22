import { useEffect, useRef } from 'react';
import { type GenieAnimation, useWindowStore } from '../../os/store/useWindowStore';

/**
 * Renders an instant, crisp high-DPI offscreen snapshot of a window so the
 * Genie S-curve mesh warp runs at a rock-solid 60fps with zero capture lag.
 */
function buildWindowSnapshotCanvas(anim: GenieAnimation): HTMLCanvasElement {
  const { width, height } = anim.windowRect;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const off = document.createElement('canvas');
  off.width = Math.max(2, Math.round(width * dpr));
  off.height = Math.max(2, Math.round(height * dpr));

  const ctx = off.getContext('2d');
  if (!ctx) return off;
  ctx.scale(dpr, dpr);

  const isDark = anim.theme === 'dark';
  const r = 12;

  // Rounded window silhouette clip
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(width - r, 0);
  ctx.quadraticCurveTo(width, 0, width, r);
  ctx.lineTo(width, height - r);
  ctx.quadraticCurveTo(width, height, width - r, height);
  ctx.lineTo(r, height);
  ctx.quadraticCurveTo(0, height, 0, height - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.clip();

  // Window body fill
  ctx.fillStyle = isDark ? '#1c1f26' : '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // macOS Titlebar
  const tbH = 38;
  const tbGrad = ctx.createLinearGradient(0, 0, 0, tbH);
  if (isDark) {
    tbGrad.addColorStop(0, '#2c303a');
    tbGrad.addColorStop(1, '#232730');
  } else {
    tbGrad.addColorStop(0, '#f8fafc');
    tbGrad.addColorStop(1, '#eceff4');
  }
  ctx.fillStyle = tbGrad;
  ctx.fillRect(0, 0, width, tbH);

  // Traffic light buttons
  const lights = ['#ff5f57', '#febc2e', '#28c840'];
  lights.forEach((col, i) => {
    ctx.beginPath();
    ctx.arc(20 + i * 20, tbH / 2, 6, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  // Centered window title
  ctx.fillStyle = isDark ? '#e5e7eb' : '#1e293b';
  ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(anim.title.slice(0, 48), width / 2, tbH / 2);

  // Titlebar divider
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  ctx.fillRect(0, tbH - 1, width, 1);

  // Try to capture real UI surfaces & live <canvas> elements from the DOM window
  const winEl = document.getElementById(`os-window-${anim.windowId}`);
  let paintedRichContent = false;

  if (winEl) {
    const winBox = winEl.getBoundingClientRect();
    const ox = winBox.width > 0 ? winBox.left : anim.windowRect.x;
    const oy = winBox.height > 0 ? winBox.top : anim.windowRect.y;

    // 1. Paint subtle sidebar / toolbar structure from DOM children
    const bodyEl = winEl.querySelector('.window-body') as HTMLElement | null;
    if (bodyEl) {
      const blocks = bodyEl.querySelectorAll('aside, header, table, .app-toolbar, .app-sidebar');
      blocks.forEach((el) => {
        const b = (el as HTMLElement).getBoundingClientRect();
        if (b.width <= 0 || b.height <= 0) return;
        const rx = b.left - ox;
        const ry = b.top - oy;
        const style = window.getComputedStyle(el);
        const bg = style.backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          ctx.fillStyle = bg;
          ctx.fillRect(rx, ry, b.width, b.height);
          paintedRichContent = true;
        }
      });

      // 2. Blit any live <canvas> inside the window (Excalidraw, Whiteboard, Office canvas, etc.)
      const canvases = bodyEl.querySelectorAll('canvas');
      canvases.forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.width <= 0 || b.height <= 0 || c.width === 0 || c.height === 0) return;
        try {
          ctx.drawImage(c, b.left - ox, b.top - oy, b.width, b.height);
          paintedRichContent = true;
        } catch {
          // Ignore tainted canvases
        }
      });
    }
  }

  // Fallback subtle macOS skeleton lines so empty/iframe windows still look crisp while warping
  if (!paintedRichContent) {
    const sideW = Math.min(200, Math.round(width * 0.24));
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)';
    ctx.fillRect(0, tbH, sideW, height - tbH);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)';
    ctx.fillRect(sideW, tbH, 1, height - tbH);

    // Subtle content cards/lines
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(16, tbH + 20 + i * 28, sideW - 36, 12);
    }
    const contentX = sideW + 24;
    const contentW = Math.max(80, width - contentX - 24);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.045)';
    ctx.fillRect(contentX, tbH + 20, contentW, 38);
    for (let i = 0; i < 7; i++) {
      const lineW = contentW * (i % 3 === 2 ? 0.65 : 0.92);
      ctx.fillRect(contentX, tbH + 78 + i * 26, lineW, 10);
    }
  }

  // Crisp inner rim border
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);
  ctx.restore();

  return off;
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeInQuad(x: number): number {
  return x * x;
}

/**
 * Authentic macOS Genie Effect overlay:
 * Warps the window into a smooth cosine S-curve funnel sucked directly into
 * the exact Dock icon coordinates at 60fps, and plays in reverse on restore.
 */
export function GenieOverlay() {
  const genieAnim = useWindowStore((s) => s.genieAnim);
  const clearGenieAnim = useWindowStore((s) => s.clearGenieAnim);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!genieAnim) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;

    const snapshot = buildWindowSnapshotCanvas(genieAnim);
    const { windowRect, dockRect, direction, id } = genieAnim;

    const duration = direction === 'minimize' ? 430 : 390;
    const slices = 76;
    const startTime = performance.now();
    let rafId = 0;

    const winLeft = windowRect.x;
    const winRight = windowRect.x + windowRect.width;
    const winTop = windowRect.y;
    const winBottom = windowRect.y + windowRect.height;

    const dockLeft = dockRect.x + dockRect.width * 0.14;
    const dockRight = dockRect.x + dockRect.width * 0.86;
    const dockTargetY = dockRect.y + dockRect.height * 0.35;

    const renderFrame = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / duration);
      // Reverse timeline for restore (emerges from Dock icon)
      const t = direction === 'minimize' ? rawT : 1 - rawT;

      // Phase 1 (0 -> 0.52): pinch bottom funnel edges toward the Dock icon along cosine S-curve
      const pinchPhase = easeInOutCubic(Math.min(1, t / 0.52));
      // Phase 2 (0.20 -> 1.0): slide the entire window down the funnel into the Dock
      const slidePhase = easeInQuad(Math.max(0, (t - 0.2) / 0.8));

      const curTop = winTop + (dockTargetY - winTop) * slidePhase;
      const curBottom = winBottom + (dockTargetY - winBottom) * Math.min(1, easeInOutCubic(Math.min(1, t / 0.62)));
      const curSpanY = Math.max(1, curBottom - curTop);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      // Gentle opacity fade only in the final 16% as it enters the Dock
      const alpha = t > 0.84 ? Math.max(0, 1 - (t - 0.84) / 0.16) : 1;
      ctx.globalAlpha = alpha;

      // Soft shadow beneath the warping window
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = 18 * (1 - slidePhase * 0.7);
      ctx.shadowOffsetY = 8 * (1 - slidePhase * 0.7);

      const srcSliceH = snapshot.height / slices;

      for (let i = 0; i < slices; i++) {
        const v = i / slices;
        const nextV = (i + 1) / slices;

        const y = curTop + v * curSpanY;
        const nextY = curTop + nextV * curSpanY;
        const sliceDrawH = Math.max(0.8, nextY - y + 0.65); // +0.65px overlap avoids hairline seams

        // Position along the full vertical funnel from winTop to dockTargetY
        const funnelY = Math.max(0, Math.min(1, (y - winTop) / Math.max(1, dockTargetY - winTop)));
        // Classic macOS smooth cosine S-curve
        const sCurve = 0.5 - 0.5 * Math.cos(Math.PI * funnelY);
        const edgeBlend = Math.min(1, sCurve * pinchPhase + slidePhase * 0.85);

        const leftX = winLeft + (dockLeft - winLeft) * edgeBlend;
        const rightX = winRight + (dockRight - winRight) * edgeBlend;
        const drawW = Math.max(2, rightX - leftX);

        ctx.drawImage(
          snapshot,
          0,
          i * srcSliceH,
          snapshot.width,
          srcSliceH,
          leftX,
          y,
          drawW,
          sliceDrawH
        );
        // Only apply shadow once (avoid heavy per-slice shadow cost)
        if (i === 0) {
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
        }
      }

      if (rawT < 1) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        ctx.clearRect(0, 0, vw, vh);
        clearGenieAnim(id);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [clearGenieAnim, genieAnim]);

  if (!genieAnim) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9200,
        pointerEvents: 'none',
      }}
    />
  );
}
