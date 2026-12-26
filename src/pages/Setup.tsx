import { HUES, tone } from '../lib/tones';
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
import { t } from '../lib/i18n';
import { PRIVATE_KEYS } from '../lib/privateData';
import { TermsCheck } from '../components/TermsCheck';

const STARTERS = [
  { name: t('My Future'), description: t('Where I want to be in five years.'), cover: { seed: 'sw1', motif: 'orbit' as const } },
  { name: t('Travel'), description: t('Places and trips I am saving for.'), cover: { seed: 'sw2', motif: 'peaks' as const } },
  { name: t('Inspiration'), description: t('Anything that makes me want to make things.'), cover: { seed: 'sw5', motif: 'stripes' as const } },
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

  // Email sign-up already asked this on the first screen; Google sign-in did not.
  const askTerms = !user?.providerData.some(p => p.providerId === 'password');

  const [accepted, setAccepted] = useState(false); // keeps the box ticked after "Back"

  async function next(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (askTerms && !new FormData(e.currentTarget).get('terms')) return setError(t("Please confirm you are 18+ and accept the terms."));
    setAccepted(true);
    const un = username.trim().toLowerCase();
    if (!/^[a-z0-9._]{3,24}$/.test(un)) return setError(t("Username: 3–24 letters, numbers, dots or underscores."));
    setBusy(true); setError('');
    try {
      const taken = (await getDoc(doc(db, 'usernames', un))).exists();
      if (taken) return setError(t("That username is taken. Try another."));
      setUsername(un); setStep(3);
    } catch { setError(t("Could not check the username. Please try again.")); } finally { setBusy(false); }
  }

  async function finish() {
    if (!user) return;
    if (!interests.length) return setError(t("Pick at least one interest to personalise your Feed."));
    setBusy(true); setError('');
    try {
      if (photo) { try { await approveAvatar(photo); } catch (e) { setError(e instanceof Error ? e.message : t("Could not check the photo.")); setBusy(false); return; } }
      const profile: Omit<UserDoc, 'uid' | (typeof PRIVATE_KEYS)[number]> = {
        name: user.displayName || name, username, bio: bio.trim(), interests, city, hue, photo, private: false, hideLastSeen: false,
        friends: [], createdAt: Date.now(),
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
      setError((e as Error).message === 'taken' ? t("That username was just taken. Go back and choose another.") : t("Could not save your profile. Check your connection and Firestore rules, then try again."));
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
          <div className="steps" aria-label={t('Step {n} of 3', { n: step })}><i className="on" /><i className="on" /><i className={step === 3 ? 'on' : ''} /></div>

          {step === 2 && (
            <>
              <h1 style={{ fontSize: '2rem', margin: '18px 0 6px' }}>{t("Make it yours,")}{" "}{name}</h1>
              <p className="sub">{t("Choose a username and, if you like, a profile photo.")}</p>
              <div className="row wrap" style={{ margin: '18px 0 4px' }}>
                <Avatar name={name} hue={hue} photo={photo} size={72} />
                <label className="btn sm" htmlFor="photo"><Icon name="image" size={15} />{" "}{t("Upload photo")}</label>
                <input id="photo" type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const r = await readImage(f, 256, 120_000); if (r) setPhoto(r.data); }} />
                {photo && <button type="button" className="btn sm ghost" onClick={() => setPhoto(null)}>{t("Remove")}</button>}
              </div>
              <div className="dots" role="group" aria-label={t("Avatar color")} style={{ margin: '10px 0' }}>
                {HUES.map(h => <button key={h} type="button" style={{ background: tone(h) }} aria-label={t('Avatar color {n}', { n: h })} aria-pressed={h === hue} onClick={() => setHue(h)} />)}
              </div>
              <form onSubmit={next} noValidate>
                <label className="f" htmlFor="un">{t("Username")}</label>
                <input className="input" id="un" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={24} autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder={t("e.g. alex.martin")} autoFocus />
                <label className="f" htmlFor="bio">{t("Short bio (optional)")}</label>
                <textarea className="ta" id="bio" maxLength={160} style={{ minHeight: 70 }} value={bio} onChange={e => setBio(e.target.value)} />
                {askTerms && <TermsCheck defaultChecked={accepted} />}
                <p className="err" role="alert">{error}</p>
                <button className="btn pri big" disabled={busy}>{busy ? t("Checking…") : t("Continue")}</button>
              </form>
              <button className="linkbtn" onClick={logout}>{t("Not you? Log out")}</button>
            </>
          )}

          {step === 3 && (
            <>
              <button type="button" className="btn sm ghost" onClick={() => { setStep(2); setError(''); }}><Icon name="back" size={16} />{" "}{t("Back")}</button>
              <h1 style={{ fontSize: '2rem', margin: '18px 0 6px' }}>{t("What are you into?")}</h1>
              <p className="sub">{t("Pick a few interests. They shape your Today and your Feed — you can change them any time.")}</p>
              <div className="chips" style={{ flexWrap: 'wrap', margin: '18px 0' }}>
                {CATS.map(c => <button key={c} type="button" className="chip" aria-pressed={interests.includes(c)} onClick={() => toggle(c)}>{t(c)}</button>)}
              </div>
              <label className="f" htmlFor="city">{t("Your city (for the weather)")}</label>
              <select className="select" id="city" style={{ width: '100%', padding: '10px 13px' }} value={city} onChange={e => setCity(e.target.value)}>
                {Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}
              </select>
              <p className="err" role="alert">{error}</p>
              <button className="btn pri big" onClick={finish} disabled={busy}>{busy ? t("Setting up…") : t("Enter YourSpace")}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
