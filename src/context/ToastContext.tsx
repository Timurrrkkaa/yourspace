import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';

type Kind = 'ok' | 'error';
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; kind?: Kind } | null>(null);
  const timer = useRef<number>();
  const show = useCallback((msg: string, kind?: Kind) => {
    setT({ msg, kind });
    // A short tap on phones that allow it (Android; iPhone Safari does not).
    if (kind === 'ok' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(10);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setT(null), kind === 'error' ? 4500 : 2600);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {t && (
        <div className="toast" role={t.kind === 'error' ? 'alert' : 'status'}>
          {t.kind && <Icon name={t.kind === 'ok' ? 'check' : 'ban'} size={16} />}<span>{t.msg}</span>
        </div>
      )}
    </Ctx.Provider>
  );
}
