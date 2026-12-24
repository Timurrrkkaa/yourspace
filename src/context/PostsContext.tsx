import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { MOTIF } from '../data/feed';
import type { Category, FeedItem } from '../types';
import { t } from '../lib/i18n';

interface PostsCtx { ready: boolean; error: string; items: FeedItem[]; byId: (id: string) => FeedItem | undefined; reload: () => void }
const Ctx = createContext<PostsCtx>(null as unknown as PostsCtx);
export const usePosts = () => useContext(Ctx);
export const postIdOf = (itemId: string) => itemId.replace(/^post_/, '');

export function PostsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false); // the first load has finished, well or not

  useEffect(() => {
    let off = false;
    getDocs(query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(100)))
      .then(snap => {
        if (off) return;
        setError('');
        setItems(snap.docs.flatMap(d => {
          const p = d.data();
          if (p.status !== 'approved' || !p.img) return [];
          const cat = p.cat as Category;
          const it: FeedItem = {
            id: `post_${d.id}`, title: p.caption || t('Photo'), cat, kind: 'i', source: `@${p.authorUsername}`,
            ratio: Math.min(1.6, Math.max(0.7, Number(p.ratio) || 1)), seed: d.id, motif: MOTIF[cat] ?? 'orbit', dur: '',
            img: p.img, summary: p.caption || '', date: new Date(p.createdAt).toISOString(), community: true, authorId: p.authorId,
          };
          return [it];
        }));
      })
      .catch(e => { console.error('posts', e); if (!off) setError(e?.code === 'permission-denied' ? 'permission-denied' : 'failed'); })
      .finally(() => { if (!off) setReady(true); });
    return () => { off = true; };
  }, [tick]);

  const reload = useCallback(() => setTick(t => t + 1), []);
  const value = useMemo<PostsCtx>(() => ({ ready, error, items, byId: id => items.find(i => i.id === id), reload }), [ready, items, error, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
