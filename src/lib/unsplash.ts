import { call } from './posts';

/** Unsplash API terms: report when one of their photos is used (saved). Silent on failure. */
export function trackDownload(dl?: string) {
  if (dl) void call('/api/unsplash-download', { url: dl }).catch(() => {});
}
