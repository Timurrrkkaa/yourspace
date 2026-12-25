import { lang, t } from '../lib/i18n';

/** "I am 18 or older and accept the terms" box, used at sign-up and at profile creation. */
export function TermsCheck({ defaultChecked }: { defaultChecked?: boolean }) {
  return (
    <label className="row" style={{ marginTop: 16, gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" name="terms" defaultChecked={defaultChecked} style={{ marginTop: 4 }} />
      <span className="sub" style={{ fontSize: 'var(--t-meta)' }}>{t("I am 18 or older and accept the")}{" "}<a href="#terms" target="_blank" rel="noopener">{t("Terms")}</a>{t(", the")}{" "}<a href="#rules" target="_blank" rel="noopener">{t("Community rules")}</a>{" "}{t("and")}{" "}<a href="#privacy" target="_blank" rel="noopener">{lang === 'ru' ? 'Политику конфиденциальности' : t("Privacy Policy")}</a>.</span>
    </label>
  );
}
