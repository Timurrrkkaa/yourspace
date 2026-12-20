// Vercel serverless function: reads public RSS feeds and returns clean JSON.
// Runs on every request (cached 30 min at the edge), so news refresh by themselves — no API key needed.

interface Source { cat: string; source: string; url: string }

const SOURCES: Source[] = [
  { cat: 'World', source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { cat: 'World', source: 'The Guardian', url: 'https://www.theguardian.com/world/rss' },
  { cat: 'Science', source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml' },
  { cat: 'Business', source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { cat: 'Technology', source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' },
  { cat: 'Sports', source: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml' },
  { cat: 'Culture', source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml' },
  { cat: 'Travel', source: 'The Guardian', url: 'https://www.theguardian.com/travel/rss' },
  { cat: 'Lifestyle', source: 'The Guardian', url: 'https://www.theguardian.com/lifeandstyle/rss' },
  { cat: 'Education', source: 'The Guardian', url: 'https://www.theguardian.com/education/rss' },
  { cat: 'Photography', source: 'The Guardian', url: 'https://www.theguardian.com/artanddesign/photography/rss' },
  { cat: 'Motivation', source: 'The Guardian', url: 'https://www.theguardian.com/money/work-and-careers/rss' },
  { cat: 'Personal development', source: 'The Guardian', url: 'https://www.theguardian.com/lifeandstyle/health-and-wellbeing/rss' },
  // English-language editions only.
  { cat: 'World', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
  { cat: 'Business', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml' },
  { cat: 'Technology', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml' },
  { cat: 'Science', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Science.xml' },
  { cat: 'Sports', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Sports.xml' },
  { cat: 'Culture', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Arts.xml' },
  { cat: 'Travel', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Travel.xml' },
  { cat: 'Education', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Education.xml' },
  { cat: 'Personal development', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Well.xml' },
  { cat: 'World', source: 'FRANCE 24', url: 'https://www.france24.com/en/rss' },
  { cat: 'World', source: 'Le Monde in English', url: 'https://www.lemonde.fr/en/rss/une.xml' },
];

export interface RawItem { id: string; title: string; cat: string; source: string; url: string; img: string | null; summary: string; date: string; kind?: 'i'; ratio?: number; dl?: string }

const decode = (s: string) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const text = (s: string) => decode(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
};

function hashId(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'n' + (h >>> 0).toString(36);
}

function pickImage(block: string): string | null {
  // media:content / media:thumbnail (BBC, Guardian) — keep the widest one.
  let best: { url: string; w: number } | null = null;
  for (const m of block.matchAll(/<media:(?:content|thumbnail)\b([^>]*)\/?>/gi)) {
    const url = m[1].match(/url="([^"]+)"/i)?.[1];
    if (!url || /\.(mp3|mp4)(\?|$)/i.test(url)) continue;
    const w = Number(m[1].match(/width="(\d+)"/i)?.[1] ?? 0);
    if (!best || w > best.w) best = { url: decode(url), w };
  }
  let url = best?.url ?? block.match(/<enclosure[^>]+url="([^"]+)"[^>]+type="image/i)?.[1] ?? null;
  if (!url) url = decode(tag(block, 'description')).match(/<img[^>]+src="([^"]+)"/i)?.[1] ?? null;
  if (!url || !/^https:\/\//.test(url)) return null;
  // BBC thumbnails come in small sizes: ask for a larger one.
  url = url.replace(/\/(?:standard|news)\/(\d{2,3})\//, (_m, _n) => _m.replace(/\d{2,3}/, '800'));
  return url;
}

export function parseFeed(xml: string, src: Source): RawItem[] {
  const out: RawItem[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const block = m[0];
    const title = text(tag(block, 'title'));
    const url = text(tag(block, 'link')) || text(tag(block, 'guid'));
    if (!title || !/^https:\/\//.test(url)) continue;
    const when = new Date(text(tag(block, 'pubDate')) || tag(block, 'dc:date'));
    out.push({
      id: hashId(url.split('?')[0]),
      title,
      cat: src.cat,
      source: src.source,
      url: url.split('?')[0],
      img: pickImage(block),
      summary: text(tag(block, 'description')).slice(0, 180),
      date: isNaN(when.getTime()) ? new Date().toISOString() : when.toISOString(),
    });
  }
  return out;
}

async function load(src: Source): Promise<RawItem[]> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(src.url, { signal: ctl.signal, headers: { 'user-agent': 'YourSpace/1.0 (+news reader)' } });
    if (!r.ok) return [];
    return parseFeed(await r.text(), src).slice(0, 10);
  } catch { return []; } finally { clearTimeout(t); }
}

// Aesthetic photos from Unsplash (UNSPLASH_ACCESS_KEY) and/or Pexels (PEXELS_API_KEY). Each photo credits its photographer
// and links back to the provider. Photos are cached in memory for ~1 h per server instance to stay far below the free limits.
const PHOTO_QUERIES: Record<string, string> = {
  Lifestyle: 'aesthetic lifestyle', Motivation: 'sunrise mountains', Business: 'minimal workspace desk', Technology: 'neon technology',
  Travel: 'beautiful travel destination', Sports: 'sports action', Culture: 'art gallery museum', Education: 'books study aesthetic',
  Photography: 'moody photography', 'Personal development': 'cozy journal morning', Science: 'galaxy nebula space',
};

interface PexelsPhoto { id: number; width: number; height: number; url: string; photographer: string; alt?: string; src: { large: string } }
interface UnsplashPhoto { id: string; width: number; height: number; alt_description?: string | null; urls: { regular: string }; links: { html: string; download_location?: string }; user: { name: string; links?: { html?: string } } }

async function getJson<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; } finally { clearTimeout(t); }
}

const ratioOf = (w: number, h: number) => Math.min(1.5, Math.max(0.8, h / w));
let photoCache: { at: number; items: RawItem[] } | null = null;

async function loadPhotos(): Promise<RawItem[]> {
  const pexels = process.env.PEXELS_API_KEY;
  const unsplash = process.env.UNSPLASH_ACCESS_KEY;
  if (!pexels && !unsplash) return [];
  if (photoCache && Date.now() - photoCache.at < 55 * 60_000) return photoCache.items;
  const page = 1 + (Math.floor(Date.now() / 3_600_000) % 6); // a fresh set every hour, cycling through 6 result pages
  const out: RawItem[] = [];
  await Promise.all(Object.entries(PHOTO_QUERIES).map(async ([cat, q]) => {
    const enc = encodeURIComponent(q);
    if (unsplash) {
      const d = await getJson<{ results?: UnsplashPhoto[] }>(`https://api.unsplash.com/search/photos?query=${enc}&per_page=8&page=${page}&content_filter=high`, { authorization: `Client-ID ${unsplash}`, 'accept-version': 'v1' });
      for (const p of d?.results ?? []) {
        const profile = p.user?.links?.html;
        if (!p.urls?.regular?.startsWith('https://') || !profile?.startsWith('https://')) continue;
        out.push({ id: `un${p.id}`, title: (p.alt_description || '').trim().slice(0, 90) || `${cat} inspiration`, cat, source: `Photo by ${p.user.name.slice(0, 40)} / Unsplash`,
          // Unsplash rule: credit Unsplash + the photographer, linking to the photographer's Unsplash profile.
          url: `${profile}?utm_source=yourspace&utm_medium=referral`, img: p.urls.regular, summary: '', date: '', kind: 'i', ratio: ratioOf(p.width, p.height),
          dl: p.links.download_location?.startsWith('https://api.unsplash.com/') ? p.links.download_location : undefined });
      }
    }
    if (pexels) {
      const d = await getJson<{ photos?: PexelsPhoto[] }>(`https://api.pexels.com/v1/search?query=${enc}&per_page=8&page=${page}`, { authorization: pexels });
      for (const p of d?.photos ?? []) {
        if (!p.src?.large?.startsWith('https://') || !p.url?.startsWith('https://')) continue;
        out.push({ id: `px${p.id}`, title: (p.alt || '').trim().slice(0, 90) || `${cat} inspiration`, cat, source: `Photo by ${p.photographer.slice(0, 40)} / Pexels`,
          url: p.url, img: p.src.large, summary: '', date: '', kind: 'i', ratio: ratioOf(p.width, p.height) });
      }
    }
  }));
  if (out.length) photoCache = { at: Date.now(), items: out };
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(_req: any, res: any) {
  const [lists, photos] = await Promise.all([Promise.all(SOURCES.map(load)), loadPhotos()]);
  const all = [...lists.flat(), ...photos];
  if (!all.length) { res.status(502).json({ error: 'No news source reachable' }); return; }

  const seen = new Set<string>();
  const items = all.filter(i => (seen.has(i.id) ? false : (seen.add(i.id), true)))
    .sort((a, b) => b.date.localeCompare(a.date));

  // World in 5: the freshest headline of five different topics / outlets.
  const pick = (idx: number, cat: string) => lists[idx]?.filter(i => i.cat === cat)[0];
  const world = [pick(0, 'World'), pick(1, 'World'), pick(2, 'Science'), pick(3, 'Business'), lists[0]?.[1]]
    .filter((x): x is RawItem => !!x)
    .filter((x, i, a) => a.findIndex(y => y.id === x.id) === i)
    .slice(0, 5);

  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  res.status(200).json({ updated: new Date().toISOString(), world, items });
}
