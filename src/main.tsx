import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Content-Security-Policy runs in report-only mode first: remember what it would block so we can fix the policy.
document.addEventListener('securitypolicyviolation', e => {
  try {
    const list: string[] = JSON.parse(sessionStorage.getItem('ys_csp') ?? '[]');
    const line = `${e.violatedDirective} → ${e.blockedURI || 'inline'}`;
    if (!list.includes(line)) { list.push(line); sessionStorage.setItem('ys_csp', JSON.stringify(list.slice(-30))); }
  } catch { /* ignore */ }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
