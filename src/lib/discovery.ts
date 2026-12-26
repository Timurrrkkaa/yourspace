// Daily Discovery: one recommendation a day. Uses the same on-device taste as the Feed (lib/rank.ts) plus what was
// saved and liked, avoids recent picks and the World in 5 stories, and keeps the reason it was chosen.
import { hash } from './hash';
import { personalisationOn, type Taste } from './rank';
import type { Category, FeedItem, UserDoc } from '../types';

export interface Pick {
  day: string;
  item: FeedItem;      // a copy, so today's pick stays the same when the news refreshes
  reason: string;      // the signal that actually chose it
  dismissed?: boolean; // "Not interested" was chosen today
}
interface Store { pick?: Pick; history: { id: string; cat: string }[] }

export interface PickInput {
  items: FeedItem[];
  world: { id: string; url: string; title: string }[];
  profile: UserDoc;
  taste: Taste;
  saved: FeedItem[];
  liked: FeedItem[];
  day?: string;
}

const key = (uid: string) => `ys.discovery.${uid}`;
export function readStore(uid: string): Store {
  try {
    const s = JSON.parse(localStorage.getItem(key(uid)) ?? '{}') as Partial<Store>;
    return { pick: s.pick?.item?.id ? s.pick : undefined, history: Array.isArray(s.history) ? s.history : [] };
  } catch { return { history: [] }; }
}
function writeStore(uid: string, s: Store) {
  try { localStorage.setItem(key(uid), JSON.stringify(s)); } catch { /* storage unavailable: a pick per visit */ }
}
export function setDismissed(uid: string, dismissed: boolean) {
  const s = readStore(uid);
  if (s.pick) writeStore(uid, { ...s, pick: { ...s.pick, dismissed } });
}

const words = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 3));
/** The same event told by another publisher counts as the same story. */
export function sameStory(a: string, b: string) {
  const x = words(a), y = words(b);
  const small = Math.min(x.size, y.size);
  if (!small) return a.trim().toLowerCase() === b.trim().toLowerCase();
  let common = 0;
  x.forEach(w => { if (y.has(w)) common++; });
  return common >= 3 && common / small >= 0.6;
}

const inWorld = (i: FeedItem, world: PickInput['world']) => world.some(w => w.id === i.id || (!!i.url && w.url === i.url) || sameStory(w.title, i.title));

const count = (list: FeedItem[], cat: string) => list.reduce((n, i) => n + (i.cat === cat ? 1 : 0), 0);

export function choose({ items, world, profile, taste, saved, liked, day = new Date().toDateString() }: PickInput, history: Store['history']): Pick | undefined {
  const before = new Set([...history.map(h => h.id), ...profile.hidden, ...profile.bookmarks, ...profile.liked, ...saved.map(i => i.id)]);
  const usable = items.filter(i => i.title && (i.summary || i.img) && i.authorId !== profile.uid && !(i.authorId && profile.blocked.includes(i.authorId))
    && !profile.hidden.includes(i.id) && !profile.hiddenSources?.includes(i.source) && !inWorld(i, world));
  const fresh = usable.filter(i => !before.has(i.id));
  const pool = fresh.length ? fresh : usable.filter(i => !profile.hidden.includes(i.id) && i.id !== history[history.length - 1]?.id);
  if (!pool.length) return undefined;

  if (!personalisationOn()) {
    const item = [...pool].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
    return { day, item, reason: 'Personalisation is off, so this is simply a recent story.' };
  }

  const usual = (i: FeedItem) => profile.interests.includes(i.cat) || (taste.cats[i.cat] ?? 0) > 0.5 || count(saved, i.cat) > 0;
  // About one day in four, step outside the usual topics (never into a topic that was turned down).
  const outside = hash(`${day}${profile.uid}`) % 4 === 0
    ? pool.filter(i => !usual(i) && (profile.catAdj[i.cat] ?? 0) >= 0 && (taste.cats[i.cat] ?? 0) >= 0)
    : [];
  const recent = history.slice(-5).map(h => h.cat);
  const yesterday = recent[recent.length - 1];
  const varied = (outside.length ? outside : pool).filter(i => i.cat !== yesterday);
  const candidates = varied.length ? varied : outside.length ? outside : pool;

  const signals = (i: FeedItem) => ({
    follow: profile.interests.includes(i.cat) ? 2.5 : 0,
    saved: Math.min(3, count(saved, i.cat)) * 0.9,
    liked: Math.min(3, count(liked, i.cat)) * 0.6,
    opened: Math.max(0, taste.cats[i.cat] ?? 0) * 0.9,
    friend: i.authorId && profile.friends.includes(i.authorId) ? 3 : 0,
  });
  const score = (i: FeedItem) => {
    const s = signals(i);
    const age = i.date ? Math.max(0, (Date.now() - new Date(i.date).getTime()) / 3_600_000) : 48;
    return s.follow + s.saved + s.liked + s.opened + s.friend
      + (profile.catAdj[i.cat] ?? 0) * 0.6 + Math.min(0, taste.cats[i.cat] ?? 0) * 0.9 + (taste.sources[i.source] ?? 0) * 0.5
      + 1.5 * Math.exp(-age / 48)
      + (i.summary && i.kind !== 'i' ? 1.2 : 0)                 // something to read beats a picture alone
      - Math.min(3, (taste.seen[i.id] ?? 0) * 1.5)
      - recent.filter(c => c === i.cat).length * 0.8            // variety across the week
      + (hash(i.id + day) % 100) / 80;
  };
  const item = [...candidates].sort((a, b) => score(b) - score(a))[0];

  const s = signals(item);
  const [top, weight] = Object.entries(s).sort((a, b) => b[1] - a[1])[0];
  const cat = item.cat as Category;
  const reason = outside.length ? 'Something new, outside your usual topics.'
    : weight <= 0.4 ? 'A fresh story picked for today.'
    : top === 'friend' ? 'A friend of yours shared it.'
    : top === 'follow' ? `You follow ${cat}.`
    : top === 'saved' ? `Because you saved ${cat} content.`
    : top === 'liked' ? `Because you liked ${cat} content.`
    : `Because you often open ${cat}.`;
  return { day, item, reason };
}

/** Today's pick: the stored one, or a new one chosen once and remembered. */
export function dailyPick(input: PickInput): Pick | undefined {
  const uid = input.profile.uid;
  const day = input.day ?? new Date().toDateString();
  const store = readStore(uid);
  const kept = store.pick;
  if (kept && kept.day === day) {
    // Hidden from elsewhere (not through the card), or since promoted to World in 5: choose another one.
    if (kept.dismissed || (!input.profile.hidden.includes(kept.item.id) && !input.profile.hiddenSources?.includes(kept.item.source) && !inWorld(kept.item, input.world))) return kept;
  }
  const pick = choose({ ...input, day }, store.history);
  if (pick) writeStore(uid, { pick, history: [...store.history, { id: pick.item.id, cat: pick.item.cat }].slice(-60) });
  return pick;
}
