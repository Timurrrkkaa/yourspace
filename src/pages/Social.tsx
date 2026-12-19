import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { SAMPLE_BY_ID, SAMPLE_PEOPLE } from '../data/people';
import { MOTIF } from '../data/feed';
import { art } from '../lib/art';
import { coverSrc } from '../lib/cover';
import { hash } from '../lib/hash';
import type { Board, Person, UserDoc } from '../types';

const toPerson = (id: string, d: Partial<UserDoc>): Person => ({
  id, name: d.name ?? 'Unknown', username: d.username ?? '', bio: d.bio ?? '', interests: d.interests ?? [], hue: d.hue ?? 265, photo: d.photo ?? null,
});

export function usePeople(friendIds: string[], selfId: string) {
  const [real, setReal] = useState<Record<string, Person>>({});
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'users'), limit(40)));
        if (off) return;
        const m: Record<string, Person> = {};
        snap.docs.forEach(d => { if (d.id !== selfId) m[d.id] = toPerson(d.id, d.data() as Partial<UserDoc>); });
        setReal(prev => ({ ...prev, ...m }));
      } catch (e) { console.error('people', e); }
    })();
    return () => { off = true; };
  }, [selfId]);

  // Resolve friends that were not in the first page of users (each id is tried once).
  const tried = useRef(new Set<string>());
  useEffect(() => {
    const missing = friendIds.filter(id => !id.startsWith('sample:') && !real[id] && !tried.current.has(id));
    if (!missing.length) return;
    missing.forEach(id => tried.current.add(id));
    Promise.all(missing.map(id => getDoc(doc(db, 'users', id)))).then(snaps => {
      const m: Record<string, Person> = {};
      snaps.forEach(s => { if (s.exists()) m[s.id] = toPerson(s.id, s.data() as Partial<UserDoc>); });
      if (Object.keys(m).length) setReal(prev => ({ ...prev, ...m }));
    }).catch(() => {});
  }, [friendIds, real]);

  return real;
}

function PersonModal({ p, isFriend, onToggle, onMessage, onClose }: { p: Person; isFriend: boolean; onToggle: () => void; onMessage: () => void; onClose: () => void }) {
  const [boards, setBoards] = useState<Board[] | null>(p.sample ? [] : null);
  useEffect(() => {
    if (p.sample) return;
    getDocs(query(collection(db, 'boards'), where('ownerId', '==', p.id), where('visibility', '==', 'public')))
      .then(s => setBoards(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Board, 'id'>) }))))
      .catch(() => setBoards([]));
  }, [p]);

  return (
    <Modal wide title="" onClose={onClose}>
      <div className="row" style={{ gap: 16, marginTop: -8 }}>
        <Avatar name={p.name} hue={p.hue} photo={p.photo} size={68} />
        <div><h2 style={{ fontSize: 22 }}>{p.name}</h2><p className="sub">@{p.username}{p.sample ? ' · sample person' : ''}</p></div>
      </div>
      {p.bio && <p style={{ margin: '14px 0' }}>{p.bio}</p>}
      <div className="chips" style={{ flexWrap: 'wrap' }}>{p.interests.map(i => <span key={i} className="chip on">{i}</span>)}</div>
      <div className="row wrap" style={{ margin: '16px 0' }}>
        {isFriend && <button className="btn pri" onClick={onMessage}><Icon name="msg" size={16} /> Message</button>}
        <button className={`btn ${isFriend ? '' : 'pri'}`} onClick={onToggle}>{isFriend ? 'Remove friend' : <><Icon name="uplus" size={16} /> Add friend</>}</button>
      </div>
      <h3 style={{ marginBottom: 10 }}>Public boards</h3>
      {boards === null && <p className="sub">Loading…</p>}
      {p.sample && <div className="ug" style={{ gridTemplateColumns: '1fr 1fr' }}>{(p.sampleBoards ?? []).map(n => (
        <div className="bc" key={n}><div className="cv" style={{ aspectRatio: '16/10' }}><img src={art(p.id + n, MOTIF[p.interests[hash(n) % p.interests.length]] ?? 'orbit', 300, 190)} alt="" /><span className="t" style={{ fontSize: 15 }}>{n}</span></div></div>
      ))}</div>}
      {boards && !p.sample && (boards.length ? (
        <div className="ug" style={{ gridTemplateColumns: '1fr 1fr' }}>{boards.map(b => (
          <div className="bc" key={b.id}><div className="cv" style={{ aspectRatio: '16/10' }}><img src={coverSrc(b.cover, 300, 190)} alt="" /><span className="t" style={{ fontSize: 15 }}>{b.name}</span></div><div className="m"><span>{b.pinCount} items</span></div></div>
        ))}</div>
      ) : <p className="sub">No public boards yet.</p>)}
    </Modal>
  );
}

type Msg = { me: boolean; t: string };
const REPLIES = ['Haha yes!', 'Send me the link 👀', 'That is such a good one', "Let's plan it this weekend", 'Saved it to my board ✨', 'Ooh, love this'];

export function Social() {
  const { user, profile, patch } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'friends' | 'discover' | 'messages'>('friends');
  const [q, setQ] = useState('');
  const [view, setView] = useState<Person | null>(null);
  const [chat, setChat] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [convos, setConvos] = useState<Record<string, Msg[]>>({});
  const [typing, setTyping] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const friendIds = profile?.friends ?? [];
  const real = usePeople(friendIds, user?.uid ?? '');
  const byId = useMemo(() => ({ ...SAMPLE_BY_ID, ...real }), [real]);

  const friends = friendIds.map(id => byId[id]).filter(Boolean);
  const discover = [...Object.values(real), ...SAMPLE_PEOPLE].filter(p => !friendIds.includes(p.id));
  const match = (p: Person) => { const s = q.trim().toLowerCase(); return !s || `${p.name} ${p.username} ${p.interests.join(' ')}`.toLowerCase().includes(s); };
  const cur = chat && friendIds.includes(chat) ? chat : friends[0]?.id ?? null;
  const msgs = cur ? convos[cur] ?? [] : [];

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, typing, tab, cur]);

  if (!profile) return null;

  const addFriend = async (p: Person) => { try { await patch({ friends: arrayUnion(p.id) }); toast(`${p.name} added`); } catch { toast('Could not add friend.'); } };
  const removeFriend = async (p: Person) => { try { await patch({ friends: arrayRemove(p.id) }); toast(`${p.name} removed`); } catch { toast('Could not remove friend.'); } };
  const openChat = (id: string) => { setChat(id); setChatOpen(true); setTab('messages'); setView(null); };

  function send(e: FormEvent) {
    e.preventDefault();
    const t = draft.trim();
    if (!t || !cur) return;
    const id = cur;
    setConvos(c => ({ ...c, [id]: [...(c[id] ?? []), { me: true, t }] }));
    setDraft(''); setTyping(id);
    window.setTimeout(() => {
      setConvos(c => ({ ...c, [id]: [...(c[id] ?? []), { me: false, t: REPLIES[Math.floor(Math.random() * REPLIES.length)] }] }));
      setTyping(null);
    }, 1100);
  }

  const card = (p: Person) => {
    const isF = friendIds.includes(p.id);
    const shared = p.interests.filter(i => profile.interests.includes(i));
    return (
      <div className="uc" key={p.id}>
        <Avatar name={p.name} hue={p.hue} photo={p.photo} size={52} />
        <div className="grow">
          <button className="nm" onClick={() => setView(p)}>{p.name}</button>
          <span className="sub" style={{ fontSize: 13 }}>@{p.username}{shared.length ? ' · ' + shared.join(', ') : ''}</span>
        </div>
        {isF
          ? <><button className="ib" aria-label={`Message ${p.name}`} onClick={() => openChat(p.id)}><Icon name="msg" /></button><button className="ib" aria-label="Remove friend" onClick={() => removeFriend(p)}><Icon name="ucheck" /></button></>
          : <button className="btn sm pri" onClick={() => addFriend(p)}><Icon name="uplus" size={15} /> Add</button>}
      </div>
    );
  };

  const tabs = [['friends', `Friends (${friendIds.length})`], ['discover', 'Discover'], ['messages', 'Messages']] as const;
  const list = (tab === 'friends' ? friends : discover).filter(match);

  return (
    <>
      <header className="hd">
        <div><p className="eyebrow">Community</p><h1>Social</h1></div>
        {tab !== 'messages' && (
          <div className="search">
            <span aria-hidden="true"><Icon name="search" size={18} /></span>
            <input className="input" type="search" placeholder="Search people" aria-label="Search people" value={q} onChange={e => setQ(e.target.value)} />
          </div>
        )}
      </header>
      <div className="tabs" role="tablist">
        {tabs.map(([k, l]) => <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab !== 'messages' && (list.length
        ? <div className="ug">{list.map(card)}</div>
        : <div className="empty">{tab === 'friends' ? 'No friends yet — YourSpace works great solo. Try Discover.' : 'You are connected with everyone here.'}</div>)}

      {tab === 'messages' && (friends.length ? (
        <div className={`chat ${chatOpen ? 'open' : ''}`}>
          <div className="cl">
            {friends.map(u => {
              const last = (convos[u.id] ?? []).slice(-1)[0];
              return (
                <button key={u.id} className={`cr ${u.id === cur ? 'on' : ''}`} onClick={() => { setChat(u.id); setChatOpen(true); }}>
                  <Avatar name={u.name} hue={u.hue} photo={u.photo} size={42} />
                  <span className="grow"><b>{u.name}</b><br /><span className="sub" style={{ fontSize: 13, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{last ? (last.me ? 'You: ' : '') + last.t : 'Say hi'}</span></span>
                </button>
              );
            })}
          </div>
          <div className="cp">
            <div className="row" style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }}>
              <button className="ib back" aria-label="Back to conversations" onClick={() => setChatOpen(false)}><Icon name="back" /></button>
              {cur && byId[cur] && <><Avatar name={byId[cur].name} hue={byId[cur].hue} photo={byId[cur].photo} size={36} /><b>{byId[cur].name}</b></>}
              <span className="proto" style={{ marginLeft: 'auto' }}>Mock chat · real-time in Phase 2</span>
            </div>
            <div className="cm" aria-live="polite">
              {msgs.length ? msgs.map((m, i) => <div key={i} className={`bub ${m.me ? 'me' : ''}`}>{m.t}</div>) : <p className="sub" style={{ margin: 'auto' }}>No messages yet.</p>}
              {typing === cur && <div className="bub" aria-label="typing">…</div>}
              <div ref={endRef} />
            </div>
            <form className="cf" onSubmit={send}>
              <input className="input" placeholder="Message…" autoComplete="off" aria-label="Message" value={draft} onChange={e => setDraft(e.target.value)} />
              <button className="btn pri" aria-label="Send"><Icon name="send" size={18} /></button>
            </form>
          </div>
        </div>
      ) : <div className="empty">Add friends to start a conversation.</div>)}

      {view && <PersonModal p={view} isFriend={friendIds.includes(view.id)} onClose={() => setView(null)}
        onToggle={() => (friendIds.includes(view.id) ? removeFriend(view) : addFriend(view))} onMessage={() => openChat(view.id)} />}
    </>
  );
}
