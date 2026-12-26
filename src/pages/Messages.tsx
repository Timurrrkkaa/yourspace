import { go } from '../lib/router';
import { useItemUI } from '../components/feed';
import { State } from '../components/States';
import { arrayRemove, arrayUnion } from 'firebase/firestore';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { SwipeReply } from '../components/SwipeReply';
import { errMsg } from '../lib/errors';
import { Avatar } from '../components/Avatar';
import { Credit } from '../components/Credit';
import { Icon } from '../components/Icon';
import { useToast } from '../context/ToastContext';
import { useChatsCtx } from '../context/ChatsContext';
import { lastSeenText, useLastSeen } from '../lib/lastSeen';
import { trackPresence } from '../lib/presence';
import { MAX_VOICE_SECONDS, sendVoiceMessage, startRecording, voiceSupported, type Recorder } from '../lib/voice';
import { enablePush, pushStatus, setViewingChat, testPush, type PushStatus } from '../lib/push';
import { REACTIONS, acceptRequest, declineRequest, isMutual, pingTyping, chatIdFor, reactToMessage, editMessage, deleteMessage, sendMessage, useMessages, type Chat, type Message } from '../lib/chat';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { sendPhotoMessage } from '../lib/photo';
import { notifyPush } from '../lib/push';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import type { Person } from '../types';
import { t, locale, tx, preview } from '../lib/i18n';

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
/** Messages from one person, minutes apart, read as one block. */
const together = (a?: Message, b?: Message) => !!a && !!b && a.from === b.from && sameDay(a.createdAt, b.createdAt) && Math.abs(b.createdAt - a.createdAt) < 5 * 60_000;
const clock = (t: number) => new Date(t).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
function dayLabel(at: number) {
  if (sameDay(at, Date.now())) return t('Today');
  if (sameDay(at, Date.now() - 86_400_000)) return t('Yesterday');
  const old = new Date(at).getFullYear() !== new Date().getFullYear();
  return new Date(at).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', ...(old ? { year: 'numeric' as const } : {}) });
}

interface Props { selfId: string; chats: Chat[]; people: Record<string, Person>; current: string | null; onSelect: (id: string | null) => void; onFriends: () => void }

/** A board link inside a message becomes a button. Only the board's id is used, never the address around it. */
function BoardLink({ text }: { text: string }) {
  const id = /#boards\/([A-Za-z0-9]{10,40})\b/.exec(text)?.[1];
  return id ? <button type="button" className="btn sm" style={{ display: 'flex', marginTop: 8 }} onClick={e => { e.stopPropagation(); go('boards', id); }}><Icon name="grid" size={14} />{" "}{t("Open board")}</button> : null;
}

function ShareCard({ m }: { m: Message }) {
  const ui = useItemUI();
  const news = useNews();
  const posts = usePosts();
  const s = m.share!;
  const found = (s.kind === 'post' ? posts.byId(s.id) : news.byId(s.id));
  const img = found?.img ?? (s.img && /^https:\/\/images\.(unsplash|pexels)\.com\//.test(s.img) ? s.img : null);
  const open = s.url && /^https:\/\//.test(s.url) ? s.url : '';
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', maxWidth: 260 }}>
      {img && <img src={img} alt="" referrerPolicy="no-referrer" style={{ display: 'block', width: '100%', maxHeight: 180, objectFit: 'cover' }} />}
      <div style={{ padding: 10 }}>
        <b style={{ fontSize: 'var(--t-small)', display: 'block' }}>{s.title}</b>
        <span className="sub" style={{ fontSize: 'var(--t-caption)' }}><Credit source={s.source} url={s.url} />{s.kind === 'post' ? t(" · community photo") : ''}</span>
        {open && !/Unsplash$|Pexels$/.test(s.source) && <div><a href={open} target="_blank" rel="noopener noreferrer" style={{ fontSize: 'var(--t-meta)' }}>{t("Open article ↗")}</a></div>}
        {found && (
          <div className="row" style={{ marginTop: 8, gap: 6 }} onClick={e => e.stopPropagation()}>
            <button type="button" className="btn sm" onClick={() => ui.open(found)}>{t("Open")}</button>
            <button type="button" className="btn sm" onClick={() => ui.save(found)}><Icon name="bookmark" size={14} />{" "}{t("Save")}</button>
          </div>
        )}
      </div>
      {ui.modals && <div onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>{ui.modals}</div>}
    </div>
  );
}

export function Messages({ selfId, chats, people, current, onSelect, onFriends }: Props) {
  const toast = useToast();
  const { isUnread, markRead, requests, declined } = useChatsCtx();
  const [showRequests, setShowRequests] = useState(false);
  const [ps, setPs] = useState<PushStatus | null>(null);
  useEffect(() => { pushStatus().then(setPs).catch(() => setPs('unsupported')); }, []);
  async function turnOn() {
    try { await enablePush(selfId); setPs(await pushStatus()); }
    catch (e) { toast(t('Could not turn on notifications: ') + (e instanceof Error ? tx(e.message) : t('unknown error'))); setPs(await pushStatus().catch(() => 'unsupported' as const)); }
  }
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(!!current);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function pickPhoto(f?: File) {
    if (!f || !cur || busy) return;
    if (!f.type.startsWith('image/')) { toast(t("Please choose an image.")); return; }
    setBusy(true);
    try { const id = await sendPhotoMessage(cur, f); void notifyPush(id); }
    catch (e) { toast(e instanceof Error && e.message ? e.message : t("Photo not sent."), 'error'); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }
  // The conversation stays on its latest message unless the reader has scrolled up to older ones.
  const listRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const toEnd = () => { const el = listRef.current; if (el && atEnd.current) el.scrollTop = el.scrollHeight; };
  const [sel, setSel] = useState<string | null>(null);
  const { profile, patch } = useAuth();
  const [editing, setEditing] = useState<string | null>(null);
  const [fwd, setFwd] = useState<string | null>(null);
  const [find, setFind] = useState<string | null>(null);
  const wantRec = useRef(false);
  const [now, setNow] = useState(Date.now());
  const [rec, setRec] = useState<{ r: Recorder | null; secs: number } | null>(null);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  useEffect(() => () => { rec?.r?.cancel(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!rec?.r) return;
    const t = window.setInterval(() => setRec(x => (x ? { ...x, secs: x.secs + 1 } : x)), 1000);
    return () => window.clearInterval(t);
  }, [!!rec?.r]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (rec && rec.secs >= MAX_VOICE_SECONDS) void finishVoice(true); }, [rec?.secs]); // eslint-disable-line react-hooks/exhaustive-deps
  async function beginVoice() {
    if (busy || rec) return;
    wantRec.current = true;
    setRec({ r: null, secs: 0 }); // show the bar at once; the microphone may take a moment (or ask permission)
    try {
      const r = await Promise.race([startRecording(), new Promise<never>((_, rej) => window.setTimeout(() => rej(new Error('timeout')), 10000))]);
      if (!wantRec.current) { r.cancel(); return; }
      setRec(x => (x ? { ...x, r } : x));
    } catch (e) { wantRec.current = false; setRec(null); toast(e instanceof Error && e.message === 'timeout' ? t("The microphone did not start. Close the app, reopen it and try again.") : t("Microphone not available. Allow it in your browser settings."), 'error'); }
  }
  async function finishVoice(sendIt: boolean) {
    const cur0 = rec; if (!cur0) return;
    wantRec.current = false;
    setRec(null);
    if (!cur0.r) return;
    if (!sendIt) { cur0.r.cancel(); return; }
    setBusy(true);
    try { const { blob, seconds, info } = await cur0.r.stop(); if (!cur) return; const id = await sendVoiceMessage(cur, blob, seconds, info); void notifyPush(id); }
    catch (e) { toast(e instanceof Error && e.message ? e.message : t("Voice message not sent."), 'error'); }
    finally { setBusy(false); }
  }
  const [reply, setReply] = useState<Message['replyTo'] | null>(null);

  // Conversations, plus the person we are about to write to for the first time.
  const other = (c: Chat) => c.members.find(m => m !== selfId) ?? '';
  const asRow = (c: Chat) => ({ id: other(c), last: c });
  const rows = chats.map(asRow).filter(r => r.id);
  const asked = requests.map(asRow).filter(r => r.id);
  if (current && !rows.some(r => r.id === current) && !asked.some(r => r.id === current)) rows.unshift({ id: current, last: undefined as unknown as Chat });
  const listed = showRequests && asked.length ? asked : rows;
  const cur = current ?? listed[0]?.id ?? null;
  const msgs = useMessages(cur ? chatIdFor(selfId, cur) : null);
  const curPerson = cur ? people[cur] : undefined;
  const presence = useLastSeen(cur);

  useEffect(() => { setOpen(!!current); }, [current]);
  // While a conversation is open the page behaves like a full-screen chat (CSS hides the tab bar).
  useEffect(() => {
    document.body.classList.toggle('chat-open', open);
    return () => document.body.classList.remove('chat-open');
  }, [open]);
  // iPhone does not shrink the page when the keyboard opens: follow the part of the screen that is really visible.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) return;
    const root = document.body;
    const fit = () => {
      if (vv.scale > 1.05) return; // pinch zoom is left alone
      root.style.setProperty('--vvh', `${vv.height}px`);
      root.style.setProperty('--vvt', `${vv.offsetTop}px`);
      root.classList.toggle('kb', window.innerHeight - vv.height > 140);
    };
    fit();
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit);
      root.style.removeProperty('--vvh'); root.style.removeProperty('--vvt'); root.classList.remove('kb');
    };
  }, [open]);
  // Tell the service worker which conversation is on screen (it lives in the URL hash), so no push is shown for it.
  useEffect(() => {
    if (!cur) return;
    const id = chatIdFor(selfId, cur);
    setViewingChat(id);
    const stopPresence = trackPresence(selfId, id);
    window.history.replaceState(null, '', `#social/${id}`);
    return () => { stopPresence(); setViewingChat(null); if (window.location.hash.startsWith('#social/')) window.history.replaceState(null, '', '#social'); };
  }, [cur, selfId]);
  const curChat = [...chats, ...requests, ...declined].find(c => c.members.includes(cur ?? '#'));
  const incoming = !!curChat?.status && curChat.by !== selfId;
  const waiting = !!curChat?.status && curChat.by === selfId;
  const pending = incoming || waiting;
  // A first message to someone who has not added you back goes as a request: say so before they type.
  const [firstIsRequest, setFirstIsRequest] = useState(false);
  useEffect(() => {
    setFirstIsRequest(false);
    if (!cur || curChat) return;
    let off = false;
    isMutual(selfId, cur).then(m => { if (!off) setFirstIsRequest(!m); }).catch(() => {});
    return () => { off = true; };
  }, [cur, !!curChat, selfId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function answer(what: 'accept' | 'decline' | 'block') {
    if (!cur || !curChat) return;
    if (what === 'block' && !window.confirm(t('Block {name}? They will not be able to message you, and you will no longer see them or their photos.', { name: curPerson?.name ?? t('Member') }))) return;
    try {
      if (what === 'block') await patch({ blocked: arrayUnion(cur), friends: arrayRemove(cur) });
      else await (what === 'accept' ? acceptRequest : declineRequest)(curChat.id);
      setShowRequests(false);
      if (what !== 'accept') { setOpen(false); onSelect(null); }
    } catch (e) { toast(errMsg(e, 'Could not answer the request.'), 'error'); }
  }
  const lastMineId = [...msgs].reverse().find(x => x.from === selfId)?.id;
  const typedAt = cur ? curChat?.typing?.[cur] ?? 0 : 0;
  // Devices' clocks differ, so we never compare their time with ours: we note WHEN WE SAW the value change and show "typing" for 5 s from then.
  const seenTyping = useRef<{ chat: string; val: number; at: number }>({ chat: '', val: 0, at: 0 });
  if (cur && seenTyping.current.chat !== cur) seenTyping.current = { chat: cur, val: typedAt, at: 0 }; // old value when opening a chat: not typing
  else if (cur && seenTyping.current.val !== typedAt) seenTyping.current = { chat: cur, val: typedAt, at: Date.now() };
  // Their own message ends it (both numbers come from the same clock, theirs).
  const otherTyping = !!cur && typedAt > 0 && now - seenTyping.current.at < 5000 && !(curChat?.lastFrom === cur && curChat.lastAt >= typedAt);
  const curUnread = !!curChat && isUnread(curChat) && open;
  useEffect(() => { if (curUnread && curChat) markRead(curChat.id); }, [curUnread, curChat?.lastAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasRows = rows.length + asked.length > 0;
  useLayoutEffect(() => { atEnd.current = true; }, [cur, open]);
  useLayoutEffect(() => {
    if (msgs[msgs.length - 1]?.from === selfId) atEnd.current = true; // what I just sent is always shown
    toEnd();
  }, [cur, open, msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // the keyboard, the reply bar or "is typing" shrink the list: keep the end in view
    if (!listRef.current || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(toEnd);
    watch.observe(listRef.current);
    return () => watch.disconnect();
  }, [hasRows]); // eslint-disable-line react-hooks/exhaustive-deps

  const inputRef = useRef<HTMLInputElement>(null);
  function startReply(m: Message, label: string) {
    if (editing) { setEditing(null); setDraft(''); }
    setReply({ id: m.id, text: label.slice(0, 80), from: m.from });
    setSel(null);
    inputRef.current?.focus(); // called directly from the gesture, so the iPhone keyboard opens
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !cur || busy) return;
    setBusy(true);
    try {
      if (editing) { await editMessage(chatIdFor(selfId, cur), editing, body); setEditing(null); }
      else { await sendMessage(selfId, cur, body, undefined, reply ?? undefined); setReply(null); }
      setDraft('');
    } catch (e) { toast(errMsg(e, 'Message not sent. Please try again.'), 'error'); } finally { setBusy(false); }
  }

  const msgFor: Record<PushStatus, string> = {
    unconfigured: 'Push is not set up on this site yet (missing VITE_VAPID_PUBLIC_KEY in Vercel, then Redeploy).',
    unsupported: 'This browser cannot receive push notifications (on iPhone, add the site to the Home Screen first).',
    denied: 'Notifications are blocked for this site. Allow them in your browser settings, then reload.',
    off: 'Get a notification when a friend writes to you, even when YourSpace is closed.',
    on: 'Notifications are on for this device ✓',
  };
  // Nothing to show when the site has no push keys: a member cannot do anything about it.
  const banner = ps && ps !== 'unconfigured' && (
    <div className="card row between wrap chat-banner" style={{ padding: 14, marginBottom: 12 }}>
      <span style={{ opacity: ps === 'on' ? 0.7 : 1 }}>{msgFor[ps]}</span>
      {ps === 'on' && <button className="btn sm" onClick={() => testPush().then(m => toast(m)).catch(() => toast(t("Test failed: could not reach the server."), 'error'))}>{t("Send test")}</button>}
      {ps === 'off' && <button className="btn sm pri" onClick={turnOn}>{t("Turn on notifications")}</button>}
    </div>
  );
  if (!hasRows) return <>{banner}<State icon="msg" title={t("No conversations yet")} text={t("Tap the message button next to a friend to write to them.")}><button className="btn pri" onClick={onFriends}>{t("See my friends")}</button></State></>;

  return (
    <div className={open ? 'chatwrap open' : 'chatwrap'}>
    {banner}
    <div className={`chat ${open ? 'open' : ''}`}>
      <div className="cl">
        {asked.length > 0 && <button type="button" className="btn sm" style={{ margin: 10 }} onClick={() => { setShowRequests(!showRequests); onSelect(null); }}>{showRequests ? t('Back to conversations') : t('Message requests ({n})', { n: asked.length })}</button>}
        {listed.map(r => {
          const p = people[r.id];
          return (
            <button key={r.id} className={`cr ${r.id === cur ? 'on' : ''}`} onClick={() => { onSelect(r.id); setOpen(true); }}>
              <Avatar name={p?.name ?? '?'} hue={p?.hue ?? 265} photo={p?.photo ?? null} size={42} />
              <span className="grow"><b>{p?.name ?? t("Member")}</b>{r.last && isUnread(r.last) && <i className="udot" aria-label={t("Unread")} />}<br /><span className="sub" style={{ fontSize: 'var(--t-meta)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.last ? (r.last.lastFrom === selfId ? t('You: ') : '') + preview(r.last.lastMessage) : t("Say hi")}</span></span>
            </button>
          );
        })}
      </div>
      <div className="cp">
        <div className="row" style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }}>
          <button className="ib back" aria-label={t("Back to conversations")} onClick={() => setOpen(false)}><Icon name="back" /></button>
          {curPerson && <><Avatar name={curPerson.name} hue={curPerson.hue} photo={curPerson.photo} size={36} /><span style={{ lineHeight: 1.25, minWidth: 0 }}><b>{curPerson.name}</b>{presence && <span className="sub" style={{ display: 'block', fontSize: 'var(--t-caption)' }}>{lastSeenText(presence, now)}</span>}</span></>}
          <button className="ib" style={{ marginLeft: 'auto' }} aria-label={t("Search in this conversation")} onClick={() => setFind(find === null ? '' : null)}><Icon name="search" size={18} /></button>
        </div>
        {find !== null && <div style={{ padding: '8px 14px' }}><input className="input" autoFocus type="search" placeholder={t("Search in this conversation…")} aria-label={t("Search in this conversation")} value={find} onChange={e => setFind(e.target.value)} /></div>}
        <div className="cm" aria-live="polite" ref={listRef}
          onScroll={e => { const el = e.currentTarget; if (el.clientHeight) atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
          onLoadCapture={toEnd} onLoadedMetadataCapture={toEnd}>
          {msgs.length ? msgs.filter(m => !find?.trim() || (m.text ?? '').toLowerCase().includes(find.trim().toLowerCase())).map((m, i, shownMsgs) => {
            const prev = shownMsgs[i - 1], next = shownMsgs[i + 1];
            const joinUp = together(prev, m), joinDown = together(m, next);
            const mine = m.from === selfId;
            const counts: Record<string, number> = {};
            Object.values(m.reactions ?? {}).forEach(e => { counts[e] = (counts[e] ?? 0) + 1; });
            const mineR = m.reactions?.[selfId];
            const label = m.share ? `🔗 ${m.share.title}` : m.img ? t('📷 Photo') : m.audio ? t('🎤 Voice message') : m.text;
            const seen = mine && m.id === lastMineId ? ((curChat?.reads?.[cur ?? ''] ?? 0) >= m.createdAt ? t('Seen ✓✓') : t('Sent ✓')) : '';
            return (
              <Fragment key={m.id}>
              {(!prev || !sameDay(prev.createdAt, m.createdAt)) && <p className="daysep">{dayLabel(m.createdAt)}</p>}
              <SwipeReply onReply={() => startReply(m, label)}>
              <div className={`mrow ${mine ? 'me' : ''} ${joinUp ? 'jup' : ''} ${joinDown ? 'jdown' : ''}`}>
                {m.replyTo && <div className="quote">{m.replyTo.text}</div>}
                <div className={`bub ${m.share || m.img ? 'media' : ''} ${mine ? 'me' : ''}`} onClick={() => !pending && setSel(sel === m.id ? null : m.id)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') setSel(sel === m.id ? null : m.id); }}>
                  {m.share ? <ShareCard m={m} /> : m.audio ? <audio controls preload="metadata" src={m.audio} onClick={e => e.stopPropagation()} style={{ maxWidth: '100%', height: 36 }} /> : m.img ? <img src={m.img} alt={t("Photo")} style={{ display: 'block', maxWidth: '100%', maxHeight: 320, borderRadius: 'var(--r)' }} /> : <>{m.text}<BoardLink text={m.text} /></>}
                </div>
                {(!joinDown || seen || m.edited) && <span className="seen">{[clock(m.createdAt), m.edited ? 'edited' : '', seen].filter(Boolean).join(' · ')}</span>}
                {Object.keys(counts).length > 0 && <div className="rchips">{Object.entries(counts).map(([e, n]) => <span key={e} className={e === mineR ? 'on' : ''}>{e}{n > 1 ? ` ${n}` : ''}</span>)}</div>}
                {sel === m.id && cur && (
                  <div className="mact">
                    {REACTIONS.map(e => <button key={e} type="button" aria-label={t('React {e}', { e })} className={e === mineR ? 'on' : ''} onClick={() => { void reactToMessage(chatIdFor(selfId, cur), m.id, selfId, e === mineR ? null : e).catch(() => toast(t("Reaction not saved."), 'error')); setSel(null); }}>{e}</button>)}
                    <button type="button" className="rp" onClick={() => startReply(m, label)}>{t("Reply")}</button>
                    {m.text && !m.share && !m.img && !m.audio && <button type="button" className="rp" onClick={() => { setFwd(m.text); setSel(null); }}>{t("Forward")}</button>}
                    {mine && m.text && !m.share && !m.img && !m.audio && <button type="button" className="rp" onClick={() => { setEditing(m.id); setDraft(m.text); setSel(null); }}>{t("Edit")}</button>}
                    {mine && <button type="button" className="rp" onClick={() => { if (window.confirm(t("Delete this message for everyone?"))) void deleteMessage(chatIdFor(selfId, cur), m.id, m.id === msgs[msgs.length - 1]?.id).catch(() => toast(t("Could not delete the message."), 'error')); setSel(null); }}>{t("Delete")}</button>}
                  </div>
                )}
              </div>
              </SwipeReply>
              </Fragment>
            );
          }) : <p className="sub" style={{ margin: 'auto' }}>{t("No messages yet.")}</p>}
        </div>
        {otherTyping && <div className="typing" aria-live="polite">{curPerson?.name ?? t("They")}{" "}{t("is typing…")}</div>}
        {editing && <div className="rpv"><span>{t("Editing message")}</span><button type="button" className="ib" aria-label={t("Cancel editing")} onClick={() => { setEditing(null); setDraft(''); }}><Icon name="x" size={16} /></button></div>}
        {reply && <div className="rpv"><span>{t("Replying to:")}{" "}{reply.text}</span><button type="button" className="ib" aria-label={t("Cancel reply")} onClick={() => setReply(null)}><Icon name="x" size={16} /></button></div>}
        {(firstIsRequest && !curChat) && <p className="sub" style={{ padding: '6px 14px', fontSize: 'var(--t-meta)' }}>{t('This person has not added you back: your message will be sent as a request.')}</p>}
        {incoming ? (
          <div className="cf" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            <p className="sub" style={{ width: '100%', textAlign: 'center' }}>{t('{name} wants to chat with you.', { name: curPerson?.name ?? t('Member') })}</p>
            <button type="button" className="btn pri" onClick={() => void answer('accept')}>{t('Accept')}</button>
            <button type="button" className="btn" onClick={() => void answer('decline')}>{t('Decline')}</button>
            <button type="button" className="btn ghost" onClick={() => void answer('block')}>{t('Block')}</button>
          </div>
        ) : waiting ? (
          <p className="sub cf" style={{ justifyContent: 'center', textAlign: 'center' }}>{t('Request sent. You can write more once it is accepted.')}</p>
        ) : rec ? (
          <div className="cf recbar">
            <button type="button" className="ib" aria-label={t("Cancel recording")} onClick={() => void finishVoice(false)}><Icon name="trash" size={20} /></button>
            <span className="recdot">{rec.r ? '●' : '…'} {Math.floor(rec.secs / 60)}:{String(rec.secs % 60).padStart(2, '0')}</span>
            <button type="button" className="btn pri" aria-label={t("Send voice message")} disabled={!rec.r} onClick={() => void finishVoice(true)}><Icon name="send" size={18} /></button>
          </div>
        ) : (
        <form className="cf" onSubmit={send}>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => pickPhoto(e.target.files?.[0])} />
            {!firstIsRequest && <button type="button" className="ib" aria-label={t("Send a photo")} disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="image" size={20} /></button>}
            {!firstIsRequest && voiceSupported() && !draft && <button type="button" className="ib" aria-label={t("Record a voice message")} disabled={busy} onClick={() => void beginVoice()}><Icon name="mic" size={20} /></button>}
            <input ref={inputRef} enterKeyHint="send" className="input" placeholder={t("Message…")} autoComplete="off" maxLength={1000} aria-label={t("Message")} value={draft} onChange={e => { setDraft(e.target.value); if (cur && curChat && e.target.value) pingTyping(chatIdFor(selfId, cur), selfId); }} />
            <button className="btn pri" aria-label={t("Send")} disabled={busy || !draft.trim()}><Icon name="send" size={18} /></button>
          </form>
        )}
      </div>
    {fwd !== null && (
      <Modal top title={t("Forward to…")} onClose={() => setFwd(null)}>
        <div style={{ display: 'grid', gap: 6, marginTop: 8, maxHeight: '55dvh', overflowY: 'auto' }}>
          {(profile?.friends ?? []).map(id => people[id]).filter(Boolean).map(p => (
            <button key={p.id} className="uc" style={{ width: '100%', textAlign: 'left' }} onClick={async () => { try { await sendMessage(selfId, p.id, `↪ ${fwd}`.slice(0, 1000)); toast(t('Sent to {name}', { name: p.name }), 'ok'); setFwd(null); } catch (e) { toast(errMsg(e, 'Could not forward the message.'), 'error'); } }}>
              <Avatar name={p.name} hue={p.hue} photo={p.photo} size={36} /><div className="grow"><b>{p.name}</b></div>
            </button>
          ))}
          {!(profile?.friends ?? []).length && <p className="sub">{t("Add friends first to forward messages.")}</p>}
        </div>
      </Modal>
    )}
    </div>
    </div>
  );
}
