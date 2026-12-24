import { collection, deleteDoc, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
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

export async function deleteUserPosts(uid: string) {
  const snap = await getDocs(query(collection(db, 'posts'), where('authorId', '==', uid)));
  for (const d of snap.docs) await deleteDoc(d.ref);
}

/** Everything that belongs to a user outside their profile, boards and photos: push data, presence and their messages. */
export async function deleteUserLeftovers(uid: string) {
  await Promise.allSettled([deleteDoc(doc(db, 'pushSubs', uid)), deleteDoc(doc(db, 'presence', uid)), deleteDoc(doc(db, 'lastSeen', uid))]);
  try {
    const chats = await getDocs(query(collection(db, 'chats'), where('members', 'array-contains', uid)));
    for (const c of chats.docs) {
      const mine = await getDocs(query(collection(db, 'chats', c.id, 'messages'), where('from', '==', uid)));
      await Promise.allSettled(mine.docs.map(m => deleteDoc(m.ref)));
      if (c.get('lastFrom') === uid) await updateDoc(c.ref, { lastMessage: '' }).catch(() => {});
    }
  } catch { /* best effort: do not block account deletion */ }
}

/** Tells another person about something you did (friend added, board invite, like). Best effort, never blocks. */
export const notifyEvent = (type: 'friend' | 'invite' | 'like', to: string, ref?: string) => { void call('/api/event', { type, to, ref }).catch(() => {}); };
