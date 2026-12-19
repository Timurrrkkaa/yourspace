'use strict';
/* YourSpace prototype — vanilla JS, sample data, state persisted in localStorage.
   Production build (React + TypeScript + Tailwind + Firebase) will replace the data layer. */

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const hash = s => { let x = 2166136261; for (const c of String(s)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
const rnd = seed => { let a = hash(seed) || 1; return () => { a = Math.imul(a ^ a >>> 15, 1 | a); a ^= a + Math.imul(a ^ a >>> 7, 61 | a); return ((a ^ a >>> 14) >>> 0) / 4294967296; }; };

const IC = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  eyeoff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
  play: '<polygon points="7 4 20 12 7 20 7 4" fill="currentColor"/>',
  crown: '<path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zM5 20h14"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  rain: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2M16 14v6M8 14v6M12 16v6"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  uplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  ucheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'
};
const ic = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;

/* ---------- generated artwork (stands in for photography) ---------- */
const PAL = [[262, 70], [285, 62], [320, 68], [225, 72], [190, 65], [345, 70], [28, 80], [160, 55]];
const artCache = {};
function art(seed, motif = 'orbit', w = 400, H = 500) {
  const key = seed + motif + w + H;
  if (artCache[key]) return artCache[key];
  const r = rnd(seed), p = PAL[Math.floor(r() * PAL.length)], a = p[0], b = (a + 25 + r() * 45) % 360, sat = p[1], W = w;
  const light = `hsl(${a} 90% 80%)`;
  let g = `<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a} ${sat}% 27%)"/><stop offset="1" stop-color="hsl(${b} ${sat}% 8%)"/></linearGradient><radialGradient id="b"><stop offset="0" stop-color="hsl(${a} 95% 68%)" stop-opacity=".7"/><stop offset="1" stop-color="hsl(${a} 95% 68%)" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#a)"/>`;
  g += `<circle cx="${W * (.25 + r() * .5)}" cy="${H * (.15 + r() * .3)}" r="${W * .6}" fill="url(#b)"/>`;
  if (motif === 'peaks') {
    for (let i = 0; i < 4; i++) {
      const y = H * (.52 + i * .1); let d = `M0 ${H}L0 ${y}`, x = 0;
      while (x < W) { x += W * (.14 + r() * .18); d += `L${x} ${y - H * (.07 + r() * .12)}`; x += W * (.12 + r() * .1); d += `L${x} ${y}`; }
      g += `<path d="${d}L${W} ${H}Z" fill="hsl(${b} 55% ${22 - i * 5}%)" opacity="${.55 + i * .15}"/>`;
    }
    g += `<circle cx="${W * .72}" cy="${H * .28}" r="${W * .08}" fill="${light}" opacity=".9"/>`;
  } else if (motif === 'waves') {
    for (let i = 0; i < 6; i++) { const y = H * (.35 + i * .11), m = 18 + r() * 26; g += `<path d="M0 ${y}Q${W * .25} ${y - m} ${W * .5} ${y}T${W} ${y}V${H}H0Z" fill="hsl(${b} 60% ${34 - i * 5}%)" opacity=".6"/>`; }
  } else if (motif === 'bars') {
    for (let i = 0; i < 6; i++) { const h = H * (.2 + i * .07 + r() * .08); g += `<rect x="${W * (.09 + i * .14)}" y="${H - h}" width="${W * .1}" height="${h}" rx="${W * .05}" fill="${light}" opacity="${.14 + i * .1}"/>`; }
  } else if (motif === 'rings') {
    const cx = W * (.35 + r() * .3), cy = H * (.4 + r() * .2);
    for (let i = 1; i < 7; i++) g += `<circle cx="${cx}" cy="${cy}" r="${i * W * .1}" fill="none" stroke="${light}" stroke-width="2" opacity="${.7 - i * .09}"/>`;
  } else if (motif === 'stripes') {
    g += `<g transform="rotate(-28 ${W / 2} ${H / 2})">`;
    for (let i = -2; i < 9; i++) g += `<rect x="${-W * .3}" y="${H * .1 + i * H * .1}" width="${W * 1.6}" height="${H * (.03 + r() * .04)}" fill="hsl(${b} 75% 65%)" opacity="${.1 + r() * .3}"/>`;
    g += '</g>';
  } else if (motif === 'grid') {
    for (let i = 0; i < 6; i++) for (let j = 0; j < Math.round(H / 62); j++) { const on = r() > .78; g += `<circle cx="${W * (.12 + i * .15)}" cy="${H * .08 + j * 56}" r="${on ? 8 : 3.5}" fill="${light}" opacity="${on ? .95 : .3}"/>`; }
  } else if (motif === 'lens') {
    const cx = W / 2, cy = H * .5;
    for (let i = 1; i < 5; i++) g += `<circle cx="${cx}" cy="${cy}" r="${i * W * .1}" fill="${i === 1 ? light : 'none'}" stroke="${light}" stroke-width="${i === 1 ? 0 : 3}" opacity="${i === 1 ? .35 : .55 - i * .08}"/>`;
    for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; g += `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(t) * W * .4}" y2="${cy + Math.sin(t) * W * .4}" stroke="${light}" opacity=".18"/>`; }
  } else {
    const cx = W * (.4 + r() * .3), cy = H * (.3 + r() * .2);
    g += `<circle cx="${cx}" cy="${cy}" r="${W * .16}" fill="${light}" opacity=".92"/>`;
    for (let i = 1; i < 4; i++) g += `<ellipse cx="${cx}" cy="${cy}" rx="${W * (.16 + i * .12)}" ry="${W * (.05 + i * .045)}" fill="none" stroke="${light}" opacity="${.5 - i * .1}" transform="rotate(-18 ${cx} ${cy})"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${g}</svg>`;
  return artCache[key] = 'data:image/svg+xml,' + encodeURIComponent(svg);
}

/* ---------- sample data ---------- */
const CATS = ['Lifestyle', 'Motivation', 'Business', 'Technology', 'Travel', 'Sports', 'Culture', 'Education', 'Photography', 'Personal development'];
const MOTIF = { Lifestyle: 'waves', Motivation: 'orbit', Business: 'bars', Technology: 'grid', Travel: 'peaks', Sports: 'rings', Culture: 'stripes', Education: 'orbit', Photography: 'lens', 'Personal development': 'waves' };
const BLURB = {
  Lifestyle: 'Small, realistic habits and spaces that make everyday life feel a little more intentional.',
  Motivation: 'A short, practical push for the days when starting is the hardest part.',
  Business: 'Lean ideas for people building something of their own, without the jargon.',
  Technology: 'What is changing in the tools we use every day, explained calmly.',
  Travel: 'Places worth the detour, with the details that make a trip easy.',
  Sports: 'Training ideas that respect your time, your body and your schedule.',
  Culture: 'Films, music, art and city life worth your attention this season.',
  Education: 'Evidence-based ways to learn faster and remember more.',
  Photography: 'Light, framing and patience — better pictures with what you already own.',
  'Personal development': 'Reflection prompts and frameworks to design a life you actually want.'
};
const SOURCES = ['Atlas Journal', 'Field Notes', 'Northline', 'Daylight', 'Lumen Studio', 'The Commons', 'Paperwave', 'Orbit Weekly'];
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
Saying no without guilt|Personal development|a`.split('\n').map((l, i) => {
  const [title, cat, k] = l.split('|'), id = 'f' + i;
  return { id, title, cat, kind: k, source: SOURCES[hash(id) % SOURCES.length], ratio: [1, 1.25, 1.4, .85, 1.15][hash(id) % 5], seed: id, motif: MOTIF[cat], dur: (2 + hash(id) % 7) + ':' + String(10 + hash(id + 'd') % 49) };
});
const ITEM = Object.fromEntries(RAW.map(i => [i.id, i]));
const artFor = it => art(it.seed, it.motif, 400, Math.round(400 * it.ratio));

const USERS = [
  { id: 'u1', name: 'Léa Dubois', un: 'lea.d', bio: 'Design student. Collecting light.', int: ['Photography', 'Travel', 'Culture'], hue: 330, boards: ['Golden Hours', 'Paris Walks'] },
  { id: 'u2', name: 'Noah Kim', un: 'noahk', bio: 'Building small apps at night.', int: ['Technology', 'Business'], hue: 215, boards: ['Side Projects', 'Desk Setup'] },
  { id: 'u3', name: 'Sofia Rossi', un: 'sofia.r', bio: 'Trail runner, slow traveller.', int: ['Sports', 'Travel'], hue: 160, boards: ['Trails', 'Road Trip 2027'] },
  { id: 'u4', name: 'Marcus Lee', un: 'marcus', bio: 'MBA applicant. Coffee enthusiast.', int: ['Business', 'Education'], hue: 30, boards: ['Career Moves', 'Reading List'] },
  { id: 'u5', name: 'Amina Diallo', un: 'amina.d', bio: 'Writing my way through a masters.', int: ['Education', 'Personal development'], hue: 285, boards: ['Study Aesthetic', 'Journals'] },
  { id: 'u6', name: 'Théo Martin', un: 'theo.m', bio: 'Film nerd and vinyl hoarder.', int: ['Culture', 'Photography'], hue: 5, boards: ['Cinema Nights', 'Record Shops'] },
  { id: 'u7', name: 'Yuki Tanaka', un: 'yuki.t', bio: 'Exchange year in Lyon.', int: ['Travel', 'Lifestyle'], hue: 190, boards: ['Lyon Favorites'] },
  { id: 'u8', name: 'Emma Wilson', un: 'emmaw', bio: 'Slow living, big plans.', int: ['Lifestyle', 'Motivation'], hue: 310, boards: ['Home Mood', 'Goals 2027'] },
  { id: 'u9', name: 'Lucas Silva', un: 'lucas.s', bio: 'Football, code and cooking.', int: ['Sports', 'Technology'], hue: 120, boards: ['Match Days'] },
  { id: 'u10', name: 'Chloé Bernard', un: 'chloeb', bio: 'Future architect.', int: ['Culture', 'Photography', 'Travel'], hue: 250, boards: ['Concrete Poetry', 'Spaces'] }
];
const USER = Object.fromEntries(USERS.map(u => [u.id, u]));

const WORLD5 = [
  { tag: 'World', d: '15–16 Dec 2026', h: 'Russia and Ukraine carry out the largest prisoner swap of the war', s: 'Each side handed over 500 prisoners of war on the first day, in Belarus. Ukraine says 502 more came home on day two, 1,002 in total. The United States and the UAE mediated, and US envoy Steve Witkoff attended the second stage.', w: 'Exchanges are one of the few areas where both sides still cooperate, and US officials present them as a way to build trust in the ongoing peace talks.', src: [['Al Jazeera', 'https://www.aljazeera.com/news/2026/12/15/russia-and-ukraine-conduct-largest-prisoner-swap-of-war'], ['Kyiv Independent', 'https://kyivindependent.com/ukraine-brings-home-502-pows-on-2nd-day-of-largest-prisoner-exchange-of-russias-war/'], ['AP (via ADN)', 'https://www.adn.com/nation-world/2026/12/16/russia-ukraine-conduct-their-biggest-prisoner-swap-as-us-envoys-watch/']] },
  { tag: 'Politics', d: '14–15 Dec 2026', h: 'G20 in Florida ends with leaders split on trade, AI and Ukraine', s: 'At the summit hosted by Donald Trump near Miami, Brazil, Canada and Mexico unveiled a trade cooperation framework without the US, European leaders pressed Russia, and Brazil’s Lula noted climate change was left off the agenda for the first time in 18 years. The UK takes the 2027 presidency, with the summit in Manchester.', w: 'G20 economies make up about 85% of global GDP, so disagreements over trade rules, AI safeguards and climate influence prices, jobs and regulation worldwide.', src: [['Reuters (via Kitco)', 'https://www.kitco.com/news/off-the-wire/2026-12-15/g20-leaders-chart-different-course-trump-key-issues'], ['AP (via Ahram)', 'https://english.ahram.org.eg/News/586029.aspx'], ['Al Jazeera', 'https://www.aljazeera.com/news/2026/12/15/rebuke-over-absences-clashes-over-ukraine-key-takeaways-from-day-1-of-g20']] },
  { tag: 'Science', d: '11 Dec 2026', h: 'BepiColombo places two spacecraft in orbit around Mercury', s: 'After an eight-year journey, the European–Japanese mission successfully deployed two independent orbiters around the innermost planet, according to ESA news.', w: 'Mercury is the least explored of the inner planets. The orbiters will study its surface and magnetic field, with routine science operations planned from 2027.', src: [['ScienceDaily (ESA news)', 'https://www.sciencedaily.com/news/space_time/esa'], ['ESA', 'https://www.esa.int/About_Us/Corporate_news/ESA_s_highlights_for_2026']] },
  { tag: 'Economy', d: '9 Dec 2026 (poll)', h: 'Economists expected the ECB to raise rates again on 17 December', s: 'A Reuters poll found every economist surveyed expected the ECB to lift its deposit rate to 2.75% on 17 December, with a slim majority forecasting another hike next quarter as war-fuelled inflation persists. Check the ECB for the actual decision.', w: 'Interest rates set the cost of loans and mortgages and can slow hiring, which matters for first jobs and student budgets.', src: [['Reuters wire listing', 'https://www.streetinsider.com/Reuters/A'], ['European Central Bank', 'https://www.ecb.europa.eu']] },
  { tag: 'Society', d: 'Early Dec 2026', h: 'Journalist killings fall to a 20-year low, but protest violence rises in France', s: 'Reporters Without Borders counted 35 journalists killed because of their work in the year to 1 December 2026, the lowest toll in two decades. It warns the decline masks continuing threats, including a surge in protest-related violence in France.', w: 'The annual count is a benchmark for how safe reporting is, and it shows where press freedom is under pressure.', src: [['Reuters World News Summary', 'https://www.devdiscourse.com/article/international/4018944-reuters-world-news-summary']] }
];
const CITIES = { Paris: 7, London: 6, Lisbon: 14, 'New York': 2, Tokyo: 10, 'Montréal': -4, Dubai: 26 };
const COVERS = [['sw1', 'orbit'], ['sw2', 'peaks'], ['sw3', 'waves'], ['sw4', 'rings'], ['sw5', 'stripes'], ['sw6', 'bars'], ['sw7', 'grid'], ['sw8', 'lens']];
const REPLIES = ['Haha yes!', 'Send me the link 👀', 'That is such a good one', "Let's plan it this weekend", 'Saved it to my board ✨', 'Ooh, love this', 'Same here, honestly'];

/* ---------- state ---------- */
const ACC_KEY = 'yourspace.accounts', SES_KEY = 'yourspace.session', stateKey = id => 'yourspace.u.' + id;
let S = null;
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const pinFrom = it => ({ id: uid(), src: it.id, title: it.title, type: it.kind === 'a' ? 'article' : it.kind === 'v' ? 'video' : 'image', seed: it.seed, motif: it.motif, ratio: it.ratio, source: it.source, note: '', url: '', img: null });
function defaults(p = {}) {
  const mk = (name, desc, ci, ids, vis, extra = {}) => ({ id: uid(), name, desc, cover: { seed: COVERS[ci][0], motif: COVERS[ci][1] }, vis, collab: false, pins: ids.map(i => pinFrom(RAW[i])), ...extra });
  const boards = [
    mk('My Future', 'Where I want to be in five years.', 0, [27, 3, 6, 21], 'public'),
    mk('Travel', 'Places and trips I am saving for.', 1, [12, 13, 14, 24], 'public'),
    mk('Career', 'Skills, roles and ideas for the next step.', 5, [6, 7, 8, 9], 'private'),
    mk('Inspiration', 'Anything that makes me want to make things.', 4, [4, 19, 25, 20, 5], 'public'),
    mk('Dream Life', 'Mood board for the long game.', 2, [0, 13, 26, 29], 'private')
  ];
  boards[0].pins[0].note = 'Block out Sunday evenings for planning the week.';
  boards[1].pins[0].note = 'Go in spring — fewer crowds.';
  return {
    v: 1, uid: p.uid || 'guest', email: p.email || '', onboarded: true, route: 'today', openBoard: null, premium: false, accent: 'violet', city: p.city || 'Paris',
    user: { name: p.name || 'Alex Martin', un: p.un || 'alex.martin', bio: p.uid && p.uid !== 'guest' ? (p.bio || 'New to YourSpace.') : 'Student, curious about everything. Saving ideas for later.', int: p.int || ['Travel', 'Technology', 'Personal development'], hue: p.hue ?? 265, photo: p.photo || null, priv: false },
    boards, liked: {}, bm: { f12: 1, f27: 1 }, hidden: {}, catAdj: {}, mute: '', fcat: 'All', fq: '', ptab: 'boards', stab: 'friends',
    reminders: [{ id: uid(), text: 'Submit internship application', time: 'Today', done: false }, { id: uid(), text: 'Book night train tickets', time: 'Tomorrow', done: false }, { id: uid(), text: 'Call Mum', time: 'Sunday', done: true }],
    friends: ['u1', 'u2', 'u3', 'u6'], following: ['u4'], chat: null,
    convos: { u1: [{ m: 0, t: 'Did you see the golden hour tips?' }, { m: 1, t: 'Yes! Saving it to Inspiration' }], u2: [{ m: 0, t: 'Local-first apps article is great' }], u3: [{ m: 0, t: 'Trail this weekend?' }, { m: 1, t: 'Count me in 🏔️' }] }
  };
}
function save() {
  try { localStorage.setItem(stateKey(S.uid), JSON.stringify(S)); } catch (e) { /* storage may be unavailable */ }
  try { window.claude?.hot?.snapshot?.(() => ({ S })); } catch (e) { }
}
const myBoard = id => S.boards.find(b => b.id === id);

/* ---------- small components ---------- */
function avatar(u, s = 44) {
  if (u.photo) return `<img class="av" src="${u.photo}" alt="" style="width:${s}px;height:${s}px;object-fit:cover">`;
  const h = u.hue ?? 265, ini = u.name.split(' ').map(w => w[0]).slice(0, 2).join('');
  return `<span class="av" style="width:${s}px;height:${s}px;font-size:${Math.round(s * .38)}px;background:linear-gradient(135deg,hsl(${h} 70% 55%),hsl(${(h + 50) % 360} 70% 40%))" aria-hidden="true">${esc(ini)}</span>`;
}
const me = () => ({ ...S.user, id: 'me' });
const visIcon = v => ic(v === 'public' ? 'globe' : 'lock', 14);
function toast(msg) {
  $('.toast')?.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.append(t); setTimeout(() => t.remove(), 2400);
}
function openModal(html, wide = false) {
  closeModal();
  const o = document.createElement('div'); o.className = 'ov'; o.id = 'modal';
  o.innerHTML = `<div class="md ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" style="position:relative">${html}</div>`;
  o.addEventListener('mousedown', e => { if (e.target === o) closeModal(); });
  $('#layer').append(o);
  (o.querySelector('[autofocus]') || o.querySelector('input,textarea,button'))?.focus();
}
const closeModal = () => $('#modal')?.remove();
const mhead = (t, sub = '') => `<div class="mh"><h2>${t}</h2><button class="ib" data-act="close" aria-label="Close">${ic('x')}</button></div>${sub ? `<p class="sub" style="margin-bottom:6px">${sub}</p>` : ''}`;
function readImg(file, max = 900) {
  return new Promise(res => {
    const fr = new FileReader();
    fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res({ data: c.toDataURL('image/jpeg', .82), ratio: c.height / c.width }); }; im.onerror = () => res(null); im.src = fr.result; };
    fr.onerror = () => res(null); fr.readAsDataURL(file);
  });
}

/* ---------- navigation ---------- */
const NAV = [['today', 'Today', 'sun'], ['boards', 'Boards', 'grid'], ['feed', 'Feed', 'compass'], ['social', 'Social', 'users'], ['profile', 'Profile', 'user']];
function drawNav() {
  const h = NAV.map(([k, l, i]) => `<button class="navbtn" data-act="nav" data-to="${k}" ${S.route === k ? 'aria-current="page"' : ''}>${ic(i, 21)}<span>${l}</span></button>`).join('');
  $('#navSide').innerHTML = h; $('#navBottom').innerHTML = h;
}
let io = null;
function render(scroll = true) {
  io?.disconnect(); io = null;
  document.body.dataset.accent = S.premium ? S.accent : 'violet';
  drawNav();
  const pages = { today: pageToday, boards: pageBoards, feed: pageFeed, social: pageSocial, profile: pageProfile };
  $('#main').innerHTML = `<div class="page">${pages[S.route]()}</div>`;
  if (S.route === 'feed') initFeed();
  if (S.route === 'social') drawSoc();
  if (scroll) window.scrollTo({ top: 0 });
  if (S.route === 'social' && S.stab === 'messages') { const m = $('.cm'); if (m) m.scrollTop = m.scrollHeight; }
}
function go(r) {
  S.route = r; if (r !== 'boards') S.openBoard = null;
  try { history.replaceState(null, '', '#' + r); } catch (e) { }
  save(); render();
}
window.addEventListener('hashchange', () => { if (!S) return; const r = location.hash.slice(1); if (NAV.some(n => n[0] === r) && r !== S.route) go(r); });

/* ---------- TODAY ---------- */
function weather(city) {
  const base = CITIES[city], r = rnd('w' + city + new Date().toDateString()), kinds = ['sun', 'cloud', 'rain'];
  const days = [...Array(5)].map(() => ({ k: kinds[Math.floor(r() * 3)], hi: Math.round(base + 2 + r() * 3), lo: Math.round(base - 4 + r() * 2) }));
  const hrs = [...Array(5)].map((_, i) => ({ k: i < 3 ? days[0].k : 'cloud', t: Math.round(base + 1 + Math.sin(i) * 2) }));
  return { now: base + 1, k: days[0].k, cond: { sun: 'Clear and bright', cloud: 'Mostly cloudy', rain: 'Light rain' }[days[0].k], days, hrs };
}
const wic = (k, s = 20) => ic(k === 'sun' ? 'sun' : k === 'rain' ? 'rain' : 'cloud', s);
function pageToday() {
  const now = new Date(), hr = now.getHours(), greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const W = weather(S.city), first = S.user.name.split(' ')[0];
  const day = (i, o) => new Date(now.getTime() + i * 864e5).toLocaleDateString('en-GB', o);
  const disc = RAW.filter(i => !S.hidden[i.id]).map(i => ({ i, s: (S.user.int.includes(i.cat) ? 3 : 0) + (hash(i.id + now.toDateString()) % 100) / 60 })).sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.i);
  return `
  <header class="hd"><div><p class="eyebrow">${day(0, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${greet}, ${esc(first)}</h1></div>
    <button data-act="nav" data-to="profile" aria-label="Open your profile">${avatar(me(), 52)}</button></header>
  <div class="gt">
    <section class="card wx" aria-label="Weather">
      <div class="row between"><span class="eyebrow">Weather</span>
        <select class="select" id="city" aria-label="Weather location">${Object.keys(CITIES).map(c => `<option ${c === S.city ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="row" style="margin-top:14px;gap:18px"><div class="big">${W.now}°</div><div>${wic(W.k, 34)}<p style="font-weight:600;margin-top:4px">${W.cond}</p><p class="sub">H ${W.days[0].hi}° · L ${W.days[0].lo}°</p></div></div>
      <div class="hrs" aria-label="Hourly forecast">${W.hrs.map((h, i) => `<div>${(hr + i + 1) % 24}:00${wic(h.k, 18)}<b>${h.t}°</b></div>`).join('')}</div>
      <div class="hrs" aria-label="Five-day forecast">${W.days.map((d, i) => `<div>${i ? day(i, { weekday: 'short' }) : 'Today'}${wic(d.k, 18)}<b>${d.hi}° <span style="color:var(--dim);font-weight:500">${d.lo}°</span></b></div>`).join('')}</div>
      <p class="sub" style="margin-top:12px;font-size:11px">Sample forecast — live weather API arrives in Phase 1 build.</p>
    </section>
    <section class="card" aria-label="Daily overview">
      <h2 style="margin-bottom:6px">Your day</h2>
      <p class="eyebrow" style="margin:10px 0 2px">Upcoming events</p>
      ${[['10:30', 'Study group · Library'], ['14:00', 'Call with Léa'], ['18:30', 'Gym session']].map(e => `<div class="li"><span class="time">${e[0]}</span><span class="tx">${e[1]}</span></div>`).join('')}
      <p class="eyebrow" style="margin:16px 0 2px">Reminders</p>
      <div id="rem">${remHtml()}</div>
      <form class="row" style="margin-top:12px" data-form="rem"><input class="input" id="remIn" placeholder="Add a reminder…" aria-label="New reminder" maxlength="80"><button class="btn pri sm" aria-label="Add reminder">${ic('plus', 16)}</button></form>
    </section>
  </div>
  <section class="sec" aria-label="World in 5"><div class="row between"><div><h2>World in 5</h2><p class="sub">Five things that matter, in neutral language, with sources you can check.</p></div><span class="proto">Real headlines · snapshot 18 Dec 2026</span></div>
    <div class="w5">${WORLD5.map((n, i) => `<details class="it"><summary><span class="n">${i + 1}</span><span><span class="eyebrow" style="color:var(--ac2)">${n.tag}</span><br><b style="font-size:16px">${n.h}</b><br><span class="sub">${n.s}</span></span></summary>
      <div class="dt"><b>Why it matters</b>${n.w}<b>Published</b>${n.d}<b>Read more</b>${n.src.map(s => `<a class="src" href="${s[1]}" target="_blank" rel="noopener">${s[0]} ↗</a>`).join('')}</div></details>`).join('')}</div>
    <p class="sub" style="font-size:12px;margin-top:10px">Headlines gathered from public wire reports on 18 December 2026; summaries are written in our own words. The production app will refresh this daily from a news API.</p>
  </section>
  <section class="sec" aria-label="Daily discovery"><div class="row between"><div><h2>Daily discovery</h2><p class="sub">Picked from your interests: ${S.user.int.map(esc).join(', ')}</p></div><button class="btn sm" data-act="nav" data-to="feed">Open Feed</button></div>
    <div class="hscroll">${disc.map(it => `<article class="mc" style="margin:0"><div class="im" role="button" tabindex="0" data-act="open-item" data-id="${it.id}" aria-label="Open ${esc(it.title)}" style="aspect-ratio:4/5"><img src="${art(it.seed, it.motif, 400, 500)}" alt=""><span class="badge">${it.cat}</span></div>
      <div class="body"><button class="ttl" data-act="open-item" data-id="${it.id}">${esc(it.title)}</button><p class="meta">${it.source}</p></div>
      <div class="acts"><button class="btn sm pri" data-act="save-item" data-id="${it.id}">${ic('plus', 15)} Save</button></div></article>`).join('')}</div>
  </section>`;
}
const remHtml = () => S.reminders.length ? S.reminders.map(r => `<div class="li ${r.done ? 'done' : ''}"><button class="cb" data-act="rem-toggle" data-id="${r.id}" aria-label="Mark ${esc(r.text)} as ${r.done ? 'not done' : 'done'}">${ic('check', 14)}</button><span class="tx grow">${esc(r.text)}</span><span class="sub" style="font-size:12px">${esc(r.time)}</span><button class="ib" style="width:28px;height:28px" data-act="rem-del" data-id="${r.id}" aria-label="Delete reminder">${ic('x', 14)}</button></div>`).join('') : '<p class="sub" style="padding:10px 0">Nothing to remember. Enjoy the free headspace.</p>';

/* ---------- BOARDS ---------- */
const coverSrc = (b, w = 400, h = 300) => b.cover.img || art(b.cover.seed, b.cover.motif, w, h);
function pageBoards() {
  const b = S.openBoard && myBoard(S.openBoard);
  if (b) return boardDetail(b);
  return `<header class="hd"><div><p class="eyebrow">Your collections</p><h1>Boards</h1></div><button class="btn pri" data-act="board-new">${ic('plus', 18)} New board</button></header>
  <div class="bgrid">${S.boards.map(b => `<button class="bc" data-act="board-open" data-id="${b.id}" aria-label="Open board ${esc(b.name)}"><div class="cv"><img src="${coverSrc(b)}" alt=""><span class="t">${esc(b.name)}</span></div><div class="m"><span>${b.pins.length} item${b.pins.length === 1 ? '' : 's'}${b.collab ? ' · collaborative' : ''}</span><span class="row" style="gap:6px">${visIcon(b.vis)} ${b.vis}</span></div></button>`).join('')}
  <button class="newb" data-act="board-new"><span style="text-align:center">${ic('plus', 30)}<br><b>Create a board</b><br><span class="sub">No friends needed</span></span></button></div>`;
}
function pinCard(b, p, own = true) {
  const dom = p.url ? p.url.replace(/^https?:\/\//, '').split('/')[0] : '';
  if (p.type === 'note' && !p.img) return `<article class="mc"><div class="note" role="button" tabindex="0" data-act="pin-open" data-b="${b.id}" data-id="${p.id}"><span class="eyebrow">Note</span><h3 style="margin-top:6px">${esc(p.title)}</h3><p>${esc(p.note)}</p></div></article>`;
  const src = p.img || art(p.seed, p.motif, 400, Math.round(400 * p.ratio));
  return `<article class="mc"><div class="im" role="button" tabindex="0" data-act="pin-open" data-b="${b.id}" data-id="${p.id}" aria-label="Open ${esc(p.title)}" style="aspect-ratio:1/${p.ratio}"><img src="${src}" alt="">${p.type === 'video' ? `<span class="play"><span>${ic('play', 20)}</span></span>` : ''}${p.type !== 'image' ? `<span class="badge">${p.type}</span>` : ''}</div>
  <div class="body"><span class="ttl" data-act="pin-open" data-b="${b.id}" data-id="${p.id}" role="button" tabindex="0">${esc(p.title)}</span><p class="meta">${esc(p.source || dom || 'Saved by you')}</p>${p.note ? `<p class="meta" style="color:var(--tx);opacity:.8;margin:6px 0">“${esc(p.note.slice(0, 90))}${p.note.length > 90 ? '…' : ''}”</p>` : ''}</div><div style="height:8px"></div></article>`;
}
function boardDetail(b) {
  return `<button class="btn sm ghost" data-act="board-back" style="margin-bottom:14px">${ic('back', 16)} All boards</button>
  <header class="hd"><div style="max-width:640px"><div class="row" style="gap:8px;margin-bottom:8px"><span class="proto">${visIcon(b.vis)} ${b.vis}</span>${b.collab ? `<span class="proto">${ic('users', 13)} collaborative</span>` : ''}</div><h1>${esc(b.name)}</h1>${b.desc ? `<p class="sub" style="margin-top:8px;font-size:15px">${esc(b.desc)}</p>` : ''}</div>
  <div class="row wrap"><button class="btn pri" data-act="pin-new" data-id="${b.id}">${ic('plus', 18)} Add item</button><button class="btn" data-act="board-edit" data-id="${b.id}">${ic('edit', 16)} Edit</button><button class="ib" data-act="board-del" data-id="${b.id}" aria-label="Delete board" style="color:#fda4af">${ic('trash')}</button></div></header>
  ${b.pins.length ? `<div class="masonry">${b.pins.map(p => pinCard(b, p)).join('')}</div>` : `<div class="empty"><h3>This board is empty</h3><p class="sub" style="margin:6px 0 16px">Add an image, link, article or note — or save something from your Feed.</p><button class="btn pri" data-act="pin-new" data-id="${b.id}">${ic('plus', 16)} Add item</button> <button class="btn" data-act="nav" data-to="feed">Browse Feed</button></div>`}`;
}
let form = {};
function boardForm(b) {
  form = { id: b?.id, cover: b ? { ...b.cover } : { seed: 'sw1', motif: 'orbit' }, vis: b?.vis || 'private', collab: !!b?.collab };
  openModal(`${mhead(b ? 'Edit board' : 'New board')}
  <label class="f" for="bn">Name</label><input class="input" id="bn" maxlength="40" value="${esc(b?.name || '')}" placeholder="e.g. Dream Life" autofocus>
  <label class="f" for="bd">Description</label><textarea class="ta" id="bd" maxlength="200" placeholder="What is this board about?">${esc(b?.desc || '')}</textarea>
  <label class="f">Cover</label><div class="sw" id="sw">${COVERS.map((c, i) => `<button type="button" data-act="pick-cover" data-i="${i}" aria-label="Cover style ${i + 1}" aria-pressed="${!form.cover.img && form.cover.seed === c[0]}"><img src="${art(c[0], c[1], 200, 150)}" alt=""></button>`).join('')}</div>
  <div class="row" style="margin-top:10px"><label class="btn sm" for="covFile">${ic('image', 15)} Upload cover</label><input type="file" id="covFile" accept="image/*" hidden><span class="sub" id="covNote">${form.cover.img ? 'Custom image selected' : ''}</span></div>
  <label class="f">Visibility</label><div class="seg"><button type="button" data-act="vis" data-v="private" aria-pressed="${form.vis === 'private'}">${ic('lock', 16)} Private</button><button type="button" data-act="vis" data-v="public" aria-pressed="${form.vis === 'public'}">${ic('globe', 16)} Public</button></div>
  <label class="row" style="margin-top:16px;gap:10px;cursor:pointer"><input type="checkbox" id="bc" ${form.collab ? 'checked' : ''}> <span>Collaborative board <span class="sub">(friends can add items)</span></span></label>
  <div class="row" style="margin-top:22px;justify-content:flex-end"><button class="btn ghost" data-act="close">Cancel</button><button class="btn pri" data-act="board-save">${b ? 'Save changes' : 'Create board'}</button></div>`);
  $('#covFile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const r = await readImg(f, 800); if (r) { form.cover = { img: r.data }; $$('#sw button').forEach(x => x.setAttribute('aria-pressed', 'false')); $('#covNote').textContent = 'Custom image selected'; } });
}
let pinForm = {};
function pinNew(bid) {
  pinForm = { bid, type: 'image', img: null, ratio: 1 };
  openModal(`${mhead('Add to board')}
  <div class="seg" style="margin:10px 0 0" id="ptypes">${[['image', 'Image'], ['link', 'Link'], ['article', 'Article'], ['note', 'Note']].map(t => `<button type="button" data-act="ptype" data-t="${t[0]}" aria-pressed="${t[0] === 'image'}">${ic(t[0] === 'image' ? 'image' : t[0] === 'note' ? 'note' : 'link', 15)}${t[1]}</button>`).join('')}</div>
  <div id="pimgw"><label class="f">Image</label><label class="btn" for="pf">${ic('image', 16)} Choose image</label><input type="file" id="pf" accept="image/*" hidden><div id="pprev" style="margin-top:10px"></div></div>
  <div id="purlw" hidden><label class="f" for="pu">URL</label><input class="input" id="pu" placeholder="https://…" inputmode="url"></div>
  <label class="f" for="pt">Title</label><input class="input" id="pt" maxlength="80" placeholder="Give it a name">
  <label class="f" for="pn">Personal note</label><textarea class="ta" id="pn" maxlength="500" placeholder="Why does this matter to you?"></textarea>
  <div class="row" style="margin-top:22px;justify-content:flex-end"><button class="btn ghost" data-act="close">Cancel</button><button class="btn pri" data-act="pin-save">Add</button></div>`);
  $('#pf').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const r = await readImg(f); if (r) { pinForm.img = r.data; pinForm.ratio = r.ratio; $('#pprev').innerHTML = `<img src="${r.data}" alt="Preview" style="max-width:100%;max-height:160px;border-radius:12px">`; if (!$('#pt').value) $('#pt').value = f.name.replace(/\.[^.]+$/, ''); } });
}
function pinOpen(bid, pid) {
  const b = myBoard(bid), p = b?.pins.find(x => x.id === pid); if (!p) return;
  const src = p.img || art(p.seed, p.motif, 400, Math.round(400 * p.ratio));
  openModal(`${mhead(esc(p.title))}${p.type !== 'note' ? `<div class="hero" style="margin-top:12px"><img src="${src}" alt=""></div>` : ''}
  <p class="sub">${esc(p.source || '')} ${p.type !== 'image' ? '· ' + p.type : ''}</p>
  ${p.url ? `<p style="margin-top:8px"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)} ↗</a></p>` : ''}
  <label class="f" for="pnote">Your note</label><textarea class="ta" id="pnote" maxlength="500">${esc(p.note)}</textarea>
  <div class="row wrap" style="margin-top:18px;justify-content:space-between"><button class="btn danger" data-act="pin-del" data-b="${bid}" data-id="${pid}">${ic('trash', 16)} Remove</button><button class="btn pri" data-act="pin-note" data-b="${bid}" data-id="${pid}">Save note</button></div>`);
}

/* save-to-board sheet */
let savingId = null;
function saveSheet(id) {
  savingId = id; const it = ITEM[id];
  openModal(`${mhead('Save to board')}<div class="row" style="margin:12px 0"><img src="${artFor(it)}" alt="" style="width:52px;height:52px;border-radius:12px;object-fit:cover"><b>${esc(it.title)}</b></div>
  <div id="sheet">${sheetRows()}</div>
  <div class="row" style="margin-top:14px"><input class="input" id="nbn" placeholder="New board name" maxlength="40" aria-label="New board name"><button class="btn pri sm" data-act="sheet-new">Create</button></div>`);
}
const sheetRows = () => S.boards.map(b => { const on = b.pins.some(p => p.src === savingId); return `<button class="sr" data-act="sheet-toggle" data-id="${b.id}"><img src="${coverSrc(b, 120, 120)}" alt=""><span class="grow"><b>${esc(b.name)}</b><br><span class="sub">${b.pins.length} items · ${b.vis}</span></span><span class="btn sm ${on ? 'pri' : ''}">${on ? ic('check', 14) + ' Saved' : 'Save'}</span></button>`; }).join('');

/* ---------- FEED ---------- */
let feedList = [], feedShown = 0;
function rank() {
  return RAW.filter(i => !S.hidden[i.id]).map(i => ({ i, s: (S.user.int.includes(i.cat) ? 3 : 0) + (S.catAdj[i.cat] || 0) + (hash(i.id + 'x') % 100) / 70 })).sort((a, b) => b.s - a.s).map(x => x.i);
}
function feedBase() {
  let l = rank();
  if (S.fcat !== 'All') l = l.filter(i => i.cat === S.fcat);
  if (S.fq) { const q = S.fq.toLowerCase(); l = l.filter(i => (i.title + ' ' + i.cat + ' ' + i.source).toLowerCase().includes(q)); }
  if (S.premium && S.mute.trim()) { const m = S.mute.toLowerCase().split(',').map(s => s.trim()).filter(Boolean); l = l.filter(i => !m.some(w => i.title.toLowerCase().includes(w))); }
  return l;
}
function feedCard(it) {
  const L = !!S.liked[it.id], B = !!S.bm[it.id];
  return `<article class="mc" data-card="${it.id}"><div class="im" role="button" tabindex="0" data-act="open-item" data-id="${it.id}" aria-label="Open ${esc(it.title)}" style="aspect-ratio:1/${it.ratio}"><img src="${artFor(it)}" alt="" loading="lazy">${it.kind === 'v' ? `<span class="play"><span>${ic('play', 20)}</span></span>` : ''}<span class="badge">${it.kind === 'v' ? it.dur + ' · ' : ''}${it.cat}</span></div>
  <button class="btn pri sm savebtn" data-act="save-item" data-id="${it.id}">Save</button>
  <div class="body"><span class="ttl" role="button" tabindex="0" data-act="open-item" data-id="${it.id}">${esc(it.title)}</span><p class="meta">${it.source} · ${it.kind === 'a' ? 'Article' : it.kind === 'v' ? 'Video' : 'Image'}</p></div>
  <div class="acts"><button class="ib heart ${L ? 'on' : ''}" data-act="like" data-id="${it.id}" aria-pressed="${L}" aria-label="Like">${ic('heart')}</button><button class="ib ${B ? 'on' : ''}" data-act="bm" data-id="${it.id}" aria-pressed="${B}" aria-label="Bookmark">${ic('bookmark')}</button><button class="ib" data-act="share" data-id="${it.id}" aria-label="Share">${ic('share')}</button><button class="ib" style="margin-left:auto" data-act="more" data-id="${it.id}" aria-label="More options">${ic('more')}</button></div></article>`;
}
function pageFeed() {
  return `<header class="hd"><div><p class="eyebrow">For you</p><h1>Feed</h1></div><button class="btn" data-act="customize">${ic('sliders', 16)} Customize</button></header>
  <div class="row wrap" style="margin-bottom:12px"><div class="search"><span aria-hidden="true">${ic('search', 18)}</span><input class="input" id="fq" type="search" placeholder="Search the feed" value="${esc(S.fq)}" aria-label="Search the feed"></div></div>
  <div class="chips" role="group" aria-label="Filter by category">${['All', ...CATS].map(c => `<button class="chip" data-act="fcat" data-c="${c}" aria-pressed="${S.fcat === c}">${c}${S.user.int.includes(c) ? ' ★' : ''}</button>`).join('')}</div>
  <div style="height:14px"></div><div class="masonry" id="feedList"></div><div class="sentinel" id="sentinel"></div>`;
}
function initFeed() {
  feedList = feedBase(); feedShown = 0; $('#feedList').innerHTML = ''; moreFeed(12);
  io = new IntersectionObserver(en => { if (en[0].isIntersecting && feedList.length) moreFeed(8); }, { rootMargin: '600px' });
  io.observe($('#sentinel'));
}
function moreFeed(n) {
  const el = $('#feedList'); if (!el) return;
  if (!feedList.length) { el.innerHTML = ''; $('#sentinel').innerHTML = ''; el.insertAdjacentHTML('beforebegin', ''); $('#sentinel').innerHTML = '<div class="empty" style="width:100%">Nothing here. Try another category or search.</div>'; return; }
  $('#sentinel').innerHTML = 'Loading more…';
  let h = ''; for (let i = 0; i < n; i++) h += feedCard(feedList[(feedShown + i) % feedList.length]);
  feedShown += n; el.insertAdjacentHTML('beforeend', h);
}
function openItem(id) {
  const it = ITEM[id], L = !!S.liked[id], B = !!S.bm[id];
  openModal(`${mhead(it.cat)}<div class="hero" style="margin-top:10px"><img src="${art(it.seed, it.motif, 600, 520)}" alt=""></div>
  <h2 style="font-size:22px">${esc(it.title)}</h2><p class="sub" style="margin:6px 0 10px">${it.source} · ${it.kind === 'a' ? 'Article' : it.kind === 'v' ? 'Video · ' + it.dur : 'Image'}</p><p>${BLURB[it.cat]}</p>
  <div class="row wrap" style="margin-top:18px"><button class="btn pri" data-act="save-item" data-id="${id}">${ic('plus', 16)} Save to board</button><button class="btn" data-act="src">${ic('ext', 16)} View original source</button>
  <button class="ib heart ${L ? 'on' : ''}" data-act="like" data-id="${id}" aria-pressed="${L}" aria-label="Like">${ic('heart')}</button><button class="ib ${B ? 'on' : ''}" data-act="bm" data-id="${id}" aria-pressed="${B}" aria-label="Bookmark">${ic('bookmark')}</button><button class="ib" data-act="share" data-id="${id}" aria-label="Share">${ic('share')}</button></div>`, true);
}
function customize() {
  openModal(`${mhead('Customize your Feed', 'Follow topics you care about. Your Feed adapts to what you follow, like and hide.')}
  <div class="chips" style="flex-wrap:wrap;margin-top:14px" id="topics">${CATS.map(c => `<button class="chip" data-act="topic" data-c="${c}" aria-pressed="${S.user.int.includes(c)}">${c}</button>`).join('')}</div>
  <div class="card ${S.premium ? '' : 'lock'}" style="margin-top:18px;padding:16px"><div class="row between"><b>${ic('crown', 16)} Mute keywords</b>${S.premium ? '' : '<span class="proto">Premium</span>'}</div><p class="sub" style="margin:4px 0 10px">Hide posts with words you do not want to see (comma separated).</p>
  <input class="input" id="mute" value="${esc(S.mute)}" placeholder="e.g. crypto, celebrity" ${S.premium ? '' : 'disabled'} aria-label="Muted keywords">${S.premium ? '' : '<button class="btn sm pri" style="margin-top:10px" data-act="prem-demo">Try Premium (demo)</button>'}</div>
  <div class="row" style="margin-top:20px;justify-content:flex-end"><button class="btn pri" data-act="cust-done">Done</button></div>`);
}

/* ---------- SOCIAL ---------- */
const isFriend = id => S.friends.includes(id);
function pageSocial() {
  const T = [['friends', 'Friends'], ['discover', 'Discover'], ['messages', 'Messages'], ['activity', 'Activity']];
  return `<header class="hd"><div><p class="eyebrow">Community</p><h1>Social</h1></div>${['friends', 'discover'].includes(S.stab) ? `<div class="search"><span aria-hidden="true">${ic('search', 18)}</span><input class="input" id="uq" type="search" placeholder="Search people" aria-label="Search people"></div>` : ''}</header>
  <div class="tabs" role="tablist">${T.map(t => `<button class="tab" role="tab" data-act="stab" data-t="${t[0]}" aria-selected="${S.stab === t[0]}">${t[1]}${t[0] === 'friends' ? ` (${S.friends.length})` : ''}</button>`).join('')}</div><div id="soc"></div>`;
}
function userCard(u) {
  const f = isFriend(u.id), shared = u.int.filter(i => S.user.int.includes(i));
  return `<div class="uc">${avatar(u, 52)}<div class="grow"><button class="nm" data-act="user" data-id="${u.id}">${esc(u.name)}</button><span class="sub" style="font-size:13px">@${u.un}${shared.length ? ' · ' + shared.join(', ') : ''}</span></div>
  ${f ? `<button class="ib" data-act="chat-open" data-id="${u.id}" aria-label="Message ${esc(u.name)}">${ic('msg')}</button><button class="ib" data-act="unfriend" data-id="${u.id}" aria-label="Remove friend">${ic('ucheck')}</button>` : `<button class="btn sm pri" data-act="friend" data-id="${u.id}">${ic('uplus', 15)} Add</button>`}</div>`;
}
function drawSoc() {
  const el = $('#soc'); if (!el) return;
  const q = ($('#uq')?.value || '').toLowerCase(), match = u => !q || (u.name + u.un + u.int.join(' ')).toLowerCase().includes(q);
  if (S.stab === 'friends') { const l = USERS.filter(u => isFriend(u.id) && match(u)); el.innerHTML = l.length ? `<div class="ug">${l.map(userCard).join('')}</div>` : '<div class="empty">No friends found. Try Discover.</div>'; }
  else if (S.stab === 'discover') { const l = USERS.filter(u => !isFriend(u.id) && match(u)); el.innerHTML = l.length ? `<div class="ug">${l.map(userCard).join('')}</div>` : '<div class="empty">You are connected with everyone here.</div>'; }
  else if (S.stab === 'activity') {
    const acts = S.friends.flatMap((id, k) => { const u = USER[id], it = RAW[hash(id + 'a') % RAW.length]; return [{ u, t: `saved <b>${esc(it.title)}</b> to <b>${esc(u.boards[0])}</b>`, w: `${k + 1}h ago`, it }, { u, t: `made <b>${esc(u.boards[u.boards.length - 1])}</b> public`, w: 'yesterday' }]; });
    el.innerHTML = `<div class="card">${acts.map(a => `<div class="act">${avatar(a.u, 40)}<div class="grow"><b>${esc(a.u.name)}</b> ${a.t}<br><small>${a.w}</small></div>${a.it ? `<button class="btn sm" data-act="open-item" data-id="${a.it.id}">View</button>` : ''}</div>`).join('') || '<p class="sub">Add friends to see their activity.</p>'}</div>
    <h2 style="margin:26px 0 12px">Shared boards</h2><div class="bgrid">${[...S.boards.filter(b => b.collab).map(b => ({ name: b.name, cv: coverSrc(b), sub: 'You · collaborative', id: b.id })), ...S.friends.slice(0, 2).map(id => ({ name: USER[id].boards[USER[id].boards.length - 1], cv: art(id + 'sb', 'peaks', 400, 300), sub: 'by ' + USER[id].name, u: id }))].map(b => `<button class="bc" ${b.u ? `data-act="user" data-id="${b.u}"` : `data-act="board-open" data-id="${b.id}"`}><div class="cv"><img src="${b.cv}" alt=""><span class="t">${esc(b.name)}</span></div><div class="m"><span>${esc(b.sub)}</span></div></button>`).join('')}</div>`;
  } else {
    const fr = S.friends.map(id => USER[id]), cur = S.chat && isFriend(S.chat) ? S.chat : (fr[0]?.id || null), msgs = cur ? S.convos[cur] || [] : [];
    el.innerHTML = fr.length ? `<div class="chat ${S.chatOpen ? 'open' : ''}"><div class="cl">${fr.map(u => { const l = (S.convos[u.id] || []).slice(-1)[0]; return `<button class="cr ${u.id === cur ? 'on' : ''}" data-act="chat-open" data-id="${u.id}">${avatar(u, 42)}<span class="grow"><b>${esc(u.name)}</b><br><span class="sub" style="font-size:13px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${l ? (l.m ? 'You: ' : '') + esc(l.t || '🔗 ' + l.s) : 'Say hi'}</span></span></button>`; }).join('')}</div>
    <div class="cp"><div class="row" style="padding:12px 14px;border-bottom:1px solid var(--line)"><button class="ib back" data-act="chat-back" aria-label="Back to conversations">${ic('back')}</button>${cur ? avatar(USER[cur], 36) + `<b>${esc(USER[cur].name)}</b><span class="proto" style="margin-left:auto">Mock messages</span>` : ''}</div>
    <div class="cm" id="cm" aria-live="polite">${msgs.length ? msgs.map(m => m.s ? `<div class="bub sh ${m.m ? 'me' : ''}"><img src="${art(m.sd, m.mo, 80, 80)}" alt=""><span>${esc(m.s)}</span></div>` : `<div class="bub ${m.m ? 'me' : ''}">${esc(m.t)}</div>`).join('') : '<p class="sub" style="margin:auto">No messages yet.</p>'}${S.typing === cur ? '<div class="bub" aria-label="typing">…</div>' : ''}</div>
    <form class="cf" data-form="msg"><input class="input" id="mi" placeholder="Message…" autocomplete="off" aria-label="Message"><button class="btn pri" aria-label="Send">${ic('send', 18)}</button></form></div></div>` : '<div class="empty">Add friends to start a conversation.</div>';
    const m = $('#cm'); if (m) m.scrollTop = m.scrollHeight;
  }
}
function userModal(id) {
  const u = USER[id], f = isFriend(id), fol = S.following.includes(id);
  const boards = u.boards.map((n, k) => ({ n, seed: id + n, ids: [0, 1, 2, 3].map(j => RAW[hash(id + n + j) % RAW.length]) }));
  openModal(`${mhead('')}<div class="row" style="gap:16px;margin-top:-8px">${avatar(u, 68)}<div><h2 style="font-size:22px">${esc(u.name)}</h2><p class="sub">@${u.un}</p></div></div><p style="margin:14px 0">${esc(u.bio)}</p>
  <div class="chips" style="flex-wrap:wrap">${u.int.map(i => `<span class="chip on">${i}</span>`).join('')}</div>
  <div class="row wrap" style="margin:16px 0">${f ? `<button class="btn pri" data-act="chat-open" data-id="${id}">${ic('msg', 16)} Message</button><button class="btn" data-act="unfriend" data-id="${id}">Remove friend</button>` : `<button class="btn pri" data-act="friend" data-id="${id}">${ic('uplus', 16)} Add friend</button>`}<button class="btn" data-act="follow" data-id="${id}">${fol ? 'Following' : 'Follow'}</button></div>
  <h3 style="margin-bottom:10px">Public boards</h3><div class="ug" style="grid-template-columns:1fr 1fr">${boards.map(b => `<button class="bc" data-act="uboard" data-id="${id}" data-n="${esc(b.n)}"><div class="cv" style="aspect-ratio:16/10"><img src="${art(b.seed, MOTIF[b.ids[0].cat], 300, 190)}" alt=""><span class="t" style="font-size:15px">${esc(b.n)}</span></div></button>`).join('')}</div>`, true);
}
function userBoard(id, n) {
  const ids = [0, 1, 2, 3, 4].map(j => RAW[hash(id + n + j) % RAW.length]);
  openModal(`${mhead(esc(n), 'Public board by ' + esc(USER[id].name))}<div class="masonry" style="column-count:2;margin-top:14px">${ids.map(it => `<article class="mc"><div class="im" style="aspect-ratio:1/${it.ratio}"><img src="${artFor(it)}" alt=""></div><div class="body"><span class="ttl">${esc(it.title)}</span></div><div class="acts"><button class="btn sm pri" data-act="save-item" data-id="${it.id}">Save</button></div></article>`).join('')}</div>`, true);
}
function shareModal(id) {
  const it = ITEM[id];
  openModal(`${mhead('Share', esc(it.title))}<div style="margin-top:12px">${S.friends.map(f => `<button class="sr" data-act="send-share" data-id="${id}" data-u="${f}">${avatar(USER[f], 42)}<span class="grow"><b>${USER[f].name}</b></span><span class="btn sm">Send</span></button>`).join('') || '<p class="sub">Add friends to share directly.</p>'}</div>
  <div class="row" style="margin-top:14px"><button class="btn" data-act="copy" data-id="${id}">${ic('link', 16)} Copy link</button></div>`);
}

/* ---------- PROFILE ---------- */
function pageProfile() {
  const u = S.user, pub = S.boards.filter(b => b.vis === 'public'), saved = Object.keys(S.bm).filter(k => S.bm[k] && ITEM[k]).map(k => ITEM[k]);
  const T = [['boards', 'Public boards'], ['saved', 'Saved'], ['friends', 'Friends'], ['settings', 'Settings']];
  let body = '';
  if (S.ptab === 'boards') body = pub.length ? `<div class="bgrid">${pub.map(b => `<button class="bc" data-act="board-open" data-id="${b.id}"><div class="cv"><img src="${coverSrc(b)}" alt=""><span class="t">${esc(b.name)}</span></div><div class="m"><span>${b.pins.length} items</span><span class="row" style="gap:6px">${visIcon('public')} public</span></div></button>`).join('')}</div>` : '<div class="empty">No public boards yet. Make a board public from its Edit screen.</div>';
  else if (S.ptab === 'saved') body = saved.length ? `<div class="masonry">${saved.map(it => `<article class="mc"><div class="im" role="button" tabindex="0" data-act="open-item" data-id="${it.id}" style="aspect-ratio:1/${it.ratio}"><img src="${artFor(it)}" alt=""></div><div class="body"><span class="ttl" data-act="open-item" data-id="${it.id}" role="button" tabindex="0">${esc(it.title)}</span><p class="meta">${it.source}</p></div><div class="acts"><button class="ib on" data-act="bm" data-id="${it.id}" aria-label="Remove bookmark" aria-pressed="true">${ic('bookmark')}</button><button class="btn sm pri" style="margin-left:auto" data-act="save-item" data-id="${it.id}">Save</button></div></article>`).join('')}</div>` : '<div class="empty">Bookmark things in your Feed and they show up here.</div>';
  else if (S.ptab === 'friends') body = S.friends.length ? `<div class="ug">${S.friends.map(id => userCard(USER[id])).join('')}</div>` : '<div class="empty">No friends yet — that is fine, YourSpace works great solo.</div>';
  else body = `<div class="ug" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:start">
    <div class="card"><h3>Privacy</h3><div class="row between" style="margin-top:12px"><span>Private profile<br><span class="sub">Only friends see your boards</span></span><button class="sw2" data-act="priv" aria-pressed="${u.priv}" aria-label="Private profile"></button></div></div>
    <div class="card prem"><h3>${ic('crown', 17)} YourSpace Premium</h3><p class="sub" style="margin:6px 0 12px">Advanced feed controls (mute keywords) and accent themes. The free app stays fully usable.</p>
      <div class="row between"><span>Premium (demo toggle)</span><button class="sw2" data-act="prem-demo" aria-pressed="${S.premium}" aria-label="Premium demo"></button></div>
      <p class="eyebrow" style="margin:16px 0 8px">Accent theme</p><div class="dots ${S.premium ? '' : 'lock'}">${[['violet', '#8b5cf6'], ['magenta', '#d946ef'], ['indigo', '#6366f1'], ['lilac', '#a78bfa']].map(a => `<button style="background:${a[1]}" data-act="accent" data-a="${a[0]}" aria-label="${a[0]} theme" aria-pressed="${S.accent === a[0]}" ${S.premium ? '' : 'disabled'}></button>`).join('')}</div></div>
    <div class="card"><h3>Account</h3><p class="sub" style="margin:6px 0 12px">${S.email ? esc(S.email) : 'Guest session'} · stored only in this browser (prototype).</p><div class="row wrap"><button class="btn" data-act="logout">Log out</button><button class="btn danger" data-act="del-account">Delete account</button></div></div></div>`;
  return `<div class="ph">${avatar(me(), 96)}<div class="grow" style="min-width:240px"><h1 style="font-size:30px">${esc(u.name)}</h1><p class="sub">@${esc(u.un)} ${u.priv ? '· private' : ''}</p><p style="margin-top:8px;max-width:520px">${esc(u.bio)}</p>
    <div class="chips" style="flex-wrap:wrap;margin-top:12px">${u.int.map(i => `<span class="chip on">${i}</span>`).join('')}</div>
    <div class="stats"><div><b>${pub.length}</b><span>Public boards</span></div><div><b>${saved.length}</b><span>Saved</span></div><div><b>${S.friends.length}</b><span>Friends</span></div></div></div>
    <button class="btn" data-act="profile-edit">${ic('edit', 16)} Edit profile</button></div>
  <div class="tabs" role="tablist">${T.map(t => `<button class="tab" role="tab" data-act="ptab" data-t="${t[0]}" aria-selected="${S.ptab === t[0]}">${t[1]}</button>`).join('')}</div>${body}`;
}
let pForm = {};
function profileEdit() {
  pForm = { int: [...S.user.int], hue: S.user.hue, photo: S.user.photo };
  openModal(`${mhead('Edit profile')}<div class="row wrap" style="margin:12px 0"><span id="pav">${avatar({ name: S.user.name, hue: pForm.hue, photo: pForm.photo }, 64)}</span><label class="btn sm" for="phFile">${ic('image', 15)} Photo</label><input type="file" id="phFile" accept="image/*" hidden><button type="button" class="btn sm ghost" data-act="photo-clear">Remove</button><div class="dots" role="group" aria-label="Avatar color">${[265, 330, 200, 150, 30, 0].map(h => `<button style="background:hsl(${h} 70% 55%)" data-act="hue" data-h="${h}" aria-label="Avatar color ${h}" aria-pressed="${h === pForm.hue}"></button>`).join('')}</div></div>
  <label class="f" for="en">Display name</label><input class="input" id="en" maxlength="40" value="${esc(S.user.name)}" autofocus>
  <label class="f" for="eu">Username</label><input class="input" id="eu" maxlength="24" value="${esc(S.user.un)}">
  <label class="f" for="eb">Biography</label><textarea class="ta" id="eb" maxlength="160">${esc(S.user.bio)}</textarea>
  <label class="f">Interests</label><div class="chips" style="flex-wrap:wrap">${CATS.map(c => `<button type="button" class="chip" data-act="eint" data-c="${c}" aria-pressed="${pForm.int.includes(c)}">${c}</button>`).join('')}</div>
  <div class="row" style="margin-top:22px;justify-content:flex-end"><button class="btn ghost" data-act="close">Cancel</button><button class="btn pri" data-act="profile-save">Save</button></div>`);
  $('#phFile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const r = await readImg(f, 320); if (r) { pForm.photo = r.data; $('#pav').innerHTML = avatar({ name: S.user.name, hue: pForm.hue, photo: pForm.photo }, 64); } });
}
/* ---------- actions ---------- */
function flip(sel, id, on) { $$(`[data-act=${sel}][data-id="${id}"]`).forEach(b => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.classList.remove('pop'); void b.offsetWidth; if (on) b.classList.add('pop'); }); }
function addPin(bid, pin) { const b = myBoard(bid); b.pins.unshift(pin); save(); }
const A = {
  close: () => closeModal(),
  nav: el => { if (S.route === el.dataset.to && el.dataset.to === 'boards') S.openBoard = null; go(el.dataset.to); },
  'rem-toggle': el => { const r = S.reminders.find(x => x.id === el.dataset.id); r.done = !r.done; save(); $('#rem').innerHTML = remHtml(); },
  'rem-del': el => { S.reminders = S.reminders.filter(x => x.id !== el.dataset.id); save(); $('#rem').innerHTML = remHtml(); },
  'board-new': () => boardForm(),
  'board-open': el => { S.openBoard = el.dataset.id; S.route = 'boards'; closeModal(); save(); history.replaceState(null, '', '#boards'); render(); },
  'board-back': () => { S.openBoard = null; render(); },
  'board-edit': el => boardForm(myBoard(el.dataset.id)),
  'board-del': el => { const b = myBoard(el.dataset.id); openModal(`${mhead('Delete board?')}<p style="margin:10px 0 20px">“${esc(b.name)}” and its ${b.pins.length} items will be removed. This cannot be undone.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="close">Cancel</button><button class="btn danger" data-act="board-del-ok" data-id="${b.id}">Delete</button></div>`); },
  'board-del-ok': el => { S.boards = S.boards.filter(b => b.id !== el.dataset.id); S.openBoard = null; save(); closeModal(); render(); toast('Board deleted'); },
  'pick-cover': el => { const c = COVERS[el.dataset.i]; form.cover = { seed: c[0], motif: c[1] }; $$('#sw button').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#covNote').textContent = ''; },
  vis: el => { form.vis = el.dataset.v; $$('[data-act=vis]').forEach(b => b.setAttribute('aria-pressed', b === el)); },
  'board-save': () => {
    const name = $('#bn').value.trim(); if (!name) { $('#bn').focus(); return toast('Give your board a name'); }
    const data = { name, desc: $('#bd').value.trim(), cover: form.cover, vis: form.vis, collab: $('#bc').checked };
    if (form.id) { Object.assign(myBoard(form.id), data); toast('Board updated'); }
    else { const b = { id: uid(), pins: [], ...data }; S.boards.unshift(b); S.openBoard = b.id; toast('Board created'); }
    save(); closeModal(); render(false);
  },
  'pin-new': el => pinNew(el.dataset.id),
  ptype: el => { pinForm.type = el.dataset.t; $$('#ptypes button').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#pimgw').hidden = pinForm.type !== 'image'; $('#purlw').hidden = !['link', 'article'].includes(pinForm.type); },
  'pin-save': () => {
    const t = pinForm.type, title = $('#pt').value.trim(), url = $('#pu').value.trim(), note = $('#pn').value.trim();
    if (t === 'image' && !pinForm.img) return toast('Choose an image first');
    if (['link', 'article'].includes(t) && !url) return toast('Paste a URL');
    if (t === 'note' && !note && !title) return toast('Write something');
    const fu = url && !/^https?:\/\//i.test(url) ? 'https://' + url : url, ttl = title || (t === 'note' ? 'Note' : fu.replace(/^https?:\/\//, '').split('/')[0]);
    addPin(pinForm.bid, { id: uid(), src: null, title: ttl, type: t, url: fu, note, img: t === 'image' ? pinForm.img : null, ratio: t === 'image' ? pinForm.ratio : [1.2, 1, 1.3][hash(ttl) % 3], seed: 'u' + ttl, motif: ['orbit', 'waves', 'peaks', 'rings'][hash(ttl) % 4], source: '' });
    closeModal(); render(false); toast('Added to board');
  },
  'pin-open': el => pinOpen(el.dataset.b, el.dataset.id),
  'pin-note': el => { const p = myBoard(el.dataset.b).pins.find(x => x.id === el.dataset.id); p.note = $('#pnote').value.trim(); save(); closeModal(); render(false); toast('Note saved'); },
  'pin-del': el => { const b = myBoard(el.dataset.b); b.pins = b.pins.filter(x => x.id !== el.dataset.id); save(); closeModal(); render(false); toast('Removed from board'); },
  'save-item': el => saveSheet(el.dataset.id),
  'sheet-toggle': el => {
    const b = myBoard(el.dataset.id), i = b.pins.findIndex(p => p.src === savingId);
    if (i > -1) { b.pins.splice(i, 1); toast('Removed from ' + b.name); } else { b.pins.unshift(pinFrom(ITEM[savingId])); toast('Saved to ' + b.name); S.catAdj[ITEM[savingId].cat] = (S.catAdj[ITEM[savingId].cat] || 0) + .3; }
    save(); $('#sheet').innerHTML = sheetRows();
  },
  'sheet-new': () => { const n = $('#nbn').value.trim(); if (!n) return $('#nbn').focus(); const c = COVERS[hash(n) % 8]; S.boards.unshift({ id: uid(), name: n, desc: '', cover: { seed: c[0], motif: c[1] }, vis: 'private', collab: false, pins: [pinFrom(ITEM[savingId])] }); save(); toast('Saved to new board “' + n + '”'); closeModal(); if (S.route === 'boards') render(false); },
  'open-item': el => openItem(el.dataset.id),
  like: el => { const id = el.dataset.id; S.liked[id] = !S.liked[id]; S.catAdj[ITEM[id].cat] = (S.catAdj[ITEM[id].cat] || 0) + (S.liked[id] ? .3 : -.3); flip('like', id, !!S.liked[id]); save(); },
  bm: el => { const id = el.dataset.id; S.bm[id] = !S.bm[id]; flip('bm', id, !!S.bm[id]); save(); if (S.route === 'profile' && S.ptab === 'saved') render(false); else if (S.bm[id]) toast('Bookmarked'); },
  share: el => shareModal(el.dataset.id),
  copy: el => { const t = `https://yourspace.app/p/${el.dataset.id}`; try { navigator.clipboard.writeText(t).then(() => toast('Link copied'), () => toast(t)); } catch (e) { toast(t); } },
  'send-share': el => { const it = ITEM[el.dataset.id], u = el.dataset.u; (S.convos[u] ||= []).push({ m: 1, s: it.title, sd: it.seed, mo: it.motif }); save(); toast('Sent to ' + USER[u].name); closeModal(); },
  src: () => toast('Sample content — real sources arrive with the backend'),
  more: el => { const id = el.dataset.id, it = ITEM[id]; openModal(`${mhead('Options')}<div style="margin-top:8px"><button class="sr" data-act="hide" data-id="${id}">${ic('eyeoff')}<span class="grow"><b>Hide this post</b></span></button><button class="sr" data-act="notint" data-id="${id}">${ic('ban')}<span class="grow"><b>Not interested in ${it.cat}</b><br><span class="sub">Show less like this</span></span></button><button class="sr" data-act="topic-follow" data-c="${it.cat}">${ic('plus')}<span class="grow"><b>${S.user.int.includes(it.cat) ? 'Unfollow' : 'Follow'} topic: ${it.cat}</b></span></button><button class="sr" data-act="src">${ic('ext')}<span class="grow"><b>View original source</b></span></button></div>`); },
  hide: el => { S.hidden[el.dataset.id] = 1; save(); closeModal(); $(`[data-card="${el.dataset.id}"]`)?.remove(); feedList = feedBase(); toast('Post hidden'); },
  notint: el => { const it = ITEM[el.dataset.id]; S.hidden[it.id] = 1; S.catAdj[it.cat] = (S.catAdj[it.cat] || 0) - 1.5; save(); closeModal(); initFeed(); toast('We will show less ' + it.cat); },
  'topic-follow': el => { toggleInt(S.user.int, el.dataset.c); save(); closeModal(); toast(S.user.int.includes(el.dataset.c) ? 'Following ' + el.dataset.c : 'Unfollowed ' + el.dataset.c); render(false); },
  fcat: el => { S.fcat = el.dataset.c; $$('[data-act=fcat]').forEach(b => b.setAttribute('aria-pressed', b === el)); save(); initFeed(); },
  customize: () => customize(),
  topic: el => { toggleInt(S.user.int, el.dataset.c); el.setAttribute('aria-pressed', S.user.int.includes(el.dataset.c)); save(); },
  'cust-done': () => { if (S.premium) S.mute = $('#mute').value; save(); closeModal(); render(false); },
  'prem-demo': () => { S.premium = !S.premium; save(); closeModal(); render(false); toast(S.premium ? 'Premium demo on' : 'Premium demo off'); },
  accent: el => { S.accent = el.dataset.a; save(); render(false); },
  stab: el => { S.stab = el.dataset.t; save(); render(false); },
  user: el => userModal(el.dataset.id),
  uboard: el => userBoard(el.dataset.id, el.dataset.n),
  friend: el => { if (!isFriend(el.dataset.id)) S.friends.push(el.dataset.id); save(); toast('Friend added'); closeModal(); render(false); },
  unfriend: el => { S.friends = S.friends.filter(f => f !== el.dataset.id); save(); toast('Friend removed'); closeModal(); render(false); },
  follow: el => { const id = el.dataset.id; S.following = S.following.includes(id) ? S.following.filter(x => x !== id) : [...S.following, id]; save(); el.textContent = S.following.includes(id) ? 'Following' : 'Follow'; },
  'chat-open': el => { S.chat = el.dataset.id; S.chatOpen = true; S.stab = 'messages'; S.route = 'social'; closeModal(); save(); render(); setTimeout(() => $('#mi')?.focus(), 50); },
  'chat-back': () => { S.chatOpen = false; drawSoc(); },
  ptab: el => { S.ptab = el.dataset.t; save(); render(false); },
  priv: () => { S.user.priv = !S.user.priv; save(); render(false); },
  logout: () => { save(); try { localStorage.removeItem(SES_KEY); } catch (e) { } try { window.claude?.hot?.snapshot?.(() => ({})); } catch (e) { } S = null; showWelcome('home'); },
  'del-account': () => openModal(`${mhead('Delete account?')}<p style="margin:10px 0 20px">Your boards, saved items and settings will be erased from this browser. This cannot be undone.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="close">Cancel</button><button class="btn danger" data-act="del-ok">Delete everything</button></div>`),
  'del-ok': () => { const id = S.uid; try { localStorage.removeItem(stateKey(id)); localStorage.removeItem(SES_KEY); } catch (e) { } lsSet(ACC_KEY, accounts().filter(a => a.id !== id)); try { window.claude?.hot?.snapshot?.(() => ({})); } catch (e) { } S = null; closeModal(); showWelcome('home'); },
  'profile-edit': () => profileEdit(),
  hue: el => { pForm.hue = +el.dataset.h; $$('[data-act=hue]').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#pav').innerHTML = avatar({ name: $('#en').value || 'A', hue: pForm.hue, photo: pForm.photo }, 64); },
  eint: el => { toggleInt(pForm.int, el.dataset.c); el.setAttribute('aria-pressed', pForm.int.includes(el.dataset.c)); },
  'photo-clear': () => { pForm.photo = null; $('#pav').innerHTML = avatar({ name: $('#en').value || 'A', hue: pForm.hue }, 64); },
  'profile-save': () => { const n = $('#en').value.trim(), u = $('#eu').value.trim().replace(/\s+/g, '.').toLowerCase(); if (!n || !u) return toast('Name and username are required'); Object.assign(S.user, { name: n, un: u, bio: $('#eb').value.trim(), int: pForm.int, hue: pForm.hue, photo: pForm.photo || null }); save(); closeModal(); render(false); toast('Profile updated'); },
};
function toggleInt(arr, c) { const i = arr.indexOf(c); i > -1 ? arr.splice(i, 1) : arr.push(c); }

document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (el.tagName === 'LABEL') return; A[el.dataset.act]?.(el, e); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Enter' && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'fq') { S.fq = e.target.value; clearTimeout(window._t); window._t = setTimeout(() => { save(); if (S.route === 'feed') initFeed(); }, 180); }
  if (e.target.id === 'uq') drawSoc();
});
document.addEventListener('change', e => { if (e.target.id === 'city') { S.city = e.target.value; save(); render(false); } });
document.addEventListener('submit', e => {
  const f = e.target.dataset.form; if (!f) return; e.preventDefault();
  if (f === 'rem') { const v = $('#remIn').value.trim(); if (!v) return; S.reminders.unshift({ id: uid(), text: v, time: 'Today', done: false }); save(); $('#rem').innerHTML = remHtml(); $('#remIn').value = ''; $('#remIn').focus(); }
  if (f === 'msg') {
    const v = $('#mi').value.trim(), cur = S.chat && isFriend(S.chat) ? S.chat : S.friends[0]; if (!v || !cur) return;
    (S.convos[cur] ||= []).push({ m: 1, t: v }); S.typing = cur; save(); drawSoc(); $('#mi').focus();
    setTimeout(() => { S.convos[cur].push({ m: 0, t: REPLIES[Math.floor(Math.random() * REPLIES.length)] }); S.typing = null; save(); if (S.route === 'social' && S.stab === 'messages') { const had = document.activeElement?.id === 'mi', val = $('#mi')?.value; drawSoc(); if (had) { $('#mi').value = val || ''; $('#mi').focus(); } } }, 1100);
  }
});


/* ---------- accounts & welcome (prototype auth: stored in this browser only; Firebase Auth in the real build) ---------- */
const enc = new TextEncoder();
async function pwHash(pw, salt) {
  try {
    const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, k, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  } catch (e) { return 'x' + hash(salt + pw); }
}
const accounts = () => lsGet(ACC_KEY, []);
let AU = {};
function showWelcome(screen = 'home') {
  document.body.classList.add('auth'); closeModal(); $('.toast')?.remove();
  let w = $('#welcome'); if (!w) { w = document.createElement('div'); w.id = 'welcome'; document.body.append(w); }
  w.innerHTML = welcomeHtml(screen); w.scrollTop = 0;
  w.querySelector('[autofocus]')?.focus();
}
function hideWelcome() { $('#welcome')?.remove(); document.body.classList.remove('auth'); }
const steps = n => `<div class="steps" aria-label="Step ${n} of 3">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
const eye = `<button type="button" class="ib" data-act="w-eye" aria-label="Show or hide password" style="position:absolute;right:4px;top:50%;transform:translateY(-50%)">${ic('eyeoff', 18)}</button>`;
function welcomeHtml(screen) {
  const collage = ['f12', 'f24', 'f9', 'f27', 'f19', 'f3'].map((id, i) => { const it = ITEM[id]; return `<img src="${art(it.seed, it.motif, 400, 500)}" alt="" style="aspect-ratio:4/${i % 2 ? 4.6 : 5.4}">`; }).join('');
  const side = `<div class="wl-art" aria-hidden="true">${collage}</div>`;
  let body = '';
  if (screen === 'home') body = `<div class="logo big"><i aria-hidden="true">✦</i>YourSpace</div>
    <h1 style="font-size:clamp(40px,6vw,60px);margin:8px 0 14px">Discover.<br>Save.<br><span style="background:var(--acg);-webkit-background-clip:text;background-clip:text;color:transparent">Share.</span></h1>
    <p class="sub" style="font-size:16px;max-width:380px">Your day, your ideas, your world. One personal space for what is happening, what inspires you, and the people you share it with.</p>
    <div class="wl-feats"><span>${ic('sun', 16)} Today</span><span>${ic('grid', 16)} Boards</span><span>${ic('compass', 16)} Feed</span><span>${ic('users', 16)} Social</span></div>
    <button class="btn pri big" data-act="w-signup" autofocus>Create account</button><button class="btn big" data-act="w-login" style="margin-top:10px">Log in</button>
    <button class="linkbtn" data-act="w-guest">Explore as a guest</button>
    <p class="sub" style="font-size:12px;text-align:center">Prototype: accounts live only in this browser. Real sign-up (Firebase) comes with the GitHub build.</p>`;
  else if (screen === 'login') body = `<button class="btn sm ghost" data-act="w-home">${ic('back', 16)} Back</button><h1 style="font-size:32px;margin:18px 0 6px">Welcome back</h1><p class="sub">Log in to pick up where you left off.</p>
    <form data-form="w-login" novalidate><label class="f" for="le">Email</label><input class="input" id="le" type="email" autocomplete="email" autofocus>
    <label class="f" for="lp">Password</label><div style="position:relative"><input class="input" id="lp" type="password" autocomplete="current-password">${eye}</div>
    <p class="err" id="werr" role="alert"></p><button class="btn pri big">Log in</button></form>
    <button class="linkbtn" data-act="w-signup">New here? Create an account</button>`;
  else if (screen === 's1') body = `<button class="btn sm ghost" data-act="w-home">${ic('back', 16)} Back</button>${steps(1)}<h1 style="font-size:32px;margin:18px 0 6px">Create your account</h1><p class="sub">It takes a minute. No friends needed to start.</p>
    <form data-form="w-s1" novalidate><label class="f" for="sn">First name</label><input class="input" id="sn" maxlength="40" autocomplete="given-name" value="${esc(AU.name || '')}" autofocus>
    <label class="f" for="se">Email</label><input class="input" id="se" type="email" autocomplete="email" value="${esc(AU.email || '')}">
    <label class="f" for="sp">Password <span style="text-transform:none;letter-spacing:0;font-weight:500">(8+ characters)</span></label><div style="position:relative"><input class="input" id="sp" type="password" autocomplete="new-password">${eye}</div>
    <label class="row" style="margin-top:16px;gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="st" style="margin-top:4px"><span class="sub" style="font-size:13px">I am 18 or older and accept the Terms and Privacy Policy.</span></label>
    <p class="err" id="werr" role="alert"></p><button class="btn pri big">Continue</button></form>
    <button class="linkbtn" data-act="w-login">Already have an account? Log in</button>`;
  else if (screen === 's2') body = `<button class="btn sm ghost" data-act="w-signup">${ic('back', 16)} Back</button>${steps(2)}<h1 style="font-size:32px;margin:18px 0 6px">Make it yours</h1><p class="sub">Choose a username and, if you like, a profile photo.</p>
    <div class="row wrap" style="margin:18px 0 4px"><span id="wav">${avatar({ name: AU.name || 'A', hue: AU.hue, photo: AU.photo }, 72)}</span><label class="btn sm" for="wf">${ic('image', 15)} Upload photo</label><input type="file" id="wf" accept="image/*" hidden></div>
    <div class="dots" role="group" aria-label="Avatar color" style="margin:10px 0">${[265, 330, 200, 150, 30, 0].map(h => `<button type="button" style="background:hsl(${h} 70% 55%)" data-act="w-hue" data-h="${h}" aria-label="Avatar color ${h}" aria-pressed="${h === AU.hue}"></button>`).join('')}</div>
    <form data-form="w-s2" novalidate><label class="f" for="wu">Username</label><input class="input" id="wu" maxlength="24" autocomplete="username" value="${esc(AU.un || '')}" placeholder="e.g. alex.martin" autofocus>
    <label class="f" for="wb">Short bio <span style="text-transform:none;letter-spacing:0;font-weight:500">(optional)</span></label><textarea class="ta" id="wb" maxlength="160" style="min-height:70px">${esc(AU.bio || '')}</textarea>
    <p class="err" id="werr" role="alert"></p><button class="btn pri big">Continue</button></form>`;
  else body = `<button class="btn sm ghost" data-act="w-s2b">${ic('back', 16)} Back</button>${steps(3)}<h1 style="font-size:32px;margin:18px 0 6px">What are you into?</h1><p class="sub">Pick a few interests. They shape your Today and your Feed — you can change them any time.</p>
    <div class="chips" style="flex-wrap:wrap;margin:18px 0">${CATS.map(c => `<button type="button" class="chip" data-act="w-int" data-c="${c}" aria-pressed="${AU.int.includes(c)}">${c}</button>`).join('')}</div>
    <label class="f" for="wc">Your city (for the weather)</label><select class="select" id="wc" style="width:100%;border-radius:14px;padding:11px 14px">${Object.keys(CITIES).map(c => `<option ${c === (AU.city || 'Paris') ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <p class="err" id="werr" role="alert"></p><button class="btn pri big" data-act="w-finish">Enter YourSpace</button>`;
  return `<div class="wl">${side}<div class="wl-main"><div class="wl-in">${body}</div></div></div>`;
}
const werr = m => { const e = $('#werr'); if (e) e.textContent = m; };
const first = () => (S.user.name || '').split(' ')[0];
function enter(msg) {
  hideWelcome(); S.route = 'today'; try { history.replaceState(null, '', '#today'); } catch (e) { }
  save(); render(); toast(msg);
}
async function createAccount() {
  const salt = uid(), h = await pwHash(AU.pw, salt), id = 'a' + uid();
  lsSet(ACC_KEY, [...accounts(), { id, email: AU.email, name: AU.name, un: AU.un, salt, hash: h }]);
  S = defaults({ uid: id, email: AU.email, name: AU.name, un: AU.un, bio: AU.bio, int: AU.int, city: AU.city, photo: AU.photo, hue: AU.hue });
  lsSet(SES_KEY, id); AU = {}; enter('Welcome to YourSpace, ' + first());
}
Object.assign(A, {
  'w-home': () => showWelcome('home'),
  'w-signup': () => { AU = { hue: 265, int: [], ...AU }; showWelcome('s1'); },
  'w-login': () => showWelcome('login'),
  'w-s2b': () => { AU.city = $('#wc')?.value || AU.city; showWelcome('s2'); },
  'w-eye': el => { const i = el.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; },
  'w-hue': el => { AU.hue = +el.dataset.h; $$('[data-act=w-hue]').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#wav').innerHTML = avatar({ name: AU.name || 'A', hue: AU.hue, photo: AU.photo }, 72); },
  'w-int': el => { toggleInt(AU.int, el.dataset.c); el.setAttribute('aria-pressed', AU.int.includes(el.dataset.c)); },
  'w-finish': async el => { if (!AU.int.length) return werr('Pick at least one interest to personalise your Feed.'); AU.city = $('#wc').value; el.disabled = true; await createAccount(); },
  'w-guest': () => { const st = lsGet(stateKey('guest'), null); S = st && st.v === 1 ? st : defaults({ uid: 'guest' }); lsSet(SES_KEY, 'guest'); enter('Exploring as a guest'); }
});
document.addEventListener('change', e => {
  if (e.target.id !== 'wf') return;
  const f = e.target.files[0]; if (!f) return;
  readImg(f, 320).then(r => { if (r) { AU.photo = r.data; $('#wav').innerHTML = avatar({ name: AU.name || 'A', hue: AU.hue, photo: AU.photo }, 72); } });
});
document.addEventListener('submit', async e => {
  const f = e.target.dataset.form; if (!f || !f.startsWith('w-')) return; e.preventDefault();
  if (f === 'w-s1') {
    const name = $('#sn').value.trim(), email = $('#se').value.trim().toLowerCase(), pw = $('#sp').value;
    if (!name) return werr('Please enter your first name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return werr('Enter a valid email address.');
    if (accounts().some(a => a.email === email)) return werr('An account with this email already exists. Try logging in.');
    if (pw.length < 8) return werr('Your password needs at least 8 characters.');
    if (!$('#st').checked) return werr('Please confirm you are 18+ and accept the terms.');
    Object.assign(AU, { name, email, pw }); showWelcome('s2');
  }
  if (f === 'w-s2') {
    const un = $('#wu').value.trim().toLowerCase();
    if (!/^[a-z0-9._]{3,24}$/.test(un)) return werr('Username: 3–24 letters, numbers, dots or underscores.');
    if (USERS.some(u => u.un === un) || accounts().some(a => a.un === un)) return werr('That username is taken. Try another.');
    AU.un = un; AU.bio = $('#wb').value.trim(); showWelcome('s3');
  }
  if (f === 'w-login') {
    const email = $('#le').value.trim().toLowerCase(), pw = $('#lp').value, a = accounts().find(x => x.email === email);
    if (!email || !pw) return werr('Enter your email and password.');
    if (!a || a.hash !== await pwHash(pw, a.salt)) return werr('Email or password is incorrect.');
    const st = lsGet(stateKey(a.id), null);
    S = st && st.v === 1 ? st : defaults({ uid: a.id, email: a.email, name: a.name, un: a.un });
    lsSet(SES_KEY, a.id); enter('Welcome back, ' + first());
  }
});

/* ---------- boot ---------- */
function start(d) {
  const sid = lsGet(SES_KEY, null);
  let st = sid ? lsGet(stateKey(sid), null) : null;
  if (!st && d && d.S) st = d.S;
  if (st && st.v === 1) {
    S = st; const r = location.hash.slice(1); if (NAV.some(n => n[0] === r)) S.route = r;
    render();
  } else showWelcome('home');
}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
