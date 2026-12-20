import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { useToast } from '../context/ToastContext';
import { useChatsCtx } from '../context/ChatsContext';
import { trackPresence } from '../lib/presence';
import { enablePush, pushStatus, setViewingChat, testPush, type PushStatus } from '../lib/push';
import { chatIdFor, sendMessage, useMessages, type Chat } from '../lib/chat';
import type { Person } from '../types';

interface Props { selfId: string; chats: Chat[]; people: Record<string, Person>; current: string | null; onSelect: (id: string | null) => void }

export function Messages({ selfId, chats, people, current, onSelect }: Props) {
  const toast = useToast();
  const { isUnread, markRead } = useChatsCtx();
  const [ps, setPs] = useState<PushStatus | null>(null);
  useEffect(() => { pushStatus().then(setPs).catch(() => setPs('unsupported')); }, []);
  async function turnOn() {
    try { await enablePush(selfId); setPs(await pushStatus()); }
    catch (e) { toast('Could not turn on notifications: ' + (e instanceof Error ? e.message : 'unknown error')); setPs(await pushStatus().catch(() => 'unsupported' as const)); }
  }
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(!!current);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Conversations, plus the person we are about to write to for the first time.
  const rows = chats.map(c => ({ id: c.members.find(m => m !== selfId) ?? '', last: c })).filter(r => r.id);
  if (current && !rows.some(r => r.id === current)) rows.unshift({ id: current, last: undefined as unknown as Chat });
  const cur = current ?? rows[0]?.id ?? null;
  const msgs = useMessages(cur ? chatIdFor(selfId, cur) : null);
  const curPerson = cur ? people[cur] : undefined;

  useEffect(() => { setOpen(!!current); }, [current]);
  // While a conversation is open the page behaves like a full-screen chat (CSS hides the tab bar).
  useEffect(() => {
    document.body.classList.toggle('chat-open', open);
    return () => document.body.classList.remove('chat-open');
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
  const curChat = chats.find(c => c.members.includes(cur ?? '#'));
  const curUnread = !!curChat && isUnread(curChat) && open;
  useEffect(() => { if (curUnread && curChat) markRead(curChat.id); }, [curUnread, curChat?.lastAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, cur]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const t = draft.trim();
    if (!t || !cur || busy) return;
    setBusy(true);
    try { await sendMessage(selfId, cur, t); setDraft(''); } catch { toast('Message not sent. Please try again.'); } finally { setBusy(false); }
  }

  const msgFor: Record<PushStatus, string> = {
    unconfigured: 'Push is not set up on this site yet (missing VITE_VAPID_PUBLIC_KEY in Vercel, then Redeploy).',
    unsupported: 'This browser cannot receive push notifications (on iPhone, add the site to the Home Screen first).',
    denied: 'Notifications are blocked for this site. Allow them in your browser settings, then reload.',
    off: 'Get a notification when a friend writes to you, even when YourSpace is closed.',
    on: 'Notifications are on for this device ✓',
  };
  const banner = ps && (
    <div className="card row between wrap chat-banner" style={{ padding: 14, marginBottom: 12 }}>
      <span style={{ opacity: ps === 'on' ? 0.7 : 1 }}>{msgFor[ps]}</span>
      {ps === 'on' && <button className="btn sm" onClick={() => testPush().then(m => toast(m)).catch(() => toast('Test failed: could not reach the server.'))}>Send test</button>}
      {ps === 'off' && <button className="btn sm pri" onClick={turnOn}>Turn on notifications</button>}
    </div>
  );
  if (!rows.length) return <>{banner}<div className="empty">No conversations yet. Open a profile in Friends or Discover and tap Message.</div></>;

  return (
    <div className={open ? 'chatwrap open' : 'chatwrap'}>
    {banner}
    <div className={`chat ${open ? 'open' : ''}`}>
      <div className="cl">
        {rows.map(r => {
          const p = people[r.id];
          return (
            <button key={r.id} className={`cr ${r.id === cur ? 'on' : ''}`} onClick={() => { onSelect(r.id); setOpen(true); }}>
              <Avatar name={p?.name ?? '?'} hue={p?.hue ?? 265} photo={p?.photo ?? null} size={42} />
              <span className="grow"><b>{p?.name ?? 'Member'}</b>{r.last && isUnread(r.last) && <i className="udot" aria-label="Unread" />}<br /><span className="sub" style={{ fontSize: 13, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.last ? (r.last.lastFrom === selfId ? 'You: ' : '') + r.last.lastMessage : 'Say hi'}</span></span>
            </button>
          );
        })}
      </div>
      <div className="cp">
        <div className="row" style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }}>
          <button className="ib back" aria-label="Back to conversations" onClick={() => setOpen(false)}><Icon name="back" /></button>
          {curPerson && <><Avatar name={curPerson.name} hue={curPerson.hue} photo={curPerson.photo} size={36} /><b>{curPerson.name}</b></>}
        </div>
        <div className="cm" aria-live="polite">
          {msgs.length ? msgs.map(m => <div key={m.id} className={`bub ${m.from === selfId ? 'me' : ''}`}>{m.text}</div>) : <p className="sub" style={{ margin: 'auto' }}>No messages yet.</p>}
          <div ref={endRef} />
        </div>
        <form className="cf" onSubmit={send}>
          <input className="input" placeholder="Message…" autoComplete="off" maxLength={1000} aria-label="Message" value={draft} onChange={e => setDraft(e.target.value)} />
          <button className="btn pri" aria-label="Send" disabled={busy}><Icon name="send" size={18} /></button>
        </form>
      </div>
    </div>
    </div>
  );
}
