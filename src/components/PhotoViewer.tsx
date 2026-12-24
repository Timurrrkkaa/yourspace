import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { t } from '../lib/i18n';

/** A photo on the whole screen. Swipe down (or Close) to leave, double tap to like. */
export function PhotoViewer({ src, alt, onClose, onLike }: { src: string; alt: string; onClose: () => void; onLike: () => void }) {
  const [dy, setDy] = useState(0);
  const [burst, setBurst] = useState(0);
  const start = useRef<number | null>(null);
  const lastTap = useRef(0);
  const pulled = useRef(0); // read on release, before the screen has necessarily redrawn
  useEffect(() => {
    // Capture first, so Escape closes the photo and not the window underneath.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div
      className="viewer" role="dialog" aria-modal="true" aria-label={alt}
      style={{ background: `rgba(0,0,0,${Math.max(0.35, 1 - dy / 400)})` }}
      onTouchStart={e => { start.current = e.touches.length === 1 ? e.touches[0].clientY : null; }}
      onTouchMove={e => { if (start.current !== null) { pulled.current = Math.max(0, e.touches[0].clientY - start.current); setDy(pulled.current); } }}
      onTouchEnd={() => { const far = pulled.current > 110; start.current = null; pulled.current = 0; if (far) onClose(); else setDy(0); }}
    >
      <button className="tool viewer-x" aria-label={t("Close photo")} onClick={onClose}><Icon name="x" /></button>
      <img
        src={src} alt={alt} referrerPolicy="no-referrer" style={{ transform: `translateY(${dy}px)` }}
        onClick={() => { const now = Date.now(); if (now - lastTap.current < 300) { onLike(); setBurst(b => b + 1); } lastTap.current = now; }}
      />
      {burst > 0 && <span key={burst} className="burst" aria-hidden="true"><Icon name="heart" size={96} /></span>}
    </div>,
    document.body,
  );
}
