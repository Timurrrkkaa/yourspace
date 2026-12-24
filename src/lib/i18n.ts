import { DICT, PLURALS } from './dict';

/** French and Russian without a library. The English sentence is the key, so a missing translation shows English. */
export type Lang = 'en' | 'fr' | 'ru';
export type LangChoice = 'auto' | Lang;

const KEY = 'ys.lang';

export function langChoice(): LangChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'en' || v === 'fr' || v === 'ru') return v;
  } catch { /* storage blocked */ }
  return 'auto';
}

function detect(): Lang {
  const choice = langChoice();
  if (choice !== 'auto') return choice;
  const nav = typeof navigator === 'undefined' ? '' : (navigator.languages?.[0] ?? navigator.language ?? '');
  const two = nav.slice(0, 2).toLowerCase();
  return two === 'fr' || two === 'ru' ? two : 'en';
}

export const lang: Lang = detect();
export const locale = { en: 'en-GB', fr: 'fr-FR', ru: 'ru-RU' }[lang];
if (typeof document !== 'undefined') document.documentElement.lang = lang;

/** The app reloads so that every screen, including text kept outside React, changes at once. */
export function setLang(choice: LangChoice) {
  try { if (choice === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { return; }
  window.location.reload();
}

type Vars = Record<string, string | number>;
const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s);
const look = (en: string) => (lang === 'en' ? undefined : DICT[en]?.[lang === 'fr' ? 0 : 1]);

// "filter|Private" lets one English word have two translations; English shows the part after the bar.
export const t = (en: string, vars?: Vars) => fill(look(en) ?? en.replace(/^\w+\|/, ''), vars);

/** A count with its noun; Russian has three forms. */
export function tn(word: string, n: number) {
  const forms = PLURALS[word]?.[lang];
  if (!forms) return `${n} ${word}`;
  const rule = new Intl.PluralRules(locale).select(n);
  const form = lang === 'ru' ? forms[rule === 'one' ? 0 : rule === 'few' ? 1 : 2] : forms[rule === 'one' ? 0 : 1];
  return fill(form ?? forms[0], { n });
}

let patterns: { re: RegExp; names: string[]; en: string }[] | null = null;

/** For text that arrives already written in English (server answers, stored reasons): finds the matching sentence. */
export function tx(text: string): string {
  if (lang === 'en' || !text) return text;
  const exact = look(text);
  if (exact !== undefined) return exact;
  patterns ??= Object.keys(DICT).filter(k => /\{\w+\}/.test(k) && k.replace(/\{\w+\}/g, '').length > 8).map(en => {
    const names: string[] = [];
    const src = en.split(/(\{\w+\})/).map(part => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (m) { names.push(m[1]); return '(.+?)'; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return { re: new RegExp(`^${src}$`), names, en };
  });
  for (const p of patterns) {
    const m = p.re.exec(text);
    if (m) return t(p.en, Object.fromEntries(p.names.map((n, i) => [n, n === 'cat' ? t(m[i + 1]) : m[i + 1]])));
  }
  return text;
}

/** Chat previews the app writes itself; anything a person typed is left as it is. */
const AUTO_PREVIEWS = ['📷 Photo', '🎤 Voice message', 'Message deleted'];
export const preview = (text: string) => (AUTO_PREVIEWS.includes(text) ? t(text) : text);
