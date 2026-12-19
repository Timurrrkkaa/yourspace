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

/** Tell the server to push the message we just wrote. Fire and forget. */
export async function notifyPush(chatId: string) {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/notify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ chatId }) });
  } catch { /* push is best effort */ }
}
