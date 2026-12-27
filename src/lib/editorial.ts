import type { Category, FeedItem } from '../types';

/**
 * Editorial curation: the second half of the Feed. Relevance (rank.ts) says WHAT is worth showing to this
 * person; this file says in which ORDER, so the Feed reads like a magazine. It only reorders what is already
 * loaded: no request, no database read, nothing added or thrown away. Every rule is soft: with little
 * content, the most relevant card still comes first.
 */
export type Role = 'visual' | 'knowledge' | 'world' | 'ideas' | 'news';

export function roleOf(i: FeedItem): Role {
  if (i.kind === 'i') return 'visual';
  if (i.format === 'know') return 'knowledge';
  if (i.format === 'place') return 'world';
  if (i.format === 'idea') return 'ideas';
  return 'news';
}

/** Change these to tune the rhythm. A penalty is weighed against the relevance score (about -5 to +10). */
export const RHYTHM = {
  sameTopic: 100,        // two cards of one topic in a row (only when there is no other choice)
  topicCrowded: 3,       // a third card of one topic within five
  sameRole: 2,           // two news, two facts… in a row
  roleCrowded: 1.5,      // a third within five
  missingRole: 1,        // bonus for a kind of card not seen in the last eight
  subject: 3,            // another card about the same thing as one just shown
  sameSource: 3,
  sourceCrowded: 2,
  photographer: 4,
  look: 2,               // same art direction, or nearly the same colour
  shape: 0.8,            // two photos of the same shape in a row
  formatRun: 1.5,        // a third picture (or third reading card) in a row
  mix: 2.5,
  textOnly: 3,           // two cards without any picture in a row
  pictures: 6,           // out of nine: about six pictures…
  reading: 4,            // …and four things to read
  surpriseEvery: 6,      // one card in six from outside the usual topics
  lookAhead: 60,         // how far down the relevance list a card may be pulled up from…
  perRole: 4,            // …and always the best few of each kind
};

/** Topics that sit close to each other: discovery starts next door to what you already follow. */
export const RELATED: Partial<Record<Category, Category[]>> = {
  Travel: ['Photography', 'Culture'], Culture: ['Photography', 'Travel', 'Education'], Photography: ['Travel', 'Culture'],
  Technology: ['Business', 'Education'], Business: ['Technology', 'Motivation'], Sports: ['Motivation', 'Lifestyle'],
  Motivation: ['Personal development', 'Sports'], 'Personal development': ['Motivation', 'Lifestyle', 'Education'],
  Lifestyle: ['Travel', 'Personal development'], Education: ['Culture', 'Technology'],
};

export interface Candidate { item: FeedItem; score: number }
export interface Reader {
  follows: (cat: Category) => boolean;
  dislikes: (cat: Category) => boolean; // asked for less of it: never offered as a surprise
  interests: Category[];
  surprise: boolean;
}

const COMMON = new Set(['with', 'from', 'that', 'this', 'their', 'after', 'over', 'into', 'about', 'says', 'will', 'have', 'what', 'when', 'more', 'than', 'near', 'during', 'photo', 'inspiration', 'white', 'black', 'brown', 'blue', 'green', 'sitting', 'standing', 'daytime', 'person']);
const subjectWords = (title: string) => new Set((title.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(w => !COMMON.has(w)));
const shared = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };
const shapeOf = (i: FeedItem) => (i.ratio > 1.15 ? 'tall' : i.ratio < 0.9 ? 'wide' : 'square');

function near(a?: string, b?: string) {
  if (!a || !b) return false;
  const rgb = (h: string) => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
  const x = rgb(a), y = rgb(b);
  return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 48;
}

/** `candidates` must be sorted by score, best first. */
export function sequence(candidates: Candidate[], reader: Reader): FeedItem[] {
  const R = RHYTHM;
  const related = new Set(reader.interests.flatMap(c => RELATED[c] ?? []).filter(c => !reader.follows(c)));
  const pool = candidates.map(c => ({ ...c, role: roleOf(c.item), words: subjectWords(c.item.title) }));
  const out: typeof pool = [];

  while (pool.length) {
    const last = out.slice(-9);
    const prev = last[last.length - 1];
    const surprise = reader.surprise && out.length % R.surpriseEvery === R.surpriseEvery - 1;
    const cost = (x: (typeof pool)[number]) => {
      const i = x.item, photo = i.kind === 'i';
      let c = 0;
      if (prev) {
        const p = prev.item;
        if (i.cat === p.cat) c += R.sameTopic;
        if (x.role === prev.role) c += R.sameRole;
        if (i.source === p.source) c += R.sameSource;
        if (!i.img && !p.img) c += R.textOnly;
        if (photo && p.kind === 'i') {
          if (near(i.color, p.color)) c += R.look;
          if (shapeOf(i) === shapeOf(p)) c += R.shape;
        }
      }
      const five = last.slice(-4);
      if (five.filter(o => o.item.cat === i.cat).length >= 2) c += R.topicCrowded;
      if (five.filter(o => o.role === x.role).length >= 2) c += R.roleCrowded;
      if (last.length >= 4 && !last.slice(-8).some(o => o.role === x.role)) c -= R.missingRole;
      if (last.slice(-6).some(o => shared(o.words, x.words) >= 2) || (prev && shared(prev.words, x.words) >= 1)) c += R.subject;
      if (photo && last.some(o => o.item.source === i.source)) c += R.photographer;
      if (last.slice(-5).filter(o => o.item.source === i.source).length >= 2) c += R.sourceCrowded;
      if (i.look && last.slice(-6).some(o => o.item.look === i.look)) c += R.look;
      const run = last.slice(-2);
      if (run.length === 2 && run.every(o => (o.item.kind === 'i') === photo)) c += R.formatRun;
      if (last.filter(o => (o.item.kind === 'i') === photo).length >= (photo ? R.pictures : R.reading)) c += R.mix;
      if (surprise) c += reader.follows(i.cat) || reader.dislikes(i.cat) ? 50 : related.has(i.cat) ? -2 : 0;
      return c;
    };

    let at = 0, best = -Infinity;
    const offered = new Map<Role, number>();
    for (let k = 0; k < pool.length; k++) {
      // The most relevant cards, plus the best few of each kind so none disappears. A surprise may sit anywhere.
      const n = offered.get(pool[k].role) ?? 0;
      if (!surprise && k >= R.lookAhead && n >= R.perRole) continue;
      offered.set(pool[k].role, n + 1);
      const v = pool[k].score - cost(pool[k]);
      if (v > best) { best = v; at = k; }
    }
    // Everything near the top is the same topic: look further for another one.
    if (prev && pool[at].item.cat === prev.item.cat) { const other = pool.findIndex(x => x.item.cat !== prev.item.cat); if (other >= 0) at = other; }
    out.push(pool.splice(at, 1)[0]);
  }
  return out.map(x => x.item);
}
