import { Logo } from './Logo';
import { useEffect, useState } from 'react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { t } from '../lib/i18n';

/** Signup step: confirm the email address so posting and sending photos work right away. */
export function VerifyEmail({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const [msg, setMsg] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const email = auth.currentUser?.email ?? t('your email');

  async function check(silent = false) {
    try {
      await auth.currentUser?.reload();
      if (auth.currentUser?.emailVerified) { await auth.currentUser.getIdToken(true); onDone(); return; }
      if (!silent) setMsg(t("Not verified yet. Open the link in the email, then come back here."));
    } catch { if (!silent) setMsg(t("Could not check right now. Try again.")); }
  }

  // Notice by itself when the link was clicked (for example on another device).
  useEffect(() => {
    const t = window.setInterval(() => { void check(true); }, 4000);
    const on = () => { if (document.visibilityState === 'visible') void check(true); };
    document.addEventListener('visibilitychange', on);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', on); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait(w => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  async function resend() {
    if (!auth.currentUser || wait > 0) return;
    setBusy(true); setMsg('');
    try { await sendEmailVerification(auth.currentUser); setMsg(t("Email sent again. Check your inbox and your spam folder.")); setWait(60); }
    catch { setMsg(t("Could not send the email right now. Wait a few minutes and try again.")); setWait(60); }
    finally { setBusy(false); }
  }

  return (
    <div className="wl-main min-h-screen">
      <div className="wl-in" style={{ maxWidth: 460 }}>
        <Logo big />
        <h1 style={{ fontSize: '1.875rem', margin: '18px 0 6px' }}>{t("Verify your email")}</h1>
        <p className="sub">{t("We sent a link to")}{" "}<b>{email}</b>{t(". Click it, and you can post photos and send pictures to friends right away.")}</p>
        <div className="card" style={{ padding: 14, marginTop: 16 }}>
          <b>{t("📬 Can't see it? Check your spam folder.")}</b>
          <p className="sub" style={{ marginTop: 4 }}>{t("The email often lands in")}{" "}<b>{t("Spam")}</b>{" "}{t("or")}{" "}<b>{t("Junk")}</b>{" "}{t("(or Promotions). If you find it there, mark it as \"Not spam\" so you receive the next ones.")}</p>
        </div>
        {msg && <p className="sub" role="status" style={{ marginTop: 12 }}>{msg}</p>}
        <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
          <button className="btn pri" onClick={() => void check()}>{t("I have verified my email")}</button>
          <button className="btn" disabled={busy || wait > 0} onClick={() => void resend()}>{wait > 0 ? t('Send again in {n}s', { n: wait }) : t("Send the email again")}</button>
          <button className="btn" onClick={onSkip}>{t("Do this later")}</button>
        </div>
        <p className="sub" style={{ marginTop: 14, fontSize: 'var(--t-caption)' }}>{t("Until your email is verified you can browse and chat, but not publish photos or send pictures. Wrong address?")}{" "}<button className="lnk" onClick={() => void signOut(auth)}>{t("Sign out")}</button>{" "}{t("and sign up again.")}</p>
      </div>
    </div>
  );
}
