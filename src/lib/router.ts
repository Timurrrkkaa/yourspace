import { useEffect, useState } from 'react';

export type Page = 'today' | 'boards' | 'feed' | 'social' | 'profile';
export const PAGES: Page[] = ['today', 'boards', 'feed', 'social', 'profile'];

function parse(): { page: Page; id?: string } {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/');
  const page = (PAGES as string[]).includes(parts[0]) ? (parts[0] as Page) : 'today';
  return { page, id: parts[1] || undefined };
}

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => { setRoute(parse()); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const go = (page: Page, id?: string) => { window.location.hash = id ? `${page}/${id}` : page; };
