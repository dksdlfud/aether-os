import { useEffect, useRef } from 'react';
import { cosineSCurve, easeInOutCubic, easeInQuad, smootherstep } from '../../os/motion/springEngine';
import { type GenieAnimation, useWindowStore } from '../../os/store/useWindowStore';

/**
 * Renders an instant, crisp high-DPI offscreen snapshot of a window so the
 * WebGL Genie mesh warp runs at 60–120fps with zero capture lag.
 */
function buildWindowSnapshotCanvas(anim: GenieAnimation): HTMLCanvasElement {
  const { width, height } = anim.windowRect;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const off = document.createElement('canvas');
  off.width = Math.max(4, Math.round(width * dpr));
  off.height = Math.max(4, Math.round(height * dpr));

  const ctx = off.getContext('2d');
  if (!ctx) return off;
  ctx.scale(dpr, dpr);

  const isDark = anim.theme === 'dark';
  const r = 10;

  // Rounded macOS Sonoma window silhouette clip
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
  ctx.fillStyle = isDark ? '#1e1e1e' : '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // macOS Sonoma Titlebar
  const tbH = 38;
  const tbGrad = ctx.createLinearGradient(0, 0, 0, tbH);
  if (isDark) {
    tbGrad.addColorStop(0, '#323234');
    tbGrad.addColorStop(1, '#2a2a2c');
  } else {
    tbGrad.addColorStop(0, '#f6f6f7');
    tbGrad.addColorStop(1, '#ececed');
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
  ctx.fillStyle = isDark ? '#ececed' : '#1d1d1f';
  ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(anim.title.slice(0, 48), width / 2, tbH / 2);

  // Titlebar divider
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, tbH - 1, width, 1);

  // Capture live UI surfaces & <canvas> elements from the DOM window
  const winEl = document.getElementById(`os-window-${anim.windowId}`);
  let paintedRichContent = false;

  if (winEl) {
    const winBox = winEl.getBoundingClientRect();
    const ox = winBox.width > 0 ? winBox.left : anim.windowRect.x;
    const oy = winBox.height > 0 ? winBox.top : anim.windowRect.y;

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

  // Fallback subtle macOS skeleton lines for iframe/empty windows
  if (!paintedRichContent) {
    const sideW = Math.min(200, Math.round(width * 0.24));
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(0, tbH, sideW, height - tbH);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(sideW, tbH, 1, height - tbH);

    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(16, tbH + 20 + i * 28, sideW - 36, 12);
    }
    const contentX = sideW + 24;
    const contentW = Math.max(80, width - contentX - 24);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(contentX, tbH + 20, contentW, 38);
    for (let i = 0; i < 7; i++) {
      const lineW = contentW * (i % 3 === 2 ? 0.65 : 0.92);
      ctx.fillRect(contentX, tbH + 78 + i * 26, lineW, 10);
    }
  }

  // Crisp inner rim border
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);
  ctx.restore();

  return off;
}

/**
 * Computes the continuous Genie S-curve funnel bounds at normalized vertical coordinate v in [0, 1].
 */
interface GenieFrameParams {
  winLeft: number;
  winRight: number;
  winTop: number;
  dockLeft: number;
  dockRight: number;
  dockTargetY: number;
  curTop: number;
  curSpanY: number;
  pinchPhase: number;
  slidePhase: number;
  alpha: number;
}

function computeGenieFrame(
  t: number,
  windowRect: GenieAnimation['windowRect'],
  dockRect: GenieAnimation['dockRect']
): GenieFrameParams {
  const winLeft = windowRect.x;
  const winRight = windowRect.x + windowRect.width;
  const winTop = windowRect.y;
  const winBottom = windowRect.y + windowRect.height;

  const dockLeft = dockRect.x + dockRect.width * 0.14;
  const dockRight = dockRect.x + dockRect.width * 0.86;
  const dockTargetY = dockRect.y + dockRect.height * 0.36;

  // Phase 1 (0 -> 0.54): pinch funnel edges along C2-smooth S-curve toward Dock icon
  const pinchPhase = smootherstep(Math.min(1, t / 0.54));
  // Phase 2 (0.18 -> 1.0): slide the entire window down the funnel into the Dock
  const slidePhase = easeInQuad(Math.max(0, (t - 0.18) / 0.82));

  const curTop = winTop + (dockTargetY - winTop) * slidePhase;
  const curBottom =
    winBottom + (dockTargetY - winBottom) * Math.min(1, easeInOutCubic(Math.min(1, t / 0.64)));
  const curSpanY = Math.max(2, curBottom - curTop);
  const alpha = t > 0.84 ? Math.max(0, 1 - (t - 0.84) / 0.16) : 1;

  return {
    winLeft,
    winRight,
    winTop,
    dockLeft,
    dockRight,
    dockTargetY,
    curTop,
    curSpanY,
    pinchPhase,
    slidePhase,
    alpha,
  };
}

function sampleFunnelRow(p: GenieFrameParams, v: number): { y: number; leftX: number; rightX: number } {
  const y = p.curTop + v * p.curSpanY;
  const funnelY = Math.max(0, Math.min(1, (y - p.winTop) / Math.max(1, p.dockTargetY - p.winTop)));
  const sCurve = cosineSCurve(funnelY);
  const edgeBlend = Math.min(1, sCurve * p.pinchPhase + p.slidePhase * 0.85);
  const leftX = p.winLeft + (p.dockLeft - p.winLeft) * edgeBlend;
  const rightX = p.winRight + (p.dockRight - p.winRight) * edgeBlend;
  return { y, leftX, rightX };
}

/**
 * WebGL Textured Subdivided-Mesh Genie Renderer:
 * Renders a smooth 12×112 triangle mesh with hardware bilinear filtering,
 * MSAA, and analytical sub-pixel edge feathering — ZERO stair-stepping!
 */
interface WebGLGenieRenderer {
  render: (p: GenieFrameParams) => void;
  dispose: () => void;
}

const VERT_SRC = `
attribute vec2 a_pos;
attribute vec2 a_uv;
uniform vec2 u_resolution;
varying vec2 v_uv;
void main() {
  vec2 clip = (a_pos / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = a_uv;
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_alpha;
uniform float u_edgeFeatherX;
uniform float u_edgeFeatherY;
varying vec2 v_uv;
void main() {
  vec4 color = texture2D(u_tex, v_uv);
  // Smooth sub-pixel analytical anti-aliasing along curved mesh borders
  float ax = smoothstep(0.0, u_edgeFeatherX, v_uv.x) * smoothstep(0.0, u_edgeFeatherX, 1.0 - v_uv.x);
  float ay = smoothstep(0.0, u_edgeFeatherY, v_uv.y) * smoothstep(0.0, u_edgeFeatherY, 1.0 - v_uv.y);
  float edgeAA = ax * ay;
  gl_FragColor = vec4(color.rgb, color.a * u_alpha * edgeAA);
}
`;

function createWebGLGenieRenderer(
  canvas: HTMLCanvasElement,
  snapshot: HTMLCanvasElement,
  vw: number,
  vh: number
): WebGLGenieRenderer | null {
  const gl =
    (canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    }) as WebGLRenderingContext | null) ||
    (canvas.getContext('experimental-webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    }) as WebGLRenderingContext | null);

  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  const COLS = 8;
  const ROWS = 112;
  const vertCount = (COLS + 1) * (ROWS + 1);

  // Build static UV buffer and index buffer for triangle mesh
  const uvs = new Float32Array(vertCount * 2);
  let uIdx = 0;
  for (let r = 0; r <= ROWS; r++) {
    const v = r / ROWS;
    for (let c = 0; c <= COLS; c++) {
      uvs[uIdx++] = c / COLS;
      uvs[uIdx++] = v;
    }
  }

  const indices = new Uint16Array(COLS * ROWS * 6);
  let iIdx = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i0 = r * (COLS + 1) + c;
      const i1 = i0 + 1;
      const i2 = i0 + (COLS + 1);
      const i3 = i2 + 1;
      indices[iIdx++] = i0;
      indices[iIdx++] = i2;
      indices[iIdx++] = i1;
      indices[iIdx++] = i1;
      indices[iIdx++] = i2;
      indices[iIdx++] = i3;
    }
  }

  const positions = new Float32Array(vertCount * 2);

  const posBuf = gl.createBuffer();
  const uvBuf = gl.createBuffer();
  const idxBuf = gl.createBuffer();
  const tex = gl.createTexture();
  if (!posBuf || !uvBuf || !idxBuf || !tex) return null;

  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshot);

  const locPos = gl.getAttribLocation(prog, 'a_pos');
  const locUv = gl.getAttribLocation(prog, 'a_uv');
  const locRes = gl.getUniformLocation(prog, 'u_resolution');
  const locAlpha = gl.getUniformLocation(prog, 'u_alpha');
  const locFeatherX = gl.getUniformLocation(prog, 'u_edgeFeatherX');
  const locFeatherY = gl.getUniformLocation(prog, 'u_edgeFeatherY');
  const locTex = gl.getUniformLocation(prog, 'u_tex');

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const render = (p: GenieFrameParams) => {
    let pIdx = 0;
    for (let r = 0; r <= ROWS; r++) {
      const v = r / ROWS;
      const { y, leftX, rightX } = sampleFunnelRow(p, v);
      const spanX = Math.max(1, rightX - leftX);
      for (let c = 0; c <= COLS; c++) {
        positions[pIdx++] = leftX + (c / COLS) * spanX;
        positions[pIdx++] = y;
      }
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.enableVertexAttribArray(locUv);
    gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);

    // 1.5px sub-pixel feather in UV space keeps diagonal edges razor-smooth
    const midSpanX = Math.max(12, (p.winRight - p.winLeft) * (1 - p.slidePhase * 0.65));
    const featherX = Math.min(0.04, 1.5 / midSpanX);
    const featherY = Math.min(0.04, 1.5 / Math.max(12, p.curSpanY));

    gl.uniform2f(locRes, vw, vh);
    gl.uniform1f(locAlpha, p.alpha);
    gl.uniform1f(locFeatherX, featherX);
    gl.uniform1f(locFeatherY, featherY);
    gl.uniform1i(locTex, 0);

    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  };

  const dispose = () => {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.deleteBuffer(posBuf);
    gl.deleteBuffer(uvBuf);
    gl.deleteBuffer(idxBuf);
    gl.deleteTexture(tex);
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  };

  return { render, dispose };
}

/**
 * Smooth Anti-Aliased Canvas2D Fallback:
 * Clips the entire funnel with a continuous 120-vertex curved polygon path before
 * painting strips so the outer silhouette is smoothly anti-aliased with ZERO jaggies.
 */
function renderCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  snapshot: HTMLCanvasElement,
  p: GenieFrameParams,
  vw: number,
  vh: number,
  dpr: number
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  ctx.save();
  ctx.globalAlpha = p.alpha;

  const steps = 112;
  const rows: { y: number; leftX: number; rightX: number }[] = new Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    rows[i] = sampleFunnelRow(p, i / steps);
  }

  // Continuous curved funnel clip path (smoothly anti-aliased by Canvas2D)
  ctx.beginPath();
  ctx.moveTo(rows[0].leftX, rows[0].y);
  for (let i = 1; i <= steps; i++) {
    ctx.lineTo(rows[i].leftX, rows[i].y);
  }
  for (let i = steps; i >= 0; i--) {
    ctx.lineTo(rows[i].rightX, rows[i].y);
  }
  ctx.closePath();
  ctx.clip();

  const srcSliceH = snapshot.height / steps;
  for (let i = 0; i < steps; i++) {
    const r0 = rows[i];
    const r1 = rows[i + 1];
    const minLeft = Math.min(r0.leftX, r1.leftX) - 2;
    const maxRight = Math.max(r0.rightX, r1.rightX) + 2;
    const sliceH = Math.max(0.8, r1.y - r0.y + 0.75);
    ctx.drawImage(
      snapshot,
      0,
      i * srcSliceH,
      snapshot.width,
      srcSliceH,
      minLeft,
      r0.y,
      Math.max(2, maxRight - minLeft),
      sliceH
    );
  }
  ctx.restore();
}

/**
 * Authentic macOS Genie Effect overlay:
 * Uses our custom WebGL subdivided curved mesh renderer (with smooth Canvas2D
 * curved clip-path fallback) to warp windows into the Dock with zero stair-stepping.
 */
export function GenieOverlay() {
  const genieAnim = useWindowStore((s) => s.genieAnim);
  const clearGenieAnim = useWindowStore((s) => s.clearGenieAnim);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!genieAnim) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;

    const snapshot = buildWindowSnapshotCanvas(genieAnim);
    const { windowRect, dockRect, direction, id } = genieAnim;

    const webgl = createWebGLGenieRenderer(canvas, snapshot, vw, vh);
    const ctx2d = webgl ? null : canvas.getContext('2d');

    const duration = direction === 'minimize' ? 420 : 380;
    const startTime = performance.now();
    let rafId = 0;

    const renderFrame = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / duration);
      const t = direction === 'minimize' ? rawT : 1 - rawT;
      const frame = computeGenieFrame(t, windowRect, dockRect);

      if (webgl) {
        webgl.render(frame);
      } else if (ctx2d) {
        renderCanvas2DFallback(ctx2d, snapshot, frame, vw, vh, dpr);
      }

      if (rawT < 1) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        if (webgl) {
          webgl.dispose();
        } else if (ctx2d) {
          ctx2d.clearRect(0, 0, vw, vh);
        }
        clearGenieAnim(id);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      webgl?.dispose();
    };
  }, [clearGenieAnim, genieAnim]);

  if (!genieAnim) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-genie-engine="webgl-mesh"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9200,
        pointerEvents: 'none',
      }}
    />
  );
}
