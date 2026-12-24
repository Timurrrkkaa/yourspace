import { PhotoViewer } from './PhotoViewer';
import { useState, type ReactNode, useEffect, useRef } from 'react';
import { errMsg } from '../lib/errors';
import { art } from '../lib/art';
import { hash } from '../lib/hash';
import { learn, readTaste, whyShown } from '../lib/rank';
import { BLURB } from '../data/feed';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { useToast } from '../context/ToastContext';
import { COVERS, coverSrc } from '../lib/cover';
import { adminRemovePost, reportPost } from '../lib/posts';
import { isAdmin } from '../lib/admin';
import { postIdOf } from '../context/PostsContext';
import { createBoardDoc, saveItemToBoard, unsaveItemFromBoard } from '../lib/boards';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { Credit } from './Credit';
import { PostSocial } from './PostSocial';
import { SendToFriend } from './SendToFriend';
import type { FeedItem } from '../types';

// Unsplash serves 1080 px by default: ask for a lighter file so pictures appear quickly on a phone.
const light = (url: string) => (url.startsWith('https://images.unsplash.com/') ? url.replace(/([?&]w=)1080\b/, '$1700') : url);
export const itemArt = (it: FeedItem, w = 400) => (it.img ? light(it.img) : '') || art(it.seed, it.motif, w, Math.round(w * it.ratio));
const fallback = (it: FeedItem) => (e: React.SyntheticEvent<HTMLImageElement>) => {
  const el = e.currentTarget;
  if (el.dataset.fb) return;
  el.dataset.fb = '1';
  el.src = art(it.seed, it.motif, 400, Math.round(400 * it.ratio));
};
export function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${Math.max(1, m)} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

interface CardProps {
  item: FeedItem;
  onOpen: () => void;
  onSave: () => void;
  onShare: () => void;
  onMore?: () => void;
}

export function FeedCard({ item, onOpen, onSave, onShare, onMore }: CardProps) {
  const { user, profile, toggleLike, toggleBookmark } = useAuth();
  const liked = !!profile?.liked.includes(item.id);
  const saved = !!profile?.bookmarks.includes(item.id);
  // On photos a double tap likes; a single tap still opens, after a short wait for the second one.
  const isPhoto = item.kind === 'i' || !!item.community;
  const waiting = useRef(0);
  const [burst, setBurst] = useState(0);
  useEffect(() => () => window.clearTimeout(waiting.current), []);
  const tap = () => {
    if (!isPhoto) return onOpen();
    if (waiting.current) {
      window.clearTimeout(waiting.current); waiting.current = 0;
      setBurst(b => b + 1);
      if (!liked) { learn(user?.uid, 'like', item); void toggleLike(item); }
      return;
    }
    waiting.current = window.setTimeout(() => { waiting.current = 0; onOpen(); }, 260);
  };
  return (
    <article className="mc" data-id={item.id}>
      <div className="im" role="button" tabIndex={0} aria-label={`Open ${item.title}`} style={{ aspectRatio: `1/${item.ratio}` }}
        onClick={tap} onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}>
        <img src={itemArt(item)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={fallback(item)} />
        {burst > 0 && <span key={burst} className="burst" aria-hidden="true"><Icon name="heart" size={64} /></span>}
        {item.kind === 'v' && <span className="play"><span><Icon name="play" size={20} /></span></span>}
        <span className="badge">{item.kind === 'v' ? `${item.dur} · ` : ''}{item.cat}</span>
      </div>
      <button className="btn pri sm savebtn" onClick={onSave}>Save</button>
      <div className="body">
        <button className="ttl" onClick={onOpen}>{item.title}</button>
        <p className="meta"><Credit source={item.source} url={item.url} />{item.date ? ' · ' + ago(item.date) : ''}</p>
      </div>
      <div className="acts">
        <button className={`ib heart ${liked ? 'on' : ''}`} aria-pressed={liked} aria-label="Like" onClick={() => { if (!liked) learn(user?.uid, 'like', item); void toggleLike(item); }}><Icon name="heart" /></button>
        <button className={`ib ${saved ? 'on' : ''}`} aria-pressed={saved} aria-label="Bookmark" onClick={() => { if (!saved) learn(user?.uid, 'save', item); void toggleBookmark(item.id); }}><Icon name="bookmark" /></button>
        <button className="ib" aria-label="Share" onClick={onShare}><Icon name="share" /></button>
        {onMore && <button className="ib" style={{ marginLeft: 'auto' }} aria-label="More options" onClick={onMore}><Icon name="more" /></button>}
      </div>
    </article>
  );
}

function ItemModal({ item, onClose, onSave, onShare }: { item: FeedItem; onClose: () => void; onSave: () => void; onShare: () => void }) {
  const { user, profile, toggleLike, toggleBookmark, hideItem } = useAuth();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const [full, setFull] = useState('');
  const report = async () => {
    try { await reportPost(postIdOf(item.id)); await hideItem(item.id); toast('Thanks, the photo was reported and hidden for you.'); onClose(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Could not report.', 'error'); }
  };
  const liked = !!profile?.liked.includes(item.id);
  const saved = !!profile?.bookmarks.includes(item.id);
  return (
    <Modal wide title={item.cat} onClose={onClose}>
      <button type="button" className="hero zoom" style={{ marginTop: 10 }} aria-label="View full screen" onClick={e => setFull((e.currentTarget.querySelector('img') as HTMLImageElement).src)}><img src={item.img || art(item.seed, item.motif, 600, 520)} alt="" referrerPolicy="no-referrer" onError={fallback(item)} /></button>
      {full && <PhotoViewer src={full} alt={item.title} onClose={() => setFull('')} onLike={() => { if (!liked) { learn(user?.uid, 'like', item); void toggleLike(item); } }} />}
      <h2 style={{ fontSize: 'var(--t-title)' }}>{item.title}</h2>
      <p className="sub" style={{ margin: '6px 0 10px' }}><Credit source={item.source} url={item.url} />{item.date ? ' · ' + ago(item.date) : ''}</p>
      <p>{item.summary || BLURB[item.cat]}</p>
      <div className="row wrap" style={{ marginTop: 18 }}>
        <button className="btn pri" onClick={onSave}><Icon name="plus" size={16} /> Save to board</button>
        <button className="btn" onClick={() => setSending(true)}><Icon name="send" size={16} /> Send to a friend</button>
        {item.url && <button className="btn" onClick={() => window.open(item.url, '_blank', 'noopener,noreferrer')}><Icon name="ext" size={16} /> {item.kind === 'i' ? (item.source.endsWith('Unsplash') ? 'Photographer on Unsplash' : 'View on Pexels') : 'Read the article'}</button>}
        {item.community && item.authorId !== user?.uid && <button className="btn" onClick={report}><Icon name="ban" size={16} /> Report</button>}
        <button className={`ib heart ${liked ? 'on' : ''}`} aria-pressed={liked} aria-label="Like" onClick={() => { if (!liked) learn(user?.uid, 'like', item); void toggleLike(item); }}><Icon name="heart" /></button>
        <button className={`ib ${saved ? 'on' : ''}`} aria-pressed={saved} aria-label="Bookmark" onClick={() => { if (!saved) learn(user?.uid, 'save', item); void toggleBookmark(item.id); }}><Icon name="bookmark" /></button>
        <button className="ib" aria-label="Share" onClick={onShare}><Icon name="share" /></button>
      </div>
      {item.community && <PostSocial item={item} />}
    </Modal>
  );
}

function SaveSheet({ item, onClose }: { item: FeedItem; onClose: () => void }) {
  const { user } = useAuth();
  const { boards } = useBoards();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');

  async function toggle(id: string, bName: string, on: boolean) {
    setBusy(id);
    try {
      if (on) { await unsaveItemFromBoard(id, item.id); toast(`Removed from ${bName}`); }
      else { await saveItemToBoard(id, item); learn(user?.uid, 'save', item); toast(`Saved to ${bName}`); }
    } catch (e) { toast(errMsg(e, 'Could not update the board. Please try again.'), 'error'); } finally { setBusy(null); }
  }

  async function create() {
    const n = name.trim();
    if (!n || !user) return;
    setBusy('new');
    try {
      const id = await createBoardDoc(user.uid, { name: n, description: '', visibility: 'private', collaborative: false, cover: COVERS[hash(n) % COVERS.length] });
      await saveItemToBoard(id, item);
      learn(user?.uid, 'save', item);
      toast(`Saved to new board “${n}”`);
      onClose();
    } catch (e) { toast(errMsg(e, 'Could not create the board. Please try again.'), 'error'); setBusy(null); }
  }

  return (
    <Modal title="Save to board" onClose={onClose}>
      <div className="row" style={{ margin: '12px 0' }}>
        <img src={itemArt(item, 120)} alt="" style={{ width: 52, height: 52, borderRadius: 'var(--r)', objectFit: 'cover' }} />
        <b>{item.title}</b>
      </div>
      {boards.map(b => {
        const on = b.savedSrc.includes(item.id);
        return (
          <button key={b.id} className="sr" disabled={busy === b.id} onClick={() => toggle(b.id, b.name, on)}>
            <img src={coverSrc(b.cover, 120, 120)} alt="" />
            <span className="grow"><b>{b.name}</b><br /><span className="sub">{b.pinCount} items · {b.visibility}</span></span>
            <span className={`btn sm ${on ? 'pri' : ''}`}>{on ? <><Icon name="check" size={14} /> Saved</> : 'Save'}</span>
          </button>
        );
      })}
      <form className="row" style={{ marginTop: 14 }} onSubmit={e => { e.preventDefault(); create(); }}>
        <input className="input" placeholder="New board name" maxLength={40} aria-label="New board name" value={name} onChange={e => setName(e.target.value)} />
        <button className="btn pri sm" disabled={busy === 'new'}>Create</button>
      </form>
    </Modal>
  );
}

function MoreSheet({ item, onClose }: { item: FeedItem; onClose: () => void }) {
  const { user, profile, hideItem, notInterested, toggleInterest } = useAuth();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const follows = !!profile?.interests.includes(item.cat);
  const act = (fn: () => Promise<void>, msg: string) => async () => { onClose(); try { await fn(); toast(msg); } catch (e) { toast(errMsg(e, 'Something went wrong.'), 'error'); } };
  return (
    <Modal title="Options" onClose={onClose}>
      {profile && user && <p className="sub" style={{ margin: '8px 10px 4px' }}><b>Why you see this:</b> {whyShown(item, profile, readTaste(user.uid))}</p>}
      <div style={{ marginTop: 8 }}>
        <button className="sr" onClick={() => setSending(true)}><Icon name="send" /><span className="grow"><b>Send to a friend</b></span></button>
        <button className="sr" onClick={act(() => { learn(user?.uid, 'hide', item); return hideItem(item.id); }, 'Post hidden')}><Icon name="eyeoff" /><span className="grow"><b>Hide this post</b></span></button>
        <button className="sr" onClick={act(() => { learn(user?.uid, 'less', item); return notInterested(item); }, `We will show less ${item.cat}`)}><Icon name="ban" /><span className="grow"><b>Not interested in {item.cat}</b><br /><span className="sub">Show less like this</span></span></button>
        <button className="sr" onClick={act(() => toggleInterest(item.cat), follows ? `Unfollowed ${item.cat}` : `Following ${item.cat}`)}><Icon name="plus" /><span className="grow"><b>{follows ? 'Unfollow' : 'Follow'} topic: {item.cat}</b></span></button>
        {item.url && <button className="sr" onClick={() => { onClose(); window.open(item.url, '_blank', 'noopener,noreferrer'); }}><Icon name="ext" /><span className="grow"><b>View original source</b></span></button>}
        {item.community && isAdmin(user?.uid) && <button className="sr" onClick={act(async () => { await adminRemovePost(postIdOf(item.id)); await hideItem(item.id); }, 'Post removed')}><Icon name="ban" /><span className="grow"><b>Remove this photo (moderator)</b></span></button>}
        {item.community && item.authorId !== user?.uid && <button className="sr" onClick={act(async () => { await reportPost(postIdOf(item.id)); await hideItem(item.id); }, 'Reported. Thank you.')}><Icon name="ban" /><span className="grow"><b>Report this photo</b></span></button>}
      </div>
      {sending && <SendToFriend item={item} onClose={() => { setSending(false); onClose(); }} />}
    </Modal>
  );
}

/** Shared open / save / more / share flows for feed items. Render `modals` once in the page. */
export function useItemUI() {
  const [view, setView] = useState<{ kind: 'open' | 'save' | 'more'; item: FeedItem } | null>(null);
  const toast = useToast();
  const { user } = useAuth();
  const close = () => setView(null);

  async function share(item: FeedItem) {
    learn(user?.uid, 'share', item);
    const url = item.url ?? `${window.location.origin}${window.location.pathname}#feed`;
    try {
      if (navigator.share) await navigator.share({ title: item.title, url });
      else { await navigator.clipboard.writeText(`${item.title} — ${url}`); toast('Link copied', 'ok'); }
    } catch { /* user cancelled */ }
  }

  let modals: ReactNode = null;
  if (view?.kind === 'open') modals = <ItemModal item={view.item} onClose={close} onSave={() => setView({ kind: 'save', item: view.item })} onShare={() => share(view.item)} />;
  if (view?.kind === 'save') modals = <SaveSheet item={view.item} onClose={close} />;
  if (view?.kind === 'more') modals = <MoreSheet item={view.item} onClose={close} />;

  return {
    open: (item: FeedItem) => { learn(user?.uid, 'open', item); setView({ kind: 'open', item }); },
    save: (item: FeedItem) => setView({ kind: 'save', item }),
    more: (item: FeedItem) => setView({ kind: 'more', item }),
    share,
    modals,
  };
}
