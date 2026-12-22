import { useEffect } from 'react';

/**
 * Lightweight 60fps pointer-tracking optical specular engine for Liquid Glass surfaces.
 * Updates CSS custom properties (--lg-x, --lg-y) on hovered `.lg-reactive` elements
 * without causing any React re-renders, and injects subtle SVG optical refraction defs.
 */
export function LiquidGlassEngine() {
  useEffect(() => {
    let rafId = 0;
    let latestEvent: PointerEvent | null = null;
    let activeEl: HTMLElement | null = null;

    const flush = () => {
      rafId = 0;
      const e = latestEvent;
      if (!e) return;
      const target = (e.target as HTMLElement | null)?.closest('.lg-reactive') as HTMLElement | null;

      if (activeEl && activeEl !== target) {
        activeEl.style.setProperty('--lg-active', '0');
      }
      activeEl = target;

      if (target) {
        const rect = target.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
          const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
          target.style.setProperty('--lg-x', `${xPct.toFixed(1)}%`);
          target.style.setProperty('--lg-y', `${yPct.toFixed(1)}%`);
          target.style.setProperty('--lg-active', '1');
        }
      }
    };

    const onMove = (e: PointerEvent) => {
      latestEvent = e;
      if (!rafId) {
        rafId = requestAnimationFrame(flush);
      }
    };

    const onLeave = () => {
      if (activeEl) {
        activeEl.style.setProperty('--lg-active', '0');
        activeEl = null;
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute', pointerEvents: 'none', opacity: 0 }}
      aria-hidden="true"
    >
      <defs>
        <filter id="lg-caustic-refract" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.025"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="3" result="smoothNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothNoise"
            scale="6"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
