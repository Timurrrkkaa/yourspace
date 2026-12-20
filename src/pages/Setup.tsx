import { useState, type FormEvent } from 'react';
import { doc, getDoc, runTransaction } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { CATS } from '../data/feed';
import { CITIES } from '../lib/weather';
import { readImage } from '../lib/image';
import { approveAvatar } from '../lib/photo';
import { createBoardDoc } from '../lib/boards';
import { art } from '../lib/art';
import type { Category, UserDoc } from '../types';

const HUES = [265, 330, 200, 150, 30, 0];
const STARTERS = [
  { name: 'My Future', description: 'Where I want to be in five years.', cover: { seed: 'sw1', motif: 'orbit' as const } },
  { name: 'Travel', description: 'Places and trips I am saving for.', cover: { seed: 'sw2', motif: 'peaks' as const } },
  { name: 'Inspiration', description: 'Anything that makes me want to make things.', cover: { seed: 'sw5', motif: 'stripes' as const } },
];

/** Profile creation (steps 2 and 3). Shown after sign-up, or after a first Google sign-in. */
export function Setup() {
  const { user, logout } = useAuth();
  const [step, setStep] = useState<2 | 3>(2);
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [hue, setHue] = useState(265);
  const [photo, setPhoto] = useState<string | null>(null);
  const [interests, setInterests] = useState<Category[]>([]);
  const [city, setCity] = useState('Paris');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const name = (user?.displayName || user?.email?.split('@')[0] || 'You').split(' ')[0];

  async function next(e: FormEvent) {
    e.preventDefault();
    const un = username.trim().toLowerCase();
    if (!/^[a-z0-9._]{3,24}$/.test(un)) return setError('Username: 3–24 letters, numbers, dots or underscores.');
    setBusy(true); setError('');
    try {
      const taken = (await getDoc(doc(db, 'usernames', un))).exists();
      if (taken) return setError('That username is taken. Try another.');
      setUsername(un); setStep(3);
    } catch { setError('Could not check the username. Please try again.'); } finally { setBusy(false); }
  }

  async function finish() {
    if (!user) return;
    if (!interests.length) return setError('Pick at least one interest to personalise your Feed.');
    setBusy(true); setError('');
    try {
      if (photo) { try { await approveAvatar(photo); } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the photo.'); setBusy(false); return; } }
      const profile: Omit<UserDoc, 'uid'> = {
        name: user.displayName || name, username, bio: bio.trim(), interests, city, hue, photo, private: false,
        liked: [], bookmarks: [], hidden: [], catAdj: {}, reminders: [], notes: [], friends: [], blocked: [], createdAt: Date.now(),
      };
      await runTransaction(db, async tx => {
        const uref = doc(db, 'usernames', username);
        if ((await tx.get(uref)).exists()) throw new Error('taken');
        tx.set(uref, { uid: user.uid });
        tx.set(doc(db, 'users', user.uid), profile);
      });
      // Starter boards so the app is never empty. Failures here are non-blocking.
      await Promise.allSettled(STARTERS.map(s => createBoardDoc(user.uid, { ...s, visibility: 'private', collaborative: false })));
    } catch (e) {
      setError((e as Error).message === 'taken' ? 'That username was just taken. Go back and choose another.' : 'Could not save your profile. Check your connection and Firestore rules, then try again.');
      setBusy(false);
    }
  }

  const toggle = (c: Category) => setInterests(i => (i.includes(c) ? i.filter(x => x !== c) : [...i, c]));
  const collage = (['peaks', 'lens', 'waves', 'orbit', 'stripes', 'rings'] as const).map((m, i) => <img key={m} src={art('setup' + m, m, 400, 500)} alt="" style={{ aspectRatio: `4/${i % 2 ? 4.6 : 5.4}` }} />);

  return (
    <div className="wl min-h-screen">
      <div className="wl-art" aria-hidden="true">{collage}</div>
      <div className="wl-main">
        <div className="wl-in">
          <div className="steps" aria-label={`Step ${step} of 3`}><i className="on" /><i className="on" /><i className={step === 3 ? 'on' : ''} /></div>

          {step === 2 && (
            <>
              <h1 style={{ fontSize: 32, margin: '18px 0 6px' }}>Make it yours, {name}</h1>
              <p className="sub">Choose a username and, if you like, a profile photo.</p>
              <div className="row wrap" style={{ margin: '18px 0 4px' }}>
                <Avatar name={name} hue={hue} photo={photo} size={72} />
                <label className="btn sm" htmlFor="photo"><Icon name="image" size={15} /> Upload photo</label>
                <input id="photo" type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const r = await readImage(f, 256, 120_000); if (r) setPhoto(r.data); }} />
                {photo && <button type="button" className="btn sm ghost" onClick={() => setPhoto(null)}>Remove</button>}
              </div>
              <div className="dots" role="group" aria-label="Avatar color" style={{ margin: '10px 0' }}>
                {HUES.map(h => <button key={h} type="button" style={{ background: `hsl(${h} 70% 55%)` }} aria-label={`Avatar color ${h}`} aria-pressed={h === hue} onClick={() => setHue(h)} />)}
              </div>
              <form onSubmit={next} noValidate>
                <label className="f" htmlFor="un">Username</label>
                <input className="input" id="un" maxLength={24} autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="e.g. alex.martin" autoFocus />
                <label className="f" htmlFor="bio">Short bio <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>(optional)</span></label>
                <textarea className="ta" id="bio" maxLength={160} style={{ minHeight: 70 }} value={bio} onChange={e => setBio(e.target.value)} />
                <p className="err" role="alert">{error}</p>
                <button className="btn pri big" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
              </form>
              <button className="linkbtn" onClick={logout}>Not you? Log out</button>
            </>
          )}

          {step === 3 && (
            <>
              <button type="button" className="btn sm ghost" onClick={() => { setStep(2); setError(''); }}><Icon name="back" size={16} /> Back</button>
              <h1 style={{ fontSize: 32, margin: '18px 0 6px' }}>What are you into?</h1>
              <p className="sub">Pick a few interests. They shape your Today and your Feed — you can change them any time.</p>
              <div className="chips" style={{ flexWrap: 'wrap', margin: '18px 0' }}>
                {CATS.map(c => <button key={c} type="button" className="chip" aria-pressed={interests.includes(c)} onClick={() => toggle(c)}>{c}</button>)}
              </div>
              <label className="f" htmlFor="city">Your city (for the weather)</label>
              <select className="select" id="city" style={{ width: '100%', borderRadius: 14, padding: '11px 14px' }} value={city} onChange={e => setCity(e.target.value)}>
                {Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}
              </select>
              <p className="err" role="alert">{error}</p>
              <button className="btn pri big" onClick={finish} disabled={busy}>{busy ? 'Setting up…' : 'Enter YourSpace'}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
