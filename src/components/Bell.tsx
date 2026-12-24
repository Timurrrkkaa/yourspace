import { useState } from 'react';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { useNotifs, type Notif } from '../context/NotifsContext';
import { go } from '../lib/router';
import type { Page } from '../lib/router';
import { ago } from './feed';
import { t, tx } from '../lib/i18n';

const when = (t: number) => ago(new Date(t).toISOString());

function target(link: string): [Page, string | undefined] {
  const [p, id] = link.split('/');
  return [(['today', 'boards', 'feed', 'social', 'profile'].includes(p) ? p : 'today') as Page, id];
}

export function Bell() {
  const { items, unread, markRead, markAll, remove } = useNotifs();
  const [open, setOpen] = useState(false);
  const openItem = (n: Notif) => { markRead(n.id); setOpen(false); const [p, id] = target(n.link); go(p, id); };
  return (
    <>
      <button className="ib bellbtn" aria-label={unread ? t('Notifications, {n} new', { n: unread }) : t("Notifications")} onClick={() => setOpen(true)}>
        <Icon name="bell" size={21} />{unread > 0 && <i className="nbadge" aria-hidden="true">{unread > 9 ? '9+' : unread}</i>}
      </button>
      {open && (
        <Modal top title={t("Notifications")} onClose={() => setOpen(false)}>
          {unread > 0 && <button className="btn sm" style={{ margin: '8px 0' }} onClick={markAll}>{t("Mark all as read")}</button>}
          {items.length === 0 && <p className="sub" style={{ margin: '14px 0' }}>{t("Nothing yet. When someone likes or comments on your photo, adds you as a friend or invites you to a board, you will see it here.")}</p>}
          <div style={{ display: 'grid', gap: 6, maxHeight: '55dvh', overflowY: 'auto' }}>
            {items.map(n => (
              <div key={n.id} className="uc" style={{ opacity: n.read ? 0.6 : 1 }}>
                <button className="grow" style={{ textAlign: 'left', background: 'none', border: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }} onClick={() => openItem(n)}>
                  <b>{!n.read && <span aria-label="new" style={{ color: 'var(--ac2)' }}>● </span>}{tx(n.text)}</b>
                  <span className="sub" style={{ fontSize: 'var(--t-caption)', display: 'block' }}>{when(n.at)}</span>
                </button>
                <button className="ib" aria-label={t("Delete notification")} onClick={() => remove(n.id)}><Icon name="x" size={16} /></button>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
