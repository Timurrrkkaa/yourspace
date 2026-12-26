import { useEffect, useState } from 'react';
import { errMsg } from '../lib/errors';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { sendMessage, type Share } from '../lib/chat';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import type { FeedItem } from '../types';
import { t } from '../lib/i18n';

interface Friend { id: string; name: string; username: string; hue: number; photo: string | null }

/** Sends a reference to a Feed item (title + source, never a copy of the image) to a friend as a chat message. */
export function SendToFriend({ item, board, onClose }: { item?: FeedItem; board?: { id: string; name: string }; onClose: () => void }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const ids = (profile?.friends ?? []).filter(f => !(profile?.blocked ?? []).includes(f)).slice(0, 40);

  useEffect(() => {
    let off = false;
    Promise.all(ids.map(async id => {
      try { const s = await getDoc(doc(db, 'users', id)); const d = s.data(); return d ? { id, name: d.name ?? 'Member', username: d.username ?? '', hue: d.hue ?? 265, photo: d.photo ?? null } : null; } catch { return null; }
    })).then(l => { if (!off) setFriends(l.filter((x): x is Friend => !!x)); });
    return () => { off = true; };
  }, [ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(f: Friend) {
    if (!user) return;
    if (board) {
      // A board travels as its link; the chat shows a button to open it. Only public boards offer this.
      const text = `${t('Look at this board: {name}', { name: board.name.slice(0, 60) })}\n${window.location.origin}/#boards/${board.id}`;
      try { await sendMessage(user.uid, f.id, text); setSent(s => [...s, f.id]); toast(t('Sent to {name}', { name: f.name })); }
      catch (e) { toast(errMsg(e, 'Could not send. Try again.'), 'error'); }
      return;
    }
    if (!item) return;
    const share: Share = { id: item.id, title: item.title.slice(0, 200), source: item.source.slice(0, 60), kind: item.community ? 'post' : 'news', ...(item.url && item.url.startsWith('https://') && item.url.length <= 400 ? { url: item.url } : {}), ...(!item.community && item.img && item.img.length <= 600 && /^https:\/\/images\.(unsplash|pexels)\.com\//.test(item.img) ? { img: item.img } : {}) };
    try { await sendMessage(user.uid, f.id, item.title.slice(0, 140), share); setSent(s => [...s, f.id]); toast(t('Sent to {name}', { name: f.name })); }
    catch (e) { toast(errMsg(e, 'Could not send. Try again.'), 'error'); }
  }

  return (
    <Modal title={t("Send to a friend")} subtitle={t('They get it in Messages.')} onClose={onClose}>
      <div style={{ marginTop: 12 }}>
        {friends === null && <p className="sub">{t("Loading…")}</p>}
        {friends?.length === 0 && <p className="sub">{t("Add friends in Social first, then you can send them posts.")}</p>}
        {friends?.map(f => (
          <div className="uc" key={f.id}>
            <Avatar name={f.name} hue={f.hue} photo={f.photo} size={44} />
            <div className="grow"><b>{f.name}</b><span className="sub" style={{ display: 'block', fontSize: 'var(--t-meta)' }}>@{f.username}</span></div>
            <button className="btn sm pri" disabled={sent.includes(f.id)} onClick={() => send(f)}>{sent.includes(f.id) ? t("Sent ✓") : t("Send")}</button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
