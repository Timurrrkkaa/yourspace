import { GlassTabs } from '../components/GlassTabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { FeedCard, useItemUI } from '../components/feed';
import { FocusFeed } from '../components/FocusFeed';
import { Masonry } from '../components/Masonry';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { CATS } from '../data/feed';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { PostModal } from '../components/PostModal';
import { SkeletonCards } from '../components/Skeleton';
import { State } from '../components/States';
import { uniqueStories } from '../lib/dedupe';
import { go } from '../lib/router';
import { Explore } from '../components/Explore';
import { asked, forgetTaste, isSurprise, markSeen, personalisationOn, rankFeed, readTaste, setPersonalisation } from '../lib/rank';
import { useToast } from '../context/ToastContext';
import type { Category, FeedItem } from '../types';
import { t } from '../lib/i18n';
import { useSave } from '../lib/useSave';

/** Columns, then now and then one picture across the whole width. Earlier blocks never change when more load. */
function blocks(items: FeedItem[]) {
  const out: { wide: boolean; items: FeedItem[] }[] = [];
  let group: FeedItem[] = [];
  items.forEach(it => {
    if (group.length >= 8 && it.img && it.ratio <= 1.05) { out.push({ wide: false, items: group }, { wide: true, items: [it] }); group = []; }
    else group.push(it);
  });
  if (group.length) out.push({ wide: false, items: group });
  return out;
}

/** Where the person was, so that coming back from another tab does not start over. Kept in memory only. */
interface Memo { uid: string; view: 'foryou' | 'friends' | 'explore'; cat: 'All' | Category; q: string; count: number; y: number; id?: string; version: number; at: number; key: string; ranked: FeedItem[] }
let memo: Memo | null = null;
const KEEP_MS = 30 * 60_000;

function askedTopic(): Category | null {
  try {
    const c = sessionStorage.getItem('ys.feedcat');
    sessionStorage.removeItem('ys.feedcat');
    return CATS.includes(c as Category) ? (c as Category) : null;
  } catch { return null; }
}

export function Feed() {
  const { user, profile, toggleInterest, patch, setSourceHidden } = useAuth();
  const toast = useToast();
  const save = useSave();
  const [personal, setPersonal] = useState(personalisationOn);
  const [back] = useState(() => (memo && memo.uid === user?.uid && Date.now() - memo.at < KEEP_MS ? memo : null));
  const [topic] = useState(askedTopic);
  const [version, setVersion] = useState(back?.version ?? 0); // bumps when the person changes how the Feed is chosen
  const prefs = usePrefs();
  const ui = useItemUI();
  const news = useNews();
  const posts = usePosts();
  const [posting, setPosting] = useState(false);
  const [view, setView] = useState<'foryou' | 'friends' | 'explore'>(topic ? 'foryou' : back?.view ?? 'foryou');
  const [cat, setCat] = useState<'All' | Category>(topic ?? back?.cat ?? 'All');
  const [q, setQ] = useState(topic ? '' : back?.q ?? '');
  const [count, setCount] = useState(topic ? 12 : back?.count ?? 12);
  const [custom, setCustom] = useState(false);
  const [grid, setGrid] = useState(() => { try { return localStorage.getItem('ys.feedlayout') === 'grid'; } catch { return false; } });
  const layout = (g: boolean) => { setGrid(g); try { localStorage.setItem('ys.feedlayout', g ? 'grid' : 'cards'); } catch { /* ignore */ } };
  const focus = !grid && view !== 'explore'; // one publication per screen
  const [searching, setSearching] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  // Rank once per filter change so liking a post does not reshuffle the feed.
  const interestsKey = profile?.interests.join(',') ?? '';
  const ranked = useMemo<FeedItem[]>(() => {
    if (!profile) return [];
    const key = [user?.uid, view, cat, q, interestsKey, profile.friends.length, prefs.premium, prefs.mute, version, asked, news.updated, news.items.length, posts.items.map(p => p.id).join()].join('|');
    if (memo?.key === key && Date.now() - memo.at < KEEP_MS) return memo.ranked; // same cards, same order, as when you left
    const same = memo?.view === view && memo.cat === cat && memo.q === q && memo.uid === user?.uid;
    const done = (l: FeedItem[]) => { memo = { uid: user?.uid ?? '', view, cat, q, version, count, y: memo?.key === key ? memo.y : 0, id: same ? memo?.id : undefined, at: Date.now(), key, ranked: l }; return l; };
    const friendIds = profile.friends;
    const base = (view === 'friends' ? posts.items.filter(p => !!p.authorId && friendIds.includes(p.authorId)) : [...posts.items, ...news.items]).filter(i => !(i.authorId && profile.blocked.includes(i.authorId)));
    // Friends is a simple timeline; "For you" is ranked by the rules in lib/rank.ts.
    let l = view === 'friends' ? [...base].sort((x, y) => (y.date ?? '').localeCompare(x.date ?? '')) : rankFeed(base, profile, readTaste(user?.uid ?? ''), cat === 'All');
    l = uniqueStories(l);
    if (cat !== 'All') l = l.filter(i => i.cat === cat);
    const query = q.trim().toLowerCase();
    if (query) l = l.filter(i => `${i.title} ${i.cat} ${i.source}`.toLowerCase().includes(query));
    if (prefs.premium && prefs.mute.trim()) {
      const words = prefs.mute.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
      l = l.filter(i => !words.some(w => i.title.toLowerCase().includes(w)));
    }
    return done(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, news.items, posts.items, cat, q, interestsKey, profile?.friends.length, prefs.premium, prefs.mute, version]);

  // Hiding something removes that card only: the rest of the Feed stays where it was (and Undo puts it back).
  const list = useMemo(() => ranked.filter(i => !profile?.hidden.includes(i.id) && !profile?.hiddenSources.includes(i.source)), [ranked, profile?.hidden, profile?.hiddenSources]);

  const filters = `${view}|${cat}|${q}`;
  const lastFilters = useRef(filters);
  useEffect(() => { if (lastFilters.current !== filters) { lastFilters.current = filters; setCount(12); } }, [filters]);

  useEffect(() => {
    const on = () => { const c = askedTopic(); if (c) { setView('foryou'); setQ(''); setCat(c); window.scrollTo({ top: 0 }); } };
    window.addEventListener('ys:feedcat', on);
    return () => window.removeEventListener('ys:feedcat', on);
  }, []);

  // Remember the place in the Feed, and go back to it.
  useEffect(() => { if (memo) { memo.count = count; memo.at = Date.now(); } }, [count]);
  useEffect(() => {
    const on = () => { if (memo && window.location.hash.startsWith('#feed')) { memo.y = window.scrollY; memo.at = Date.now(); } };
    const y = !topic && back ? back.y : 0;
    const frame = y ? window.requestAnimationFrame(() => { window.scrollTo({ top: y, behavior: 'instant' }); window.addEventListener('scroll', on, { passive: true }); }) : 0;
    if (!y) window.addEventListener('scroll', on, { passive: true });
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener('scroll', on); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
  }, [user, view, list, count, focus]);

  if (!profile) return null;
  const lead = grid && list.length > 3 && view === 'foryou' ? 1 : 0;
  // The publication being looked at is always among those on the page, even after the order changes.
  const kept = focus && memo?.id ? list.findIndex(i => i.id === memo!.id) : -1;
  const shown = list.slice(lead, lead + Math.max(count, kept + 4));
  const card = (it: FeedItem, big?: boolean) => <FeedCard key={it.id} big={big} item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} onMore={() => ui.more(it)} />;
  const note = (it: FeedItem, i: number) => view !== 'foryou' || !personal ? undefined
    : i % 6 === 1 && profile.interests.includes(it.cat) ? t('You follow {cat}.', { cat: t(it.cat) })
      : cat === 'All' && i % 6 === 5 && isSurprise(it, profile, readTaste(user?.uid ?? '')) ? t('A discovery outside your usual topics.') : undefined;

  const tabs = <GlassTabs label={t("Feed view")} value={view} onChange={setView} options={[['foryou', 'For you'], ['friends', 'Friends'], ['explore', 'Explore']]} />;
  const search = (
    <div className="feedsearch">
      <div className="search">
        <span aria-hidden="true"><Icon name="search" size={18} /></span>
        <input className="input" type="search" placeholder={t("Search the feed")} aria-label={t("Search the feed")} value={q} onChange={e => setQ(e.target.value)} />
      </div>
    </div>
  );
  const topics = <GlassTabs scroll label={t("Filter by category")} value={cat} onChange={setCat} options={(['All', ...CATS.filter(c => profile.interests.includes(c)), ...CATS.filter(c => !profile.interests.includes(c))] as const).map(c => [c, c] as const)} />;
  const blocked = posts.error ? <p className="sub" role="alert" style={{ color: 'var(--danger)', marginTop: 10 }}>{posts.error === 'permission-denied' ? t("Community photos are blocked: publish the latest firestore.rules in Firebase (Firestore → Rules).") : t("Could not load the community photos.")}</p> : null;
  const none = news.status === 'loading' && view !== 'friends' ? null
    : view === 'friends' ? <State icon="users" title={t("Nothing from your friends yet")} text={t("Add friends in Social, and invite them to post.")}><button className="btn pri" onClick={() => go('social')}>{t("Find friends")}</button></State>
      : news.status === 'error' && !q ? <State error icon="ban" title={t("Could not load the news")} text={t("Check your connection and try again.")}><button className="btn pri" onClick={news.reload}>{t("Try again")}</button></State>
        : <State icon="search" title={t("Nothing here")} text={t("Try another topic or another search.")}>{(q || cat !== 'All') && <button className="btn" onClick={() => { setQ(''); setCat('All'); }}>{t("Show everything")}</button>}</State>;
  const caughtUp = <State icon="check" title={t("You are all caught up")} text={t("New stories arrive throughout the day.")}><button className="btn" onClick={() => { setView('explore'); window.scrollTo({ top: 0 }); }}>{t("Explore the community")}</button></State>;
  const filtered = cat !== 'All' || !!q;

  return (
    <>
      {focus ? (
        <>
          <header className="focushead">
            <h1 className="sr-only">{t("Feed")}</h1>
            {tabs}
            <button className={`tool ${filtered ? 'starred' : ''}`} aria-label={t("Search and topics")} onClick={() => setSearching(true)}><Icon name="search" /></button>
            <button className="tool pri" aria-label={t("Post a photo")} onClick={() => setPosting(true)}><Icon name="plus" /></button>
          </header>
          {filtered && <button className="chip filterchip" onClick={() => { setQ(''); setCat('All'); }} aria-label={t("Show everything")}>{[cat !== 'All' ? t(cat) : '', q].filter(Boolean).join(' · ')} <Icon name="x" size={14} /></button>}
          {blocked}
          <FocusFeed
            key={filters} items={shown} startId={memo?.id}
            onAt={(i, id) => { if (memo) { memo.id = id; memo.at = Date.now(); } if (i >= shown.length - 3 && shown.length < list.length) setCount(shown.length + 12); }}
            render={(it, i, near) => <FeedCard full near={near} note={note(it, i)} item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} onSend={() => ui.send(it)} onMore={() => ui.more(it)} />}
            tail={list.length === 0 ? none ?? <div className="sk loading" role="status" aria-label={t("Loading")} />
              : shown.length < list.length ? <p className="sub">{t("Loading more…")}</p> : caughtUp}
          />
        </>
      ) : <>
      <header className="largehd">
        <h1>{t("Feed")}</h1>
        <div className="row" style={{ gap: 8 }}>
          <button className="tool" aria-label={t("Customize your Feed")} onClick={() => setCustom(true)}><Icon name="sliders" /></button>
          <button className="tool pri" aria-label={t("Post a photo")} onClick={() => setPosting(true)}><Icon name="plus" /></button>
        </div>
      </header>
      <div className="views">{tabs}</div>
      {view === 'explore' ? <Explore ui={ui} /> : <>
      {search}
      {topics}
      {blocked}
      <div style={{ height: 14 }} />
      {list.length === 0 && news.status === 'loading' && view !== 'friends' && <SkeletonCards />}
      {lead === 1 && <div className="masonry lead">{card(list[0], true)}</div>}
      {blocks(shown).map(b => (b.wide ? <div className="wide" key={b.items[0].id}>{card(b.items[0], true)}</div> : <Masonry key={b.items[0].id} items={b.items} render={it => card(it)} />))}
      {list.length === 0 ? none : count + lead < list.length ? <div className="sentinel" ref={sentinel}>{t("Loading more…")}</div> : caughtUp}
      </>}
      </>}

      {searching && (
        <Modal title={t("Search and topics")} onClose={() => setSearching(false)}>
          <div style={{ marginTop: 12 }}>{search}</div>
          {topics}
          <div className="row between wrap" style={{ marginTop: 18 }}>
            <button className="btn" onClick={() => { setSearching(false); setCustom(true); }}><Icon name="sliders" size={16} />{" "}{t("Customize your Feed")}</button>
            <button className="btn pri" onClick={() => setSearching(false)}>{t("Done")}</button>
          </div>
        </Modal>
      )}
      {custom && (
        <Modal title={t("Customize your Feed")} subtitle={t('Follow topics you care about. Your Feed adapts to what you follow, like and hide.')} onClose={() => setCustom(false)}>
          <div className="chips" style={{ flexWrap: 'wrap', marginTop: 14 }}>
            {CATS.map(c => <button key={c} className="chip" aria-pressed={profile.interests.includes(c)} onClick={() => save(toggleInterest(c))}>{t(c)}</button>)}
          </div>
          <div className="card" style={{ marginTop: 18, padding: 16 }}>
            <b>{t("Layout")}</b>
            <div className="chips" style={{ marginTop: 10 }}>
              <button className="chip" aria-pressed={!grid} onClick={() => layout(false)}>{t("One at a time")}</button>
              <button className="chip" aria-pressed={grid} onClick={() => layout(true)}>{t("Grid")}</button>
            </div>
          </div>
          <div className="card" style={{ marginTop: 18, padding: 16 }}>
            <div className="row between">
              <span><b>{t("Personalise my Feed")}</b><br /><span className="sub">{t("Uses the topics you follow and what you open, like, save or hide.")}</span></span>
              <button className="sw2" aria-pressed={personal} aria-label={t("Personalise my Feed")} onClick={() => { setPersonalisation(!personal); setPersonal(!personal); setVersion(v => v + 1); }} />
            </div>
            <p className="sub" style={{ margin: '10px 0', fontSize: 'var(--t-meta)' }}>{t("Fresh stories and your friends come first, things you have already seen move down, and about one card in six is from outside your usual topics. What you open and look at is remembered on this device only. Switch it off to see everything newest first.")}</p>
            <button className="btn sm" onClick={() => { forgetTaste(user?.uid ?? ''); save(patch({ catAdj: {} })); setVersion(v => v + 1); toast(t("The Feed forgot what it learned on this device"), 'ok'); }}>{t("Reset what it learned")}</button>
          </div>
          {profile.hiddenSources.length > 0 && (
            <div className="card" style={{ marginTop: 18, padding: 16 }}>
              <b>{t("Hidden sources")}</b>
              <p className="sub" style={{ margin: '4px 0 10px' }}>{t("Tap a name to see it again.")}</p>
              <div className="chips" style={{ flexWrap: 'wrap' }}>
                {profile.hiddenSources.map(s => <button key={s} className="chip" aria-label={t('Show {name} again', { name: s })} onClick={() => save(setSourceHidden(s, false))}>{s} <Icon name="x" size={14} /></button>)}
              </div>
            </div>
          )}
          <div className={`card ${prefs.premium ? '' : 'lock'}`} style={{ marginTop: 18, padding: 16 }}>
            <div className="row between"><b><Icon name="crown" size={16} />{" "}{t("Mute keywords")}</b>{!prefs.premium && <span className="proto">Premium</span>}</div>
            <p className="sub" style={{ margin: '4px 0 10px' }}>{t("Hide posts with words you do not want to see (comma separated).")}</p>
            <input className="input" placeholder={t("e.g. crypto, celebrity")} aria-label={t("Muted keywords")} disabled={!prefs.premium} value={prefs.mute} onChange={e => prefs.setMute(e.target.value)} />
            {!prefs.premium && <button className="btn sm pri" style={{ marginTop: 10 }} onClick={() => prefs.setPremium(true)}>{t("Try Premium (demo)")}</button>}
          </div>
          <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end' }}><button className="btn pri" onClick={() => setCustom(false)}>{t("Done")}</button></div>
        </Modal>
      )}
      {posting && <PostModal onClose={() => setPosting(false)} />}
      {ui.modals}
    </>
  );
}
