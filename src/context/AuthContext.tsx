import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { markOffline } from '../lib/lastSeen';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { arrayRemove, arrayUnion, doc, FieldPath, increment, onSnapshot, updateDoc } from 'firebase/firestore';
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
    createdAt: d.createdAt ?? 0,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(firebaseConfigured);

  useEffect(() => {
    if (!firebaseConfigured) return;
    let unsubProfile: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, u => {
      unsubProfile?.();
      setUser(u);
      if (!u) { setProfile(null); setLoading(false); return; }
      setLoading(true);
      unsubProfile = onSnapshot(doc(db, 'users', u.uid), snap => {
        setProfile(snap.exists() ? normalize(u.uid, snap.data() as Partial<UserDoc>) : null);
        setLoading(false);
      }, err => { console.error('profile', err); setProfile(null); setLoading(false); });
    });
    return () => { unsubProfile?.(); unsubAuth(); };
  }, []);

  // Remember the language for server notifications (the morning reminder).
  useEffect(() => {
    if (user && profile && profile.lang !== lang) void updateDoc(doc(db, 'users', user.uid), { lang }).catch(() => {});
  }, [user, profile?.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const ref = () => doc(db, 'users', user!.uid);
  const has = (list: string[], id: string) => list.includes(id);

  const value: AuthCtx = {
    configured: firebaseConfigured,
    user, profile, loading,
    patch: data => updateDoc(ref(), data),
    toggleLike: async item => {
      const on = has(profile?.liked ?? [], item.id);
      await updateDoc(ref(), 'liked', on ? arrayRemove(item.id) : arrayUnion(item.id), new FieldPath('catAdj', item.cat), increment(on ? -0.3 : 0.3));
      if (item.community && user) { try { await setPostLike(item.id.replace(/^post_/, ''), user.uid, !on); if (!on && item.authorId && item.authorId !== user.uid) notifyEvent('like', item.authorId, item.id.replace(/^post_/, '')); } catch { /* the private like still counts */ } }
    },
    hideItem: id => updateDoc(ref(), 'hidden', arrayUnion(id)),
    unhideItem: id => updateDoc(ref(), 'hidden', arrayRemove(id)),
    notInterested: item => updateDoc(ref(), 'hidden', arrayUnion(item.id), new FieldPath('catAdj', item.cat), increment(-1.5)),
    undoNotInterested: item => updateDoc(ref(), 'hidden', arrayRemove(item.id), new FieldPath('catAdj', item.cat), increment(1.5)),
    toggleInterest: async cat => {
      const on = has(profile?.interests ?? [], cat);
      await updateDoc(ref(), 'interests', on ? arrayRemove(cat) : arrayUnion(cat));
    },
    logout: async () => { if (auth.currentUser) await markOffline(auth.currentUser.uid); await signOut(auth); },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
