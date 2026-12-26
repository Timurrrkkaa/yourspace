import { activity, orderBoards } from '../lib/boardOrder';
import { useSave } from '../lib/useSave';
import { SendToFriend } from '../components/SendToFriend';
import { RelatedDiscoveries } from '../components/RelatedDiscoveries';
import { useEffect, useState, type FormEvent, useMemo } from 'react';
import { errMsg } from '../lib/errors';
import { collection, getDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { BoardPeek } from '../components/Explore';
import { useAuth } from '../context/AuthContext';
import { useBoards, usePins } from '../context/BoardsContext';
import { useToast } from '../context/ToastContext';
import { BoardCover } from '../components/BoardCover';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { art, motifFor } from '../lib/art';
import { hash } from '../lib/hash';
import { COVERS, coverSrc } from '../lib/cover';
import { readImage } from '../lib/image';
import { Credit } from '../components/Credit';
import { SkeletonCards } from '../components/Skeleton';
import { State } from '../components/States';
import { GlassTabs } from '../components/GlassTabs';
import { notifyEvent } from '../lib/posts';
import { addPinComment, deletePinComment, movePin, setBoardCover, type PinComment, addPinDoc, createBoardDoc, createStarterBoards, deleteBoardDoc, deletePinDoc, inviteToBoard, leaveBoard, removeFromBoard, setPinItems, setPinNote, updateBoardDoc, type BoardInput } from '../lib/boards';
import { useFriends } from '../lib/friends';
import { sendMessage } from '../lib/chat';
import { Avatar } from '../components/Avatar';
import { go } from '../lib/router';
import type { Board, Cover, Pin } from '../types';
import { t, tn } from '../lib/i18n';

const visIcon = (v: Board['visibility']) => <Icon name={v === 'public' ? 'globe' : 'lock'} size={14} />;

/* ---------- board form ---------- */
function BoardForm({ board, onClose }: { board?: Board; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(board?.name ?? '');
  const [description, setDescription] = useState(board?.description ?? '');
  const [cover, setCover] = useState<Cover>(board?.cover ?? COVERS[0]);
  const [visibility, setVisibility] = useState<Board['visibility']>(board?.visibility ?? 'private');
  const collaborative = board?.collaborative ?? false;
  const [busy, setBusy] = useState(false);

  async function save() {
    const n = name.trim();
    if (!n) return toast(t("Give your board a name"));
    if (!user) return;
    const data: BoardInput = { name: n, description: description.trim(), visibility, collaborative, cover };
    setBusy(true);
    try {
      if (board) { await updateBoardDoc(board.id, data); toast(t("Board updated"), 'ok'); onClose(); }
      else { const id = await createBoardDoc(user.uid, data); toast(t("Board created"), 'ok'); onClose(); go('boards', id); }
    } catch (e) { toast(errMsg(e, 'Could not save the board. Please try again.'), 'error'); setBusy(false); }
  }

  return (
    <Modal title={board ? t("Edit board") : t("New board")} onClose={onClose}>
      <label className="f" htmlFor="bn">{t("Name")}</label>
      <input className="input" id="bn" maxLength={40} placeholder={t("e.g. Dream Life")} value={name} onChange={e => setName(e.target.value)} autoFocus />
      <label className="f" htmlFor="bd">{t("Description")}</label>
      <textarea className="ta" id="bd" maxLength={200} placeholder={t("What is this board about?")} value={description} onChange={e => setDescription(e.target.value)} />
      <label className="f">{t("Cover")}</label>
      <div className="sw">
        {COVERS.map((c, i) => (
          <button key={c.seed} type="button" aria-label={t('Cover style {n}', { n: i + 1 })} aria-pressed={!cover.img && cover.seed === c.seed} onClick={() => setCover(c)}>
            <img src={art(c.seed, c.motif, 200, 150)} alt="" />
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <label className="btn sm" htmlFor="covFile"><Icon name="image" size={15} />{" "}{t("Upload cover")}</label>
        <input type="file" id="covFile" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const r = await readImage(f, 700); if (r) setCover({ img: r.data }); }} />
        {cover.img && <span className="sub">{t("Custom image selected")}</span>}
      </div>
      <label className="f">{t("Visibility")}</label>
      <div className="seg">
        <button type="button" aria-pressed={visibility === 'private'} onClick={() => setVisibility('private')}><Icon name="lock" size={16} />{" "}{t("Private")}</button>
        <button type="button" aria-pressed={visibility === 'public'} onClick={() => setVisibility('public')}><Icon name="globe" size={16} />{" "}{t("Public")}</button>
      </div>
      <p className="sub" style={{ marginTop: 14, fontSize: 'var(--t-meta)' }}>{t("Want to build this board with friends? Create it, then press “Invite” on the board page.")}</p>
      <div className="row" style={{ marginTop: 22, justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn pri" onClick={save} disabled={busy} aria-busy={busy}>{board ? t("Save changes") : t("Create board")}</button>
      </div>
    </Modal>
  );
}

/* ---------- add pin ---------- */
function AddPin({ boardId, onClose }: { boardId: string; onClose: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<'image' | 'link' | 'article' | 'note' | 'list'>('image');
  const [lines, setLines] = useState('');
  const [img, setImg] = useState<{ data: string; ratio: number } | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (type === 'image' && !img) return toast(t("Choose an image first"));
    if ((type === 'link' || type === 'article') && !url.trim()) return toast(t("Paste a URL"));
    if (type === 'note' && !note.trim() && !title.trim()) return toast(t("Write something"));
    const items = lines.split('\n').map(l => l.trim().slice(0, 100)).filter(Boolean).slice(0, 30).map(t => ({ t, d: false }));
    if (type === 'list' && !items.length) return toast(t("Add at least one item (one per line)"));
    const fullUrl = url.trim() && !/^https?:\/\//i.test(url.trim()) ? 'https://' + url.trim() : url.trim();
    const ttl = title.trim() || (type === 'note' ? 'Note' : type === 'list' ? 'List' : fullUrl.replace(/^https?:\/\//, '').split('/')[0]);
    setBusy(true);
    try {
      await addPinDoc(boardId, {
        src: null, title: ttl, type, url: fullUrl, ...(type === 'list' ? { items } : {}), note: note.trim(), img: type === 'image' ? img!.data : null,
        ratio: type === 'image' ? img!.ratio : [1.2, 1, 1.3][hash(ttl) % 3], seed: 'u' + ttl, motif: motifFor(ttl), source: '',
      });
      toast(t("Added to board"), 'ok'); onClose();
    } catch (e) { toast(errMsg(e, 'Could not add the item. Images must be small — try another one.'), 'error'); setBusy(false); }
  }

  const types = [['image', 'Image', 'image'], ['link', 'Link', 'link'], ['article', 'Article', 'link'], ['note', 'Note', 'note'], ['list', 'List', 'check']] as const;
  return (
    <Modal title={t("Add to board")} onClose={onClose}>
      <div className="seg" style={{ margin: '10px 0 0' }}>
        {types.map(([kindOf, label, icon]) => <button key={kindOf} type="button" aria-pressed={type === kindOf} onClick={() => setType(kindOf)}><Icon name={icon} size={15} />{t(label)}</button>)}
      </div>
      {type === 'image' && (
        <div>
          <label className="f">{t("Image")}</label>
          <label className="btn" htmlFor="pf"><Icon name="image" size={16} />{" "}{t("Choose image")}</label>
          <input id="pf" type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const r = await readImage(f); if (r) { setImg(r); if (!title) setTitle(f.name.replace(/\.[^.]+$/, '')); } }} />
          {img && <div style={{ marginTop: 10 }}><img src={img.data} alt={t("Preview")} style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 'var(--r)' }} /></div>}
        </div>
      )}
      {(type === 'link' || type === 'article') && (
        <div><label className="f" htmlFor="pu">{t("URL")}</label><input className="input" id="pu" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={t("https://…")} inputMode="url" value={url} onChange={e => setUrl(e.target.value)} /></div>
      )}
      {type === 'list' && (
        <div><label className="f" htmlFor="pl">{t("Items (one per line)")}</label><textarea className="ta" id="pl" rows={5} maxLength={2000} placeholder={t("Passport\nTickets\nCharger")} value={lines} onChange={e => setLines(e.target.value)} /></div>
      )}
      <label className="f" htmlFor="pt">{t("Title")}</label>
      <input className="input" id="pt" maxLength={80} placeholder={t("Give it a name")} value={title} onChange={e => setTitle(e.target.value)} />
      <label className="f" htmlFor="pn">{t("Personal note")}</label>
      <textarea className="ta" id="pn" maxLength={500} placeholder={t("Why does this matter to you?")} value={note} onChange={e => setNote(e.target.value)} />
      <div className="row" style={{ marginTop: 22, justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn pri" onClick={save} disabled={busy} aria-busy={busy}>{t("Add")}</button>
      </div>
    </Modal>
  );
}

/* ---------- pin card + modal ---------- */
function PinCard({ pin, onOpen }: { pin: Pin; onOpen: () => void }) {
  const domain = pin.url ? pin.url.replace(/^https?:\/\//, '').split('/')[0] : '';
  if (pin.type === 'list') {
    const its = pin.items ?? [];
    return (
      <article className="mc">
        <div className="note" role="button" tabIndex={0} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}>
          <span className="eyebrow">{t("List ·")}{" "}{its.filter(i => i.d).length}/{its.length}</span><h3 style={{ marginTop: 6 }}>{pin.title}</h3>
          {its.slice(0, 5).map((i, k) => <p key={k} style={{ textDecoration: i.d ? 'line-through' : undefined, opacity: i.d ? 0.6 : 1 }}>{i.d ? '☑' : '☐'} {i.t}</p>)}
          {its.length > 5 && <p className="sub">+{its.length - 5}{" "}{t("more")}</p>}
        </div>
      </article>
    );
  }
  if (pin.type === 'note' && !pin.img) {
    return (
      <article className="mc">
        <div className="note" role="button" tabIndex={0} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}>
          <span className="eyebrow">{t("Note")}</span><h3 style={{ marginTop: 6 }}>{pin.title}</h3><p>{pin.note}</p>
        </div>
      </article>
    );
  }
  const src = pin.img || art(pin.seed, pin.motif, 400, Math.round(400 * pin.ratio));
  return (
    <article className="mc">
      <div className="im" role="button" tabIndex={0} aria-label={t('Open {title}', { title: pin.title })} style={{ aspectRatio: `1/${pin.ratio}` }} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}>
        <img src={src} alt="" />
        {pin.type === 'video' && <span className="play"><span><Icon name="play" size={20} /></span></span>}
        {pin.type !== 'image' && <span className="badge">{pin.type}</span>}
      </div>
      <div className="body">
        <button className="ttl" onClick={onOpen}>{pin.title}</button>
        <p className="meta">{pin.source ? <Credit source={pin.source} url={pin.url} /> : (domain || t("Saved by you"))}</p>
        {pin.note && <p className="meta" style={{ color: 'var(--tx)', opacity: 0.8, margin: '6px 0' }}>“{pin.note.slice(0, 90)}{pin.note.length > 90 ? '…' : ''}”</p>}
      </div>
      <div style={{ height: 8 }} />
    </article>
  );
}

function PinComments({ boardId, pin, ownerId, canWrite }: { boardId: string; pin: Pin; ownerId: string; canWrite: boolean }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [list, setList] = useState<PinComment[]>([]);
  const [text, setText] = useState('');
  useEffect(() => onSnapshot(query(collection(db, 'boards', boardId, 'pins', pin.id, 'comments'), orderBy('createdAt', 'asc')),
    snap => setList(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<PinComment, 'id'>) }))), () => setList([])), [boardId, pin.id]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !user) return;
    try { await addPinComment(boardId, pin.id, { authorId: user.uid, authorName: profile?.name ?? 'Member', text: body }); setText(''); } catch (e) { toast(errMsg(e, 'Comment not sent.'), 'error'); }
  };
  return (
    <div style={{ marginTop: 16 }}>
      <p className="eyebrow">{t("Comments")}</p>
      {list.length === 0 && <p className="sub" style={{ margin: '6px 0' }}>{canWrite ? t("No comments yet.") : t("No comments.")}</p>}
      {list.map(c => (
        <div key={c.id} className="row between" style={{ margin: '6px 0', alignItems: 'flex-start' }}>
          <span><b>{c.authorName}</b> <span style={{ overflowWrap: 'anywhere' }}>{c.text}</span></span>
          {(c.authorId === user?.uid || ownerId === user?.uid) && <button className="ib" aria-label={t("Delete comment")} onClick={() => void deletePinComment(boardId, pin.id, c.id).catch(() => toast(t("Could not delete."), 'error'))}><Icon name="x" size={14} /></button>}
        </div>
      ))}
      {canWrite && <form className="row" style={{ marginTop: 8 }} onSubmit={send}><input className="input" enterKeyHint="send" placeholder={t("Write a comment…")} aria-label={t("Comment on this item")} maxLength={300} value={text} onChange={e => setText(e.target.value)} /><button className="btn sm pri">{t("Send")}</button></form>}
    </div>
  );
}

function PinModal({ boardId, pin, pins, ownerId, canWrite, onClose, onOpen }: { boardId: string; pin: Pin; pins: Pin[]; ownerId: string; canWrite: boolean; onClose: () => void; onOpen: (p: Pin) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const at = pins.findIndex(p => p.id === pin.id);
  const move = async (to: number) => {
    const other = pins[to]; if (!other) return;
    try { await movePin(boardId, pin, other); onOpen({ ...pin, createdAt: other.createdAt }); toast(t("Moved"), 'ok'); } catch (e) { toast(errMsg(e, 'Could not move the item.'), 'error'); }
  };
  const [note, setNote] = useState(pin.note);
  const [items, setItems] = useState(pin.items ?? []);
  const toggleItem = async (k: number) => {
    const next = items.map((i, j) => (j === k ? { ...i, d: !i.d } : i));
    setItems(next);
    try { await setPinItems(boardId, pin.id, next); } catch (e) { toast(errMsg(e, 'Could not save.'), 'error'); setItems(items); }
  };
  const src = pin.img || art(pin.seed, pin.motif, 400, Math.round(400 * pin.ratio));
  return (
    <Modal title={pin.title} onClose={onClose}>
      {pin.type === 'list' && (
        <div style={{ marginTop: 12 }}>{items.map((i, k) => (
          <div key={k} className={`li ${i.d ? 'done' : ''}`}><button className="cb" onClick={() => toggleItem(k)} aria-label={`Mark “${i.t}” as ${i.d ? 'not done' : 'done'}`}><Icon name="check" size={14} /></button><span className="tx grow">{i.t}</span></div>
        ))}</div>
      )}
      {pin.type !== 'note' && pin.type !== 'list' && <div className="hero" style={{ marginTop: 12 }}><img src={src} alt="" /></div>}
      <p className="sub"><Credit source={pin.source} url={pin.url} />{pin.type !== 'image' ? ` · ${pin.type}` : ''}</p>
      {pin.url && /^https?:\/\//i.test(pin.url) && <p style={{ marginTop: 8 }}><a href={pin.url} target="_blank" rel="noopener noreferrer">{pin.url} ↗</a></p>}
      <label className="f" htmlFor="pnote">{t("Your note")}</label>
      <textarea className="ta" id="pnote" maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
      <PinComments boardId={boardId} pin={pin} ownerId={ownerId} canWrite={canWrite} />
      {canWrite && (
        <div className="row wrap" style={{ marginTop: 14 }}>
          <button className="btn sm" disabled={at <= 0} onClick={() => move(at - 1)}>{t("Move earlier")}</button>
          <button className="btn sm" disabled={at < 0 || at >= pins.length - 1} onClick={() => move(at + 1)}>{t("Move later")}</button>
          {user?.uid === ownerId && pin.img && /^(https:\/\/|data:image\/)/.test(pin.img) && pin.img.length < 200000 && pin.type !== 'note' && <button className="btn sm" onClick={async () => { try { await setBoardCover(boardId, pin.img!); toast(t("Board cover updated"), 'ok'); } catch (e) { toast(errMsg(e, 'Could not set the cover.'), 'error'); } }}>{t("Use as board cover")}</button>}
        </div>
      )}
      <div className="row wrap" style={{ marginTop: 18, justifyContent: 'space-between' }}>
        <button className="btn danger" onClick={async () => { try { await deletePinDoc(boardId, pin); toast(t("Removed from board"), 'ok'); onClose(); } catch (e) { toast(errMsg(e, 'Could not remove the item.'), 'error'); } }}><Icon name="trash" size={16} />{" "}{t("Remove")}</button>
        <button className="btn pri" onClick={async () => { try { await setPinNote(boardId, pin.id, note.trim()); toast(t("Note saved"), 'ok'); onClose(); } catch (e) { toast(errMsg(e, 'Could not save the note.'), 'error'); } }}>{t("Save note")}</button>
      </div>
    </Modal>
  );
}

/* ---------- board detail ---------- */
/** The owner picks friends who can add and remove items; each invited friend gets a message. */
function InviteModal({ board, onClose }: { board: Board; onClose: () => void }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const invited = board.collaborators ?? [];
  const ids = [...new Set([...invited, ...(profile?.friends ?? [])])].filter(id => !(profile?.blocked ?? []).includes(id));
  const friends = useFriends(ids);
  const [busy, setBusy] = useState('');

  async function toggle(id: string, name: string) {
    if (!user) return;
    setBusy(id);
    try {
      if (invited.includes(id)) { await removeFromBoard(board.id, id); toast(`${name} removed`, 'ok'); }
      else {
        if (invited.length >= 10) { toast(t("A board can have up to 10 collaborators.")); return; }
        await inviteToBoard(board.id, id);
        notifyEvent('invite', id, board.id);
        try { await sendMessage(user.uid, id, t('I added you to my board “{name}”. Open Boards to add your own photos and ideas.', { name: board.name })); } catch { /* the invite itself worked */ }
        toast(t('{name} can now add to this board', { name }), 'ok');
      }
    } catch (e) { toast(errMsg(e, 'Could not update the invitation.'), 'error'); } finally { setBusy(''); }
  }

  return (
    <Modal title={t("Invite friends")} subtitle={t('They can add and remove items on this board. Only you can rename or delete it.')} onClose={onClose}>
      <div style={{ marginTop: 12 }}>
        {friends === null && <p className="sub">{t("Loading…")}</p>}
        {friends?.length === 0 && <p className="sub">{t("Add friends in Social first, then invite them here.")}</p>}
        {friends?.map(f => (
          <div className="uc" key={f.id}>
            <Avatar name={f.name} hue={f.hue} photo={f.photo} size={44} />
            <div className="grow"><b>{f.name}</b><span className="sub" style={{ display: 'block', fontSize: 'var(--t-meta)' }}>@{f.username}</span></div>
            <button className={`btn sm ${invited.includes(f.id) ? '' : 'pri'}`} disabled={busy === f.id} onClick={() => toggle(f.id, f.name)}>{invited.includes(f.id) ? t("Remove") : t("Invite")}</button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function BoardDetail({ board }: { board: Board }) {
  const { user, profile, setBoardFavourite } = useAuth();
  const save = useSave();
  const [sending, setSending] = useState(false);
  const fav = !!profile?.favBoards.includes(board.id);
  const { pins, loading } = usePins(board.id);
  const toast = useToast();
  const [modal, setModal] = useState<'menu' | 'edit' | 'add' | 'delete' | 'invite' | 'leave' | null>(null);
  const isOwner = board.ownerId === user?.uid;
  const owner = useFriends(isOwner ? [] : [board.ownerId])?.[0];
  const crew = board.collaborators?.length ?? 0;
  const [open, setOpen] = useState<Pin | null>(null);

  return (
    <>
      <div className="navrow">
        <button className="backlnk" onClick={() => go('boards')}><Icon name="back" size={20} />{" "}{t("Boards")}</button>
        <div className="row" style={{ gap: 8 }}>
          <button className={`tool ${fav ? 'starred' : ''}`} aria-pressed={fav} aria-label={t("Favourite")} onClick={() => save(setBoardFavourite(board.id, !fav))}><Icon name="star" /></button>
          <button className="tool" aria-label={t("Share board")} onClick={async () => { if (board.visibility !== 'public') { toast(t("Make the board public (Edit) to share a link.")); return; } const url = `${window.location.origin}/#boards/${board.id}`; try { if (navigator.share) await navigator.share({ title: board.name, url }); else { await navigator.clipboard.writeText(url); toast(t("Link copied"), 'ok'); } } catch { /* cancelled */ } }}><Icon name="share" /></button>
          <button className="tool" aria-label={t("More board actions")} onClick={() => setModal('menu')}><Icon name="more" /></button>
          <button className="tool pri" aria-label={t("Add item")} onClick={() => setModal('add')}><Icon name="plus" /></button>
        </div>
      </div>
      <header className="title">
        <h1>{board.name}</h1>
        <p className="meta">{visIcon(board.visibility)} {board.visibility === 'public' ? t("Public") : t("Private")} · {tn('item', board.pinCount)}{isOwner ? (crew > 0 ? ` · ${tn('shared with friends', crew)}` : '') : ` · ${t('shared by {name}', { name: owner ? '@' + owner.username : t('a friend') })}`}</p>
        {board.description && <p className="desc">{board.description}</p>}
      </header>

      {loading ? <SkeletonCards n={4} /> : pins.length ? (
        <div className="masonry">{pins.map(p => <PinCard key={p.id} pin={p} onOpen={() => setOpen(p)} />)}</div>
      ) : (
        <State icon="image" title={t("This board is empty")} text={t("Add an image, link, article or note, or save something from your Feed.")}>
          <button className="btn pri" onClick={() => setModal('add')}><Icon name="plus" size={16} />{" "}{t("Add item")}</button>
          <button className="btn" onClick={() => go('feed')}>{t("Browse Feed")}</button>
        </State>
      )}

      {modal === 'menu' && (
        <Modal title={board.name} onClose={() => setModal(null)}>
          <div className="group">
            {board.visibility === 'public' && <button onClick={() => { setModal(null); setSending(true); }}><Icon name="send" />{" "}{t("Send to a friend")}</button>}
            {isOwner && <button onClick={() => setModal('invite')}><Icon name="users" />{" "}{t("Invite friends")}</button>}
            {isOwner && <button onClick={() => setModal('edit')}><Icon name="edit" />{" "}{t("Edit board")}</button>}
            {isOwner && <button className="bad" onClick={() => setModal('delete')}><Icon name="trash" />{" "}{t("Delete board")}</button>}
            {!isOwner && <button className="bad" onClick={() => setModal('leave')}><Icon name="ban" />{" "}{t("Leave board")}</button>}
          </div>
        </Modal>
      )}
      {sending && <SendToFriend board={board} onClose={() => setSending(false)} />}
      {!loading && <RelatedDiscoveries board={board} pins={pins} />}
      {modal === 'edit' && <BoardForm board={board} onClose={() => setModal(null)} />}
      {modal === 'invite' && <InviteModal board={board} onClose={() => setModal(null)} />}
      {modal === 'leave' && (
        <Modal title={t("Leave this board?")} onClose={() => setModal(null)}>
          <p style={{ margin: '10px 0 20px' }}>{t('You will no longer see “{name}”. The items you added stay on the board.', { name: board.name })}</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn ghost" onClick={() => setModal(null)}>{t("Cancel")}</button>
            <button className="btn danger" onClick={async () => { try { await leaveBoard(board.id, user!.uid); toast(t("You left the board"), 'ok'); go('boards'); } catch (e) { toast(errMsg(e, 'Could not leave the board.'), 'error'); } }}>{t("Leave")}</button>
          </div>
        </Modal>
      )}
      {modal === 'add' && <AddPin boardId={board.id} onClose={() => setModal(null)} />}
      {modal === 'delete' && (
        <Modal title={t("Delete board?")} onClose={() => setModal(null)}>
          <p style={{ margin: '10px 0 20px' }}>{t('“{name}” and everything in it will be removed. This cannot be undone.', { name: board.name })} ({tn('item', board.pinCount)})</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn ghost" onClick={() => setModal(null)}>{t("Cancel")}</button>
            <button className="btn danger" onClick={async () => { try { await deleteBoardDoc(board.id); toast(t("Board deleted"), 'ok'); go('boards'); } catch (e) { toast(errMsg(e, 'Could not delete the board.'), 'error'); } }}>{t("Delete")}</button>
          </div>
        </Modal>
      )}
      {open && <PinModal boardId={board.id} pin={open} pins={pins} ownerId={board.ownerId} canWrite onClose={() => setOpen(null)} onOpen={setOpen} />}
    </>
  );
}

/** A public board opened from a shared link (read only). */
function SharedBoard({ id }: { id: string }) {
  const [b, setB] = useState<Board | null | undefined>(undefined);
  useEffect(() => {
    getDoc(doc(db, 'boards', id)).then(s => setB(s.exists() && (s.data() as Board).visibility === 'public' ? { id: s.id, ...(s.data() as Omit<Board, 'id'>) } : null)).catch(() => setB(null));
  }, [id]);
  if (b === undefined) return <p className="sub">{t("Loading…")}</p>;
  if (!b) return <State icon="lock" title={t("Board not found")} text={t("It may be private, or it was deleted.")}><button className="btn" onClick={() => go('boards')}>{t("Back to boards")}</button></State>;
  return <BoardPeek board={b} onClose={() => go('boards')} />;
}

/* ---------- page ---------- */
export function Boards({ id }: { id?: string }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const { boards, ready } = useBoards();
  const [creating, setCreating] = useState(false);
  const [starting, setStarting] = useState(false);
  const [kind, setKind] = useState<'all' | 'private' | 'public' | 'shared'>('all');
  const isShared = (b: Board) => b.ownerId !== user?.uid || !!b.collaborators?.length;
  const favs = profile?.favBoards ?? [];
  const at = useMemo(() => (user && ready ? activity(user.uid, boards) : {}), [user, ready, boards]);
  const listed = orderBoards(boards.filter(b => (kind === 'all' ? true : kind === 'shared' ? isShared(b) : b.visibility === kind)), favs, at);
  const board = id ? boards.find(b => b.id === id) : undefined;

  if (id) {
    if (!ready) return <p className="sub">{t("Loading…")}</p>;
    if (!board) return <SharedBoard id={id} />;
    return <BoardDetail board={board} />;
  }

  return (
    <>
      <header className="largehd">
        <h1>{t("Boards")}</h1>
        <button className="tool pri" aria-label={t("New board")} onClick={() => setCreating(true)}><Icon name="plus" /></button>
      </header>
      {!ready && <SkeletonCards n={4} ratio={0.8} />}
      {ready && boards.length === 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>{t("Start with a few boards")}</h3>
          <p className="sub" style={{ margin: '6px 0 12px' }}>{t("We can create private boards from your interests, so you can start saving right away. You can rename or delete them anytime.")}</p>
          <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn pri" disabled={starting} onClick={async () => { if (!user) return; setStarting(true); try { await createStarterBoards(user.uid, profile?.interests ?? []); } catch (e) { toast(errMsg(e, 'Could not create the boards. Please try again.'), 'error'); } finally { setStarting(false); } }}>{t("Create starter boards")}</button>
          <button className="btn" onClick={() => setCreating(true)}>{t("Create my own")}</button>
          </div>
        </div>
      )}
      {boards.length > 1 && <div className="boardfilter"><GlassTabs label={t("Show boards")} value={kind} onChange={setKind} options={[['all', 'filter|All'], ['private', 'filter|Private'], ['public', 'filter|Public'], ['shared', 'filter|Shared']]} /></div>}
      {ready && boards.length > 0 && listed.length === 0 && (
        <State icon={kind === 'shared' ? 'users' : kind === 'public' ? 'globe' : 'lock'} title={t(`No ${kind} boards`)}
          text={kind === 'shared' ? t("Open one of your boards and invite a friend to build it together.") : kind === 'public' ? t("Make a board public from its Edit screen.") : t("New boards are private unless you choose otherwise.")} />
      )}
      <div className="bgrid">
        {listed.map(b => (
          <button key={b.id} className="bc" aria-label={`${t('Open board {name}', { name: b.name })}, ${t(b.visibility)}, ${tn('item', b.pinCount)}${isShared(b) ? `, ${t('shared')}` : ''}`} onClick={() => go('boards', b.id)}>
            <div className="cv"><BoardCover board={b} /><span className="t">{b.name}</span>{favs.includes(b.id) && <span className="fav" aria-label={t("Favourite")}><Icon name="star" size={14} /></span>}</div>
            <div className="m"><span>{visIcon(b.visibility)} {b.visibility === 'public' ? t("Public") : t("Private")}</span><span>· {tn('item', b.pinCount)}</span>{isShared(b) && <span>· {b.ownerId !== user?.uid ? t("Shared with you") : t("With friends")}</span>}</div>
          </button>
        ))}
      </div>
      {creating && <BoardForm onClose={() => setCreating(false)} />}
    </>
  );
}
