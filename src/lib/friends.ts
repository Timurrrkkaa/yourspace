import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';

export interface Friend { id: string; name: string; username: string; hue: number; photo: string | null }

/** Loads the profiles of up to 40 people (your friends, a board's collaborators…). Private ones that cannot be read are skipped. */
export function useFriends(ids: string[]): Friend[] | null {
  const [list, setList] = useState<Friend[] | null>(null);
  const key = ids.slice(0, 40).join(',');
  useEffect(() => {
    let off = false;
    Promise.all(ids.slice(0, 40).map(async id => {
      try { const d = (await getDoc(doc(db, 'users', id))).data(); return d ? { id, name: d.name ?? 'Member', username: d.username ?? '', hue: d.hue ?? 265, photo: d.photo ?? null } : null; } catch { return null; }
    })).then(l => { if (!off) setList(l.filter((x): x is Friend => !!x)); });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}
