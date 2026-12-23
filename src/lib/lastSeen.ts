// "Last seen": lastSeen/{uid} = { at }. Only friends of that person can read it (firestore.rules), and when the person
// hides it nothing is stored at all.
import { useEffect, useState } from 'react';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { db } from './firebase';

const EVERY = 60_000;

/** Records that you are here while the app is on screen. Returns the cleanup. */
export function trackLastSeen(uid: string, hidden: boolean): () => void {
  const ref = doc(db, 'lastSeen', uid);
  if (hidden) { void deleteDoc(ref).catch(() => {}); return () => {}; }
  let last = 0;
  const write = (force = false) => {
    if (!force && Date.now() - last < 20_000) return;
    last = Date.now();
    setDoc(ref, { at: serverTimestamp() }).catch(() => {});
  };
  const onShow = () => write(document.visibilityState === 'hidden'); // also note the moment you leave
  if (document.visibilityState === 'visible') write();
  const timer = window.setInterval(() => { if (document.visibilityState === 'visible') write(); }, EVERY);
  document.addEventListener('visibilitychange', onShow);
  window.addEventListener('focus', onShow);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onShow);
    window.removeEventListener('focus', onShow);
  };
}

/** When that person was last here, or null if unknown, hidden or not shared with you. */
export function useLastSeen(uid: string | null): number | null {
  const [seen, setSeen] = useState<{ uid: string; at: number } | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'lastSeen', uid),
      s => { const at = s.data({ serverTimestamps: 'estimate' })?.at as Timestamp | undefined; setSeen(at?.toMillis ? { uid, at: at.toMillis() } : null); },
      () => setSeen(null));
  }, [uid]);
  return seen && seen.uid === uid ? seen.at : null;
}

export function lastSeenText(at: number, now = Date.now()): string {
  if (now - at < EVERY * 2.5) return 'online';
  const d = new Date(at);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = d.toDateString();
  if (day === new Date(now).toDateString()) return `last seen today at ${time}`;
  if (day === new Date(now - 86_400_000).toDateString()) return `last seen yesterday at ${time}`;
  return `last seen ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' as const } : {}) })}`;
}
