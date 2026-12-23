export type Theme = 'auto' | 'light' | 'dark' | 'mono';

export const readTheme = (): Theme => {
  try {
    const t = localStorage.getItem('ys.theme');
    return t === 'light' || t === 'dark' || t === 'mono' || t === 'auto' ? t : 'dark';
  } catch { return 'dark'; }
};

/** Puts the theme on <html>. Monochrome follows the device's light or dark setting. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const light = window.matchMedia('(prefers-color-scheme: light)').matches;
  const mode = theme === 'light' || theme === 'dark' ? theme : light ? 'light' : 'dark';
  root.dataset.theme = mode;
  if (theme === 'mono') root.dataset.mono = '';
  else delete root.dataset.mono;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'light' ? '#f6f6f4' : theme === 'mono' ? '#0a0a0b' : '#0a0e1a');
}
