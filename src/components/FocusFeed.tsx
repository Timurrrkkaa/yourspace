import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { t } from '../lib/i18n';
import type { FeedItem } from '../types';

interface Props {
  items: FeedItem[];
  /** The publication to open on (coming back to the Feed). */
  startId?: string;
  render: (item: FeedItem, i: number, near: boolean) => ReactNode;
  /** Last page: loading, empty or "all caught up". */
  tail: ReactNode;
  onAt: (i: number, id?: string) => void;
}

/**
 * One publication per screen. Moving between them is the browser's own scrolling with mandatory snap points
 * (no gesture code): a swipe, a wheel notch or a trackpad flick all go through the same path.
 */
export function FocusFeed({ items, startId, render, tail, onAt }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const cur = useRef<{ id?: string; i: number }>({ id: startId, i: -1 });
  const [at, setAt] = useState(() => Math.max(0, items.findIndex(x => x.id === startId)));
  const ids = items.map(x => x.id).join();
  const pages = items.length + 1;

  const settle = (i: number) => {
    cur.current = { id: items[i]?.id, i };
    setAt(i);
    onAt(i, items[i]?.id);
  };

  // In full screen the page itself does not scroll: only the publications do.
  // First effect on purpose: the pager must have its real height before anything is positioned in it.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.classList.add('focusfeed');
    return () => document.documentElement.classList.remove('focusfeed');
  }, []);

  // New cards, hidden cards or a new order: stay on the publication being looked at.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let i = items.findIndex(x => x.id === cur.current.id);
    if (i < 0) i = Math.max(0, Math.min(cur.current.i, items.length));
    if (i !== cur.current.i) el.scrollTo({ top: i * el.clientHeight, behavior: 'instant' });
    settle(i);
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rotation, window resize or the browser bar folding: the current publication stays exactly in place.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let height = el.clientHeight;
    const ro = new ResizeObserver(() => {
      if (el.clientHeight === height) return;
      height = el.clientHeight;
      el.scrollTo({ top: cur.current.i * height, behavior: 'instant' });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = (i: number) => {
    const el = box.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: Math.max(0, Math.min(pages - 1, i)) * el.clientHeight, behavior: still ? 'instant' : 'smooth' });
  };

  // A mouse wheel moves by small steps that snapping would pull back, so on the wheel one turn means one
  // publication. Touch screens never come through here: they keep the browser's own scrolling.
  const wheel = useRef({ seen: 0, moved: 0, size: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; // zoom and sideways are left alone
      e.preventDefault();
      const w = wheel.current, now = e.timeStamp, size = Math.abs(e.deltaY);
      // A new turn: after a pause, or a clear new push. The fading tail of a trackpad flick is neither.
      const fresh = now - w.seen > 180 || (now - w.moved > 600 && size >= w.size * 1.5);
      w.seen = now;
      w.size = size;
      if (!fresh || size < 4 || now - w.moved < 350) return;
      w.moved = now;
      go(cur.current.i + Math.sign(e.deltaY));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector('[role=dialog]') || (e.target as HTMLElement).closest?.('input,textarea,select,[role=tablist]')) return;
      const i = cur.current.i;
      const to = e.key === 'ArrowDown' || e.key === 'PageDown' ? i + 1 : e.key === 'ArrowUp' || e.key === 'PageUp' ? i - 1 : e.key === 'Home' ? 0 : null;
      if (to === null) return;
      e.preventDefault();
      go(to);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="focus">
      <div
        className="pager" ref={box} tabIndex={0} role="region" aria-label={t("Publications")}
        onScroll={e => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
          if (i !== cur.current.i) settle(i);
        }}
      >
        {items.map((it, i) => <div className="slide" key={it.id}>{render(it, i, i >= at - 1 && i <= at + 2)}</div>)}
        <div className="slide end">{tail}</div>
      </div>
      <div className="stepper">
        <button className="tool" aria-label={t("Previous publication")} disabled={at <= 0} onClick={() => go(at - 1)}><Icon name="up" /></button>
        <button className="tool" aria-label={t("Next publication")} disabled={at >= pages - 1} onClick={() => go(at + 1)}><Icon name="down" /></button>
      </div>
    </div>
  );
}
