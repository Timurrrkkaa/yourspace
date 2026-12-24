import { useEffect, useState } from 'react';
import '@fontsource/sora/600.css';
import { t } from '../lib/i18n';

const MIN_MS = 2800;

/** Opening animation: a dot, three lines that grow from it into a Y, then "your space" written by hand. */
export function Splash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const [minPassed, setMinPassed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setMinPassed(true), MIN_MS); return () => window.clearTimeout(t); }, []);
  useEffect(() => {
    if (!(ready && minPassed)) return;
    setLeaving(true);
    const t = window.setTimeout(onDone, 450);
    return () => window.clearTimeout(t);
  }, [ready, minPassed, onDone]);

  return (
    <div className={`splash ${leaving ? 'out' : ''}`} role="status" aria-label={t("Loading YourSpace")}>
      <svg className="splash-y" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id="spg" gradientUnits="userSpaceOnUse" x1="14" y1="8" x2="86" y2="96"><stop offset="0" stopColor="var(--soft)" /><stop offset="1" stopColor="var(--ac)" /></linearGradient>
        </defs>
        <g fill="none" stroke="url(#spg)" strokeWidth="5" strokeLinecap="round">
          <path className="ln l1" d="M50 48 L19 12" pathLength="1" />
          <path className="ln l2" d="M50 48 L81 12" pathLength="1" />
          <path className="ln l3" d="M50 48 L50 93" pathLength="1" />
        </g>
        <circle className="dot" cx="50" cy="48" r="5.5" fill="url(#spg)" />
      </svg>
      <div className="splash-word" aria-hidden="true"><span>{t("your space")}</span></div>
      <span className="sr-only">{t("Loading…")}</span>
    </div>
  );
}
