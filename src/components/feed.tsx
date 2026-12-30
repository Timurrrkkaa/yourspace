import { PhotoViewer } from './PhotoViewer';
import { useState, type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { roleOf } from '../lib/editorial';
import { errMsg } from '../lib/errors';
import { art } from '../lib/art';
import { hash } from '../lib/hash';
import { learn, readTaste, whyShown, restoreTaste, snapshotTaste } from '../lib/rank';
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
import { t, tn, tx } from '../lib/i18n';
import { go } from '../lib/router';
import { useSave } from '../lib/useSave';

// Unsplash serves 1080 px by default: ask for a lighter file so pictures appear quickly on a phone.
const light = (url: string) => (url.startsWith('https://images.unsplash.com/') ? url.replace(/([?&]w=)1080\b/, '$1700') : url);
export const itemArt = (it: FeedItem, w = 400) => (it.img ? light(it.img) : '') || art(it.seed, it.motif, w, Math.round(w * it.ratio));
/** Smaller files for small cards: the browser picks what the screen needs. */
function sources(it: FeedItem, big?: boolean) {
  const src = itemArt(it);
  if (!it.img?.startsWith('https://images.unsplash.com/')) return { src };
  const at = (w: number) => it.img!.replace(/([?&]w=)1080\b/, `$1${w}`);
  return { src, srcSet: `${at(400)} 400w, ${at(700)} 700w, ${at(1080)} 1080w`, sizes: big ? '(min-width: 861px) 900px, 100vw' : '(min-width: 1180px) 250px, (min-width: 700px) 30vw, 46vw' };
}
const fallback = (it: FeedItem) => (e: React.SyntheticEvent<HTMLImageElement>) => {
  const el = e.currentTarget;
  if (el.dataset.fb) return;
  el.dataset.fb = '1';
  el.removeAttribute('srcset');
  el.src = art(it.seed, it.motif, 400, Math.round(400 * it.ratio));
};
export function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return t('{n} min ago', { n: Math.max(1, m) });
  if (m < 1440) return t('{n} h ago', { n: Math.round(m / 60) });
  return t('{n} d ago', { n: Math.round(m / 1440) });
}

interface CardProps {
  item: FeedItem;
  onOpen: () => void;
  onSave: () => void;
  onShare: () => void;
  onMore?: () => void;
  onSend?: () => void; // send to a friend inside YourSpace
  big?: boolean; // a full-width card
  full?: boolean; // the one-publication-per-screen layout
  note?: string;     // one line saying why it is here
  near?: boolean;    // full screen: this publication or the next one, so its picture is fetched now
}

const EYEBROW = { know: 'Did you know', place: 'Places & culture', idea: 'Ideas' } as const;

export function FeedCard({ item, onOpen, onSave, onShare, onMore, onSend, big, full, note, near }: CardProps) {
  const { user, profile, toggleLike } = useAuth();
  const save = useSave();
  const { boards } = useBoards();
  const liked = !!profile?.liked.includes(item.id);
  const saved = boards.some(b => b.savedSrc.includes(item.id));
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
      if (!liked) { learn(user?.uid, 'like', item); save(toggleLike(item)); }
      return;
    }
    waiting.current = window.setTimeout(() => { waiting.current = 0; onOpen(); }, 260);
  };
  const stock = item.kind === 'i' && !item.community; // its caption is an automatic description, not a title
  const words = item.kind === 'a' && !item.img;       // a story without a picture is shown as text, not with a drawn one
  const read = !!full && item.kind === 'a';           // in the full layout every story shows its text
  const picture = (
    <div className="im" role="button" tabIndex={0} aria-label={t('Open {title}', { title: item.title })} style={full ? { background: item.color } : { aspectRatio: `1/${item.ratio}`, background: item.color }}
      onClick={tap} onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}>
      <img {...sources(item, big || full)} alt="" loading={near ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={fallback(item)} />
      {burst > 0 && <span key={burst} className="burst" aria-hidden="true"><Icon name="heart" size={64} /></span>}
      {item.kind === 'v' && <span className="play"><span><Icon name="play" size={20} /></span></span>}
      {(!isPhoto || full) && !read && <span className="badge">{item.kind === 'v' ? `${item.dur} · ` : ''}{t(item.cat)}</span>}
    </div>
  );
  const acts = (
    <div className="acts">
      <button className={`ib heart ${liked ? 'on' : ''}`} aria-pressed={liked} aria-label={t("Like")} onClick={() => { if (!liked) learn(user?.uid, 'like', item); save(toggleLike(item)); }}><Icon name="heart" /></button>
      {full ? (
        <button className={`savebtn ${saved ? 'on' : ''}`} aria-label={saved ? t("Saved. Change boards") : t("Save to board")} onClick={onSave}><Icon name={saved ? 'check' : 'bookmark'} size={18} />{saved ? t("In a board") : t("Save")}</button>
      ) : <button className={`ib ${saved ? 'on' : ''}`} aria-label={saved ? t("Saved. Change boards") : t("Save")} title={t("Save")} onClick={onSave}><Icon name="bookmark" /></button>}
      {onSend && <button className="ib" aria-label={t("Send to a friend")} title={t("Send to a friend")} onClick={onSend}><Icon name="send" /></button>}
      <button className="ib" aria-label={t("Share")} title={t("Share")} onClick={onShare}><Icon name="share" /></button>
      {full && item.community && <button className="ib" aria-label={t("Comments")} onClick={onOpen}><Icon name="msg" /></button>}
      {onMore && <button className="ib" style={{ marginLeft: 'auto' }} aria-label={t("More options")} onClick={onMore}><Icon name="more" /></button>}
    </div>
  );
  const plain = (
    <div className="body">
      {!words && !stock && <button className="ttl" onClick={onOpen}>{item.title}</button>}
      <p className="meta"><Credit source={item.source} url={item.url} />{item.date ? ' · ' + ago(item.date) : ''}</p>
    </div>
  );

  // Full screen: one publication fills the page. Long text is cut here and read in full in the detail window.
  if (full) {
    return (
      <article className={`mc pub ${read ? `read ${roleOf(item)}` : 'look'} ${item.img ? '' : 'noimg'} ${item.ratio < 0.9 ? 'wideshot' : ''}`} data-id={item.id} aria-label={item.title}
        style={{ '--ratio': item.ratio } as CSSProperties}>
        {note && <p className="whyline">{note}</p>}
        {(!read || item.img) && picture}
        {read ? (
          <div className="body">
            <p className="eyebrow">{t(item.format ? EYEBROW[item.format] : 'News')} · {t(item.cat)}</p>
            <div className="txt">
              <button className="ttl" onClick={onOpen}>{item.title}</button>
              {item.summary && item.summary !== item.title && <p className="sum">{item.summary}</p>}
              {item.why && <p className="why"><b>{t("Why it matters")}</b> {item.why} <span className="ai">{t("AI-written")}</span></p>}
            </div>
            {(item.summary || item.why) && <button className="lnk" onClick={onOpen}>{t("Read more")}</button>}
            <p className="meta">{item.source}{item.date ? ' · ' + ago(item.date) : ''}{item.url && <> · <a href={item.url} target="_blank" rel="noopener noreferrer">{t("Read the original ↗")}</a></>}
              {item.format && <> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>{item.imgPage && <> · <a href={item.imgPage} target="_blank" rel="noopener noreferrer">{t("Picture: Wikimedia Commons ↗")}</a></>}</>}</p>
          </div>
        ) : plain}
        {acts}
      </article>
    );
  }
  return (
    <article className={`mc ${big ? 'big' : ''} ${words ? 'words' : ''}`} data-id={item.id}>
      {words ? (
        <button className="story" onClick={onOpen}>
          <span className="eyebrow">{t(item.cat)}</span>
          <span className="ttl">{item.title}</span>
          {item.summary && item.summary !== item.title && <span className="sum">{item.summary}</span>}
        </button>
      ) : picture}
      {plain}
      {acts}
    </article>
  );
}

function ItemModal({ item, onClose, onSave, onShare }: { item: FeedItem; onClose: () => void; onSave: () => void; onShare: () => void }) {
  const { user, profile, toggleLike, hideItem } = useAuth();
  const save = useSave();
  const { boards } = useBoards();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const [full, setFull] = useState('');
  const report = async () => {
    try { await reportPost(postIdOf(item.id)); await hideItem(item.id); toast(t("Thanks, the photo was reported and hidden for you.")); onClose(); }
    catch (e) { toast(errMsg(e, 'Could not report.'), 'error'); }
  };
  const liked = !!profile?.liked.includes(item.id);
  const saved = boards.some(b => b.savedSrc.includes(item.id));
  return (
    <Modal wide title={t(item.cat)} onClose={onClose}>
      <button type="button" className="hero zoom" style={{ marginTop: 10 }} aria-label={t("View full screen")} onClick={e => setFull((e.currentTarget.querySelector('img') as HTMLImageElement).src)}><img src={item.img || art(item.seed, item.motif, 600, 520)} alt="" referrerPolicy="no-referrer" onError={fallback(item)} /></button>
      {full && <PhotoViewer src={full} alt={item.title} onClose={() => setFull('')} onLike={() => { if (!liked) { learn(user?.uid, 'like', item); save(toggleLike(item)); } }} />}
      <h2 style={{ fontSize: 'var(--t-title)' }}>{item.title}</h2>
      <p className="sub" style={{ margin: '6px 0 10px' }}><Credit source={item.source} url={item.url} />{item.date ? ' · ' + ago(item.date) : ''}</p>
      <p>{item.summary || t(BLURB[item.cat])}</p>
      {item.why && <p className="why"><b>{t("Why it matters")}</b> {item.why} <span className="ai">{t("AI-written")}</span></p>}
      {item.format && <p className="sub" style={{ fontSize: 'var(--t-meta)', marginTop: 8 }}><a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>{item.imgPage && <> · <a href={item.imgPage} target="_blank" rel="noopener noreferrer">{t("Picture: Wikimedia Commons ↗")}</a></>}</p>}
      <div className="row wrap" style={{ marginTop: 18 }}>
        <button className="btn pri" onClick={onSave}><Icon name={saved ? 'check' : 'bookmark'} size={16} /> {saved ? t("Saved") : t("Save")}</button>
        <button className="btn" onClick={() => setSending(true)}><Icon name="send" size={16} />{" "}{t("Send to a friend")}</button>
        {item.url && <button className="btn" onClick={() => window.open(item.url, '_blank', 'noopener,noreferrer')}><Icon name="ext" size={16} /> {item.kind === 'i' ? (item.source.endsWith('Unsplash') ? t("Photographer on Unsplash") : t("View on Pexels")) : t("Read the article")}</button>}
        {item.community && item.authorId !== user?.uid && <button className="btn" onClick={report}><Icon name="ban" size={16} />{" "}{t("Report")}</button>}
        <button className={`ib heart ${liked ? 'on' : ''}`} aria-pressed={liked} aria-label={t("Like")} onClick={() => { if (!liked) learn(user?.uid, 'like', item); save(toggleLike(item)); }}><Icon name="heart" /></button>
        <button className="ib" aria-label={t("Share")} onClick={onShare}><Icon name="share" /></button>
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
      if (on) { await unsaveItemFromBoard(id, item.id); toast(t('Removed from {name}', { name: bName })); }
      else { await saveItemToBoard(id, item); learn(user?.uid, 'save', item); toast(t('Saved to {name}', { name: bName })); }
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
      toast(t('Saved to new board “{name}”', { name: n }));
      onClose();
    } catch (e) { toast(errMsg(e, 'Could not create the board. Please try again.'), 'error'); setBusy(null); }
  }

  return (
    <Modal title={t("Save to board")} onClose={onClose}>
      <div className="row" style={{ margin: '12px 0' }}>
        <img src={itemArt(item, 120)} alt="" style={{ width: 52, height: 52, borderRadius: 'var(--r)', objectFit: 'cover' }} />
        <b>{item.title}</b>
      </div>
      {boards.map(b => {
        const on = b.savedSrc.includes(item.id);
        return (
          <button key={b.id} className="sr" disabled={busy === b.id} onClick={() => toggle(b.id, b.name, on)}>
            <img src={coverSrc(b.cover, 120, 120)} alt="" />
            <span className="grow"><b>{b.name}</b><br /><span className="sub">{tn('item', b.pinCount)} · {t(b.visibility)}</span></span>
            <span className={`btn sm ${on ? 'pri' : ''}`}>{on ? <><Icon name="check" size={14} />{" "}{t("Saved")}</> : t("Save")}</span>
          </button>
        );
      })}
      <form className="row" style={{ marginTop: 14 }} onSubmit={e => { e.preventDefault(); create(); }}>
        <input className="input" placeholder={t("New board name")} maxLength={40} aria-label={t("New board name")} value={name} onChange={e => setName(e.target.value)} />
        <button className="btn pri sm" disabled={busy === 'new'}>{t("Create")}</button>
      </form>
    </Modal>
  );
}

function MoreSheet({ item, onClose }: { item: FeedItem; onClose: () => void }) {
  const { user, profile, hideItem, unhideItem, notInterested, undoNotInterested, toggleInterest, seeMore, undoSeeMore, setSourceHidden } = useAuth();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const follows = !!profile?.interests.includes(item.cat);
  const act = (fn: () => Promise<void>, msg: string, undo?: () => Promise<void>) => async () => {
    onClose();
    const before = user ? snapshotTaste(user.uid) : '';
    try {
      await fn();
      toast(msg, undefined, undo && { label: 'Undo', run: () => void undo().then(() => { if (user) restoreTaste(user.uid, before); toast(t("Restored"), 'ok'); }).catch(e => toast(errMsg(e, 'Could not undo.'), 'error')) });
    } catch (e) { toast(errMsg(e, 'Something went wrong.'), 'error'); }
  };
  return (
    <Modal title={t("Options")} onClose={onClose}>
      {profile && user && <p className="sub" style={{ margin: '8px 10px 4px' }}><b>{t("Why you see this:")}</b> {tx(whyShown(item, profile, readTaste(user.uid)))}</p>}
      <div style={{ marginTop: 8 }}>
        <button className="sr" onClick={() => setSending(true)}><Icon name="send" /><span className="grow"><b>{t("Send to a friend")}</b></span></button>
        <button className="sr" onClick={act(() => { learn(user?.uid, 'more', item); return seeMore(item); }, t('We will show more {cat}', { cat: t(item.cat) }), () => undoSeeMore(item))}><Icon name="heart" /><span className="grow"><b>{t("See more like this")}</b></span></button>
        <button className="sr" onClick={act(() => { learn(user?.uid, 'less', item); return notInterested(item); }, t('We will show less {cat}', { cat: t(item.cat) }), () => undoNotInterested(item))}><Icon name="ban" /><span className="grow"><b>{t("See less like this")}</b><br /><span className="sub">{t("Hides this post and shows less {cat}.", { cat: t(item.cat) })}</span></span></button>
        <button className="sr" onClick={act(() => { learn(user?.uid, 'hide', item); return hideItem(item.id); }, 'Post hidden', () => unhideItem(item.id))}><Icon name="eyeoff" /><span className="grow"><b>{t("Hide this post")}</b></span></button>
        {!item.community && <button className="sr" onClick={act(() => setSourceHidden(item.source, true), t('Source hidden. You can bring it back in Customize your Feed.'), () => setSourceHidden(item.source, false))}><Icon name="eyeoff" /><span className="grow"><b>{t("Hide this source")}</b><br /><span className="sub">{item.source}</span></span></button>}
        <button className="sr" onClick={() => { onClose(); exploreTopic(item.cat); }}><Icon name="compass" /><span className="grow"><b>{t("Explore {cat}", { cat: t(item.cat) })}</b></span></button>
        <button className="sr" onClick={act(() => toggleInterest(item.cat), follows ? t('Unfollowed {cat}', { cat: t(item.cat) }) : t('Following {cat}', { cat: t(item.cat) }))}><Icon name="plus" /><span className="grow"><b>{t(follows ? 'Unfollow topic: {cat}' : 'Follow topic: {cat}', { cat: t(item.cat) })}</b></span></button>
        {item.url && <button className="sr" onClick={() => { onClose(); window.open(item.url, '_blank', 'noopener,noreferrer'); }}><Icon name="ext" /><span className="grow"><b>{t("View original source")}</b></span></button>}
        {item.community && isAdmin(user?.uid) && <button className="sr" onClick={act(async () => { await adminRemovePost(postIdOf(item.id)); await hideItem(item.id); }, 'Post removed')}><Icon name="ban" /><span className="grow"><b>{t("Remove this photo (moderator)")}</b></span></button>}
        {item.community && item.authorId !== user?.uid && <button className="sr" onClick={act(async () => { await reportPost(postIdOf(item.id)); await hideItem(item.id); }, 'Reported. Thank you.')}><Icon name="ban" /><span className="grow"><b>{t("Report this photo")}</b></span></button>}
      </div>
      {sending && <SendToFriend item={item} onClose={() => { setSending(false); onClose(); }} />}
    </Modal>
  );
}

/** Opens the Feed filtered on one topic, from anywhere. */
export function exploreTopic(cat: string) {
  try { sessionStorage.setItem('ys.feedcat', cat); } catch { /* ignore */ }
  go('feed');
  window.dispatchEvent(new Event('ys:feedcat'));
}

/** Shared open / save / more / share flows for feed items. Render `modals` once in the page. */
export function useItemUI() {
  const [view, setView] = useState<{ kind: 'open' | 'save' | 'more' | 'send'; item: FeedItem } | null>(null);
  const toast = useToast();
  const { user } = useAuth();
  const close = () => setView(null);

  async function share(item: FeedItem) {
    learn(user?.uid, 'share', item);
    const url = item.url ?? `${window.location.origin}${window.location.pathname}#feed`;
    try {
      if (navigator.share) await navigator.share({ title: item.title, url });
      else { await navigator.clipboard.writeText(`${item.title} — ${url}`); toast(t("Link copied"), 'ok'); }
    } catch { /* user cancelled */ }
  }

  let modals: ReactNode = null;
  if (view?.kind === 'open') modals = <ItemModal item={view.item} onClose={close} onSave={() => setView({ kind: 'save', item: view.item })} onShare={() => share(view.item)} />;
  if (view?.kind === 'save') modals = <SaveSheet item={view.item} onClose={close} />;
  if (view?.kind === 'more') modals = <MoreSheet item={view.item} onClose={close} />;
  if (view?.kind === 'send') modals = <SendToFriend item={view.item} onClose={close} />;

  return {
    open: (item: FeedItem) => { learn(user?.uid, 'open', item); setView({ kind: 'open', item }); },
    save: (item: FeedItem) => setView({ kind: 'save', item }),
    more: (item: FeedItem) => setView({ kind: 'more', item }),
    send: (item: FeedItem) => setView({ kind: 'send', item }),
    share,
    modals,
  };
}
