
import { t } from '../lib/i18n';/** "Photo by <photographer> / Unsplash": both parts are links, as the Unsplash and Pexels API terms require. */
export function Credit({ source, url }: { source: string; url?: string | null }) {
  const m = source.match(/^Photo by (.+) \/ (Unsplash|Pexels)$/);
  if (!m || !url || !/^https:\/\//.test(url)) return <>{source}</>;
  const home = m[2] === 'Unsplash' ? 'https://unsplash.com/?utm_source=yourspace&utm_medium=referral' : 'https://www.pexels.com/';
  return (
    <>
      {t("Photo by")}{" "}<a href={url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>{m[1]}</a>
      {' / '}<a href={home} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>{m[2]}</a>
    </>
  );
}
