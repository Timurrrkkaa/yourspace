import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { FeedCard, useItemUI } from '../components/feed';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { CATS } from '../data/feed';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { PostModal } from '../components/PostModal';
import { SkeletonCards } from '../components/Skeleton';
import { Explore } from '../components/Explore';
import { forgetTaste, markSeen, personalisationOn, rankFeed, readTaste, setPersonalisation } from '../lib/rank';
import { useToast } from '../context/ToastContext';
import type { Category, FeedItem } from '../types';

export function Feed() {
  const { user, profile, toggleInterest, patch } = useAuth();
  const toast = useToast();
  const [personal, setPersonal] = useState(personalisationOn);
  const [version, setVersion] = useState(0); // bumps when the person changes how the Feed is chosen
  const prefs = usePrefs();
  const ui = useItemUI();
  const news = useNews();
  const posts = usePosts();
  const [posting, setPosting] = useState(false);
  const [view, setView] = useState<'foryou' | 'friends' | 'explore'>('foryou');
  const [cat, setCat] = useState<'All' | Category>('All');
  const [q, setQ] = useState('');
  const [count, setCount] = useState(12);
  const [custom, setCustom] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  // Rank once per filter change so liking a post does not reshuffle the feed.
  const interestsKey = profile?.interests.join(',') ?? '';
  const list = useMemo<FeedItem[]>(() => {
    if (!profile) return [];
    const friendIds = profile.friends;
    const base = (view === 'friends' ? posts.items.filter(p => !!p.authorId && friendIds.includes(p.authorId)) : [...posts.items, ...news.items]).filter(i => !profile.hidden.includes(i.id) && !(i.authorId && profile.blocked.includes(i.authorId)))
;
    // Friends is a simple timeline; "For you" is ranked by the rules in lib/rank.ts.
    let l = view === 'friends' ? [...base].sort((x, y) => (y.date ?? '').localeCompare(x.date ?? '')) : rankFeed(base, profile, readTaste(user?.uid ?? ''), cat === 'All');
    if (cat !== 'All') l = l.filter(i => i.cat === cat);
    const query = q.trim().toLowerCase();
    if (query) l = l.filter(i => `${i.title} ${i.cat} ${i.source}`.toLowerCase().includes(query));
    if (prefs.premium && prefs.mute.trim()) {
      const words = prefs.mute.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
      l = l.filter(i => !words.some(w => i.title.toLowerCase().includes(w)));
    }
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, news.items, posts.items, cat, q, interestsKey, profile?.friends.length, profile?.hidden.length, prefs.premium, prefs.mute, version]);

  useEffect(() => { setCount(12); }, [cat, q, view]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !list.length) return;
    const io = new IntersectionObserver(en => { if (en[0].isIntersecting) setCount(c => c + 12); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [list.length, count]);

  // Remember what was really looked at (on screen for a moment), so the next visit brings new things.
  useEffect(() => {
    if (!user || view !== 'foryou') return;
    const timers = new Map<Element, number>();
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      const id = (e.target as HTMLElement).dataset.id;
      if (!id) return;
      if (e.isIntersecting) timers.set(e.target, window.setTimeout(() => { markSeen(user.uid, [id]); io.unobserve(e.target); }, 1200));
      else window.clearTimeout(timers.get(e.target));
    }), { threshold: 0.6 });
    document.querySelectorAll('.mc[data-id]').forEach(el => io.observe(el));
    return () => { io.disconnect(); timers.forEach(t => window.clearTimeout(t)); };
  }, [user, view, list, count]);

  if (!profile) return null;
  // Each batch is its own grid, so loading more never moves the cards already on screen.
  const lead = list.length > 3 && view === 'foryou' ? 1 : 0;
  const batches: FeedItem[][] = [];
  for (let at = 0; at < Math.min(count + lead, list.length); at += at === 0 ? 12 + lead : 12) batches.push(list.slice(at, at === 0 ? 12 + lead : at + 12));

  return (
    <>
      <header className="hd">
        <div><h1>Feed</h1></div>
        <div className="row">
          <button className="btn pri" onClick={() => setPosting(true)}><Icon name="plus" size={16} /> Post</button>
          <button className="btn" onClick={() => setCustom(true)}><Icon name="sliders" size={16} /> Customize</button>
        </div>
      </header>
      <div className="tabs" role="tablist" aria-label="Feed view">
        {([['foryou', 'For you'], ['friends', 'Friends'], ['explore', 'Explore']] as const).map(([v, label]) => (
          <button key={v} type="button" className="tab" role="tab" aria-selected={view === v} onClick={() => setView(v)}>{label}</button>
        ))}
      </div>
      {view === 'explore' ? <Explore ui={ui} /> : <>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <div className="search">
          <span aria-hidden="true"><Icon name="search" size={18} /></span>
          <input className="input" type="search" placeholder="Search the feed" aria-label="Search the feed" value={q} onChange={e => setQ(e.target.value)} />
        </div>
      </div>
      <div className="chips" role="group" aria-label="Filter by category">
        {(['All', ...CATS] as const).map(c => (
          <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}{c !== 'All' && profile.interests.includes(c) ? ' ·' : ''}</button>
        ))}
      </div>
      {posts.error && <p className="sub" role="alert" style={{ color: 'var(--danger)', marginTop: 10 }}>{posts.error === 'permission-denied' ? 'Community photos are blocked: publish the latest firestore.rules in Firebase (Firestore → Rules).' : 'Could not load the community photos.'}</p>}
      <div style={{ height: 14 }} />
      {list.length === 0 && news.status === 'loading' && view !== 'friends' && <SkeletonCards />}
      {batches.map((batch, n) => (
        <div key={n} className={n === 0 && lead ? 'masonry lead' : 'masonry'}>
          {batch.map(it => <FeedCard key={it.id} item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} onMore={() => ui.more(it)} />)}
        </div>
      ))}
      {list.length === 0
        ? <div className="empty">{view === 'friends' ? 'No photos from your friends yet. Add friends in Social, and invite them to post!' : news.status === 'loading' ? 'Loading the latest stories…' : news.status === 'error' ? <>Could not load the news. <button className="btn sm" onClick={news.reload}>Try again</button></> : 'Nothing here. Try another category or search.'}</div>
        : count + lead < list.length ? <div className="sentinel" ref={sentinel}>Loading more…</div> : <div className="empty"><h3>You are all caught up</h3><p className="sub" style={{ margin: '6px 0 16px' }}>New stories arrive throughout the day.</p><button className="btn" onClick={() => { setView('explore'); window.scrollTo({ top: 0 }); }}>Explore the community</button></div>}
      </>}

      {custom && (
        <Modal title="Customize your Feed" subtitle="Follow topics you care about. Your Feed adapts to what you follow, like and hide." onClose={() => setCustom(false)}>
          <div className="chips" style={{ flexWrap: 'wrap', marginTop: 14 }}>
            {CATS.map(c => <button key={c} className="chip" aria-pressed={profile.interests.includes(c)} onClick={() => toggleInterest(c)}>{c}</button>)}
          </div>
          <div className="card" style={{ marginTop: 18, padding: 16 }}>
            <div className="row between">
              <span><b>Personalise my Feed</b><br /><span className="sub">Uses the topics you follow and what you open, like, save or hide.</span></span>
              <button className="sw2" aria-pressed={personal} aria-label="Personalise my Feed" onClick={() => { setPersonalisation(!personal); setPersonal(!personal); setVersion(v => v + 1); }} />
            </div>
            <p className="sub" style={{ margin: '10px 0', fontSize: 13 }}>Fresh stories and your friends come first, things you have already seen move down, and about one card in six is from outside your usual topics. What you open and look at is remembered on this device only. Switch it off to see everything newest first.</p>
            <button className="btn sm" onClick={() => { forgetTaste(user?.uid ?? ''); void patch({ catAdj: {} }); setVersion(v => v + 1); toast('The Feed forgot what it learned on this device'); }}>Reset what it learned</button>
          </div>
          <div className={`card ${prefs.premium ? '' : 'lock'}`} style={{ marginTop: 18, padding: 16 }}>
            <div className="row between"><b><Icon name="crown" size={16} /> Mute keywords</b>{!prefs.premium && <span className="proto">Premium</span>}</div>
            <p className="sub" style={{ margin: '4px 0 10px' }}>Hide posts with words you do not want to see (comma separated).</p>
            <input className="input" placeholder="e.g. crypto, celebrity" aria-label="Muted keywords" disabled={!prefs.premium} value={prefs.mute} onChange={e => prefs.setMute(e.target.value)} />
            {!prefs.premium && <button className="btn sm pri" style={{ marginTop: 10 }} onClick={() => prefs.setPremium(true)}>Try Premium (demo)</button>}
          </div>
          <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end' }}><button className="btn pri" onClick={() => setCustom(false)}>Done</button></div>
        </Modal>
      )}
      {posting && <PostModal onClose={() => setPosting(false)} />}
      {ui.modals}
    </>
  );
}
