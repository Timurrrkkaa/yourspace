import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Accent = 'violet' | 'magenta' | 'indigo' | 'lilac';

interface Prefs {
  premium: boolean;
  accent: Accent;
  mute: string;
  setPremium: (v: boolean) => void;
  setAccent: (a: Accent) => void;
  setMute: (m: string) => void;
}

const Ctx = createContext<Prefs>(null as unknown as Prefs);
export const usePrefs = () => useContext(Ctx);

const read = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

/**
 * Device-level preferences. The Premium flag here is a DEMO toggle stored locally.
 * In production, Premium must come from a server-verified subscription (Stripe + Cloud Functions).
 */
export function PrefsProvider({ children }: { children: ReactNode }) {
  const [premium, setP] = useState(read('ys.premium', '0') === '1');
  const [accent, setA] = useState<Accent>(read('ys.accent', 'violet') as Accent);
  const [mute, setM] = useState(read('ys.mute', ''));

  useEffect(() => { document.body.dataset.accent = premium ? accent : 'violet'; }, [premium, accent]);

  const value: Prefs = {
    premium, accent, mute,
    setPremium: v => { setP(v); write('ys.premium', v ? '1' : '0'); },
    setAccent: a => { setA(a); write('ys.accent', a); },
    setMute: m => { setM(m); write('ys.mute', m); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
