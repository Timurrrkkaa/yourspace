import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { art } from '../lib/art';
import { go } from '../lib/router';
import { Icon } from './Icon';
import { State } from './States';
import { SkeletonCards } from './Skeleton';
import type { FeedItem, Pin } from '../types';
import { t } from '../lib/i18n';

type Saved = Pin & { boardId: string; boardName: string };

/** Everything saved from the app into your own boards, newest first, each shown once. */
export function SavedItems({ open }: { open: (item: FeedItem) => void }) {
  const { user } = useAuth();
  const { boards, ready } = useBoards();
  const news = useNews();
  const posts = usePosts();
  const [list, setList] = useState<Saved[] | null>(null);
  const [failed, setFailed] = useState(false);
  const own = boards.filter(b => b.ownerId === user?.uid && b.savedSrc.length);
  const key = own.map(b => `${b.id}:${b.pinCount}:${b.name}`).join('|');

  useEffect(() => {
    if (!ready) return;
    let off = false;
    setFailed(false);
    Promise.all(own.map(async b => (await getDocs(collection(db, 'boards', b.id, 'pins'))).docs
      .map(d => ({ ...(d.data() as Omit<Pin, 'id'>), id: d.id, boardId: b.id, boardName: b.name }))))
      .then(all => {
        if (off) return;
        const seen = new Set<string>();
        setList(all.flat().sort((a, b) => b.createdAt - a.createdAt).filter(p => !!p.src && !seen.has(p.src) && !!seen.add(p.src)));
      })
      .catch(() => { if (!off) setFailed(true); });
    return () => { off = true; };
  }, [ready, key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <State error icon="ban" title={t("Could not load your saved items")} text={t("Check your connection and open this tab again.")} />;
  if (!list) return <SkeletonCards n={4} />;
  if (!list.length) return <State icon="bookmark" title={t("Nothing saved yet")} text={t("Tap Save on something in your Feed and it shows up here.")}><button className="btn" onClick={() => go('feed')}>{t("Open Feed")}</button></State>;
  return (
    <div className="masonry">
      {list.map(p => {
        const item = news.byId(p.src!) ?? posts.byId(p.src!);
        return (
          <article className="mc" key={p.id}>
            <button className="im" style={{ aspectRatio: `1/${p.ratio}` }} aria-label={t('Open {title}', { title: p.title })} onClick={() => (item ? open(item) : go('boards', p.boardId))}>
              <img src={p.img || art(p.seed, p.motif, 400, Math.round(400 * p.ratio))} alt="" loading="lazy" referrerPolicy="no-referrer" />
            </button>
            <div className="body">
              <p className="ttl">{p.title}</p>
              <button className="meta lnk" style={{ display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }} onClick={() => go('boards', p.boardId)}><Icon name="bookmark" size={12} /> {p.boardName}</button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
