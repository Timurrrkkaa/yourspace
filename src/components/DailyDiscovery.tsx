import { useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { useToast } from '../context/ToastContext';
import { dailyPick, readStore, setDismissed } from '../lib/discovery';
import { learn, markSeen, personalisationOn, readTaste, restoreTaste, snapshotTaste } from '../lib/rank';
import { errMsg } from '../lib/errors';
import { go } from '../lib/router';
import { BLURB } from '../data/feed';
import { Credit } from './Credit';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { ago, itemArt, useItemUI } from './feed';
import type { Category, FeedItem } from '../types';

export function DailyDiscovery() {
  const { user, profile, notInterested, undoNotInterested } = useAuth();
  const { boards, ready: boardsReady } = useBoards();
  const news = useNews();
  const posts = usePosts();
  const toast = useToast();
  const ui = useItemUI();
  const [menu, setMenu] = useState(false);
  const [change, setChange] = useState(0); // the stored pick was dismissed or restored
  const [noImg, setNoImg] = useState('');
  const before = useRef<string | null>(null);
  const day = new Date().toDateString();
  // Wait for both sources, so the pick of the day is made from everything there is.
  const ready = news.status !== 'loading' && posts.ready && boardsReady;

  const pick = useMemo(() => {
    if (!profile) return undefined;
    const kept = readStore(profile.uid).pick;
    if (!ready) return kept?.day === day ? kept : undefined;
    const find = (id: string) => news.byId(id) ?? posts.byId(id);
    const known = (ids: string[]) => ids.map(find).filter((x): x is FeedItem => !!x);
    const savedIds = [...new Set([...profile.bookmarks, ...boards.flatMap(b => b.savedSrc)])];
    const made = dailyPick({ items: [...posts.items, ...news.items], world: news.world, profile, taste: readTaste(profile.uid), saved: known(savedIds), liked: known(profile.liked), day });
    if (made && made.item.id !== kept?.item.id) markSeen(profile.uid, [made.item.id]); // so the Feed shows other things first
    return made;
    // Liking or saving must not swap today's pick.
  }, [ready, day, profile?.uid, profile?.hidden.length, news.updated, change]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!profile || !user) return null;
  const item = pick?.item;
  const inBoard = !!item && boards.some(b => b.savedSrc.includes(item.id));

  const dismiss = async () => {
    if (!item) return;
    setMenu(false);
    before.current = snapshotTaste(user.uid);
    setDismissed(user.uid, true);
    setChange(c => c + 1);
    try { learn(user.uid, 'less', item); await notInterested(item); }
    catch (e) { setDismissed(user.uid, false); setChange(c => c + 1); toast(errMsg(e, 'Could not save your choice.'), 'error'); }
  };
  const undo = async () => {
    if (!item) return;
    try {
      await undoNotInterested(item);
      if (before.current !== null) restoreTaste(user.uid, before.current);
      setDismissed(user.uid, false); setChange(c => c + 1); toast('Restored', 'ok');
    } catch (e) { toast(errMsg(e, 'Could not undo.'), 'error'); }
  };

  return (
    <section className="sec" aria-labelledby="dd-title">
      <h2 id="dd-title">Daily discovery</h2>
      {!item && (
        <div className="disc empty-disc" role="status">
          {!ready ? <p className="sub">Finding today's discovery…</p>
            : <><p className="sub">{news.status === 'error' ? 'Today’s discovery is not available right now.' : 'Nothing new to suggest today. Come back tomorrow.'}</p>
              {news.status === 'error' && <button className="btn sm" onClick={news.reload}>Try again</button>}</>}
        </div>
      )}
      {item && pick.dismissed && (
        <div className="disc empty-disc" role="status">
          <b>Got it</b>
          <p className="sub">{personalisationOn() ? `You will see less ${item.cat}. ` : 'This one is now hidden. '}A new discovery arrives tomorrow.</p>
          <button className="btn sm" onClick={undo}>Undo</button>
        </div>
      )}
      {item && !pick.dismissed && (
        <article className="disc">
          {item.img && noImg !== item.id && (
            <button className="disc-img" onClick={() => ui.open(item)} tabIndex={-1} aria-hidden="true">
              <img src={itemArt(item, 700)} alt="" referrerPolicy="no-referrer" onError={() => setNoImg(item.id)} />
            </button>
          )}
          <div className="disc-body">
            <div className="row between">
              <p className="eyebrow">{item.cat}</p>
              <button className="ib disc-more" aria-label="More options" aria-haspopup="dialog" onClick={() => setMenu(true)}><Icon name="more" /></button>
            </div>
            <h3>{item.title}</h3>
            <p className="disc-sum">{item.summary && item.summary !== item.title ? item.summary : BLURB[item.cat as Category]}</p>
            <p className="disc-why"><Icon name="compass" size={14} /> <span>{pick.reason}</span></p>
            <p className="srcline"><Credit source={item.source} url={item.url} />{item.date ? ` · ${ago(item.date)}` : ''}</p>
            <div className="disc-acts">
              <button className="btn pri" onClick={() => ui.open(item)}>Open</button>
              <button className="btn" onClick={() => ui.save(item)} aria-label={inBoard ? 'Saved to a board. Change' : 'Save to a board'}>
                <Icon name={inBoard ? 'check' : 'bookmark'} size={16} /> {inBoard ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>
        </article>
      )}
      <button className="lnk disc-feed" onClick={() => go('feed')}>More in Feed</button>
      {menu && item && (
        <Modal title="Options" onClose={() => setMenu(false)}>
          <div className="group">
            <button onClick={() => void dismiss()}><Icon name="ban" /> Not interested</button>
            {item.url && <button onClick={() => { setMenu(false); window.open(item.url, '_blank', 'noopener,noreferrer'); }}><Icon name="ext" /> View original source</button>}
          </div>
          <p className="sub" style={{ marginTop: 12, fontSize: 'var(--t-meta)' }}>“Not interested” shows you less like this.</p>
        </Modal>
      )}
      {ui.modals}
    </section>
  );
}
