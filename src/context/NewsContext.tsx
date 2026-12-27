import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MOTIF } from '../data/feed';
import { hash } from '../lib/hash';
import type { Category, FeedItem } from '../types';

export interface WorldItem { id: string; tag: string; title: string; summary: string; date: string; source: string; url: string; img: string | null; why?: string }
interface Raw { id: string; title: string; cat: string; source: string; url: string; img: string | null; summary: string; date: string; kind?: 'i'; ratio?: number; dl?: string; why?: string; format?: FeedItem['format']; imgPage?: string; color?: string; look?: string }
interface NewsCtx {
  items: FeedItem[];
  world: WorldItem[];
  updated: string | null;
  status: 'loading' | 'ok' | 'error';
  byId: (id: string) => FeedItem | undefined;
  reload: () => void;
}

const Ctx = createContext<NewsCtx>(null as unknown as NewsCtx);
export const useNews = () => useContext(Ctx);

const SEEN_KEY = 'ys_seen_items';
const RATIOS = [1, 1.25, 1.4, 0.85, 1.15];

const toItem = (r: Raw): FeedItem => ({
  id: r.id, title: r.title, cat: r.cat as Category, kind: r.kind ?? 'a', source: r.source,
  ratio: r.ratio ?? RATIOS[hash(r.id) % RATIOS.length], seed: r.id, motif: MOTIF[r.cat as Category] ?? 'orbit',
  dur: '', img: r.img, url: r.url, dl: r.dl, color: r.color, look: r.look, summary: r.summary, date: r.date, format: r.format, imgPage: r.imgPage,
});

function readSeen(): Record<string, FeedItem> {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}'); } catch { return {}; }
}

export function NewsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [world, setWorld] = useState<WorldItem[]>([]);
  const [updated, setUpdated] = useState<string | null>(null);
  const [status, setStatus] = useState<NewsCtx['status']>('loading');
  const [seen, setSeen] = useState<Record<string, FeedItem>>(readSeen);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let off = false;
    setStatus('loading');
    fetch('/api/news')
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: { updated: string; items: Raw[]; world: Raw[] }) => {
        if (off) return;
        const why = new Map(d.world.map(w => [w.id, w.why]));
        const list = d.items.map(toItem).map(i => (why.get(i.id) ? { ...i, why: why.get(i.id) } : i));
        setItems(list);
        setWorld(d.world.map(w => ({ id: w.id, tag: w.cat, title: w.title, summary: w.summary, date: w.date, source: w.source, url: w.url, img: w.img, why: w.why })));
        setUpdated(d.updated);
        setStatus('ok');
        // Remember what was shown so saved items keep resolving after the news moves on.
        setSeen(prev => {
          const next = { ...prev };
          list.forEach(i => { next[i.id] = i; });
          const keep = Object.values(next).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 400);
          const out = Object.fromEntries(keep.map(i => [i.id, i]));
          try { localStorage.setItem(SEEN_KEY, JSON.stringify(out)); } catch { /* storage full */ }
          return out;
        });
      })
      .catch(() => {
        if (off) return;
        // No connection or the server failed: show what was seen last time rather than an empty page.
        const old = Object.values(readSeen()).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 60);
        if (old.length) setItems(i => (i.length ? i : old));
        setStatus('error');
      });
    return () => { off = true; };
  }, [tick]);

  const reload = useCallback(() => setTick(t => t + 1), []);
  const value = useMemo<NewsCtx>(() => ({ items, world, updated, status, byId: id => seen[id], reload }), [items, world, updated, status, seen, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
