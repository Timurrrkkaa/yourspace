import { hash } from './hash';
import type { Category, FeedItem, UserDoc } from '../types';

/**
 * The Feed's recommendation rules. Everything learned here stays in this browser (localStorage), is explained
 * to the person ("Why am I seeing this?"), and can be switched off or erased in Feed → Customize.
 */
export interface Taste {
  cats: Record<string, number>;     // how much each topic is enjoyed
  sources: Record<string, number>;  // same for publishers / photographers
  seen: Record<string, number>;     // item id -> times it was looked at
  at: number;                       // last update, used to let old habits fade
}

export type Signal = 'open' | 'like' | 'save' | 'share' | 'hide' | 'less' | 'more';
/** How much each action counts. Change these to tune the Feed. */
const WEIGHT: Record<Signal, number> = { open: 0.4, like: 0.7, save: 1, share: 0.8, hide: -0.8, less: -1.5, more: 1.2 };

const key = (uid: string) => `ys.taste.${uid}`;
const empty = (): Taste => ({ cats: {}, sources: {}, seen: {}, at: Date.now() });
const clamp = (n: number) => Math.max(-4, Math.min(4, n));

export function readTaste(uid: string): Taste {
  try {
    const t = { ...empty(), ...(JSON.parse(localStorage.getItem(key(uid)) ?? '{}') as Partial<Taste>) };
    // Interests change: what was learned loses half its weight in about three weeks.
    const fade = Math.pow(0.967, Math.max(0, (Date.now() - t.at) / 86_400_000));
    for (const map of [t.cats, t.sources]) for (const k of Object.keys(map)) map[k] *= fade;
    return t;
  } catch { return empty(); }
}
function write(uid: string, t: Taste) {
  const ids = Object.keys(t.seen);
  if (ids.length > 800) for (const id of ids.slice(0, ids.length - 800)) delete t.seen[id];
  try { localStorage.setItem(key(uid), JSON.stringify({ ...t, at: Date.now() })); } catch { /* storage unavailable */ }
}

export const personalisationOn = () => { try { return localStorage.getItem('ys.personal') !== '0'; } catch { return true; } };
export const setPersonalisation = (on: boolean) => { try { localStorage.setItem('ys.personal', on ? '1' : '0'); } catch { /* ignore */ } };
export const forgetTaste = (uid: string) => { try { localStorage.removeItem(key(uid)); } catch { /* ignore */ } };

/** For "Undo": what was learned, exactly as it was. */
export const snapshotTaste = (uid: string) => { try { return localStorage.getItem(key(uid)) ?? '{}'; } catch { return '{}'; } };
export const restoreTaste = (uid: string, raw: string) => { try { localStorage.setItem(key(uid), raw); } catch { /* ignore */ } };

/** Goes up when the person asks for more or less of something, so the next visit to the Feed chooses again. */
export let asked = 0;

/** The mix aimed at, out of ten cards: about six pictures and four things to read. */
export const MIX = { pictures: 6, reading: 4 };

export function learn(uid: string | undefined, signal: Signal, item: FeedItem) {
  if (signal === 'more' || signal === 'less') asked++;
  if (!uid || !personalisationOn()) return;
  const t = readTaste(uid);
  t.cats[item.cat] = clamp((t.cats[item.cat] ?? 0) + WEIGHT[signal]);
  t.sources[item.source] = clamp((t.sources[item.source] ?? 0) + WEIGHT[signal] / 2);
  write(uid, t);
}
export function markSeen(uid: string, ids: string[]) {
  if (!personalisationOn() || !ids.length) return;
  const t = readTaste(uid);
  for (const id of ids) t.seen[id] = (t.seen[id] ?? 0) + 1;
  write(uid, t);
}

const ageHours = (i: FeedItem) => (i.date ? Math.max(0, (Date.now() - new Date(i.date).getTime()) / 3_600_000) : 24);

export function rankFeed(items: FeedItem[], profile: UserDoc, taste: Taste, discovery = true): FeedItem[] {
  if (!personalisationOn()) { // no profiling: newest first, with an undated photo after every fourth story
    const dated = items.filter(i => i.date).sort((a, b) => b.date!.localeCompare(a.date!));
    const photos = items.filter(i => !i.date);
    return [...dated.flatMap((d, n) => (n % 4 === 3 && photos[(n - 3) / 4] ? [d, photos[(n - 3) / 4]] : [d])), ...photos.slice(Math.floor(dated.length / 4))];
  }
  const day = new Date().toDateString();
  const scored = items.map(i => {
    const followed = profile.interests.includes(i.cat);
    const s = (followed ? 2.5 : 0)
      + clamp(profile.catAdj[i.cat] ?? 0) * 0.6 // bounded: a few taps never take over the Feed
      + (taste.cats[i.cat] ?? 0) * 0.9
      + (taste.sources[i.source] ?? 0) * 0.5
      + 2.5 * Math.exp(-ageHours(i) / 36)                          // fresh stories first
      + (i.community ? 2 : 0) + (i.authorId && profile.friends.includes(i.authorId) ? 2 : 0)
      + (i.kind === 'i' && !i.community ? 1 : 0)
      - Math.min(i.kind === 'i' ? 6 : 3, (taste.seen[i.id] ?? 0) * (i.kind === 'i' ? 4 : 1.5)) // already looked at (a photo once is enough)
      + (hash(i.id + day) % 100) / 90;                             // a slightly different mix every day
    return { i, s, followed };
  }).sort((a, b) => b.s - a.s);

  // Mix: the best card that does not look like the ones just before it. No fixed ratio of photos and articles.
  const related = new Set(profile.interests.flatMap(c => RELATED[c] ?? []).filter(c => !profile.interests.includes(c)));
  const pool = [...scored];
  const out: FeedItem[] = [];
  while (pool.length) {
    const prev = out[out.length - 1];
    const recent = out.slice(-8);
    const explore = discovery && out.length % 6 === 5;
    const cost = (x: (typeof pool)[number]) => {
      const i = x.i;
      let c = 0;
      if (prev && i.cat === prev.cat) c += 100;                                   // never the same topic twice in a row
      if (out.slice(-4).filter(o => o.cat === i.cat).length >= 2) c += 3;
      if (recent.some(o => o.source === i.source && isPhoto(i))) c += 4;          // one photographer at a time
      if (prev && i.source === prev.source) c += 3;                               // not the same publisher back to back
      if (out.slice(-5).filter(o => o.source === i.source).length >= 2) c += 2;   // nor filling a whole screen
      if (i.look && out.slice(-6).some(o => o.look === i.look)) c += 2;           // and one look
      const run = out.slice(-2);
      if (run.length === 2 && run.every(o => isPhoto(o) === isPhoto(i))) c += 1.5; // let formats take turns, loosely
      const same = out.slice(-9).filter(o => isPhoto(o) === isPhoto(i)).length;
      if (same >= (isPhoto(i) ? MIX.pictures : MIX.reading)) c += 2.5;             // keep the editorial mix
      if (i.format && prev?.format === i.format) c += 1.5;                        // facts, places and ideas take turns
      if (prev && isPhoto(i) && isPhoto(prev) && near(i.color, prev.color)) c += 1;
      if (explore) c += x.followed || (taste.cats[i.cat] ?? 0) < 0 ? 50 : related.has(i.cat) ? -2 : 0;
      return c;
    };
    let at = 0, best = -Infinity;
    for (let k = 0; k < pool.length && k < 60; k++) { // the pool is sorted: looking further only finds weaker cards
      const v = pool[k].s - cost(pool[k]);
      if (v > best) { best = v; at = k; }
    }
    // Everything near the top is the same topic: look further for another one.
    if (prev && pool[at].i.cat === prev.cat) { const other = pool.findIndex(x => x.i.cat !== prev.cat); if (other >= 0) at = other; }
    out.push(pool.splice(at, 1)[0].i);
  }
  return out;
}

const isPhoto = (i: FeedItem) => i.kind === 'i';
function near(a?: string, b?: string) {
  if (!a || !b) return false;
  const rgb = (h: string) => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
  const x = rgb(a), y = rgb(b);
  return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 48;
}

/** Topics that sit close to each other: discovery starts next door to what you already follow. */
const RELATED: Partial<Record<Category, Category[]>> = {
  Travel: ['Photography', 'Culture'], Culture: ['Photography', 'Travel', 'Education'], Photography: ['Travel', 'Culture'],
  Technology: ['Business', 'Education'], Business: ['Technology', 'Motivation'], Sports: ['Motivation', 'Lifestyle'],
  Motivation: ['Personal development', 'Sports'], 'Personal development': ['Motivation', 'Lifestyle', 'Education'],
  Lifestyle: ['Travel', 'Personal development'], Education: ['Culture', 'Technology'],
};

/** A plain-language answer to "Why am I seeing this?". */
export function whyShown(item: FeedItem, profile: UserDoc, taste: Taste): string {
  if (!personalisationOn()) return 'Personalisation is off, so your Feed is simply newest first.';
  if (item.authorId && profile.friends.includes(item.authorId)) return 'A friend of yours posted it.';
  if (profile.interests.includes(item.cat as Category)) return `You follow ${item.cat}.`;
  if ((taste.cats[item.cat] ?? 0) > 0.5) return `You often open or save ${item.cat}.`;
  if ((profile.catAdj[item.cat] ?? 0) >= 0.9) return `You liked or asked for more ${item.cat}.`;
  if (item.community) return 'A member of YourSpace shared it.';
  const close = profile.interests.find(c => RELATED[c]?.includes(item.cat as Category));
  if (close) return `Something close to ${close}, which you follow.`;
  return 'Something different, so your Feed does not only repeat what you already know.';
}
