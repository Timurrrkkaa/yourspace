// "Last seen": lastSeen/{uid} = { at, on }. `on` is true while the app is on screen and false once you leave, so closing
// the tab or logging out shows at once. Only friends can read it (firestore.rules); when hidden nothing is stored.
import { useEffect, useState } from 'react';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { t, locale } from './i18n';

const EVERY = 60_000;
/** If the "I left" signal never arrives (battery died, network lost), "online" expires on its own after this. */
const STALE = EVERY * 1.7;

const write = (uid: string, on: boolean) => setDoc(doc(db, 'lastSeen', uid), { at: serverTimestamp(), on }).catch(() => {});

/** Call before signing out: afterwards the rules no longer allow the write. Never blocks for long. */
export const markOffline = (uid: string) => Promise.race([write(uid, false), new Promise<void>(r => setTimeout(r, 1500))]);

/** Records that you are here while the app is on screen. Returns the cleanup. */
export function trackLastSeen(uid: string, hidden: boolean): () => void {
  if (hidden) { void deleteDoc(doc(db, 'lastSeen', uid)).catch(() => {}); return () => {}; }
  const visible = () => document.visibilityState === 'visible';
  let here = visible();
  if (here) void write(uid, true);
  const sync = (next: boolean) => { if (next !== here) { here = next; void write(uid, next); } };
  const onVisibility = () => sync(visible());
  const onLeave = () => sync(false);
  const timer = window.setInterval(() => { if (visible()) { here = true; void write(uid, true); } }, EVERY);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('pageshow', onVisibility);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('pageshow', onVisibility);
  };
}

export interface Seen { at: number; on: boolean }

/** When that person was last here, or null if unknown, hidden or not shared with you. */
export function useLastSeen(uid: string | null): Seen | null {
  const [seen, setSeen] = useState<(Seen & { uid: string }) | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'lastSeen', uid),
      s => {
        const d = s.data({ serverTimestamps: 'estimate' }) as { at?: Timestamp; on?: boolean } | undefined;
        setSeen(d?.at?.toMillis ? { uid, at: d.at.toMillis(), on: d.on === true } : null);
      },
      () => setSeen(null));
  }, [uid]);
  return seen && seen.uid === uid ? seen : null;
}

export function lastSeenText({ at, on }: Seen, now = Date.now()): string {
  if (on && now - at < STALE) return t('online');
  const d = new Date(at);
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const day = d.toDateString();
  if (day === new Date(now).toDateString()) return t('last seen today at {time}', { time });
  if (day === new Date(now - 86_400_000).toDateString()) return t('last seen yesterday at {time}', { time });
  return t('last seen {date}', { date: d.toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' as const } : {}) }) });
}
