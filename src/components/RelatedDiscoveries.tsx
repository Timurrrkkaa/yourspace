import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { related } from '../lib/related';
import { uniqueStories } from '../lib/dedupe';
import { t } from '../lib/i18n';
import { FeedCard, useItemUI } from './feed';
import { Masonry } from './Masonry';
import type { Board, Pin } from '../types';

export function RelatedDiscoveries({ board, pins }: { board: Board; pins: Pin[] }) {
  const { profile } = useAuth();
  const news = useNews();
  const posts = usePosts();
  const ui = useItemUI();
  const items = useMemo(() => {
    if (!profile) return [];
    const pool = [...posts.items, ...news.items].filter(i => !profile.hidden.includes(i.id) && !profile.hiddenSources.includes(i.source) && !(i.authorId && profile.blocked.includes(i.authorId)));
    return related(board, pins, uniqueStories(pool), id => news.byId(id) ?? posts.byId(id));
  }, [board, pins, news.items, posts.items, profile]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {items.length > 0 && (
        <section className="sec" aria-labelledby="rel-title">
          <h2 id="rel-title">{t("Ideas close to this board")}</h2>
          <p className="sub" style={{ margin: '2px 0 12px' }}>{t("Only suggestions. Nothing is added unless you save it.")}</p>
          <Masonry items={items} render={it => <FeedCard key={it.id} item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} onMore={() => ui.more(it)} />} />
        </section>
      )}
      {ui.modals}
    </>
  );
}
