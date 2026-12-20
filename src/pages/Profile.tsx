import { useState } from 'react';
import { deleteUser, EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from 'firebase/auth';
import { arrayRemove, deleteDoc, doc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { usePrefs, type Accent } from '../context/PrefsContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { FeedCard, useItemUI } from '../components/feed';
import { CATS } from '../data/feed';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { ModerationPanel } from '../components/ModerationPanel';
import { isAdmin } from '../lib/admin';
import { deletePost, deleteUserLeftovers, deleteUserPosts } from '../lib/posts';
import { CITIES, cityName } from '../lib/weather';
import { CityPicker } from '../components/CityPicker';
import { coverSrc } from '../lib/cover';
import { readImage } from '../lib/image';
import { approveAvatar } from '../lib/photo';
import { deleteUserBoards } from '../lib/boards';
import { authMessage } from '../lib/authErrors';
import { go } from '../lib/router';
import { usePeople } from './Social';
import type { Category, FeedItem } from '../types';

const HUES = [265, 330, 200, 150, 30, 0];
const ACCENTS: [Accent, string][] = [['violet', '#8b5cf6'], ['magenta', '#d946ef'], ['indigo', '#6366f1'], ['lilac', '#a78bfa']];

function EditProfile({ onClose }: { onClose: () => void }) {
  const { profile, patch } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(profile!.name);
  const [bio, setBio] = useState(profile!.bio);
  const [hue, setHue] = useState(profile!.hue);
  const [photo, setPhoto] = useState<string | null>(profile!.photo);
  const [city, setCity] = useState(profile!.city);
  const [pickCity, setPickCity] = useState(false);
  const [interests, setInterests] = useState<Category[]>(profile!.interests);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return toast('Name is required');
    if (!interests.length) return toast('Pick at least one interest');
    setBusy(true);
    try {
      if (photo && photo !== profile!.photo) await approveAvatar(photo);
      await patch({ name: name.trim(), bio: bio.trim(), hue, photo, city, interests }); toast('Profile updated'); onClose();
    } catch (e) { toast(e instanceof Error && e.message ? e.message : 'Could not save your profile.'); setBusy(false); }
  }

  return (
    <Modal title="Edit profile" onClose={onClose}>
      <div className="row wrap" style={{ margin: '12px 0' }}>
        <Avatar name={name || 'A'} hue={hue} photo={photo} size={64} />
        <label className="btn sm" htmlFor="phFile"><Icon name="image" size={15} /> Photo</label>
        <input type="file" id="phFile" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const r = await readImage(f, 256, 120_000); if (r) setPhoto(r.data); }} />
        {photo && <button type="button" className="btn sm ghost" onClick={() => setPhoto(null)}>Remove</button>}
      </div>
      <div className="dots" role="group" aria-label="Avatar color">
        {HUES.map(h => <button key={h} style={{ background: `hsl(${h} 70% 55%)` }} aria-label={`Avatar color ${h}`} aria-pressed={h === hue} onClick={() => setHue(h)} />)}
      </div>
      <label className="f" htmlFor="en">Display name</label>
      <input className="input" id="en" maxLength={40} value={name} onChange={e => setName(e.target.value)} autoFocus />
      <label className="f">Username</label>
      <input className="input" value={'@' + profile!.username} disabled aria-label="Username (cannot be changed)" />
      <label className="f" htmlFor="eb">Biography</label>
      <textarea className="ta" id="eb" maxLength={160} value={bio} onChange={e => setBio(e.target.value)} />
      <label className="f" htmlFor="ec">City</label>
      <select className="select" id="ec" style={{ width: '100%', borderRadius: 14, padding: '11px 14px' }} value={city} onChange={e => (e.target.value === '__other' ? setPickCity(true) : setCity(e.target.value))}>
        {!(city in CITIES) && <option value={city}>{cityName(city)}</option>}
        {Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}
        <option value="__other">Other city…</option>
      </select>
      {pickCity && <CityPicker onClose={() => setPickCity(false)} onPick={c => { setCity(c); setPickCity(false); }} />}
      <label className="f">Interests</label>
      <div className="chips" style={{ flexWrap: 'wrap' }}>
        {CATS.map(c => <button key={c} type="button" className="chip" aria-pressed={interests.includes(c)} onClick={() => setInterests(i => (i.includes(c) ? i.filter(x => x !== c) : [...i, c]))}>{c}</button>)}
      </div>
      <div className="row" style={{ marginTop: 22, justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn pri" onClick={save} disabled={busy}>Save</button>
      </div>
    </Modal>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { user, profile } = useAuth();
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const usesPassword = user?.providerData.some(p => p.providerId === 'password');

  async function run() {
    if (!user || !profile) return;
    setBusy(true); setError('');
    try {
      if (usesPassword) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, pw));
      else await reauthenticateWithPopup(user, new GoogleAuthProvider());
      await deleteUserBoards(user.uid);
      await deleteUserPosts(user.uid);
      await deleteUserLeftovers(user.uid);
      await deleteDoc(doc(db, 'usernames', profile.username));
      await deleteDoc(doc(db, 'users', user.uid));
      await deleteUser(auth.currentUser!);
    } catch (e) { setError(authMessage(e)); setBusy(false); }
  }

  return (
    <Modal title="Delete account?" onClose={onClose}>
      <p style={{ margin: '10px 0 14px' }}>Your profile, boards and saved items will be permanently erased. This cannot be undone.</p>
      {usesPassword && (<><label className="f" htmlFor="dpw">Confirm your password</label><input className="input" id="dpw" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} /></>)}
      <p className="err" role="alert">{error}</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn danger" onClick={run} disabled={busy || (usesPassword && !pw)}>{busy ? 'Deleting…' : 'Delete everything'}</button>
      </div>
    </Modal>
  );
}

export function Profile() {
  const { user, profile, patch, logout } = useAuth();
  const { boards } = useBoards();
  const prefs = usePrefs();
  const ui = useItemUI();
  const news = useNews();
  const posts = usePosts();
  const [tab, setTab] = useState<'boards' | 'saved' | 'photos' | 'friends' | 'settings'>('boards');
  const [modal, setModal] = useState<'edit' | 'delete' | null>(null);
  const people = usePeople([...(profile?.friends ?? []), ...(profile?.blocked ?? [])], user?.uid ?? '');
  const [csp] = useState<string[]>(() => { try { return JSON.parse(sessionStorage.getItem('ys_csp') ?? '[]'); } catch { return []; } });

  if (!profile || !user) return null;
  const pub = boards.filter(b => b.visibility === 'public');
  const saved = profile.bookmarks.map(id => news.byId(id) ?? posts.byId(id)).filter((x): x is FeedItem => !!x);
  const mine = posts.items.filter(i => i.authorId === user.uid);
  const friends = profile.friends.map(id => people[id]).filter(Boolean);
  const tabs = [['boards', 'Public boards'], ['saved', 'Saved'], ['photos', 'My photos'], ['friends', 'Friends'], ['settings', 'Settings']] as const;

  return (
    <>
      <div className="ph">
        <Avatar name={profile.name} hue={profile.hue} photo={profile.photo} size={96} />
        <div className="grow" style={{ minWidth: 240 }}>
          <h1 style={{ fontSize: 30 }}>{profile.name}</h1>
          <p className="sub">@{profile.username}{profile.private ? ' · private' : ''}</p>
          {profile.bio && <p style={{ marginTop: 8, maxWidth: 520 }}>{profile.bio}</p>}
          <div className="chips" style={{ flexWrap: 'wrap', marginTop: 12 }}>{profile.interests.map(i => <span key={i} className="chip on">{i}</span>)}</div>
          <div className="stats">
            <div><b>{pub.length}</b><span>Public boards</span></div>
            <div><b>{saved.length}</b><span>Saved</span></div>
            <div><b>{profile.friends.length}</b><span>Friends</span></div>
          </div>
        </div>
        <button className="btn" onClick={() => setModal('edit')}><Icon name="edit" size={16} /> Edit profile</button>
      </div>

      <div className="tabs" role="tablist">
        {tabs.map(([k, l]) => <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'boards' && (pub.length ? (
        <div className="bgrid">{pub.map(b => (
          <button key={b.id} className="bc" onClick={() => go('boards', b.id)}>
            <div className="cv"><img src={coverSrc(b.cover)} alt="" /><span className="t">{b.name}</span></div>
            <div className="m"><span>{b.pinCount} items</span><span className="row" style={{ gap: 6 }}><Icon name="globe" size={14} /> public</span></div>
          </button>
        ))}</div>
      ) : <div className="empty">No public boards yet. Make a board public from its Edit screen.</div>)}

      {tab === 'saved' && (saved.length ? (
        <div className="masonry">{saved.map(it => <FeedCard key={it.id} item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} />)}</div>
      ) : <div className="empty">Bookmark things in your Feed and they show up here.</div>)}

      {tab === 'photos' && (mine.length ? (
        <div className="masonry">{mine.map(it => (
          <div key={it.id}>
            <FeedCard item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} />
            <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={async () => { try { await deletePost(it.id.replace(/^post_/, '')); posts.reload(); } catch { /* shown by empty state */ } }}>Delete this photo</button>
          </div>
        ))}</div>
      ) : <div className="empty">You have not shared any photo yet. Use “Post” in the Feed.</div>)}

      {tab === 'friends' && (friends.length ? (
        <div className="ug">{friends.map(p => (
          <div className="uc" key={p.id}><Avatar name={p.name} hue={p.hue} photo={p.photo} size={52} /><div className="grow"><b>{p.name}</b><span className="sub" style={{ display: 'block', fontSize: 13 }}>@{p.username}</span></div></div>
        ))}</div>
      ) : <div className="empty">No friends yet — that is fine, YourSpace works great solo.</div>)}

      {tab === 'settings' && (
        <div className="ug" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
          <div className="card">
            <h3>Privacy</h3>
            <div className="row between" style={{ marginTop: 12 }}>
              <span>Private profile<br /><span className="sub">Hidden from Discover; only people you added can open your profile</span></span>
              <button className="sw2" aria-pressed={profile.private} aria-label="Private profile" onClick={() => patch({ private: !profile.private })} />
            </div>
          </div>
          <div className="card">
            <h3>Appearance</h3>
            <p className="eyebrow" style={{ margin: '12px 0 8px' }}>Theme</p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {(['dark', 'light', 'auto'] as const).map(t => <button key={t} className="chip" aria-pressed={prefs.theme === t} onClick={() => prefs.setTheme(t)}>{t === 'auto' ? 'Auto (device)' : t === 'dark' ? 'Dark' : 'Light'}</button>)}
            </div>
            <p className="eyebrow" style={{ margin: '16px 0 8px' }}>Accent color</p>
            <div className="dots">
              {ACCENTS.map(([a, c]) => <button key={a} style={{ background: c }} aria-label={`${a} accent`} aria-pressed={prefs.accent === a} onClick={() => prefs.setAccent(a)} />)}
            </div>
          </div>
          <div className="card">
            <h3>Blocked people</h3>
            {profile.blocked.length === 0 && <p className="sub" style={{ marginTop: 8 }}>You have not blocked anyone.</p>}
            {profile.blocked.map(id => (
              <div className="row between" key={id} style={{ marginTop: 10 }}>
                <span>{people[id]?.name ?? 'Member'}<span className="sub" style={{ display: 'block', fontSize: 12 }}>{people[id] ? '@' + people[id].username : ''}</span></span>
                <button className="btn sm" onClick={() => patch({ blocked: arrayRemove(id) })}>Unblock</button>
              </div>
            ))}
          </div>
          {isAdmin(user.uid) && <ModerationPanel />}
          <div className="card">
            <h3>Legal & security</h3>
            <p style={{ margin: '8px 0' }}><a href="#rules" target="_blank" rel="noopener">Community rules</a> · <a href="#terms" target="_blank" rel="noopener">Terms of Use</a> · <a href="#privacy" target="_blank" rel="noopener">Privacy Policy</a></p>
            <p className="sub" style={{ fontSize: 13 }}>Security check: {csp.length ? `${csp.length} blocked resource(s) (browse around, then send them to support):` : 'no problem detected in this session.'}</p>
            {csp.length > 0 && <ul style={{ fontSize: 12, margin: '6px 0 0 16px' }}>{csp.slice(0, 8).map((c, i) => <li key={i} style={{ wordBreak: 'break-all' }}>{c}</li>)}</ul>}
          </div>
          <div className="card">
            <h3>Account</h3>
            <p className="sub" style={{ margin: '6px 0 4px' }}>{user.email}</p>
            <p className="sub" style={{ margin: '0 0 12px', fontSize: 12, wordBreak: 'break-all' }}>Account ID: {user.uid}</p>
            <div className="row wrap">
              <button className="btn" onClick={logout}>Log out</button>
              <button className="btn danger" onClick={() => setModal('delete')}>Delete account</button>
            </div>
          </div>
        </div>
      )}

      {modal === 'edit' && <EditProfile onClose={() => setModal(null)} />}
      {modal === 'delete' && <DeleteAccount onClose={() => setModal(null)} />}
      {ui.modals}
    </>
  );
}
