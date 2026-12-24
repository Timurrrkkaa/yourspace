import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { go, type Page } from '../lib/router';
import { t } from '../lib/i18n';

/**
 * The phone tab bar. A glass "drop" marks the current tab: it springs to a tapped tab, and it can be picked up and
 * dragged onto another one (the tab under the finger opens on release).
 */
export function BottomBar({ pages, page, children }: { pages: Page[]; page: Page; children: ReactNode }) {
  const [drag, setDrag] = useState<number | null>(null); // finger position, in tabs (0 = first)
  const start = useRef<{ x: number; id: number } | null>(null);
  const dragged = useRef(false);

  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const w = (r.width - 10) / pages.length;
    return Math.min(pages.length - 1, Math.max(0, (e.clientX - r.left - 5) / w - 0.5));
  };
  const end = () => { start.current = null; setDrag(null); window.setTimeout(() => { dragged.current = false; }, 50); }; // only the click that ends a drag is swallowed
  const pos = drag ?? pages.indexOf(page);
  const hot = drag === null ? null : Math.round(drag);

  return (
    <nav
      className={`bottom ${drag === null ? '' : 'dragging'}`} aria-label={t("Main navigation")} data-hot={hot ?? undefined}
      style={{ '--pos': pos, '--n': pages.length } as CSSProperties}
      onPointerDown={e => { if (e.isPrimary && e.button === 0) { start.current = { x: e.clientX, id: e.pointerId }; dragged.current = false; } }}
      onPointerMove={e => {
        const s = start.current;
        if (!s || s.id !== e.pointerId || (drag === null && Math.abs(e.clientX - s.x) < 8)) return;
        if (drag === null) e.currentTarget.setPointerCapture(e.pointerId);
        dragged.current = true;
        setDrag(at(e));
      }}
      onPointerUp={e => { if (drag !== null) go(pages[Math.round(at(e))]); end(); }}
      onPointerCancel={end}
      onClickCapture={e => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }}
    >
      <span className="lens" aria-hidden="true"><i key={page} /></span>
      {children}
    </nav>
  );
}
