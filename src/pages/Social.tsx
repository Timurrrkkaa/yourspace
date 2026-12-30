import { GlassTabs } from '../components/GlassTabs';
import { useEffect, useRef, useState } from 'react';
import { errMsg } from '../lib/errors';
import { arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { coverSrc } from '../lib/cover';
import { useChatsCtx } from '../context/ChatsContext';
import { Messages } from './Messages';
import { notifyEvent, reportUser } from '../lib/posts';
import { inviteFriend } from '../lib/invite';
import { BoardPeek } from '../components/Explore';
import { usePosts } from '../context/PostsContext';
import { State, SkeletonRows } from '../components/States';
import type { Board, Person, UserDoc } from '../types';
import { t, tn } from '../lib/i18n';

const toPerson = (id: string, d: Partial<UserDoc>): Person => ({
  id, name: d.name ?? 'Unknown', username: d.username ?? '', bio: d.bio ?? '', interests: d.interests ?? [], hue: d.hue ?? 265, photo: d.photo ?? null,
});

export function usePeople(friendIds: string[], selfId: string, onLoaded?: () => void) {
  const [real, setReal] = useState<Record<string, Person>>({});
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'users'), where('private', '==', false), limit(40)));
        if (off) return;
        const m: Record<string, Person> = {};
        snap.docs.forEach(d => { if (d.id !== selfId) m[d.id] = toPerson(d.id, d.data() as Partial<UserDoc>); });
        setReal(prev => ({ ...prev, ...m }));
      } catch (e) { console.error('people', e); }
      if (!off) onLoaded?.();
    })();
    return () => { off = true; };
  }, [selfId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Resolve friends that were not in the first page of users (each id is tried once).
  const tried = useRef(new Set<string>());
  useEffect(() => {
    const missing = friendIds.filter(id => !real[id] && !tried.current.has(id));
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

function PersonModal({ p, isFriend, onToggle, onMessage, onBlock, onClose }: { p: Person; isFriend: boolean; onToggle: () => void; onMessage: () => void; onBlock: () => void; onClose: () => void }) {
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [peek, setPeek] = useState<Board | null>(null);
  const posts = usePosts();
  const photos = posts.items.filter(i => i.authorId === p.id).slice(0, 6);
  const [reporting, setReporting] = useState(false);
  const [sent, setSent] = useState('');
  const send = async (reason: string) => { try { await reportUser(p.id, reason); setSent('Thanks, we will review this report.'); setReporting(false); } catch (e) { setSent(e instanceof Error ? e.message : 'Could not send the report.'); } };
  useEffect(() => {
    getDocs(query(collection(db, 'boards'), where('ownerId', '==', p.id), where('visibility', '==', 'public')))
      .then(s => setBoards(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Board, 'id'>) }))))
      .catch(() => setBoards([]));
  }, [p]);

  return (
    <Modal wide title="" onClose={onClose}>
      <div className="row" style={{ gap: 16, marginTop: -8 }}>
        <Avatar name={p.name} hue={p.hue} photo={p.photo} size={68} />
        <div><h2 style={{ fontSize: 'var(--t-title)' }}>{p.name}</h2><p className="sub">@{p.username}</p></div>
      </div>
      {p.bio && <p style={{ margin: '14px 0' }}>{p.bio}</p>}
      <div className="chips" style={{ flexWrap: 'wrap' }}>{p.interests.map(i => <span key={i} className="chip on">{t(i)}</span>)}</div>
      <div className="row wrap" style={{ margin: '16px 0' }}>
        {isFriend ? <button className="btn pri" onClick={onMessage}><Icon name="msg" size={16} />{" "}{t("Message")}</button> : <span className="sub" style={{ fontSize: 'var(--t-meta)' }}>{t("Add as a friend to send a message.")}</span>}
        <button className={`btn ${isFriend ? '' : 'pri'}`} onClick={onToggle}>{isFriend ? t("Remove friend") : <><Icon name="uplus" size={16} />{" "}{t("Add friend")}</>}</button>
        <button className="btn ghost" onClick={onBlock}><Icon name="ban" size={16} />{" "}{t("Block")}</button>
        <button className="btn ghost" onClick={() => setReporting(!reporting)}>{t("Report")}</button>
      </div>
      {reporting && <div className="chips" style={{ flexWrap: 'wrap', marginBottom: 10 }}>{['spam', 'harassment', 'inappropriate', 'other'].map(x => <button key={x} className="chip" onClick={() => send(x)}>{x}</button>)}</div>}
      {sent && <p className="sub" role="status" style={{ marginBottom: 10 }}>{sent}</p>}
      <h3 style={{ marginBottom: 10 }}>{t("Public boards")}</h3>
      {boards === null && <p className="sub">{t("Loading…")}</p>}
      {boards && (boards.length ? (
        <div className="ug" style={{ gridTemplateColumns: '1fr 1fr' }}>{boards.map(b => (
          <div className="bc" key={b.id} role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setPeek(b)} onKeyDown={e => { if (e.key === 'Enter') setPeek(b); }}><div className="cv" style={{ aspectRatio: '16/10' }}><img src={coverSrc(b.cover, 300, 190)} alt="" /><span className="t" style={{ fontSize: 'var(--t-body)' }}>{b.name}</span></div><div className="m"><span>{tn('item', b.pinCount)}</span></div></div>
        ))}</div>
      ) : <p className="sub">{t("No public boards yet.")}</p>)}
      {photos.length > 0 && (
        <>
          <h3 style={{ margin: '18px 0 10px' }}>{t("Photos")}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
            {photos.map(i => <img key={i.id} src={i.img ?? ''} alt={i.title} loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--r)' }} />)}
          </div>
        </>
      )}
      {peek && <BoardPeek board={peek} onClose={() => setPeek(null)} />}
    </Modal>
  );
}

export function Social() {
  const { user, profile, patch } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'friends' | 'discover' | 'messages'>(() => (profile?.friends.length ? 'messages' : 'friends'));
  const [q, setQ] = useState('');
  const [view, setView] = useState<Person | null>(null);
  const [chatWith, setChatWith] = useState<string | null>(null);
  const { chats, requests, unreadCount } = useChatsCtx();

  const friendIds = profile?.friends ?? [];
  const partnerIds = [...chats, ...requests].map(c => c.members.find(m => m !== user?.uid) ?? '').filter(Boolean);
  const [loaded, setLoaded] = useState(false);
  const real = usePeople([...friendIds, ...partnerIds], user?.uid ?? '', () => setLoaded(true));
  const blocked = profile?.blocked ?? [];
  const friends = friendIds.map(id => real[id]).filter(p => p && !blocked.includes(p.id));
  const discover = Object.values(real).filter(p => !friendIds.includes(p.id) && !blocked.includes(p.id));
  const match = (p: Person) => { const s = q.trim().toLowerCase(); return !s || `${p.name} ${p.username} ${p.interests.join(' ')}`.toLowerCase().includes(s); };
  // A person chosen in the global search opens here.
  useEffect(() => {
    const open = () => {
      let id = ''; try { id = sessionStorage.getItem('ys.openPerson') ?? ''; } catch { /* ignore */ }
      if (id && real[id]) { setView(real[id]); try { sessionStorage.removeItem('ys.openPerson'); } catch { /* ignore */ } }
    };
    open();
    window.addEventListener('ys:openperson', open);
    return () => window.removeEventListener('ys:openperson', open);
  }, [real]);
  if (!profile) return null;

  const addFriend = async (p: Person) => { try { await patch({ friends: arrayUnion(p.id) }); notifyEvent('friend', p.id); toast(`${p.name} added`, 'ok'); } catch (e) { toast(errMsg(e, 'Could not add friend.'), 'error'); } };
  const blockUser = async (p: Person) => {
    if (!window.confirm(t('Block {name}? They will not be able to message you, and you will no longer see them or their photos.', { name: p.name }))) return;
    try { await patch({ blocked: arrayUnion(p.id), friends: arrayRemove(p.id) }); setView(null); toast(`${p.name} blocked`, 'ok'); } catch (e) { toast(errMsg(e, 'Could not block this person.'), 'error'); }
  };
  const openChat = (id: string) => { setChatWith(id); setTab('messages'); setView(null); };
  const removeFriend = async (p: Person) => { try { await patch({ friends: arrayRemove(p.id) }); toast(`${p.name} removed`, 'ok'); } catch (e) { toast(errMsg(e, 'Could not remove friend.'), 'error'); } };

  const card = (p: Person) => {
    const isF = friendIds.includes(p.id);
    const shared = p.interests.filter(i => profile.interests.includes(i));
    return (
      <div className="uc" key={p.id}>
        <Avatar name={p.name} hue={p.hue} photo={p.photo} size={52} />
        <div className="grow">
          <button className="nm" onClick={() => setView(p)}>{p.name}</button>
          <span className="sub" style={{ fontSize: 'var(--t-meta)' }}>@{p.username}{shared.length ? ' · ' + shared.map(c => t(c)).join(', ') : ''}</span>
        </div>
        {isF
          ? <><button className="ib" aria-label={t('Message {name}', { name: p.name })} onClick={() => openChat(p.id)}><Icon name="msg" /></button><button className="ib" aria-label={t('Remove {name} from friends', { name: p.name })} onClick={() => { if (window.confirm(t('Remove {name} from your friends?', { name: p.name }))) void removeFriend(p); }}><Icon name="ucheck" /></button></>
          : <button className="btn sm pri" onClick={() => addFriend(p)}><Icon name="uplus" size={15} />{" "}{t("Add")}</button>}
      </div>
    );
  };

  const tabs = [['messages', unreadCount ? t('Messages ({n})', { n: unreadCount }) : 'Messages'], ['friends', t('Friends ({n})', { n: friendIds.length })], ['discover', 'Discover']] as const;
  const list = (tab === 'friends' ? friends : discover).filter(match);

  return (
    <>
      <header className="largehd">
        <h1>{t("Social")}</h1>
        <button className="tool pri" aria-label={t("Invite a friend")} onClick={() => void inviteFriend(profile.username, toast)}><Icon name="uplus" /></button>
      </header>
      <div className="views"><GlassTabs label={t("Social sections")} value={tab} onChange={setTab} options={tabs} /></div>

      {tab !== 'messages' && (
        <div className="feedsearch">
          <div className="search">
            <span aria-hidden="true"><Icon name="search" size={18} /></span>
            <input className="input" type="search" placeholder={t("Search people")} aria-label={t("Search people")} value={q} onChange={e => setQ(e.target.value)} />
          </div>
        </div>
      )}
      {tab !== 'messages' && (list.length ? <div className="plist">{list.map(card)}</div>
        : !loaded ? <div className="plist"><SkeletonRows label={t("Loading people")} /></div>
          : q.trim() ? <State icon="search" title={t("No one found")} text={t("Try another name or interest.")}><button className="btn" onClick={() => setQ('')}>{t("Clear search")}</button></State>
            : (
              <State icon="users" title={tab === 'friends' ? t("No friends yet") : t("No other members yet")}
                text={tab === 'friends' ? t("YourSpace works well on your own too. Look in Discover, or invite someone you know.") : t("Share YourSpace with your friends so they can join.")}>
                <button className="btn pri" onClick={() => void inviteFriend(profile.username, toast)}><Icon name="uplus" size={16} />{" "}{t("Invite a friend")}</button>
              </State>
            ))}

      {tab === 'messages' && user && <Messages selfId={user.uid} chats={chats} people={real} current={chatWith} onSelect={setChatWith} onFriends={() => setTab('friends')} />}

      {view && <PersonModal p={view} isFriend={friendIds.includes(view.id)} onClose={() => setView(null)}
        onToggle={() => (friendIds.includes(view.id) ? removeFriend(view) : addFriend(view))} onMessage={() => openChat(view.id)} onBlock={() => blockUser(view)} />}
    </>
  );
}
