import { collection, deleteDoc, doc, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';

async function call(path: string, body: unknown) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Please sign in again.');
  let r: Response;
  try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) }); }
  catch { throw new Error('Could not reach the server. Check your connection.'); }
  const d = (await r.json().catch(() => ({}))) as { error?: string; detail?: string };
  if (!r.ok) throw new Error(r.status === 404 ? 'The server is not deployed yet. Try again in a minute.' : (d.error ? d.error + (d.detail ? ` (${d.detail})` : '') : `Error ${r.status}: the server crashed before answering. Check the Vercel logs.`));
  return d;
}

export const publishPost = (p: { image: string; ratio: number; caption: string; cat: string }) => call('/api/post', p);
export const reportPost = (postId: string) => call('/api/report', { postId });
export const deletePost = (postId: string) => deleteDoc(doc(db, 'posts', postId));

export async function deleteUserPosts(uid: string) {
  const snap = await getDocs(query(collection(db, 'posts'), where('authorId', '==', uid)));
  for (const d of snap.docs) await deleteDoc(d.ref);
}
