import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../context/PostsContext';
import { usePins } from '../context/BoardsContext';
import { FeedCard, type useItemUI } from './feed';
import { Modal } from './Modal';
import { art } from '../lib/art';
import { coverSrc } from '../lib/cover';
import { likeCount } from '../lib/social';
import { useFriends } from '../lib/friends';
import type { Board, FeedItem } from '../types';
import { t, tn } from '../lib/i18n';

/** Read-only look inside someone's public board. */
export function BoardPeek({ board, onClose }: { board: Board; onClose: () => void }) {
  const { pins, loading } = usePins(board.id);
  return (
    <Modal wide title={board.name} subtitle={board.description || tn('item', board.pinCount)} onClose={onClose}>
      {loading ? <p className="sub">{t("Loading…")}</p> : pins.length === 0 ? <p className="sub">{t("Nothing here yet.")}</p> : (
        <div className="masonry" style={{ marginTop: 12 }}>
          {pins.map(p => (
            <article className="mc" key={p.id}>
              {p.type === 'note' || p.type === 'list'
                ? <div className="note"><span className="eyebrow">{p.type === 'list' ? t("List") : t("Note")}</span><h3 style={{ marginTop: 6 }}>{p.title}</h3><p>{p.type === 'list' ? (p.items ?? []).map(i => `${i.d ? '☑' : '☐'} ${i.t}`).join('\n') : p.note}</p></div>
                : <div className="im" style={{ aspectRatio: `1/${p.ratio}` }}><img src={p.img || art(p.seed, p.motif, 400, Math.round(400 * p.ratio))} alt="" /></div>}
              <div className="body"><p className="ttl">{p.title}</p></div>
            </article>
          ))}
        </div>
      )}
    </Modal>
  );
}

/** What is popular right now: most liked community photos and the biggest public boards. */
export function Explore({ ui }: { ui: ReturnType<typeof useItemUI> }) {
  const { profile } = useAuth();
  const posts = usePosts();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [peek, setPeek] = useState<Board | null>(null);
  const blocked = profile?.blocked ?? [];

  useEffect(() => {
    let off = false;
    const recent = posts.items.slice(0, 30);
    Promise.all(recent.map(async it => [it.id, await likeCount(it.id.replace(/^post_/, ''))] as const))
      .then(e => { if (!off) setCounts(Object.fromEntries(e)); });
    return () => { off = true; };
  }, [posts.items]);

  useEffect(() => {
    let off = false;
    getDocs(query(collection(db, 'boards'), where('visibility', '==', 'public'), limit(100)))
      .then(s => { if (!off) setBoards(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Board, 'id'>) }))); })
      .catch(() => { if (!off) setBoards([]); });
    return () => { off = true; };
  }, []);

  const trending = useMemo<FeedItem[]>(() => {
    if (!counts) return [];
    const week = Date.now() - 7 * 86_400_000;
    return posts.items
      .filter(i => !blocked.includes(i.authorId ?? '') && !(profile?.hidden ?? []).includes(i.id) && new Date(i.date ?? 0).getTime() > week)
      .map(i => ({ i, s: (counts[i.id] ?? 0) * 3 + new Date(i.date ?? 0).getTime() / 1e12 }))
      .sort((a, b) => b.s - a.s).slice(0, 12).map(x => x.i);
  }, [counts, posts.items, blocked.join(','), profile?.hidden.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const popular = useMemo(() => (boards ?? []).filter(b => b.pinCount > 0 && !blocked.includes(b.ownerId)).sort((a, b) => b.pinCount - a.pinCount).slice(0, 12), [boards, blocked.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const owners = useFriends([...new Set(popular.map(b => b.ownerId))]);

  return (
    <>
      <section className="sec">
        <h2>{t("Trending photos")}</h2>
        <p className="sub">{t("The most liked photos from the community this week.")}</p>
        {counts === null ? <p className="sub" style={{ marginTop: 12 }}>{t("Loading…")}</p> : trending.length === 0 ? (
          <div className="empty" style={{ marginTop: 12 }}>{t("No community photos this week yet. Be the first to post one!")}</div>
        ) : (
          <div className="masonry" style={{ marginTop: 12 }}>
            {trending.map(it => <FeedCard key={it.id} item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} onMore={() => ui.more(it)} />)}
          </div>
        )}
      </section>
      <section className="sec">
        <h2>{t("Popular boards")}</h2>
        <p className="sub">{t("Public boards with the most items. Tap one to look inside.")}</p>
        {boards === null ? <p className="sub" style={{ marginTop: 12 }}>{t("Loading…")}</p> : popular.length === 0 ? (
          <div className="empty" style={{ marginTop: 12 }}>{t("No public boards yet. Make one of yours public from the Boards page.")}</div>
        ) : (
          <div className="bgrid" style={{ marginTop: 12 }}>
            {popular.map(b => {
              const o = owners?.find(f => f.id === b.ownerId);
              return (
                <button key={b.id} className="bc" aria-label={t('Open board {name}', { name: b.name })} onClick={() => setPeek(b)}>
                  <div className="cv"><img src={coverSrc(b.cover)} alt="" /><span className="t">{b.name}</span></div>
                  <div className="m"><span>{tn('item', b.pinCount)}</span><span>{o ? '@' + o.username : ''}</span></div>
                </button>
              );
            })}
          </div>
        )}
      </section>
      {peek && <BoardPeek board={peek} onClose={() => setPeek(null)} />}
    </>
  );
}
