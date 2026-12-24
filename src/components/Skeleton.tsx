
import { t } from '../lib/i18n';/** Grey shimmering placeholders shown while content loads. */
export function SkeletonCards({ n = 6, ratio = 1.2 }: { n?: number; ratio?: number }) {
  return (
    <div className="masonry" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <div key={i} className="sk" style={{ aspectRatio: `1 / ${i % 2 ? ratio + 0.25 : ratio}`, borderRadius: 'var(--r-l)', marginBottom: 14 }} />)}
    </div>
  );
}

export function OfflineBanner({ online }: { online: boolean }) {
  if (online) return null;
  return <div className="offline" role="status">{t("You are offline. Saved content is still available; new content will load when you are back online.")}</div>;
}
