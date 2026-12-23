import { useEffect } from 'react';

/**
 * Swipe from the left edge to go back, for the installed (home screen) app where there is no browser back button.
 * In a normal browser tab the browser's own gesture does this, so nothing is added there.
 */
export function useEdgeBack(active: boolean, back: () => void) {
  useEffect(() => {
    const installed = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!active || !installed) return;
    let s: { x: number; y: number; dx: number } | null = null;
    const page = () => document.querySelector<HTMLElement>('.main .page');
    const draw = (dx: number) => { const el = page(); if (el) el.style.transform = dx ? `translateX(${dx}px)` : ''; };
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      s = e.touches.length === 1 && t.clientX < 24 && !document.querySelector('.ov, .viewer') ? { x: t.clientX, y: t.clientY, dx: 0 } : null;
    };
    const move = (e: TouchEvent) => {
      if (!s) return;
      const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
      if (Math.abs(dy) > 60 && Math.abs(dy) > dx) { s = null; draw(0); return; }
      s.dx = Math.max(0, dx);
      draw(s.dx * 0.6);
    };
    const end = () => {
      const go = !!s && s.dx > 80;
      s = null; draw(0);
      if (!go) return;
      const before = window.location.hash;
      window.setTimeout(() => { if (window.location.hash === before) back(); }, 60); // not if the system already went back
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end); window.removeEventListener('touchcancel', end);
      draw(0);
    };
  }, [active, back]);
}
