import { useCallback, useEffect, useState } from 'react';
import { downloadBackup, listReviews, reviewAction, type ReviewItem } from '../lib/posts';
import { t, tx } from '../lib/i18n';

/** Moderators only: doubtful photos waiting for a decision, and photos hidden after reports. */
export function ModerationPanel() {
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    setError('');
    listReviews().then(setItems).catch(e => setError(e instanceof Error ? e.message : t("Could not load.")));
  }, []);
  useEffect(load, [load]);

  const act = async (action: 'approve' | 'reject', id: string) => {
    setBusy(id);
    try { await reviewAction(action, id); setItems(list => (list ?? []).filter(i => i.id !== id)); }
    catch (e) { setError(e instanceof Error ? e.message : t("Action failed.")); }
    finally { setBusy(''); }
  };

  return (
    <div className="card">
      <div className="row between"><h3>{t("Moderation")}</h3><button className="btn sm" onClick={load}>{t("Refresh")}</button></div>
      {error && <p role="alert" style={{ color: 'var(--danger, #f87171)', margin: '8px 0' }}>{error}</p>}
      {items && items.length === 0 && <p className="sub" style={{ marginTop: 8 }}>{t("Nothing to review. 🎉")}</p>}
      {(items ?? []).map(i => (
        <div key={i.id} style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line, #2a2a3a)' }}>
          <p className="sub" style={{ fontSize: 'var(--t-caption)' }}>{i.kind === 'reported' ? t("Hidden after reports") : t("Doubtful, waiting for review")} · @{i.author} · {i.cat}{i.scores ? ` · ${i.scores}` : ''}</p>
          {i.img && <img src={i.img} alt="" style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 'var(--r)', margin: '8px 0', objectFit: 'contain' }} />}
          {i.caption && <p style={{ marginBottom: 8 }}>“{i.caption}”</p>}
          <div className="row wrap">
            <button className="btn sm pri" disabled={busy === i.id} onClick={() => act('approve', i.id)}>{i.kind === 'reported' ? t("Restore") : t("Approve")}</button>
            <button className="btn sm danger" disabled={busy === i.id} onClick={() => act('reject', i.id)}>{t("Delete")}</button>
          </div>
        </div>
      ))}
      <p className="sub" style={{ margin: '16px 0 8px' }}>{t('Backup: profiles, boards and shared photos, without private messages. Keep the file to yourself.')}</p>
      <button className="btn sm" disabled={busy === 'backup'} onClick={async () => { setBusy('backup'); setError(''); try { await downloadBackup(); } catch (e) { setError(tx(e instanceof Error ? e.message : 'Action failed.')); } finally { setBusy(''); } }}>{busy === 'backup' ? t('Preparing…') : t('Download a backup')}</button>
    </div>
  );
}
