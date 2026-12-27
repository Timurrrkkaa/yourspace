// Pictures on boards (items and covers). The database rules accept only two kinds:
// an uploaded photo that /api/photo has checked, or a link to the photo services and publishers used by the Feed.
import { call } from './posts';

/** Same list as isKnownHost in firestore.rules. */
const KNOWN_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(unsplash\.com|pexels\.com|bbci\.co\.uk|guim\.co\.uk|nyt\.com|france24\.com|lemde\.fr|upload\.wikimedia\.org)\//;

/** Returns the picture to store. An uploaded photo is checked first (throws if refused); an unknown link is left out. */
export async function boardImage(img: string | null | undefined): Promise<string | null> {
  if (!img) return null;
  if (img.startsWith('data:')) { await call('/api/photo', { kind: 'board', image: img }); return img; }
  return KNOWN_HOSTS.test(img) && img.length <= 1000 ? img : null;
}
