import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Theme = 'dark' | 'light' | 'auto';
export type Accent = 'violet' | 'magenta' | 'indigo' | 'lilac';

interface Prefs {
  premium: boolean;
  accent: Accent;
  mute: string;
  theme: Theme;
  setTheme: (t: Theme) => void;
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
  const [theme, setT] = useState<Theme>(read('ys.theme', 'dark') as Theme);
  const [mute, setM] = useState(read('ys.mute', ''));

  useEffect(() => { document.body.dataset.accent = accent; }, [accent]);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'auto' ? (mq.matches ? 'light' : 'dark') : theme; };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  const value: Prefs = {
    premium, accent, mute, theme,
    setTheme: t => { setT(t); write('ys.theme', t); },
    setPremium: v => { setP(v); write('ys.premium', v ? '1' : '0'); },
    setAccent: a => { setA(a); write('ys.accent', a); },
    setMute: m => { setM(m); write('ys.mute', m); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
