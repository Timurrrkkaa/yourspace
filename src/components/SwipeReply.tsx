import { useRef, type ReactNode, type TouchEvent } from 'react';
import { Icon } from './Icon';

const TRIGGER = 56; // how far to drag before releasing means "reply"
const MAX = 80;

/** Swipe a message to the right to reply to it, like in other messaging apps. Vertical scrolling is untouched. */
export function SwipeReply({ onReply, children }: { onReply: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const g = useRef<{ x: number; y: number; dir: '' | 'h' | 'v'; dx: number } | null>(null);

  const draw = (dx: number) => {
    const el = box.current;
    if (!el) return;
    el.style.setProperty('--dx', `${dx}px`);
    el.style.setProperty('--p', String(Math.min(1, dx / TRIGGER)));
  };
  const start = (e: TouchEvent) => {
    const t = e.touches[0];
    // The screen edge belongs to the phone's "back" gesture, and the audio player needs its own dragging.
    if (e.touches.length > 1 || t.clientX < 24 || (e.target as HTMLElement).closest('audio')) return;
    g.current = { x: t.clientX, y: t.clientY, dir: '', dx: 0 };
  };
  const move = (e: TouchEvent) => {
    const s = g.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
    if (!s.dir && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      s.dir = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.3 ? 'h' : 'v';
      if (s.dir === 'h') box.current?.classList.add('dragging');
    }
    if (s.dir !== 'h') return;
    s.dx = Math.max(0, Math.min(MAX, dx));
    draw(s.dx);
  };
  const end = (cancelled: boolean) => {
    const s = g.current;
    g.current = null;
    box.current?.classList.remove('dragging');
    draw(0);
    if (!cancelled && s?.dir === 'h' && s.dx >= TRIGGER) onReply();
  };

  return (
    <div className="swipe" ref={box} onTouchStart={start} onTouchMove={move} onTouchEnd={() => end(false)} onTouchCancel={() => end(true)}>
      <span className="swipe-ic" aria-hidden="true"><Icon name="back" size={16} /></span>
      {children}
    </div>
  );
}
