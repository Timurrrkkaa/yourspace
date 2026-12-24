import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { useToast } from '../context/ToastContext';
import { Icon } from './Icon';
import { go } from '../lib/router';
import { inviteFriend } from '../lib/invite';
import { t } from '../lib/i18n';

const KEY = 'ys.gs.dismiss';

/** A short checklist for new members. It disappears once everything is done, or when dismissed. */
export function GetStarted() {
  const { profile } = useAuth();
  const { boards, ready } = useBoards();
  const toast = useToast();
  const [gone, setGone] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (!profile || !ready || gone) return null;

  const steps: { done: boolean; label: string; hint: string; act: () => void; cta: string }[] = [
    { done: boards.length > 0, label: t('Create your first board'), hint: t('A board is a collection of things you love.'), act: () => go('boards'), cta: t('Open Boards') },
    { done: profile.bookmarks.length > 0 || boards.some(b => b.savedSrc.length > 0), label: t('Save something from the Feed'), hint: t('Tap Save (the bookmark) on any photo or article.'), act: () => go('feed'), cta: t('Open Feed') },
    { done: profile.friends.length > 0, label: t('Add a friend'), hint: t('Everything is better with friends.'), act: () => go('social'), cta: t('Find people') },
    { done: profile.reminders.length > 0, label: t('Add a reminder for today'), hint: t('Your Today page keeps it for you.'), act: () => document.getElementById('add-reminder')?.click(), cta: t('Add one') },
  ];
  const left = steps.filter(s => !s.done).length;
  if (left === 0) return null;
  const dismiss = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } setGone(true); };

  return (
    <section className="card" aria-label={t("Get started")} style={{ marginTop: 40 }}>
      <div className="row between">
        <h3>{t("Get started")}{" "}<span className="sub" style={{ fontSize: 'var(--t-meta)', fontWeight: 400 }}>· {steps.length - left}/{steps.length}{" "}{t("done")}</span></h3>
        <button className="ib" aria-label={t("Hide this checklist")} onClick={dismiss}><Icon name="x" size={16} /></button>
      </div>
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        {steps.filter(s => !s.done).map(s => (
          <div key={s.label} className="row between">
            <span><b>{s.label}</b><br /><span className="sub" style={{ fontSize: 'var(--t-caption)' }}>{s.hint}</span></span>
            {!s.done && <button className="btn sm" onClick={s.act}>{s.cta}</button>}
          </div>
        ))}
      </div>
      <button className="btn sm ghost" style={{ marginTop: 10, marginLeft: -12, color: 'var(--ac2)' }} onClick={() => void inviteFriend(profile.username, toast)}><Icon name="uplus" size={15} />{" "}{t("Invite a friend to YourSpace")}</button>
    </section>
  );
}
