import { LangPicker } from '../components/LangPicker';
import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail,
  sendEmailVerification, signInWithEmailAndPassword, signInWithPopup, updateProfile,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { authMessage } from '../lib/authErrors';
import { art } from '../lib/art';
import { Logo } from '../components/Logo';
import { Icon } from '../components/Icon';
import { t, lang } from '../lib/i18n';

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
    if (!name) return setError(t("Please enter your first name."));
    if (pw.length < 8) return setError(t("Your password needs at least 8 characters."));
    if (!f.get('terms')) return setError(t("Please confirm you are 18+ and accept the terms."));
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
    if (!email || !pw) return setError(t("Enter your email and password."));
    run(async () => { await signInWithEmailAndPassword(auth, email, pw); });
  };

  const onReset = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    if (!email) return setError(t("Enter your email address."));
    run(async () => {
      await sendPasswordResetEmail(auth, email);
      setInfo(t("If an account exists for this email, a reset link is on its way."));
    });
  };

  const google = () => run(async () => { await signInWithPopup(auth, new GoogleAuthProvider()); });

  const collage = (['peaks', 'lens', 'waves', 'orbit', 'stripes', 'rings'] as const).map((m, i) => (
    <img key={m} src={art('welcome' + m, m, 400, 500)} alt="" style={{ aspectRatio: `4/${i % 2 ? 4.6 : 5.4}` }} />
  ));

  const pwField = (name: string, autoComplete: string) => (
    <div style={{ position: 'relative' }}>
      <input className="input" id={name} name={name} type={show ? 'text' : 'password'} autoComplete={autoComplete} />
      <button type="button" className="ib" onClick={() => setShow(!show)} aria-label={show ? t("Hide password") : t("Show password")} style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)' }}>
        <Icon name="eyeoff" size={18} />
      </button>
    </div>
  );

  const Back = () => <button type="button" className="btn sm ghost" onClick={() => to('home')}><Icon name="back" size={16} />{" "}{t("Back")}</button>;
  const Msg = () => <p className={error ? 'err' : 'sub'} role="alert" style={{ minHeight: 20, margin: '10px 0', color: error ? undefined : 'var(--ac2)' }}>{error || info}</p>;

  return (
    <div className="wl min-h-screen">
      <div className="wl-art" aria-hidden="true">{collage}</div>
      <div className="wl-main">
        <div className="wl-in">
          {screen === 'home' && (
            <>
              <Logo big />
              <h1 style={{ fontSize: 'clamp(40px,6vw,60px)', margin: '8px 0 14px' }}>
                {t("Discover.")}<br />{t("Save.")}<br />
                <span style={{ color: 'var(--ac)' }}>{t("Share.")}</span>
              </h1>
              <p className="sub" style={{ fontSize: 'var(--t-lead)', maxWidth: 380 }}>{t("Your day, your ideas, your world. One personal space for what is happening, what inspires you, and the people you share it with.")}</p>
              <div style={{ height: 32 }} />
              <button className="btn pri big" onClick={() => to('signup')} autoFocus>{t("Create account")}</button>
              <button className="btn big" style={{ marginTop: 10 }} onClick={() => to('login')}>{t("Log in")}</button>
              <div style={{ marginTop: 22 }}><LangPicker /></div>
            </>
          )}

          {screen === 'login' && (
            <>
              <Back />
              <h1 style={{ fontSize: '2rem', margin: '18px 0 6px' }}>{t("Welcome back")}</h1>
              <p className="sub">{t("Log in to pick up where you left off.")}</p>
              <form onSubmit={onLogin} noValidate>
                <label className="f" htmlFor="email">{t("Email")}</label>
                <input className="input" id="email" name="email" type="email" autoComplete="email" autoFocus />
                <label className="f" htmlFor="password">{t("Password")}</label>
                {pwField('password', 'current-password')}
                <Msg />
                <button className="btn pri big" disabled={busy}>{busy ? t("Logging in…") : t("Log in")}</button>
              </form>
              <button className="linkbtn" onClick={() => to('reset')}>{t("Forgot your password?")}</button>
              <button className="btn big" onClick={google} disabled={busy}>{t("Continue with Google")}</button>
              <button className="linkbtn" onClick={() => to('signup')}>{t("New here? Create an account")}</button>
            </>
          )}

          {screen === 'signup' && (
            <>
              <Back />
              <div className="steps" aria-label={t("Step 1 of 3")}><i className="on" /><i /><i /></div>
              <h1 style={{ fontSize: '2rem', margin: '18px 0 6px' }}>{t("Create your account")}</h1>
              <p className="sub">{t("It takes a minute. No friends needed to start.")}</p>
              <form onSubmit={onSignup} noValidate>
                <label className="f" htmlFor="name">{t("First name")}</label>
                <input className="input" id="name" name="name" maxLength={40} autoComplete="given-name" autoFocus />
                <label className="f" htmlFor="email">{t("Email")}</label>
                <input className="input" id="email" name="email" type="email" autoComplete="email" />
                <label className="f" htmlFor="password">{t("Password (8+ characters)")}</label>
                {pwField('password', 'new-password')}
                <label className="row" style={{ marginTop: 16, gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
                  <input type="checkbox" name="terms" style={{ marginTop: 4 }} />
                  <span className="sub" style={{ fontSize: 'var(--t-meta)' }}>{t("I am 18 or older and accept the")}{" "}<a href="#terms" target="_blank" rel="noopener">{t("Terms")}</a>{t(", the")}{" "}<a href="#rules" target="_blank" rel="noopener">{t("Community rules")}</a>{" "}{t("and")}{" "}<a href="#privacy" target="_blank" rel="noopener">{lang === 'ru' ? 'Политику конфиденциальности' : t("Privacy Policy")}</a>.</span>
                </label>
                <Msg />
                <button className="btn pri big" disabled={busy}>{busy ? t("Creating…") : t("Continue")}</button>
              </form>
              <button className="btn big" onClick={google} disabled={busy}>{t("Sign up with Google")}</button>
              <button className="linkbtn" onClick={() => to('login')}>{t("Already have an account? Log in")}</button>
            </>
          )}

          {screen === 'reset' && (
            <>
              <button type="button" className="btn sm ghost" onClick={() => to('login')}><Icon name="back" size={16} />{" "}{t("Back")}</button>
              <h1 style={{ fontSize: '2rem', margin: '18px 0 6px' }}>{t("Reset your password")}</h1>
              <p className="sub">{t("We will email you a link to choose a new one.")}</p>
              <form onSubmit={onReset} noValidate>
                <label className="f" htmlFor="email">{t("Email")}</label>
                <input className="input" id="email" name="email" type="email" autoComplete="email" autoFocus />
                <Msg />
                <button className="btn pri big" disabled={busy}>{t("Send reset link")}</button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
