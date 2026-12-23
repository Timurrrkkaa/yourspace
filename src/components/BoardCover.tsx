import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { coverSrc } from '../lib/cover';
import type { Board } from '../types';

const cache = new Map<string, string[]>(); // board id + item count, so a changed board is read again

/** Shows what is inside a board: its latest pictures, unless the owner uploaded a cover of their own. */
export function BoardCover({ board }: { board: Board }) {
  const own = !!board.cover.img;
  const key = `${board.id}:${board.pinCount}`;
  const [imgs, setImgs] = useState<string[]>(() => cache.get(key) ?? []);
  useEffect(() => {
    if (own || !board.pinCount) { setImgs([]); return; }
    const hit = cache.get(key);
    if (hit) { setImgs(hit); return; }
    let off = false;
    getDocs(query(collection(db, 'boards', board.id, 'pins'), orderBy('createdAt', 'desc'), limit(8)))
      .then(s => {
        const found = s.docs.map(d => (d.data() as { img?: string | null }).img).filter((x): x is string => !!x && /^(https:\/\/|data:image\/)/.test(x)).slice(0, 4);
        cache.set(key, found);
        if (!off) setImgs(found);
      })
      .catch(() => {});
    return () => { off = true; };
  }, [key, own]); // eslint-disable-line react-hooks/exhaustive-deps

  if (own || !imgs.length) return <img className="cover" src={coverSrc(board.cover)} alt="" />;
  if (imgs.length < 4) return <img className="cover" src={imgs[0]} alt="" referrerPolicy="no-referrer" />;
  return <span className="cover mosaic">{imgs.map((src, i) => <img key={i} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />)}</span>;
}
