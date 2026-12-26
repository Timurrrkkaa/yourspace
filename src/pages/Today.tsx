import { useItemUI } from '../components/feed';
import { useBoards } from '../context/BoardsContext';
import { Icon } from '../components/Icon';
import type { Category, FeedItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { useNews, type WorldItem } from '../context/NewsContext';
import { Avatar } from '../components/Avatar';
import { DailyDiscovery } from '../components/DailyDiscovery';
import { GetStarted } from '../components/GetStarted';
import { WeatherStrip } from '../components/WeatherStrip';
import { YourDay } from '../components/YourDay';
import { ago } from '../components/feed';
import { SkeletonRows } from '../components/States';
import { hash } from '../lib/hash';
import { go } from '../lib/router';
import { t, locale } from '../lib/i18n';
import { useSave } from '../lib/useSave';

const LINES = [
  'Take it one thing at a time.',
  'Something worth discovering is waiting below.',
  'A calm start makes a good day.',
  'Keep what inspires you.',
  'Stay curious today.',
  'Make a little room for yourself.',
  'Small steps still count.',
];

function Why({ n }: { n: WorldItem }) {
  if (!n.why) return null;
  return <p className="why"><b>{t("Why it matters")}</b> {n.why} <span className="ai">{t("AI-written")}</span></p>;
}
const Source = ({ n, onSave }: { n: WorldItem; onSave: () => void }) => {
  const { boards } = useBoards();
  const saved = boards.some(b => b.savedSrc.includes(n.id));
  return (
    <div className="row between wsave">
      <p className="srcline">{n.source} · {ago(n.date)} · <a href={n.url} target="_blank" rel="noopener noreferrer">{t("Read the original ↗")}</a></p>
      <button type="button" className="btn sm" onClick={onSave} aria-label={saved ? t("Saved to a board. Change") : t("Save to a board")}><Icon name={saved ? 'check' : 'bookmark'} size={14} />{" "}{saved ? t("Saved") : t("Save")}</button>
    </div>
  );
};
const asItem = (n: WorldItem): FeedItem => ({ id: n.id, title: n.title, cat: n.tag as Category, kind: 'a', source: n.source, ratio: 0.66, seed: n.id, motif: 'orbit', dur: '', img: n.img, url: n.url, summary: n.summary, date: n.date });

export function Today() {
  const { profile, patch } = useAuth();
  const save = useSave();
  const news = useNews();
  const ui = useItemUI();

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
          <p className="eyebrow">{now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{t(greet)}, {first}</h1>
          <p className="line">{t(line)}</p>
        </div>
        <button className="avlink" onClick={() => go('profile')} aria-label={t("Open your profile")}><Avatar name={profile.name} hue={profile.hue} photo={profile.photo} size={48} /></button>
      </header>

      <WeatherStrip city={profile.city} onCity={c => save(patch({ city: c }))} />
      <YourDay />

      <section className="sec world" aria-label={t("World in 5")}>
        <div className="row between">
          <h2>{t("World in 5")}</h2>
          {news.updated && <span className="sub" style={{ fontSize: 'var(--t-meta)' }}>{t("Updated")}{" "}{ago(news.updated)}</span>}
        </div>
        {news.status === 'error' && !lead && <p className="calm">{t("Could not load the news.")}{" "}<button className="btn sm" onClick={news.reload}>{t("Try again")}</button></p>}
        {news.status === 'loading' && !lead && <SkeletonRows label={t("Loading today's headlines")} />}
        {lead && (
          <article className="lead">
            {lead.img && <img src={lead.img} alt="" decoding="async" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.display = 'none'; }} />}
            <p className="eyebrow">{t(lead.tag)}</p>
            <h3>{lead.title}</h3>
            <p className="desc">{lead.summary}</p>
            <Why n={lead} />
            <Source n={lead} onSave={() => ui.save(news.byId(lead.id) ?? asItem(lead))} />
          </article>
        )}
        <div className="briefs">
          {rest.map(n => (
            <details key={n.id}>
              <summary><span className="grow"><span className="eyebrow">{t(n.tag)}</span><b>{n.title}</b></span><span className="chev" aria-hidden="true">›</span></summary>
              <div className="more">
                <p className="desc">{n.summary}</p>
                <Why n={n} />
                <Source n={n} onSave={() => ui.save(news.byId(n.id) ?? asItem(n))} />
              </div>
            </details>
          ))}
        </div>
      </section>

      <DailyDiscovery />

      <GetStarted />
      {ui.modals}
    </div>
  );
}
