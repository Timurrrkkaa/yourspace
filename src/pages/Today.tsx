import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { Icon, type IconName } from '../components/Icon';
import { FeedCard, useItemUI, ago } from '../components/feed';
import { CITIES, fetchWeather, type Weather } from '../lib/weather';
import { useNews } from '../context/NewsContext';
import { hash, uid } from '../lib/hash';
import { go } from '../lib/router';

function useWeather(city: string) {
  const [state, setState] = useState<{ loading: boolean; error: boolean; data?: Weather }>({ loading: true, error: false });
  useEffect(() => {
    let off = false;
    setState({ loading: true, error: false });
    fetchWeather(city).then(
      data => { if (!off) setState({ loading: false, error: false, data }); },
      () => { if (!off) setState({ loading: false, error: true }); },
    );
    return () => { off = true; };
  }, [city]);
  return state;
}

const wicon = (k: Weather['kind']): IconName => k;
const dayName = (iso: string, i: number) => (i === 0 ? 'Today' : new Date(iso + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short' }));

export function Today() {
  const { profile, patch } = useAuth();
  const ui = useItemUI();
  const news = useNews();
  const [text, setText] = useState('');
  const wx = useWeather(profile?.city ?? 'Paris');

  const now = new Date();
  const hr = now.getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const first = (profile?.name ?? '').split(' ')[0];

  const discovery = useMemo(() => {
    if (!profile) return [];
    const day = new Date().toDateString();
    return news.items.filter(i => !profile.hidden.includes(i.id))
      .map(i => ({ i, s: (profile.interests.includes(i.cat) ? 3 : 0) + (profile.catAdj[i.cat] ?? 0) + (hash(i.id + day) % 100) / 60 }))
      .sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.i);
  }, [profile, news.items]);

  if (!profile) return null;

  const addReminder = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    patch({ reminders: [{ id: uid(), text: t, when: 'Today', done: false }, ...profile.reminders] });
    setText('');
  };
  const toggle = (id: string) => patch({ reminders: profile.reminders.map(r => (r.id === id ? { ...r, done: !r.done } : r)) });
  const remove = (id: string) => patch({ reminders: profile.reminders.filter(r => r.id !== id) });

  return (
    <>
      <header className="hd">
        <div>
          <p className="eyebrow">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{greet}, {first}</h1>
        </div>
        <button onClick={() => go('profile')} aria-label="Open your profile"><Avatar name={profile.name} hue={profile.hue} photo={profile.photo} size={52} /></button>
      </header>

      <div className="gt">
        <section className="card wx" aria-label="Weather">
          <div className="row between">
            <span className="eyebrow">Weather</span>
            <select className="select" aria-label="Weather location" value={profile.city} onChange={e => patch({ city: e.target.value })}>
              {Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          {wx.loading && <p className="sub" style={{ marginTop: 18 }}>Loading forecast…</p>}
          {wx.error && <p className="sub" style={{ marginTop: 18 }}>Weather is unavailable right now. Check your connection.</p>}
          {wx.data && (
            <>
              <div className="row" style={{ marginTop: 14, gap: 18 }}>
                <div className="big">{wx.data.now}°</div>
                <div>
                  <Icon name={wicon(wx.data.kind)} size={34} />
                  <p style={{ fontWeight: 600, marginTop: 4 }}>{wx.data.label}</p>
                  <p className="sub">H {wx.data.days[0].hi}° · L {wx.data.days[0].lo}°</p>
                </div>
              </div>
              <div className="hrs" aria-label="Hourly forecast">
                {wx.data.hours.map(h => <div key={h.time}>{h.time}<Icon name={wicon(h.kind)} size={18} /><b>{h.temp}°</b></div>)}
              </div>
              <div className="hrs" aria-label="Five-day forecast">
                {wx.data.days.map((d, i) => <div key={d.date}>{dayName(d.date, i)}<Icon name={wicon(d.kind)} size={18} /><b>{d.hi}° <span style={{ color: 'var(--dim)', fontWeight: 500 }}>{d.lo}°</span></b></div>)}
              </div>
              <p className="sub" style={{ marginTop: 12, fontSize: 11 }}>Forecast by Open-Meteo.</p>
            </>
          )}
        </section>

        <section className="card" aria-label="Daily overview">
          <h2 style={{ marginBottom: 6 }}>Your day</h2>
          <p className="eyebrow" style={{ margin: '10px 0 2px' }}>Reminders</p>
          <div>
            {profile.reminders.length === 0 && <p className="sub" style={{ padding: '10px 0' }}>Nothing to remember. Enjoy the free headspace.</p>}
            {profile.reminders.map(r => (
              <div key={r.id} className={`li ${r.done ? 'done' : ''}`}>
                <button className="cb" onClick={() => toggle(r.id)} aria-label={`Mark “${r.text}” as ${r.done ? 'not done' : 'done'}`}><Icon name="check" size={14} /></button>
                <span className="tx grow">{r.text}</span>
                <button className="ib" style={{ width: 28, height: 28 }} onClick={() => remove(r.id)} aria-label="Delete reminder"><Icon name="x" size={14} /></button>
              </div>
            ))}
          </div>
          <form className="row" style={{ marginTop: 12 }} onSubmit={addReminder}>
            <input className="input" placeholder="Add a reminder…" aria-label="New reminder" maxLength={80} value={text} onChange={e => setText(e.target.value)} />
            <button className="btn pri sm" aria-label="Add reminder"><Icon name="plus" size={16} /></button>
          </form>
        </section>
      </div>

      <section className="sec" aria-label="World in 5">
        <div className="row between wrap">
          <div><h2>World in 5</h2><p className="sub">Five things that matter, in neutral language, with sources you can check.</p></div>
          <span className="proto">Live · {news.updated ? 'updated ' + ago(news.updated) : news.status === 'error' ? 'offline' : 'loading…'}</span>
        </div>
        {news.status === 'error' && <div className="empty">Could not load the news. <button className="btn sm" onClick={news.reload}>Try again</button></div>}
        {news.status === 'loading' && <div className="empty">Loading today's headlines…</div>}
        <div className="w5">
          {news.world.map((n, i) => (
            <details className="it" key={n.id}>
              <summary>
                <span className="n">{i + 1}</span>
                <span><span className="eyebrow" style={{ color: 'var(--ac2)' }}>{n.tag}</span><br /><b style={{ fontSize: 16 }}>{n.title}</b><br /><span className="sub">{n.summary}</span></span>
              </summary>
              <div className="dt">
                <b>Source</b>{n.source} · {ago(n.date)}
                <b>Read more</b>
                <a className="src" href={n.url} target="_blank" rel="noopener noreferrer">Open the full article ↗</a>
              </div>
            </details>
          ))}
        </div>
        <p className="sub" style={{ fontSize: 12, marginTop: 10 }}>Headlines come straight from BBC News and The Guardian RSS feeds and refresh automatically; open the link for the full story.</p>
      </section>

      <section className="sec" aria-label="Daily discovery">
        <div className="row between">
          <div><h2>Daily discovery</h2><p className="sub">Picked from your interests: {profile.interests.join(', ')}</p></div>
          <button className="btn sm" onClick={() => go('feed')}>Open Feed</button>
        </div>
        <div className="hscroll">
          {discovery.map(it => (
            <div key={it.id} style={{ minWidth: 0 }}>
              <FeedCard item={it} onOpen={() => ui.open(it)} onSave={() => ui.save(it)} onShare={() => ui.share(it)} />
            </div>
          ))}
        </div>
      </section>
      {ui.modals}
    </>
  );
}
