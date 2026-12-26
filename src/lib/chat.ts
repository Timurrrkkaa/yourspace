import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, updateDoc, onSnapshot, orderBy, query, where, writeBatch } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';
import { notifyPush } from './push';
import { t } from './i18n';

export interface Chat { id: string; members: string[]; lastMessage: string; lastAt: number; lastFrom: string; reads?: Record<string, number>; typing?: Record<string, number>; status?: 'request' | 'declined'; by?: string }
export interface Share { id: string; title: string; source: string; kind: 'news' | 'post'; url?: string; img?: string }
export interface Message { id: string; from: string; text: string; createdAt: number; img?: string; ratio?: number; audio?: string; dur?: number; edited?: boolean; share?: Share; reactions?: Record<string, string>; replyTo?: { id: string; text: string; from: string } }
export const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];

export const chatIdFor = (a: string, b: string) => [a, b].sort().join('_');

/** Did each of the two add the other? */
export async function isMutual(me: string, other: string) {
  // A private profile that did not add you cannot be read: then you are not friends on both sides.
  const [mine, theirs] = await Promise.all([getDoc(doc(db, 'users', me)), getDoc(doc(db, 'users', other)).catch(() => null)]);
  if (!theirs) return false;
  return !!(mine.data()?.friends ?? []).includes(other) && !!(theirs.data()?.friends ?? []).includes(me);
}

export const acceptRequest = (chatId: string) => updateDoc(doc(db, 'chats', chatId), { status: deleteField(), by: deleteField() });
export const declineRequest = (chatId: string) => updateDoc(doc(db, 'chats', chatId), { status: 'declined' });

/** Sends a message; to someone who has not added you back, the first one goes as a request. */
export async function sendMessage(me: string, other: string, text: string, share?: Share, replyTo?: Message['replyTo']) {
  const id = chatIdFor(me, other);
  const now = Date.now();
  const mine = await getDocs(query(collection(db, 'chats'), where('members', 'array-contains', me)));
  const chat = mine.docs.find(d => d.id === id)?.data() as Chat | undefined;
  let request = false;
  if (chat?.status) {
    if (!(await isMutual(me, other))) throw new Error(t('Waiting for an answer to the message request.'));
    await acceptRequest(id);
  } else if (!chat) request = !(await isMutual(me, other));
  if (request && (share || replyTo)) throw new Error(t('This person has not added you back yet. Send a message first.'));
  const batch = writeBatch(db);
  batch.set(doc(db, 'chats', id), { members: [me, other].sort(), lastMessage: (share ? '🔗 ' : '') + text.slice(0, 120), lastAt: now, lastFrom: me, ...(request ? { status: 'request', by: me } : {}) }, { merge: true });
  const message = request ? doc(db, 'chats', id, 'messages', 'request') : doc(collection(db, 'chats', id, 'messages'));
  batch.set(message, { from: me, text: request ? text.slice(0, 500) : text, createdAt: now, ...(share ? { share } : {}), ...(replyTo ? { replyTo } : {}) });
  await batch.commit();
  void notifyPush(id);
}

export async function markChatRead(chatId: string, uid: string) {
  await updateDoc(doc(db, 'chats', chatId), { [`reads.${uid}`]: Date.now() });
}

export function useChats(uid: string) {
  const [chats, setChats] = useState<Chat[]>([]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(query(collection(db, 'chats'), where('members', 'array-contains', uid)), snap => {
      setChats(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Chat, 'id'>) })).sort((a, b) => b.lastAt - a.lastAt));
    }, e => console.error('chats', e));
  }, [uid]);
  return chats;
}

export function useMessages(chatId: string | null) {
  const [msgs, setMsgs] = useState<Message[]>([]);
  useEffect(() => {
    setMsgs([]);
    if (!chatId) return;
    return onSnapshot(query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'desc'), limit(120)), snap => {
      setMsgs(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) })).reverse());
    }, () => setMsgs([]));
  }, [chatId]);
  return msgs;
}

export async function reactToMessage(chatId: string, msgId: string, uid: string, emoji: string | null) {
  await updateDoc(doc(db, 'chats', chatId, 'messages', msgId), { [`reactions.${uid}`]: emoji ?? deleteField() });
}

let lastTyping = 0;
/** Tells the other person we are typing (throttled; they only trust it for a few seconds). */
export function pingTyping(chatId: string, uid: string) {
  const now = Date.now();
  if (now - lastTyping < 2500) return;
  lastTyping = now;
  updateDoc(doc(db, 'chats', chatId), { [`typing.${uid}`]: now }).catch(e => console.warn('typing not sent', e));
}

export const editMessage = (chatId: string, msgId: string, text: string) => updateDoc(doc(db, 'chats', chatId, 'messages', msgId), { text, edited: true });
/** Deletes one of your messages; when it was the last one, the conversation preview no longer shows its text. */
export async function deleteMessage(chatId: string, msgId: string, wasLast: boolean) {
  await deleteDoc(doc(db, 'chats', chatId, 'messages', msgId));
  if (wasLast) await updateDoc(doc(db, 'chats', chatId), { lastMessage: 'Message deleted' }).catch(() => {});
}
