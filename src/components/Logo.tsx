import '@fontsource/sora/600.css';

/** The mark: one point, three directions — Discover, Save, Share. */
export function Mark() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g fill="none" stroke="var(--ac)" strokeWidth="11" strokeLinecap="round">
        <path d="M50 48 L19 12" /><path d="M50 48 L81 12" /><path d="M50 48 L50 90" />
      </g>
      <circle cx="50" cy="48" r="11" fill="var(--ac)" />
    </svg>
  );
}

export function Logo({ big }: { big?: boolean }) {
  return <div className={`logo ${big ? 'big' : ''}`}><Mark />YourSpace</div>;
}
