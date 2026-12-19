import type { Category, FeedItem, Motif } from '../types';
import { hash } from '../lib/hash';

export const CATS: Category[] = ['Lifestyle', 'Motivation', 'Business', 'Technology', 'Travel', 'Sports', 'Culture', 'Education', 'Photography', 'Personal development'];

export const MOTIF: Record<Category, Motif> = {
  Lifestyle: 'waves', Motivation: 'orbit', Business: 'bars', Technology: 'grid', Travel: 'peaks',
  Sports: 'rings', Culture: 'stripes', Education: 'orbit', Photography: 'lens', 'Personal development': 'waves',
};

export const BLURB: Record<Category, string> = {
  Lifestyle: 'Small, realistic habits and spaces that make everyday life feel a little more intentional.',
  Motivation: 'A short, practical push for the days when starting is the hardest part.',
  Business: 'Lean ideas for people building something of their own, without the jargon.',
  Technology: 'What is changing in the tools we use every day, explained calmly.',
  Travel: 'Places worth the detour, with the details that make a trip easy.',
  Sports: 'Training ideas that respect your time, your body and your schedule.',
  Culture: 'Films, music, art and city life worth your attention this season.',
  Education: 'Evidence-based ways to learn faster and remember more.',
  Photography: 'Light, framing and patience — better pictures with what you already own.',
  'Personal development': 'Reflection prompts and frameworks to design a life you actually want.',
};

const SOURCES = ['Atlas Journal', 'Field Notes', 'Northline', 'Daylight', 'Lumen Studio', 'The Commons', 'Paperwave', 'Orbit Weekly'];

// SAMPLE CONTENT — replace with a real content API / editorial pipeline.
const RAW = `Slow mornings: a ritual guide|Lifestyle|i
Small-space plants that actually thrive|Lifestyle|a
The 20-minute weeknight reset|Lifestyle|v
Start before you feel ready|Motivation|i
How to build a 1% habit|Motivation|a
Letters to my future self|Motivation|i
Validate a side project in a weekend|Business|a
The one-page business plan|Business|i
Pricing your first product|Business|a
Local-first apps are having a moment|Technology|a
Tiny tools for a calmer desk|Technology|i
What "agents" actually do|Technology|v
Lisbon on foot: seven viewpoints|Travel|i
Night trains across Europe|Travel|v
A weekend in the Dolomites|Travel|i
Beginner's guide to trail running|Sports|a
Mobility routine in 10 minutes|Sports|v
Why rest days make you faster|Sports|a
Five films to watch this winter|Culture|i
Inside a small record shop|Culture|v
Street art walking map|Culture|i
Study sessions that stick|Education|a
Learn a language in 90 days|Education|i
Notes you will actually reread|Education|a
Golden hour with a phone|Photography|v
Film vs digital: a calm take|Photography|a
Composing with negative space|Photography|i
Design your ideal week|Personal development|i
Journaling prompts for December|Personal development|a
Saying no without guilt|Personal development|a`;

export const FEED: FeedItem[] = RAW.split('\n').map((line, i) => {
  const [title, cat, kind] = line.split('|');
  const id = 'f' + i;
  return {
    id,
    title,
    cat: cat as Category,
    kind: kind as FeedItem['kind'],
    source: SOURCES[hash(id) % SOURCES.length],
    ratio: [1, 1.25, 1.4, 0.85, 1.15][hash(id) % 5],
    seed: id,
    motif: MOTIF[cat as Category],
    dur: `${2 + (hash(id) % 7)}:${String(10 + (hash(id + 'd') % 49))}`,
  };
});

export const ITEM: Record<string, FeedItem> = Object.fromEntries(FEED.map(i => [i.id, i]));
