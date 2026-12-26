import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { markOffline } from '../lib/lastSeen';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { arrayRemove, arrayUnion, deleteField, doc, FieldPath, increment, onSnapshot, runTransaction, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { isPrivateKey, movePrivateData, PRIVATE_KEYS } from '../lib/privateData';
import { setPostLike } from '../lib/social';
import { notifyEvent } from '../lib/posts';
import { auth, db, firebaseConfigured } from '../lib/firebase';
import type { Category, FeedItem, UserDoc } from '../types';
import { lang } from '../lib/i18n';

interface AuthCtx {
  configured: boolean;
  user: User | null;
  profile: UserDoc | null;
  loading: boolean;
  patch: (data: Record<string, unknown>) => Promise<void>;
  toggleLike: (item: FeedItem) => Promise<void>;
  hideItem: (id: string) => Promise<void>;
  unhideItem: (id: string) => Promise<void>;
  notInterested: (item: FeedItem) => Promise<void>;
  seeMore: (item: FeedItem) => Promise<void>;
  undoSeeMore: (item: FeedItem) => Promise<void>;
  setSourceHidden: (source: string, hidden: boolean) => Promise<void>;
  setBoardFavourite: (boardId: string, on: boolean) => Promise<void>;
  undoNotInterested: (item: FeedItem) => Promise<void>;
  toggleInterest: (cat: Category) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

function normalize(uid: string, d: Partial<UserDoc>): UserDoc {
  return {
    uid,
    name: d.name ?? '',
    username: d.username ?? '',
    bio: d.bio ?? '',
    interests: d.interests ?? [],
    city: d.city ?? 'Paris',
    hue: d.hue ?? 265,
    photo: d.photo ?? null,
    private: d.private ?? false,
    hideLastSeen: d.hideLastSeen ?? false,
    lang: d.lang,
    liked: d.liked ?? [],
    bookmarks: d.bookmarks ?? [],
    hidden: d.hidden ?? [],
    catAdj: d.catAdj ?? {},
    reminders: d.reminders ?? [],
    notes: d.notes ?? [],
    friends: d.friends ?? [],
    blocked: d.blocked ?? [],
    hiddenSources: d.hiddenSources ?? [],
    favBoards: d.favBoards ?? [],
    createdAt: d.createdAt ?? 0,
  };
}

type Raw = Record<string, unknown>;
/** 'legacy': the database rules that add private/{uid} are not published yet, so everything stays in the profile. */
type Priv = { data: Raw; exists: boolean; server: boolean } | 'legacy' | null;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [pub, setPub] = useState<{ data: Raw; server: boolean } | null | undefined>(undefined);
  const [priv, setPriv] = useState<Priv>(null);
  const [authReady, setAuthReady] = useState(!firebaseConfigured);

  useEffect(() => {
    if (!firebaseConfigured) return;
    let unsubs: (() => void)[] = [];
    const stop = () => { unsubs.forEach(f => f()); unsubs = []; };
    const unsubAuth = onAuthStateChanged(auth, u => {
      stop();
      setUser(u); setPub(undefined); setPriv(null); setAuthReady(true);
      if (!u) return;
      unsubs = [
        onSnapshot(doc(db, 'users', u.uid), { includeMetadataChanges: true }, snap => {
          setPub(snap.exists() ? { data: snap.data() as Raw, server: !snap.metadata.fromCache && !snap.metadata.hasPendingWrites } : null);
        }, err => { console.error('profile', err); setPub(null); }),
        onSnapshot(doc(db, 'private', u.uid), { includeMetadataChanges: true }, snap => {
          setPriv({ data: (snap.data() ?? {}) as Raw, exists: snap.exists(), server: !snap.metadata.fromCache });
        }, err => { console.error('private', err); setPriv('legacy'); }),
      ];
    });
    return () => { stop(); unsubAuth(); };
  }, []);

  // Move what is still in the profile (older accounts, or a phone still running the previous version).
  const toMove = !!user && !!pub?.server && !!priv && priv !== 'legacy' && priv.server
    && (!priv.exists || PRIVATE_KEYS.some(k => pub.data[k] !== undefined));
  useEffect(() => {
    if (toMove && user) void movePrivateData({ doc, runTransaction, deleteField }, db, user.uid).catch(e => console.error('move private data', e));
  }, [toMove, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const profile = useMemo(() => {
    if (!user || !pub || !priv) return null;
    return normalize(user.uid, { ...pub.data, ...(priv === 'legacy' ? {} : priv.data) } as Partial<UserDoc>);
  }, [user, pub, priv]);
  const loading = !authReady || (!!user && (pub === undefined || (!!pub && !priv)));

  // Remember the language for server notifications (the morning reminder).
  useEffect(() => {
    if (user && profile && profile.lang !== lang) void updateDoc(doc(db, 'users', user.uid), { lang }).catch(() => {});
  }, [user, profile?.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const ref = () => doc(db, 'users', user!.uid);
  const own = () => (priv === 'legacy' ? ref() : doc(db, 'private', user!.uid));
  const patch = async (data: Raw) => {
    const mine = Object.entries(data).filter(([k]) => priv !== 'legacy' && isPrivateKey(k));
    const open = Object.entries(data).filter(([k]) => priv === 'legacy' || !isPrivateKey(k));
    if (!mine.length) return updateDoc(ref(), data);
    const batch = writeBatch(db);
    if (priv !== 'legacy' && priv?.exists) batch.update(own(), Object.fromEntries(mine));
    else batch.set(own(), Object.fromEntries(mine), { merge: true });
    if (open.length) batch.update(ref(), Object.fromEntries(open));
    return batch.commit();
  };
  /** The private document is created by the move above; this covers the first instant before it exists. */
  const ready = () => (priv !== 'legacy' && !priv?.exists ? setDoc(own(), {}, { merge: true }) : Promise.resolve());
  const has = (list: string[], id: string) => list.includes(id);

  const value: AuthCtx = {
    configured: firebaseConfigured,
    user, profile, loading,
    patch,
    toggleLike: async item => {
      const on = has(profile?.liked ?? [], item.id);
      await ready();
      await updateDoc(own(), 'liked', on ? arrayRemove(item.id) : arrayUnion(item.id), new FieldPath('catAdj', item.cat), increment(on ? -0.3 : 0.3));
      if (item.community && user) { try { await setPostLike(item.id.replace(/^post_/, ''), user.uid, !on); if (!on && item.authorId && item.authorId !== user.uid) notifyEvent('like', item.authorId, item.id.replace(/^post_/, '')); } catch { /* the private like still counts */ } }
    },
    hideItem: id => ready().then(() => updateDoc(own(), 'hidden', arrayUnion(id))),
    unhideItem: id => ready().then(() => updateDoc(own(), 'hidden', arrayRemove(id))),
    notInterested: item => ready().then(() => updateDoc(own(), 'hidden', arrayUnion(item.id), new FieldPath('catAdj', item.cat), increment(-1.5))),
    undoNotInterested: item => ready().then(() => updateDoc(own(), 'hidden', arrayRemove(item.id), new FieldPath('catAdj', item.cat), increment(1.5))),
    seeMore: item => ready().then(() => updateDoc(own(), new FieldPath('catAdj', item.cat), increment(1))),
    undoSeeMore: item => ready().then(() => updateDoc(own(), new FieldPath('catAdj', item.cat), increment(-1))),
    setSourceHidden: (source, hidden) => ready().then(() => updateDoc(own(), 'hiddenSources', hidden ? arrayUnion(source) : arrayRemove(source))),
    setBoardFavourite: (id, on) => ready().then(() => updateDoc(own(), 'favBoards', on ? arrayUnion(id) : arrayRemove(id))),
    toggleInterest: async cat => {
      const on = has(profile?.interests ?? [], cat);
      await updateDoc(ref(), 'interests', on ? arrayRemove(cat) : arrayUnion(cat));
    },
    logout: async () => { if (auth.currentUser) await markOffline(auth.currentUser.uid); await signOut(auth); },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
