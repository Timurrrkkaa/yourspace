import { CATS } from '../data/feed';
import { sameStory } from './discovery';
import { t } from './i18n';
import type { Board, FeedItem, Pin } from '../types';

/** Words that say nothing about what a board is about (starter boards are named "Travel inspiration"). */
const PLAIN = new Set(['inspiration', 'ideas', 'board', 'boards', 'photo', 'photos', 'things', 'with', 'from', 'this', 'that', 'your', 'about']);
const words = (s: string) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 3 && !PLAIN.has(w)));

/**
 * Feed items close to what a board holds: same topic as its saved items or its name, or shared words.
 * Worked out on the device from what is already loaded. Nothing is ever added to the board by itself.
 */
export function related(board: Pick<Board, 'name' | 'description' | 'savedSrc'>, pins: Pick<Pin, 'title' | 'src' | 'url'>[], items: FeedItem[], find: (id: string) => FeedItem | undefined, max = 6): FeedItem[] {
  const about = `${board.name} ${board.description}`.toLowerCase();
  const topics = new Map<string, number>();
  for (const c of CATS) if (about.includes(c.toLowerCase()) || about.includes(t(c).toLowerCase())) topics.set(c, 2);
  for (const p of pins) { const c = p.src ? find(p.src)?.cat : undefined; if (c) topics.set(c, Math.min(3, (topics.get(c) ?? 0) + 1)); }
  const mine = words([board.name, board.description, ...pins.map(p => p.title)].join(' '));

  const scored = items
    .filter(i => !board.savedSrc.includes(i.id) && !pins.some(p => p.src === i.id || (!!i.url && p.url === i.url) || sameStory(p.title, i.title)))
    .map(i => {
      let common = 0;
      words(i.title).forEach(w => { if (mine.has(w)) common++; });
      return { i, s: (topics.get(i.cat) ?? 0) + Math.min(3, common) * 1.5 };
    })
    .filter(x => x.s >= 2)
    .sort((a, b) => b.s - a.s || (b.i.date ?? '').localeCompare(a.i.date ?? ''));

  const out: FeedItem[] = [];
  for (const { i } of scored) {
    if (out.filter(o => o.source === i.source).length >= 2) continue; // not all from one place
    out.push(i);
    if (out.length === max) break;
  }
  return out;
}
