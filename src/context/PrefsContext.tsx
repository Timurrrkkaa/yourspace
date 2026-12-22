import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { applyTheme, readTheme, type Theme } from '../lib/theme';

export type { Theme };

interface Prefs {
  premium: boolean;
  mute: string;
  theme: Theme;
  setTheme: (t: Theme) => void;
  setPremium: (v: boolean) => void;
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
  const [theme, setT] = useState<Theme>(readTheme);
  const [mute, setM] = useState(read('ys.mute', ''));

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => applyTheme(theme);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  const value: Prefs = {
    premium, mute, theme,
    setTheme: t => { setT(t); write('ys.theme', t); },
    setPremium: v => { setP(v); write('ys.premium', v ? '1' : '0'); },
    setMute: m => { setM(m); write('ys.mute', m); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
