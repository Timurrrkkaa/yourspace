import { arrayUnion, doc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export const pushSupported = () => !!VAPID && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function key(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

export type PushStatus = 'unconfigured' | 'unsupported' | 'denied' | 'off' | 'on';

/** The conversation currently on screen (set by the Messages page); the service worker asks about it. */
let viewingChat: string | null = null;
export const setViewingChat = (id: string | null) => { viewingChat = id; };

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.onmessage = e => {
    if (e.data?.type !== 'viewing?' || !e.ports[0]) return;
    e.ports[0].postMessage(!!viewingChat && viewingChat === e.data.tag && document.visibilityState === 'visible' && document.hasFocus());
  };
}

/** What is the state of push on this device? */
export async function pushStatus(): Promise<PushStatus> {
  if (!VAPID) return 'unconfigured';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

/** Ask permission, subscribe this device and save the subscription so friends' messages can reach it. */
export async function enablePush(uid: string): Promise<'granted' | 'denied' | 'default'> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted' || !pushSupported()) return perm;
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(VAPID!) }));
  await setDoc(doc(db, 'pushSubs', uid), { subs: arrayUnion(JSON.stringify(sub.toJSON())) }, { merge: true });
  return perm;
}

/** Ask the server to push a test notification to this user's own devices; returns a readable result. */
export async function testPush(): Promise<string> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) return 'Not signed in.';
  const r = await fetch('/api/notify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ test: true }) });
  if (r.status === 503) return 'Server: push keys are missing in Vercel (VAPID_PRIVATE_KEY / VITE_VAPID_PUBLIC_KEY / Firebase vars). Add them, then Redeploy.';
  if (r.status === 404) return 'Server: /api/notify not found. The last deployment may have failed.';
  if (!r.ok) return `Server error ${r.status}.`;
  const d = (await r.json()) as { saved: number; sent: number; errors: string[] };
  if (d.saved === 0) return 'No subscription saved in Firebase for you. Publish the latest firestore.rules, then turn notifications off and on again.';
  if (d.sent === 0) return `Push was refused by the browser service (${d.errors.join(', ') || 'unknown'}). Click Turn on again.`;
  return `Sent to ${d.sent} device(s). If nothing shows, check macOS/Windows notification settings and Focus mode.`;
}

/** Tell the server to push the message we just wrote. Fire and forget. */
export async function notifyPush(chatId: string) {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/notify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ chatId }) });
  } catch { /* push is best effort */ }
}
