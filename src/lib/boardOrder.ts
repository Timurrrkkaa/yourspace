import type { Board } from '../types';

/**
 * Favourites first, then the boards that changed most recently. A change is noticed by the number of items moving
 * since this device last looked, so it costs no extra reading and nothing new is stored online.
 */
type Seen = Record<string, { n: number; at: number }>;
const key = (uid: string) => `ys.boardact.${uid}`;

export function activity(uid: string, boards: Board[], now = Date.now()): Record<string, number> {
  let seen: Seen = {};
  try { seen = JSON.parse(localStorage.getItem(key(uid)) ?? '{}') as Seen; } catch { /* start again */ }
  const next: Seen = {};
  for (const b of boards) {
    const old = seen[b.id];
    next[b.id] = !old ? { n: b.pinCount, at: b.createdAt } : old.n === b.pinCount ? old : { n: b.pinCount, at: now };
  }
  try { localStorage.setItem(key(uid), JSON.stringify(next)); } catch { /* storage unavailable */ }
  return Object.fromEntries(Object.entries(next).map(([id, v]) => [id, v.at]));
}

export const orderBoards = (boards: Board[], favourites: string[], at: Record<string, number>) =>
  [...boards].sort((a, b) => Number(favourites.includes(b.id)) - Number(favourites.includes(a.id)) || (at[b.id] ?? b.createdAt) - (at[a.id] ?? a.createdAt));
