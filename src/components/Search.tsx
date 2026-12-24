import { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { Avatar } from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useBoards } from '../context/BoardsContext';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { useItemUI } from './feed';
import { usePeople } from '../pages/Social';
import { coverSrc } from '../lib/cover';
import { go } from '../lib/router';
import { t, tn } from '../lib/i18n';

function Panel({ onClose }: { onClose: () => void }) {
  const { user, profile } = useAuth();
  const { boards } = useBoards();
  const news = useNews();
  const posts = usePosts();
  const ui = useItemUI();
  const [q, setQ] = useState('');
  const people = usePeople(profile?.friends ?? [], user?.uid ?? '');

  const s = q.trim().toLowerCase();
  const res = useMemo(() => {
    if (s.length < 2 || !profile) return null;
    const blocked = profile.blocked;
    return {
      people: Object.values(people).filter(p => !blocked.includes(p.id) && `${p.name} ${p.username} ${p.interests.join(' ')}`.toLowerCase().includes(s)).slice(0, 5),
      boards: boards.filter(b => `${b.name} ${b.description}`.toLowerCase().includes(s)).slice(0, 5),
      items: [...posts.items, ...news.items].filter(i => !profile.hidden.includes(i.id) && !(i.authorId && blocked.includes(i.authorId)) && `${i.title} ${i.cat} ${i.source}`.toLowerCase().includes(s)).slice(0, 8),
    };
  }, [s, people, boards, posts.items, news.items, profile]);

  const none = res && !res.people.length && !res.boards.length && !res.items.length;
  return (
    <Modal top title={t("Search")} onClose={onClose}>
      <div style={{ marginTop: 10 }}>
        <input className="input" autoFocus type="search" placeholder={t("People, boards, photos, articles…")} aria-label={t("Search everything")} value={q} onChange={e => setQ(e.target.value)} />
        {!res && <p className="sub" style={{ marginTop: 10 }}>{t("Type at least 2 letters.")}</p>}
        {none && <p className="sub" style={{ marginTop: 10 }}>{t("Nothing found. Try another word.")}</p>}
        <div style={{ maxHeight: '55dvh', overflowY: 'auto', marginTop: 8 }}>
          {res && res.people.length > 0 && <><p className="eyebrow" style={{ margin: '10px 0 4px' }}>{t("People")}</p>
            {res.people.map(p => (
              <button key={p.id} className="uc" style={{ width: '100%', textAlign: 'left' }} onClick={() => { try { sessionStorage.setItem('ys.openPerson', p.id); } catch { /* ignore */ } onClose(); go('social'); window.dispatchEvent(new Event('ys:openperson')); }}>
                <Avatar name={p.name} hue={p.hue} photo={p.photo} size={40} /><div className="grow"><b>{p.name}</b><span className="sub" style={{ fontSize: 'var(--t-caption)', display: 'block' }}>@{p.username}</span></div>
              </button>))}</>}
          {res && res.boards.length > 0 && <><p className="eyebrow" style={{ margin: '10px 0 4px' }}>{t("Boards")}</p>
            {res.boards.map(b => (
              <button key={b.id} className="uc" style={{ width: '100%', textAlign: 'left' }} onClick={() => { onClose(); go('boards', b.id); }}>
                <img src={coverSrc(b.cover, 80, 80)} alt="" style={{ width: 40, height: 40, borderRadius: 'var(--r)', objectFit: 'cover' }} /><div className="grow"><b>{b.name}</b><span className="sub" style={{ fontSize: 'var(--t-caption)', display: 'block' }}>{tn('item', b.pinCount)}</span></div>
              </button>))}</>}
          {res && res.items.length > 0 && <><p className="eyebrow" style={{ margin: '10px 0 4px' }}>{t("Feed")}</p>
            {res.items.map(i => (
              <button key={i.id} className="uc" style={{ width: '100%', textAlign: 'left' }} onClick={() => ui.open(i)}>
                <div className="grow"><b>{i.title}</b><span className="sub" style={{ fontSize: 'var(--t-caption)', display: 'block' }}>{i.source}</span></div>
              </button>))}</>}
        </div>
      </div>
      {ui.modals}
    </Modal>
  );
}

export function SearchButton() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === '/' && !(t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable))) { e.preventDefault(); setOpen(true); }
    };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, []);
  return (
    <>
      <button className="ib" aria-label={t("Search")} onClick={() => setOpen(true)}><Icon name="search" size={21} /></button>
      {open && <Panel onClose={() => setOpen(false)} />}
    </>
  );
}
