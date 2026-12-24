import { useRef, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { Modal } from './Modal';
import { Icon } from './Icon';
import { CATS } from '../data/feed';
import { readImage } from '../lib/image';
import { publishPost } from '../lib/posts';
import { usePosts } from '../context/PostsContext';
import { useToast } from '../context/ToastContext';
import type { Category } from '../types';
import { t } from '../lib/i18n';

export function PostModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const posts = usePosts();
  const fileRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<{ data: string; ratio: number } | null>(null);
  const [caption, setCaption] = useState('');
  const [cat, setCat] = useState<Category>('Photography');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(!!auth.currentUser?.emailVerified);
  const [sent, setSent] = useState(false);

  async function sendMail() {
    try { if (auth.currentUser) await sendEmailVerification(auth.currentUser); setSent(true); }
    catch { setError(t("Could not send the email. Try again in a few minutes.")); }
  }
  async function check() {
    await auth.currentUser?.reload();
    setVerified(!!auth.currentUser?.emailVerified);
    if (!auth.currentUser?.emailVerified) setError(t("Your email is not verified yet."));
  }

  async function pick(f?: File) {
    setError('');
    if (!f) return;
    if (!f.type.startsWith('image/')) { setError(t("Please choose an image file.")); return; }
    const r = await readImage(f, 900, 420_000);
    if (!r) { setError(t("Could not read this image.")); return; }
    setImg(r);
  }

  async function publish() {
    if (!img || busy) return;
    setBusy(true); setError('');
    try {
      const r = await publishPost({ image: img.data, ratio: img.ratio, caption: caption.trim(), cat });
      toast(r.pending ? t("Sent for review: a moderator will check it before it goes live.") : t("Photo published ✨"));
      posts.reload();
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : t("Could not publish.")); } finally { setBusy(false); }
  }

  return (
    <Modal title={t("Share a photo")} subtitle={t('Your photo appears in the Feed for everyone. It is checked automatically (a person looks at doubtful cases) and must follow the Community rules.')} onClose={onClose}>
      {!verified && (
        <div className="card" style={{ padding: 14, marginTop: 14 }}>
          <b>{t("Verify your email to post")}</b>
          <p className="sub" style={{ margin: '4px 0 10px' }}>{t("This keeps spam accounts out. We send you a link, you click it, and you can post. Check your spam folder too: the email often lands there.")}</p>
          <div className="row wrap">
            <button className="btn sm pri" onClick={sendMail}>{sent ? t("Email sent, send again") : t("Send verification email")}</button>
            <button className="btn sm" onClick={check}>{t("I verified it")}</button>
          </div>
        </div>
      )}
      <p className="sub" style={{ marginTop: 12, fontSize: 'var(--t-meta)' }}>{t("By posting you accept the")}{" "}<a href="#rules" target="_blank" rel="noopener">{t("Community rules")}</a>.</p>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => pick(e.target.files?.[0])} />
      <div style={{ marginTop: 14 }}>
        {img
          ? <div className="hero"><img src={img.data} alt={t("Preview")} style={{ maxHeight: 340, objectFit: 'contain' }} /></div>
          : <button className="btn" style={{ width: '100%', padding: 28 }} onClick={() => fileRef.current?.click()}><Icon name="plus" size={18} />{" "}{t("Choose a photo")}</button>}
        {img && <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => fileRef.current?.click()}>{t("Change photo")}</button>}
      </div>
      <label className="sub" style={{ display: 'block', margin: '14px 0 6px' }} htmlFor="cap">{t("Caption (optional)")}</label>
      <input id="cap" className="input" maxLength={140} placeholder={t("Say something about it…")} value={caption} onChange={e => setCaption(e.target.value)} />
      <p className="sub" style={{ margin: '14px 0 6px' }}>{t("Category")}</p>
      <div className="chips" style={{ flexWrap: 'wrap' }}>
        {CATS.map(c => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{t(c)}</button>)}
      </div>
      <p className="sub" style={{ fontSize: 'var(--t-caption)', margin: '14px 0' }}>{t("Only post photos you took or have the right to share. No nudity, graphic violence or self-harm. Other members can report a photo, and it is hidden after several reports.")}</p>
      {error && <p role="alert" style={{ color: 'var(--danger)', margin: '0 0 10px' }}>{error}</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn pri" disabled={!img || busy || !verified} onClick={publish}>{busy ? t("Checking & publishing…") : t("Publish")}</button>
      </div>
    </Modal>
  );
}
