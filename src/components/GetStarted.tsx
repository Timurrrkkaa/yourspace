import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { useToast } from '../context/ToastContext';
import { Icon } from './Icon';
import { go } from '../lib/router';
import { inviteFriend } from '../lib/invite';

const KEY = 'ys.gs.dismiss';

/** A short checklist for new members. It disappears once everything is done, or when dismissed. */
export function GetStarted() {
  const { profile } = useAuth();
  const { boards, ready } = useBoards();
  const toast = useToast();
  const [gone, setGone] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (!profile || !ready || gone) return null;

  const steps: { done: boolean; label: string; hint: string; act: () => void; cta: string }[] = [
    { done: boards.length > 0, label: 'Create your first board', hint: 'A board is a collection of things you love.', act: () => go('boards'), cta: 'Open Boards' },
    { done: profile.bookmarks.length > 0 || boards.some(b => b.savedSrc.length > 0), label: 'Save something from the Feed', hint: 'Tap Save (the bookmark) on any photo or article.', act: () => go('feed'), cta: 'Open Feed' },
    { done: profile.friends.length > 0, label: 'Add a friend', hint: 'Everything is better with friends.', act: () => go('social'), cta: 'Find people' },
    { done: profile.reminders.length > 0, label: 'Add a reminder for today', hint: 'Your Today page keeps it for you.', act: () => document.getElementById('add-reminder')?.click(), cta: 'Add one' },
  ];
  const left = steps.filter(s => !s.done).length;
  if (left === 0) return null;
  const dismiss = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } setGone(true); };

  return (
    <section className="card" aria-label="Get started" style={{ marginTop: 40 }}>
      <div className="row between">
        <h3>Get started <span className="sub" style={{ fontSize: 'var(--t-meta)', fontWeight: 400 }}>· {steps.length - left}/{steps.length} done</span></h3>
        <button className="ib" aria-label="Hide this checklist" onClick={dismiss}><Icon name="x" size={16} /></button>
      </div>
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        {steps.filter(s => !s.done).map(s => (
          <div key={s.label} className="row between">
            <span><b>{s.label}</b><br /><span className="sub" style={{ fontSize: 'var(--t-caption)' }}>{s.hint}</span></span>
            {!s.done && <button className="btn sm" onClick={s.act}>{s.cta}</button>}
          </div>
        ))}
      </div>
      <button className="btn sm ghost" style={{ marginTop: 10, marginLeft: -12, color: 'var(--ac2)' }} onClick={() => void inviteFriend(profile.username, toast)}><Icon name="uplus" size={15} /> Invite a friend to YourSpace</button>
    </section>
  );
}
