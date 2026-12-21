import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

interface Props { title?: ReactNode; subtitle?: ReactNode; wide?: boolean; top?: boolean; onClose: () => void; children: ReactNode }

export function Modal({ title, subtitle, wide, top, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className={`ov ${top ? 'top' : ''}`} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`md ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" style={{ position: 'relative' }}>
        <div className="mh">
          <h2>{title}</h2>
          <button className="ib" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        {subtitle && <p className="sub" style={{ marginBottom: 6 }}>{subtitle}</p>}
        {children}
      </div>
    </div>,
    document.body,
  );
}
