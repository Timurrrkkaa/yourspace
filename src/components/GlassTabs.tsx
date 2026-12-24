import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { t } from '../lib/i18n';

interface Props<T extends string> {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  /** A row of filters that scrolls sideways: the drop is picked up from the selected chip, elsewhere the row scrolls. */
  scroll?: boolean;
}

/** Segmented control with the same glass drop as the tab bar: it springs to a tap and can be dragged to another choice. */
export function GlassTabs<T extends string>({ options, value, onChange, label, scroll }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState<{ x: number; w: number } | null>(null); // under the selected choice
  const [drag, setDrag] = useState<{ x: number; w: number; hot: number } | null>(null);
  const start = useRef<{ x: number; id: number } | null>(null);
  const dragged = useRef(false);
  const buttons = () => [...(box.current?.querySelectorAll('button') ?? [])] as HTMLButtonElement[];
  const at = options.findIndex(o => o[0] === value);
  const names = options.map(o => o[1]).join('|');

  useLayoutEffect(() => {
    const measure = () => { const b = buttons()[at]; if (b) setDrop(d => (d && d.x === b.offsetLeft && d.w === b.offsetWidth ? d : { x: b.offsetLeft, w: b.offsetWidth })); };
    measure();
    const el = box.current, b = buttons()[at];
    if (scroll && el && b) { // keep the selected chip in view (without moving the page)
      if (b.offsetLeft < el.scrollLeft) el.scrollTo({ left: b.offsetLeft - 24, behavior: 'smooth' });
      else if (b.offsetLeft + b.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollTo({ left: b.offsetLeft + b.offsetWidth - el.clientWidth + 24, behavior: 'smooth' });
    }
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el); buttons().forEach(x => watch.observe(x));
    return () => watch.disconnect();
  }, [at, names, scroll]); // eslint-disable-line react-hooks/exhaustive-deps

  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget, r = el.getBoundingClientRect();
    if (scroll) { if (e.clientX > r.right - 30) el.scrollLeft += 8; else if (e.clientX < r.left + 30) el.scrollLeft -= 8; }
    const x = e.clientX - r.left + el.scrollLeft;
    const all = buttons();
    let hot = 0;
    all.forEach((b, i) => { if (Math.abs(x - b.offsetLeft - b.offsetWidth / 2) < Math.abs(x - all[hot].offsetLeft - all[hot].offsetWidth / 2)) hot = i; });
    const w = all[hot].offsetWidth;
    const min = all[0].offsetLeft, max = all[all.length - 1].offsetLeft + all[all.length - 1].offsetWidth - w;
    return { x: Math.min(max, Math.max(min, x - w / 2)), w, hot };
  };
  const end = () => { start.current = null; setDrag(null); window.setTimeout(() => { dragged.current = false; }, 50); };
  const shown = drag ?? drop;

  return (
    <div
      ref={box} role="tablist" aria-label={label} className={`gtabs ${scroll ? 'scroll' : ''} ${drag ? 'dragging' : ''}`}
      onPointerDown={e => {
        const b = (e.target as HTMLElement).closest('button');
        if (!e.isPrimary || e.button !== 0 || (scroll && b?.getAttribute('aria-selected') !== 'true')) return;
        start.current = { x: e.clientX, id: e.pointerId }; dragged.current = false;
      }}
      onPointerMove={e => {
        const s = start.current;
        if (!s || s.id !== e.pointerId || (!drag && Math.abs(e.clientX - s.x) < 8)) return;
        if (!drag) e.currentTarget.setPointerCapture(e.pointerId);
        dragged.current = true;
        setDrag(follow(e));
      }}
      onPointerUp={e => { if (drag) onChange(options[follow(e).hot][0]); end(); }}
      onPointerCancel={end}
      onClickCapture={e => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }}
    >
      {shown && <span className="drop" aria-hidden="true" style={{ width: shown.w, transform: `translateX(${shown.x}px)` }}><i key={value} /></span>}
      {options.map(([v, text], i) => (
        <button key={v} type="button" role="tab" aria-selected={value === v} data-hot={drag?.hot === i || undefined} onClick={() => onChange(v)}>{t(text)}</button>
      ))}
    </div>
  );
}
