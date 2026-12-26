import { LangPicker } from '../components/LangPicker';
import { GlassTabs } from '../components/GlassTabs';
import { useState } from 'react';
import { HUES, tone } from '../lib/tones';
import { deleteUser, EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from 'firebase/auth';
import { arrayRemove } from 'firebase/firestore';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { usePrefs } from '../context/PrefsContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { BoardCover } from '../components/BoardCover';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { FeedCard, useItemUI } from '../components/feed';
import { CATS } from '../data/feed';
import { usePosts } from '../context/PostsContext';
import { ModerationPanel } from '../components/ModerationPanel';
import { isAdmin } from '../lib/admin';
import { deletePost, eraseMyData } from '../lib/posts';
import { CITIES, cityName } from '../lib/weather';
import { CityPicker } from '../components/CityPicker';
import { readImage } from '../lib/image';
import { approveAvatar } from '../lib/photo';
import { authMessage } from '../lib/authErrors';
import { go, useRoute } from '../lib/router';
import { usePeople } from './Social';
import { SavedItems } from '../components/SavedItems';
import { State, SkeletonRows } from '../components/States';
import { errMsg } from '../lib/errors';
import { useSave } from '../lib/useSave';
import type { Category } from '../types';
import { t, tn, tx } from '../lib/i18n';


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
    if (!name.trim()) return toast(t("Name is required"));
    if (!interests.length) return toast(t("Pick at least one interest"));
    setBusy(true);
    try {
      if (photo && photo !== profile!.photo) await approveAvatar(photo);
      await patch({ name: name.trim(), bio: bio.trim(), hue, photo, city, interests }); toast(t("Profile updated"), 'ok'); onClose();
    } catch (e) { toast(e instanceof Error && e.message ? e.message : t("Could not save your profile."), 'error'); setBusy(false); }
  }

  return (
    <Modal title={t("Edit profile")} onClose={onClose}>
      <div className="row wrap" style={{ margin: '12px 0' }}>
        <Avatar name={name || 'A'} hue={hue} photo={photo} size={64} />
        <label className="btn sm" htmlFor="phFile"><Icon name="image" size={15} />{" "}{t("Photo")}</label>
        <input type="file" id="phFile" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const r = await readImage(f, 256, 120_000); if (r) setPhoto(r.data); }} />
        {photo && <button type="button" className="btn sm ghost" onClick={() => setPhoto(null)}>{t("Remove")}</button>}
      </div>
      <div className="dots" role="group" aria-label={t("Avatar color")}>
        {HUES.map(h => <button key={h} style={{ background: tone(h) }} aria-label={t('Avatar color {n}', { n: h })} aria-pressed={h === hue} onClick={() => setHue(h)} />)}
      </div>
      <label className="f" htmlFor="en">{t("Display name")}</label>
      <input className="input" id="en" maxLength={40} value={name} onChange={e => setName(e.target.value)} autoFocus />
      <label className="f">{t("Username")}</label>
      <input className="input" value={'@' + profile!.username} disabled aria-label={t("Username (cannot be changed)")} />
      <label className="f" htmlFor="eb">{t("Biography")}</label>
      <textarea className="ta" id="eb" maxLength={160} value={bio} onChange={e => setBio(e.target.value)} />
      <label className="f" htmlFor="ec">{t("City")}</label>
      <select className="select" id="ec" style={{ width: '100%', padding: '10px 13px' }} value={city} onChange={e => (e.target.value === '__other' ? setPickCity(true) : setCity(e.target.value))}>
        {!(city in CITIES) && <option value={city}>{cityName(city)}</option>}
        {Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}
        <option value="__other">{t("Other city…")}</option>
      </select>
      {pickCity && <CityPicker onClose={() => setPickCity(false)} onPick={c => { setCity(c); setPickCity(false); }} />}
      <label className="f">{t("Interests")}</label>
      <div className="chips" style={{ flexWrap: 'wrap' }}>
        {CATS.map(c => <button key={c} type="button" className="chip" aria-pressed={interests.includes(c)} onClick={() => setInterests(i => (i.includes(c) ? i.filter(x => x !== c) : [...i, c]))}>{t(c)}</button>)}
      </div>
      <div className="row" style={{ marginTop: 22, justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn pri" onClick={save} disabled={busy} aria-busy={busy}>{t("Save")}</button>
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
      await user.getIdToken(true); // the server checks that this confirmation is recent
      await eraseMyData();
      await deleteUser(auth.currentUser!);
    } catch (e) { setError((e as { code?: string }).code ? authMessage(e) : tx((e as Error).message)); setBusy(false); }
  }

  return (
    <Modal title={t("Delete account?")} onClose={onClose}>
      <p style={{ margin: '10px 0 14px' }}>{t("Your profile, boards and saved items will be permanently erased. This cannot be undone.")}</p>
      {usesPassword && (<><label className="f" htmlFor="dpw">{t("Confirm your password")}</label><input className="input" id="dpw" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} /></>)}
      <p className="err" role="alert">{error}</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn danger" onClick={run} disabled={busy || (usesPassword && !pw)}>{busy ? t("Deleting…") : t("Delete everything")}</button>
      </div>
    </Modal>
  );
}

export function Profile() {
  const { user, profile, patch, logout } = useAuth();
  const save = useSave();
  const { boards } = useBoards();
  const toast = useToast();
  const [peopleLoaded, setPeopleLoaded] = useState(false);
  const prefs = usePrefs();
  const ui = useItemUI();
  const settings = useRoute().id === 'settings';
    const posts = usePosts();
  const [tab, setTab] = useState<'photos' | 'boards' | 'saved' | 'friends'>('photos');
  const [modal, setModal] = useState<'edit' | 'delete' | null>(null);
  const people = usePeople([...(profile?.friends ?? []), ...(profile?.blocked ?? [])], user?.uid ?? '', () => setPeopleLoaded(true));
  const [csp] = useState<string[]>(() => { try { return JSON.parse(sessionStorage.getItem('ys_csp') ?? '[]'); } catch { return []; } });

  if (!profile || !user) return null;
  const pub = boards.filter(b => b.visibility === 'public');
  const mine = posts.items.filter(i => i.authorId === user.uid);
  const friends = profile.friends.map(id => people[id]).filter(Boolean);
  const tabs = [['photos', 'Photos'], ['boards', 'Boards'], ['saved', 'Saved'], ['friends', 'Friends']] as const;

  // Everything about the account lives behind the three lines, away from the profile itself.
  if (settings) return (
    <div className="settings">
      <div>
        <button className="backlnk" onClick={() => go('profile')}><Icon name="back" size={20} />{" "}{t("Profile")}</button>
        <h1>{t("Settings")}</h1>
      </div>

      <div className="card">
        <h3>{t("Public profile")}</h3>
        <p className="sub" style={{ margin: '6px 0 12px' }}>{profile.private ? t("Your profile is private: only people you added can open it.") : t("Other members can see your name, username, photo, bio, interests, public boards and shared photos.")}</p>
        <button className="btn" onClick={() => setModal('edit')}><Icon name="edit" size={16} />{" "}{t("Edit profile")}</button>
      </div>
      <div className="card">
        <h3>{t("Language")}</h3>
        <p className="sub" style={{ margin: '6px 0 12px' }}>{t("Auto follows the language of your device. News articles stay in English.")}</p>
        <LangPicker />
      </div>
      <div className="card">
        <h3>{t("Appearance")}</h3>
        <p className="eyebrow" style={{ margin: '12px 0 8px' }}>{t("Theme")}</p>
        <div className="seg" role="group" aria-label={t("Theme")}>
          {([['light', 'Light'], ['dark', 'Dark'], ['mono', 'Mono'], ['auto', 'Auto']] as const).map(([mode, l]) => <button key={mode} type="button" aria-pressed={prefs.theme === mode} onClick={() => prefs.setTheme(mode)}>{t(l)}</button>)}
        </div>
        <p className="sub" style={{ marginTop: 10, fontSize: 'var(--t-meta)' }}>{t("Mono is black, white and grey. Mono and Auto follow your device's light or dark setting.")}</p>
      </div>
      <div className="card">
        <h3>{t("Account privacy")}</h3>
        <div className="row between" style={{ marginTop: 12 }}>
          <span>{t("Private profile")}<br /><span className="sub">{t("Hidden from Discover; only people you added can open your profile")}</span></span>
          <button className="sw2" aria-pressed={profile.private} aria-label={t("Private profile")} onClick={() => save(patch({ private: !profile.private }))} />
        </div>
        <div className="row between" style={{ marginTop: 16 }}>
          <span>{t("Show when I was last online")}<br /><span className="sub">{t("Only people you added as friends can see it, in your conversation")}</span></span>
          <button className="sw2" aria-pressed={!profile.hideLastSeen} aria-label={t("Show when I was last online")} onClick={() => save(patch({ hideLastSeen: !profile.hideLastSeen }))} />
        </div>
      </div>
      <div className="card">
        <h3>{t("Blocked people")}</h3>
        {profile.blocked.length === 0 && <p className="sub" style={{ marginTop: 8 }}>{t("You have not blocked anyone.")}</p>}
        {profile.blocked.map(id => (
          <div className="row between" key={id} style={{ marginTop: 10 }}>
            <span>{people[id]?.name ?? t("Member")}<span className="sub" style={{ display: 'block', fontSize: 'var(--t-caption)' }}>{people[id] ? '@' + people[id].username : ''}</span></span>
            <button className="btn sm" onClick={() => save(patch({ blocked: arrayRemove(id) }))}>{t("Unblock")}</button>
          </div>
        ))}
      </div>
      {isAdmin(user.uid) && <ModerationPanel />}
      <div className="card">
        <h3>{t("Legal & security")}</h3>
        <p className="legal-links" style={{ margin: '8px 0' }}><a href="#rules" target="_blank" rel="noopener">{t("Community rules")}</a> · <a href="#terms" target="_blank" rel="noopener">{t("Terms of Use")}</a> · <a href="#privacy" target="_blank" rel="noopener">{t("Privacy Policy")}</a></p>
        <p className="sub" style={{ fontSize: 'var(--t-meta)' }}>{t("Security check:")}{" "}{csp.length ? tn('blocked resource', csp.length) : t("no problem detected in this session.")}</p>
        {csp.length > 0 && <ul style={{ fontSize: 'var(--t-caption)', margin: '6px 0 0 16px' }}>{csp.slice(0, 8).map((c, i) => <li key={i} style={{ wordBreak: 'break-all' }}>{c}</li>)}</ul>}
      </div>
      <div className="card">
        <h3>{t("Account")}</h3>
        <p className="sub" style={{ marginTop: 6 }}>{t("Only you can see this.")}</p>
        <p className="sub" style={{ margin: '6px 0 4px' }}>{user.email}</p>
        <p className="sub" style={{ margin: '0 0 12px', fontSize: 'var(--t-caption)', wordBreak: 'break-all' }}>{t("Account ID:")}{" "}{user.uid}</p>
        <div className="row wrap">
          <button className="btn" onClick={logout}>{t("Log out")}</button>
          <button className="btn danger" onClick={() => setModal('delete')}>{t("Delete account")}</button>
        </div>
      </div>
      {modal === 'delete' && <DeleteAccount onClose={() => setModal(null)} />}
      {modal === 'edit' && <EditProfile onClose={() => setModal(null)} />}
    </div>
  );

  return (
    <>
      <div className="navrow" style={{ justifyContent: 'flex-end' }}>
        <button className="tool" aria-label={t("Settings")} onClick={() => go('profile', 'settings')}><Icon name="menu" /></button>
      </div>
      <div className="phead">
        <Avatar name={profile.name} hue={profile.hue} photo={profile.photo} size={104} />
        <h1>{profile.name}</h1>
        <p className="sub">@{profile.username}{profile.private ? t(" · private") : ''}</p>
        {profile.bio && <p className="bio">{profile.bio}</p>}
        <p className="interests">{profile.interests.map(i => t(i)).join('  ·  ')}</p>
        <button className="btn" onClick={() => setModal('edit')}><Icon name="edit" size={16} />{" "}{t("Edit profile")}</button>
      </div>

      <div className="views"><GlassTabs label={t("Profile content")} value={tab} onChange={setTab} options={tabs} /></div>

      {tab === 'boards' && (pub.length ? (
        <div className="bgrid">{pub.map(b => (
          <button key={b.id} className="bc" onClick={() => go('boards', b.id)}>
            <div className="cv"><BoardCover board={b} /><span className="t">{b.name}</span></div>
            <div className="m"><span>{tn('item', b.pinCount)}</span><span className="row" style={{ gap: 6 }}><Icon name="globe" size={14} />{" "}{t("public")}</span></div>
          </button>
        ))}</div>
      ) : <State icon="globe" title={t("No public boards yet")} text={t("Make a board public from its Edit screen.")}><button className="btn" onClick={() => go('boards')}>{t("Open Boards")}</button></State>)}

      {tab === 'saved' && <SavedItems open={ui.open} />}

      {tab === 'photos' && (mine.length ? (
        <div className="masonry">{mine.map(it => (
          <div key={it.id} className="myphoto">
            <FeedCard item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} />
            <button className="ib photo-del" aria-label={t("Delete this photo")} title={t("Delete this photo")} onClick={async () => { if (!window.confirm(t("Delete this photo for everyone? This cannot be undone."))) return; try { await deletePost(it.id.replace(/^post_/, '')); posts.reload(); toast(t("Photo deleted"), 'ok'); } catch (e) { toast(errMsg(e, 'Could not delete the photo.'), 'error'); } }}><Icon name="trash" size={18} /></button>
          </div>
        ))}</div>
      ) : <State icon="image" title={t("No photos yet")} text={t("Share your first photo from the + button in the Feed.")}><button className="btn" onClick={() => go('feed')}>{t("Open Feed")}</button></State>)}

      {tab === 'friends' && (friends.length ? (
        <div className="ug">{friends.map(p => (
          <div className="uc" key={p.id}><Avatar name={p.name} hue={p.hue} photo={p.photo} size={52} /><div className="grow"><b>{p.name}</b><span className="sub" style={{ display: 'block', fontSize: 'var(--t-meta)' }}>@{p.username}</span></div></div>
        ))}</div>
      ) : profile.friends.length && !peopleLoaded ? <SkeletonRows label={t("Loading friends")} /> : <State icon="users" title={t("No friends yet")} text={t("YourSpace works well on your own too.")}><button className="btn" onClick={() => go('social')}>{t("Find friends")}</button></State>)}

      {modal === 'edit' && <EditProfile onClose={() => setModal(null)} />}
      {ui.modals}
    </>
  );
}
