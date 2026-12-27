import { RELATED, sequence } from './editorial';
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
      - (i.kind === 'a' && !i.summary ? 0.8 : 0)                   // a headline alone says less
      - Math.min(i.kind === 'i' ? 6 : 3, (taste.seen[i.id] ?? 0) * (i.kind === 'i' ? 4 : 1.5)) // already looked at (a photo once is enough)
      + (hash(i.id + day) % 100) / 90;                             // a slightly different mix every day
    return { item: i, score: s };
  }).sort((a, b) => b.score - a.score);

  // Relevance is settled; the editorial layer now decides the order.
  return sequence(scored, {
    follows: c => profile.interests.includes(c),
    dislikes: c => disliked(c, profile, taste),
    interests: profile.interests,
    surprise: discovery,
  });
}

const disliked = (cat: Category, profile: UserDoc, taste: Taste) => (profile.catAdj[cat] ?? 0) < 0 || (taste.cats[cat] ?? 0) < 0;

/** Truly outside what this person usually looks at: only then may the Feed say so. */
export function isSurprise(item: FeedItem, profile: UserDoc, taste: Taste): boolean {
  return personalisationOn() && profile.interests.length > 0 && !profile.interests.includes(item.cat)
    && !item.community && (taste.cats[item.cat] ?? 0) <= 0.5 && (profile.catAdj[item.cat] ?? 0) === 0 && (taste.cats[item.cat] ?? 0) >= 0;
}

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
