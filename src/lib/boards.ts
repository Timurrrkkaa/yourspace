
import { COVERS } from './cover';
import { trackDownload } from './unsplash';
import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDocs, increment, query,
  updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import type { Board, Cover, FeedItem, Pin } from '../types';
import { t } from './i18n';
import { boardImage } from './boardImage';

export interface BoardInput {
  name: string;
  description: string;
  visibility: 'public' | 'private';
  collaborative: boolean;
  cover: Cover;
}

/** An uploaded cover goes through the same check as any board photo. */
async function checkedCover<T extends { cover?: Cover }>(data: T): Promise<T> {
  if (!data.cover?.img) return data;
  const img = await boardImage(data.cover.img);
  return { ...data, cover: img ? { img } : { seed: 'sw1', motif: 'orbit' as const } };
}

const pinsOf = (boardId: string) => collection(db, 'boards', boardId, 'pins');

export async function createBoardDoc(ownerId: string, data: BoardInput): Promise<string> {
  const ref = await addDoc(collection(db, 'boards'), {
    ...await checkedCover(data),
    ownerId,
    collaborators: [],
    pinCount: 0,
    savedSrc: [],
    createdAt: Date.now(),
  });
  return ref.id;
}

/** A few private starter boards named after the person's interests (so the Boards page is never empty at the start). */
export async function createStarterBoards(ownerId: string, interests: string[]) {
  const picks = (interests.length ? interests : [t('Inspiration'), t('Ideas'), t('To try')]).slice(0, 3);
  for (const [i, name] of picks.entries()) {
    const c = COVERS[(i * 3) % COVERS.length];
    await createBoardDoc(ownerId, { name: interests.length ? `${name} inspiration` : name, description: '', visibility: 'private', collaborative: false, cover: { seed: c.seed, motif: c.motif } });
  }
}

/** Invite / remove friends on one of your boards. */
export const inviteToBoard = (boardId: string, friendId: string) => updateDoc(doc(db, 'boards', boardId), { collaborators: arrayUnion(friendId), collaborative: true });
export const removeFromBoard = (boardId: string, friendId: string) => updateDoc(doc(db, 'boards', boardId), { collaborators: arrayRemove(friendId) });
export const leaveBoard = (boardId: string, uid: string) => updateDoc(doc(db, 'boards', boardId), { collaborators: arrayRemove(uid) });

export const updateBoardDoc = async (id: string, data: Partial<BoardInput>) => updateDoc(doc(db, 'boards', id), { ...await checkedCover(data) });

async function deleteAll(refs: { ref: import('firebase/firestore').DocumentReference }[]) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach(r => batch.delete(r.ref));
    await batch.commit();
  }
}

export async function deleteBoardDoc(id: string) {
  const snap = await getDocs(pinsOf(id));
  await deleteAll(snap.docs);
  await deleteDoc(doc(db, 'boards', id));
}

export async function saveItemToBoard(boardId: string, item: FeedItem) {
  const pinRef = doc(pinsOf(boardId));
  const img = await boardImage(item.img);
  const batch = writeBatch(db);

  const pin = {
    src: item.id,
    title: item.title,
    type: item.kind === 'a' ? 'article' : item.kind === 'v' ? 'video' : 'image',
    url: item.url ?? '',
    note: '',
    img,
    seed: item.seed,
    motif: item.motif,
    ratio: item.ratio,
    source: item.source,
    createdAt: Date.now(),
  };
  batch.set(pinRef, pin);

  batch.update(doc(db, 'boards', boardId), {
    pinCount: increment(1),
    savedSrc: arrayUnion(item.id),
  });

  try { await batch.commit(); } catch (e) {
    // Database rules published before Wikipedia pictures were added refuse them: save the item without its picture.
    if (!img?.startsWith('https://upload.wikimedia.org/') || (e as { code?: string }).code !== 'permission-denied') throw e;
    const again = writeBatch(db);
    again.set(pinRef, { ...pin, img: null });
    again.update(doc(db, 'boards', boardId), { pinCount: increment(1), savedSrc: arrayUnion(item.id) });
    await again.commit();
  }

  // Notify Unsplash only after the photo has been successfully saved.
  trackDownload(item.dl);
}

export async function unsaveItemFromBoard(boardId: string, itemId: string) {
  const snap = await getDocs(query(pinsOf(boardId), where('src', '==', itemId)));
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.delete(d.ref));
  batch.update(doc(db, 'boards', boardId), {
    pinCount: increment(-snap.size),
    savedSrc: arrayRemove(itemId),
  });
  await batch.commit();
}

export async function addPinDoc(boardId: string, pin: Omit<Pin, 'id' | 'createdAt'>) {
  const img = await boardImage(pin.img);
  const batch = writeBatch(db);
  batch.set(doc(pinsOf(boardId)), { ...pin, img, createdAt: Date.now() });
  batch.update(doc(db, 'boards', boardId), { pinCount: increment(1) });
  await batch.commit();
}

export async function deletePinDoc(boardId: string, pin: Pin) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'boards', boardId, 'pins', pin.id));
  batch.update(doc(db, 'boards', boardId), {
    pinCount: increment(-1),
    ...(pin.src ? { savedSrc: arrayRemove(pin.src) } : {}),
  });
  await batch.commit();
}

export const setPinItems = (boardId: string, pinId: string, items: { t: string; d: boolean }[]) =>
  updateDoc(doc(db, 'boards', boardId, 'pins', pinId), { items });

export const setPinNote = (boardId: string, pinId: string, note: string) =>
  updateDoc(doc(db, 'boards', boardId, 'pins', pinId), { note });

export type { Board };


  

/** Swaps the position of two items (the board lists items by date, newest first). */
export async function movePin(boardId: string, a: Pin, b: Pin) {
  const batch = writeBatch(db);
  batch.update(doc(pinsOf(boardId), a.id), { createdAt: b.createdAt });
  batch.update(doc(pinsOf(boardId), b.id), { createdAt: a.createdAt });
  await batch.commit();
}
export const setBoardCover = async (boardId: string, img: string) => {
  const ok = await boardImage(img);
  if (ok) await updateDoc(doc(db, 'boards', boardId), { cover: { img: ok } });
};

export interface PinComment { id: string; authorId: string; authorName: string; text: string; createdAt: number }
export const addPinComment = (boardId: string, pinId: string, c: { authorId: string; authorName: string; text: string }) =>
  addDoc(collection(db, 'boards', boardId, 'pins', pinId, 'comments'), { ...c, authorName: c.authorName.slice(0, 80), createdAt: Date.now() });
export const deletePinComment = (boardId: string, pinId: string, id: string) => deleteDoc(doc(db, 'boards', boardId, 'pins', pinId, 'comments', id));
