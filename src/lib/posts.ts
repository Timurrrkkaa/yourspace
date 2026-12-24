import { deleteDoc, doc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { t } from './i18n';

export async function call(path: string, body: unknown) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error(t("Please sign in again."));
  let r: Response;
  try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) }); }
  catch { throw new Error(t("Could not reach the server. Check your connection.")); }
  const d = (await r.json().catch(() => ({}))) as { error?: string; detail?: string };
  if (!r.ok) throw new Error(r.status === 404 ? t("The server is not deployed yet. Try again in a minute.") : (d.error ? d.error + (d.detail ? ` (${d.detail})` : '') : `Error ${r.status}: the server crashed before answering. Check the Vercel logs.`));
  return d;
}

export const publishPost = (p: { image: string; ratio: number; caption: string; cat: string }) => call('/api/post', p) as Promise<{ id?: string; pending?: boolean }>;
export const reportPost = (postId: string) => call('/api/report', { postId });
export const reportUser = (userId: string, reason: string) => call('/api/report-user', { userId, reason });
export interface ReviewItem { id: string; kind: 'pending' | 'reported'; authorId: string; author: string; caption: string; cat: string; img: string; scores: string; createdAt: number }
export const listReviews = async () => ((await call('/api/review', { action: 'list' })) as unknown as { items: ReviewItem[] }).items;
export const reviewAction = (action: 'approve' | 'reject', id: string) => call('/api/review', { action, id });
export const adminRemovePost = (postId: string) => call('/api/review', { action: 'remove', postId });
export const deletePost = (postId: string) => deleteDoc(doc(db, 'posts', postId));

/** Has the server erase everything this person left (see api/event.ts). A large account takes several calls. */
export async function eraseMyData() {
  for (let i = 0; i < 20; i++) {
    const d = (await call('/api/event', { type: 'erase' })) as { done?: boolean };
    if (d.done) return;
  }
  throw new Error('Could not delete the account. Try again.');
}

/** Moderator only: downloads a copy of the data (without private messages) as a file. */
export async function downloadBackup() {
  const docs: unknown[] = [];
  let cursor: unknown = {};
  for (let i = 0; cursor && i < 2000; i++) {
    const d = (await call('/api/event', { type: 'backup', cursor })) as unknown as { docs: unknown[]; next: unknown };
    docs.push(...d.docs);
    cursor = d.next;
  }
  if (cursor) throw new Error('Could not make the backup.');
  const day = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(new Blob([JSON.stringify({ day, docs })], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = `yourspace-backup-${day}.json`; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Tells another person about something you did (friend added, board invite, like). Best effort, never blocks. */
export const notifyEvent = (type: 'friend' | 'invite' | 'like', to: string, ref?: string) => { void call('/api/event', { type, to, ref }).catch(() => {}); };
