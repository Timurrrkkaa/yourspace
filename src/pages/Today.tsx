import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNews, type WorldItem } from '../context/NewsContext';
import { Avatar } from '../components/Avatar';
import { GetStarted } from '../components/GetStarted';
import { WeatherStrip } from '../components/WeatherStrip';
import { YourDay } from '../components/YourDay';
import { ago, itemArt, useItemUI } from '../components/feed';
import { rankFeed, readTaste, whyShown } from '../lib/rank';
import { hash } from '../lib/hash';
import { go } from '../lib/router';
import type { FeedItem, UserDoc } from '../types';

const LINES = [
  'Take it one thing at a time.',
  'Something worth discovering is waiting below.',
  'A calm start makes a good day.',
  'Keep what inspires you.',
  'Stay curious today.',
  'Make a little room for yourself.',
  'Small steps still count.',
];

/** One recommendation a day: chosen once, then it stays put until tomorrow. */
function pickDiscovery(items: FeedItem[], profile: UserDoc, skip: Set<string>): FeedItem | undefined {
  const key = `ys.discovery.${profile.uid}`;
  const day = new Date().toDateString();
  const pool = items.filter(i => !skip.has(i.id) && !profile.hidden.includes(i.id) && (i.img || i.summary));
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as { day?: string; id?: string };
    const same = saved.day === day ? pool.find(i => i.id === saved.id) : undefined;
    if (same) return same;
  } catch { /* pick again */ }
  const best = rankFeed(pool, profile, readTaste(profile.uid), false)[0];
  if (best) try { localStorage.setItem(key, JSON.stringify({ day, id: best.id })); } catch { /* ignore */ }
  return best;
}

function Why({ n }: { n: WorldItem }) {
  if (!n.why) return null;
  return <p className="why"><b>Why it matters</b> {n.why} <span className="ai">AI-written</span></p>;
}
const Source = ({ n }: { n: WorldItem }) => (
  <p className="srcline">{n.source} · {ago(n.date)} · <a href={n.url} target="_blank" rel="noopener noreferrer">Read the original ↗</a></p>
);

export function Today() {
  const { profile, patch } = useAuth();
  const news = useNews();
  const ui = useItemUI();

  const pick = useMemo(
    () => (profile ? pickDiscovery(news.items, profile, new Set(news.world.map(w => w.id))) : undefined),
    // Liking or saving must not swap today's pick.
    [news.items, news.world, profile?.uid, profile?.hidden.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!profile) return null;

  const now = new Date();
  const hr = now.getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const first = profile.name.split(' ')[0];
  const line = LINES[hash(`${now.toDateString()}${hr < 12 ? 'a' : hr < 18 ? 'b' : 'c'}`) % LINES.length];
  const [lead, ...rest] = news.world;

  return (
    <div className="today">
      <header className="greet">
        <div className="grow">
          <p className="eyebrow">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{greet}, {first}</h1>
          <p className="line">{line}</p>
        </div>
        <button className="avlink" onClick={() => go('profile')} aria-label="Open your profile"><Avatar name={profile.name} hue={profile.hue} photo={profile.photo} size={48} /></button>
      </header>

      <WeatherStrip city={profile.city} onCity={c => void patch({ city: c })} />
      <YourDay />

      <section className="sec" aria-label="World in 5">
        <div className="row between">
          <h2>World in 5</h2>
          {news.updated && <span className="sub" style={{ fontSize: 13 }}>Updated {ago(news.updated)}</span>}
        </div>
        {news.status === 'error' && !lead && <p className="calm">Could not load the news. <button className="btn sm" onClick={news.reload}>Try again</button></p>}
        {news.status === 'loading' && !lead && <p className="calm">Loading today's headlines…</p>}
        {lead && (
          <article className="lead">
            {lead.img && <img src={lead.img} alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.display = 'none'; }} />}
            <p className="eyebrow">{lead.tag}</p>
            <h3>{lead.title}</h3>
            <p className="desc">{lead.summary}</p>
            <Why n={lead} />
            <Source n={lead} />
          </article>
        )}
        <div className="briefs">
          {rest.map(n => (
            <details key={n.id}>
              <summary><span className="grow"><span className="eyebrow">{n.tag}</span><b>{n.title}</b></span><span className="chev" aria-hidden="true">›</span></summary>
              <div className="more">
                <p className="desc">{n.summary}</p>
                <Why n={n} />
                <Source n={n} />
              </div>
            </details>
          ))}
        </div>
      </section>

      {pick && (
        <section className="sec" aria-label="Daily discovery">
          <h2>Daily discovery</h2>
          <article className="pick">
            <button className="pic" onClick={() => ui.open(pick)} aria-label={`Open ${pick.title}`}><img src={itemArt(pick, 700)} alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} /></button>
            <p className="eyebrow">{pick.cat}</p>
            <h3>{pick.title}</h3>
            <p className="sub">{whyShown(pick, profile, readTaste(profile.uid))}</p>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn pri" onClick={() => ui.open(pick)}>Open</button>
              <button className="btn" onClick={() => ui.save(pick)}>Save</button>
              <button className="lnk" style={{ marginLeft: 'auto', textDecoration: 'none', padding: '10px 0' }} onClick={() => go('feed')}>More in Feed</button>
            </div>
          </article>
        </section>
      )}

      <GetStarted />
      {ui.modals}
    </div>
  );
}
