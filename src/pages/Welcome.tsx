import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail,
  sendEmailVerification, signInWithEmailAndPassword, signInWithPopup, updateProfile,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { authMessage } from '../lib/authErrors';
import { art } from '../lib/art';
import { Icon } from '../components/Icon';

type Screen = 'home' | 'login' | 'signup' | 'reset';

export function Welcome() {
  const [screen, setScreen] = useState<Screen>('home');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const to = (s: Screen) => { setScreen(s); setError(''); setInfo(''); setShow(false); };

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(''); setInfo('');
    try { await fn(); } catch (e) { setError(authMessage(e)); } finally { setBusy(false); }
  }

  const onSignup = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get('name')).trim();
    const email = String(f.get('email')).trim();
    const pw = String(f.get('password'));
    if (!name) return setError('Please enter your first name.');
    if (pw.length < 8) return setError('Your password needs at least 8 characters.');
    if (!f.get('terms')) return setError('Please confirm you are 18+ and accept the terms.');
    run(async () => {
      const cred = await createUserWithEmailAndPassword(auth, email, pw);
      await updateProfile(cred.user, { displayName: name });
      sendEmailVerification(cred.user).catch(() => {});
    });
  };

  const onLogin = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email')).trim();
    const pw = String(f.get('password'));
    if (!email || !pw) return setError('Enter your email and password.');
    run(async () => { await signInWithEmailAndPassword(auth, email, pw); });
  };

  const onReset = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    if (!email) return setError('Enter your email address.');
    run(async () => {
      await sendPasswordResetEmail(auth, email);
      setInfo('If an account exists for this email, a reset link is on its way.');
    });
  };

  const google = () => run(async () => { await signInWithPopup(auth, new GoogleAuthProvider()); });

  const collage = (['peaks', 'lens', 'waves', 'orbit', 'stripes', 'rings'] as const).map((m, i) => (
    <img key={m} src={art('welcome' + m, m, 400, 500)} alt="" style={{ aspectRatio: `4/${i % 2 ? 4.6 : 5.4}` }} />
  ));

  const pwField = (name: string, autoComplete: string) => (
    <div style={{ position: 'relative' }}>
      <input className="input" id={name} name={name} type={show ? 'text' : 'password'} autoComplete={autoComplete} />
      <button type="button" className="ib" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)' }}>
        <Icon name="eyeoff" size={18} />
      </button>
    </div>
  );

  const Back = () => <button type="button" className="btn sm ghost" onClick={() => to('home')}><Icon name="back" size={16} /> Back</button>;
  const Msg = () => <p className={error ? 'err' : 'sub'} role="alert" style={{ minHeight: 20, margin: '10px 0', color: error ? undefined : 'var(--ac2)' }}>{error || info}</p>;

  return (
    <div className="wl min-h-screen">
      <div className="wl-art" aria-hidden="true">{collage}</div>
      <div className="wl-main">
        <div className="wl-in">
          {screen === 'home' && (
            <>
              <div className="logo big"><i aria-hidden="true">✦</i>YourSpace</div>
              <h1 style={{ fontSize: 'clamp(40px,6vw,60px)', margin: '8px 0 14px' }}>
                Discover.<br />Save.<br />
                <span style={{ background: 'var(--acg)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Share.</span>
              </h1>
              <p className="sub" style={{ fontSize: 16, maxWidth: 380 }}>Your day, your ideas, your world. One personal space for what is happening, what inspires you, and the people you share it with.</p>
              <div className="wl-feats">
                <span><Icon name="sun" size={16} /> Today</span><span><Icon name="grid" size={16} /> Boards</span>
                <span><Icon name="compass" size={16} /> Feed</span><span><Icon name="users" size={16} /> Social</span>
              </div>
              <button className="btn pri big" onClick={() => to('signup')} autoFocus>Create account</button>
              <button className="btn big" style={{ marginTop: 10 }} onClick={() => to('login')}>Log in</button>
            </>
          )}

          {screen === 'login' && (
            <>
              <Back />
              <h1 style={{ fontSize: 32, margin: '18px 0 6px' }}>Welcome back</h1>
              <p className="sub">Log in to pick up where you left off.</p>
              <form onSubmit={onLogin} noValidate>
                <label className="f" htmlFor="email">Email</label>
                <input className="input" id="email" name="email" type="email" autoComplete="email" autoFocus />
                <label className="f" htmlFor="password">Password</label>
                {pwField('password', 'current-password')}
                <Msg />
                <button className="btn pri big" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
              </form>
              <button className="linkbtn" onClick={() => to('reset')}>Forgot your password?</button>
              <button className="btn big" onClick={google} disabled={busy}>Continue with Google</button>
              <button className="linkbtn" onClick={() => to('signup')}>New here? Create an account</button>
            </>
          )}

          {screen === 'signup' && (
            <>
              <Back />
              <div className="steps" aria-label="Step 1 of 3"><i className="on" /><i /><i /></div>
              <h1 style={{ fontSize: 32, margin: '18px 0 6px' }}>Create your account</h1>
              <p className="sub">It takes a minute. No friends needed to start.</p>
              <form onSubmit={onSignup} noValidate>
                <label className="f" htmlFor="name">First name</label>
                <input className="input" id="name" name="name" maxLength={40} autoComplete="given-name" autoFocus />
                <label className="f" htmlFor="email">Email</label>
                <input className="input" id="email" name="email" type="email" autoComplete="email" />
                <label className="f" htmlFor="password">Password <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>(8+ characters)</span></label>
                {pwField('password', 'new-password')}
                <label className="row" style={{ marginTop: 16, gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
                  <input type="checkbox" name="terms" style={{ marginTop: 4 }} />
                  <span className="sub" style={{ fontSize: 13 }}>I am 18 or older and accept the <a href="#terms" target="_blank" rel="noopener">Terms</a>, the <a href="#rules" target="_blank" rel="noopener">Community rules</a> and <a href="#privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span>
                </label>
                <Msg />
                <button className="btn pri big" disabled={busy}>{busy ? 'Creating…' : 'Continue'}</button>
              </form>
              <button className="btn big" onClick={google} disabled={busy}>Sign up with Google</button>
              <button className="linkbtn" onClick={() => to('login')}>Already have an account? Log in</button>
            </>
          )}

          {screen === 'reset' && (
            <>
              <button type="button" className="btn sm ghost" onClick={() => to('login')}><Icon name="back" size={16} /> Back</button>
              <h1 style={{ fontSize: 32, margin: '18px 0 6px' }}>Reset your password</h1>
              <p className="sub">We will email you a link to choose a new one.</p>
              <form onSubmit={onReset} noValidate>
                <label className="f" htmlFor="email">Email</label>
                <input className="input" id="email" name="email" type="email" autoComplete="email" autoFocus />
                <Msg />
                <button className="btn pri big" disabled={busy}>Send reset link</button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
