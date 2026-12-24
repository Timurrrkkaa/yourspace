import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { tx } from '../lib/i18n';

type Kind = 'ok' | 'error';
type Action = { label: string; run: () => void };
const Ctx = createContext<(msg: string, kind?: Kind, action?: Action) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; kind?: Kind; action?: Action } | null>(null);
  const timer = useRef<number>();
  const show = useCallback((msg: string, kind?: Kind, action?: Action) => {
    setT({ msg, kind, action });
    // A short tap on phones that allow it (Android; iPhone Safari does not).
    if (kind === 'ok' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(10);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setT(null), action ? 6000 : kind === 'error' ? 4500 : 2600);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {t && (
        <div className="toast" role={t.kind === 'error' ? 'alert' : 'status'}>
          {t.kind && <Icon name={t.kind === 'ok' ? 'check' : 'ban'} size={16} />}<span>{tx(t.msg)}</span>
          {t.action && <button className="lnk toast-act" onClick={() => { const a = t.action!; setT(null); a.run(); }}>{tx(t.action.label)}</button>}
        </div>
      )}
    </Ctx.Provider>
  );
}
