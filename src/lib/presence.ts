import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * While a conversation is on screen (window visible and focused) we write presence/{uid} = { chat, at }
 * every 20 s. The push server skips the notification when the recipient is looking at that very chat.
 */
export function trackPresence(uid: string, chatId: string): () => void {
  const ref = doc(db, 'presence', uid);
  const active = () => document.visibilityState === 'visible' && document.hasFocus();
  const write = (chat: string | null) => { setDoc(ref, { chat, at: Date.now() }).catch(() => {}); };
  const sync = () => write(active() ? chatId : null);
  sync();
  const timer = window.setInterval(() => { if (active()) write(chatId); }, 20_000);
  window.addEventListener('focus', sync);
  window.addEventListener('blur', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', sync);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', sync);
    window.removeEventListener('blur', sync);
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pagehide', sync);
    write(null);
  };
}
