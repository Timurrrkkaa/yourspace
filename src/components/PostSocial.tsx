import { useEffect, useState, type FormEvent } from 'react';
import { errMsg } from '../lib/errors';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { deleteComment, iLike, likeCount, listComments, postComment, type Comment } from '../lib/social';
import { postIdOf } from '../context/PostsContext';
import { ago } from './feed';
import type { FeedItem } from '../types';

/** Like count and comments of a community photo (shown inside the photo's window). */
export function PostSocial({ item }: { item: FeedItem }) {
  const { user, profile } = useAuth();
  const toast = useToast();
  const postId = postIdOf(item.id);
  const [likes, setLikes] = useState<number | null>(null);
  const [mine, setMine] = useState(false);
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => listComments(postId).then(setList).catch(() => setList([]));
  useEffect(() => {
    let off = false;
    likeCount(postId).then(n => { if (!off) setLikes(n); });
    if (user) iLike(postId, user.uid).then(v => { if (!off) setMine(v); });
    load();
    return () => { off = true; };
  }, [postId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the count in step when the heart button of the window is pressed.
  const liked = !!profile?.liked.includes(item.id);
  useEffect(() => {
    if (liked === mine || likes === null) return;
    setLikes(n => Math.max(0, (n ?? 0) + (liked ? 1 : -1)));
    setMine(liked);
  }, [liked]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    try { await postComment(postId, t); setText(''); await load(); }
    catch (err) { toast(err instanceof Error ? err.message : 'Could not post the comment.'); }
    finally { setBusy(false); }
  }

  const blocked = profile?.blocked ?? [];
  const visible = (list ?? []).filter(c => !blocked.includes(c.authorId));
  return (
    <div style={{ marginTop: 18 }}>
      <p className="sub" style={{ fontSize: 'var(--t-meta)' }}>{likes === null ? ' ' : `${likes} like${likes === 1 ? '' : 's'}`} · {visible.length} comment{visible.length === 1 ? '' : 's'}</p>
      <div style={{ marginTop: 8 }}>
        {list === null && <p className="sub">Loading comments…</p>}
        {visible.map(c => (
          <div key={c.id} className="li" style={{ alignItems: 'flex-start' }}>
            <div className="grow">
              <b style={{ fontSize: 'var(--t-meta)' }}>@{c.authorUsername}</b> <span className="sub" style={{ fontSize: 'var(--t-caption)' }}>{ago(new Date(c.createdAt).toISOString())}</span>
              <p style={{ overflowWrap: 'anywhere' }}>{c.text}</p>
            </div>
            {(c.authorId === user?.uid || item.authorId === user?.uid) && (
              <button className="ib" style={{ width: 28, height: 28 }} aria-label="Delete comment" onClick={async () => { try { await deleteComment(postId, c.id); setList(l => (l ?? []).filter(x => x.id !== c.id)); } catch (e) { toast(errMsg(e, 'Could not delete.'), 'error'); } }}>×</button>
            )}
          </div>
        ))}
      </div>
      <form className="row" style={{ marginTop: 10 }} onSubmit={send}>
        <input className="input" placeholder="Add a comment…" aria-label="Add a comment" maxLength={300} value={text} onChange={e => setText(e.target.value)} />
        <button className="btn pri sm" disabled={busy || !text.trim()}>Post</button>
      </form>
    </div>
  );
}
