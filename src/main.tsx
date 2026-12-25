import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/inter';
import { applyTheme, readTheme } from './lib/theme';
import './index.css';

// Content-Security-Policy (vercel.json): remember what it blocks, shown under Settings, so we can fix the policy.
document.addEventListener('securitypolicyviolation', e => {
  try {
    const list: string[] = JSON.parse(sessionStorage.getItem('ys_csp') ?? '[]');
    const line = `${e.violatedDirective} → ${e.blockedURI || 'inline'}`;
    if (!list.includes(line)) { list.push(line); sessionStorage.setItem('ys_csp', JSON.stringify(list.slice(-30))); }
  } catch { /* ignore */ }
});

applyTheme(readTheme()); // before the first paint, so there is no colour flash

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
