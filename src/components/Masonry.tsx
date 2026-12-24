import { useEffect, useState, type ReactNode } from 'react';
import type { FeedItem } from '../types';

const count = () => (window.innerWidth >= 1180 ? 4 : window.innerWidth >= 700 ? 3 : 2);

/**
 * Columns filled card by card, always into the shortest one. Unlike CSS columns this leaves no holes
 * between batches, and cards already on screen never move when more are loaded.
 */
export function Masonry({ items, render }: { items: FeedItem[]; render: (item: FeedItem) => ReactNode }) {
  const [n, setN] = useState(count);
  useEffect(() => {
    const on = () => setN(count());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const cols: FeedItem[][] = Array.from({ length: n }, () => []);
  const heights = new Array<number>(n).fill(0);
  for (const it of items) {
    const at = heights.indexOf(Math.min(...heights));
    cols[at].push(it);
    const lines = Math.min(3, Math.ceil(it.title.length / 24));
    heights[at] += it.kind === 'a' && !it.img ? 0.9 + lines * 0.14                 // text story
      : it.ratio + 0.4 + (it.kind === 'i' && !it.community ? 0 : 0.15 + lines * 0.11); // picture + caption, in column widths
  }
  return <div className="cols">{cols.map((c, i) => <div key={i} className="col">{c.map(render)}</div>)}</div>;
}
