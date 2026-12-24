import { sameStory } from './discovery';
import type { FeedItem } from '../types';

/** Keeps the first telling of each story. Photos are never merged: two sunsets may share a caption. */
export function uniqueStories(list: FeedItem[]): FeedItem[] {
  const urls = new Set<string>();
  const titles: string[] = [];
  return list.filter(i => {
    if (i.kind === 'i') return true;
    if ((i.url && urls.has(i.url)) || titles.some(t => sameStory(t, i.title))) return false;
    if (i.url) urls.add(i.url);
    titles.push(i.title);
    return true;
  });
}
