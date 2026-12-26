import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { t } from '../lib/i18n';

interface Props { title?: ReactNode; subtitle?: ReactNode; wide?: boolean; top?: boolean; onClose: () => void; children: ReactNode }

/** Open dialogs, newest last: only the top one reacts to the keyboard. */
const stack: HTMLElement[] = [];
const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]):not([hidden]),select,textarea,audio,[tabindex]:not([tabindex="-1"])';

export function Modal({ title, subtitle, wide, top, onClose, children }: Props) {
  // On a phone the window is a bottom sheet: pull it down to close it.
  const sheet = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const titleId = useId();
  // Noted while rendering, before an autofocused field inside the dialog takes the focus.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);

  // Keyboard and screen readers: focus moves into the dialog, stays there, and returns where it was.
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    stack.push(el);
    document.documentElement.style.overflow = 'hidden'; // the page behind does not scroll
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== el) return;
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return;
      const all = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === first || at === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(el), 1);
      if (!stack.length) document.documentElement.style.overflow = '';
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);
  // iPhone does not shrink the page when the keyboard opens, so the bottom of a window (its buttons) would sit under it.
  useEffect(() => {
    const vv = window.visualViewport, el = sheet.current, ov = el?.parentElement;
    if (!vv || !el || !ov) return;
    let up = false;
    const fit = () => {
      if (vv.scale > 1.05) return; // pinch zoom is left alone
      const kb = window.innerHeight - vv.height > 140;
      ov.classList.toggle('kb', kb);
      ov.style.top = kb ? `${vv.offsetTop}px` : '';
      ov.style.height = kb ? `${vv.height}px` : '';
      // Once, as the keyboard arrives: bring the field being typed in into view.
      if (kb && !up && el.contains(document.activeElement)) document.activeElement?.scrollIntoView({ block: 'nearest' });
      up = kb;
    };
    fit();
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);
  useEffect(() => {
    const el = sheet.current;
    if (!el || top) return;
    let s: { x: number; y: number; dy: number; on: boolean } | null = null;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      const typing = (e.target as HTMLElement).closest('input,textarea,select,audio');
      s = e.touches.length === 1 && el.scrollTop <= 0 && !typing && window.matchMedia('(max-width:600px)').matches ? { x: t.clientX, y: t.clientY, dy: 0, on: false } : null;
    };
    const move = (e: TouchEvent) => {
      if (!s) return;
      const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
      if (!s.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy <= 0 || Math.abs(dx) > dy) { s = null; return; }
        s.on = true; el.style.transition = 'none';
      }
      e.preventDefault();
      s.dy = Math.max(0, dy);
      el.style.transform = `translateY(${s.dy}px)`;
    };
    const end = () => {
      const d = s; s = null;
      if (!d?.on) return;
      el.style.transition = 'transform .25s cubic-bezier(.2,.8,.3,1)';
      if (d.dy > 110) { el.style.transform = 'translateY(100%)'; window.setTimeout(() => close.current(), 180); }
      else el.style.transform = '';
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [top]);

  return createPortal(
    <div className={`ov ${top ? 'top' : ''}`} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={sheet} className={`md ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : t("Details")} tabIndex={-1} style={{ position: 'relative' }}>
        <i className="grab" aria-hidden="true" />
        <div className="mh">
          <h2 id={titleId}>{title}</h2>
          <button className="ib" onClick={onClose} aria-label={t("Close")}><Icon name="x" /></button>
        </div>
        {subtitle && <p className="sub" style={{ marginBottom: 6 }}>{subtitle}</p>}
        {children}
      </div>
    </div>,
    document.body,
  );
}
