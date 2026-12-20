import { collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { call } from './posts';

export interface Comment { id: string; authorId: string; authorName: string; authorUsername: string; text: string; createdAt: number }

/** Public like on a community photo (one document per person). */
export const setPostLike = (postId: string, uid: string, on: boolean) =>
  on ? setDoc(doc(db, 'posts', postId, 'likes', uid), { at: Date.now() }) : deleteDoc(doc(db, 'posts', postId, 'likes', uid));

export async function likeCount(postId: string): Promise<number> {
  try { return (await getCountFromServer(collection(db, 'posts', postId, 'likes'))).data().count; } catch { return 0; }
}
export async function iLike(postId: string, uid: string): Promise<boolean> {
  try { return (await getDoc(doc(db, 'posts', postId, 'likes', uid))).exists(); } catch { return false; }
}

export async function listComments(postId: string): Promise<Comment[]> {
  const snap = await getDocs(query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'), limit(80)));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Comment, 'id'>) }));
}
export const postComment = (postId: string, text: string) => call('/api/comment', { postId, text });
export const deleteComment = (postId: string, id: string) => deleteDoc(doc(db, 'posts', postId, 'comments', id));
