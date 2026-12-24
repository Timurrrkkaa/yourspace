import { langChoice, setLang, t, type LangChoice } from '../lib/i18n';

const CHOICES: [LangChoice, string][] = [['auto', 'Auto'], ['en', 'English'], ['fr', 'Français'], ['ru', 'Русский']];

/** Each language is written in its own words, so it can be found whatever the current one is. */
export function LangPicker() {
  const current = langChoice();
  return (
    <div className="chips" role="group" aria-label={t('Language')} style={{ flexWrap: 'wrap' }}>
      {CHOICES.map(([v, label]) => <button key={v} type="button" className="chip" aria-pressed={current === v} onClick={() => setLang(v)}>{v === 'auto' ? t(label) : label}</button>)}
    </div>
  );
}
