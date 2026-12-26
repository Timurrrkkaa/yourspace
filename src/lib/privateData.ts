// Personal lists live in private/{uid}, which only their owner can read. They used to sit in the profile (users/{uid}),
// which other signed-in people can open. This moves them over, once, without losing anything.
// The Firestore functions are passed in, so that the database tests can run this exact code.
import type * as Firestore from 'firebase/firestore';

export const PRIVATE_KEYS = ['liked', 'bookmarks', 'hidden', 'catAdj', 'reminders', 'notes', 'blocked', 'hiddenSources', 'favBoards'] as const;
export const isPrivateKey = (k: string) => (PRIVATE_KEYS as readonly string[]).includes(k);

type Data = Record<string, unknown>;

/** Joins two copies of a list: nothing is dropped, and an entry present in both (same id or value) appears once. */
function join(kept: unknown, old: unknown): unknown {
  if (Array.isArray(old)) {
    const out = Array.isArray(kept) ? [...kept] : [];
    const key = (x: unknown) => (x && typeof x === 'object' ? String((x as { id?: string }).id) : String(x));
    const seen = new Set(out.map(key));
    return [...out, ...old.filter(x => !seen.has(key(x)))];
  }
  return { ...(old as Data), ...((kept as Data) ?? {}) };
}

type Tools = Pick<typeof Firestore, 'doc' | 'runTransaction' | 'deleteField'>;

export async function movePrivateData({ doc, runTransaction, deleteField }: Tools, db: Firestore.Firestore, uid: string) {
  await runTransaction(db, async tx => {
    const pub = doc(db, 'users', uid), priv = doc(db, 'private', uid);
    const [p, s] = [await tx.get(pub), await tx.get(priv)];
    if (!p.exists()) return;
    const old = p.data() as Data, kept = (s.data() ?? {}) as Data;
    const found = PRIVATE_KEYS.filter(k => old[k] !== undefined);
    if (!found.length && s.exists()) return;
    tx.set(priv, Object.fromEntries(found.map(k => [k, join(kept[k], old[k])])), { merge: true });
    if (found.length) tx.update(pub, Object.fromEntries(found.map(k => [k, deleteField()])));
  });
}
