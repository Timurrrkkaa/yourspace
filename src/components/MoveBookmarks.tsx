import { useEffect } from 'react';
import { arrayRemove, collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useNews } from '../context/NewsContext';
import { usePosts } from '../context/PostsContext';
import { useToast } from '../context/ToastContext';
import { createBoardDoc, saveItemToBoard } from '../lib/boards';
import { COVERS } from '../lib/cover';
import type { Board, FeedItem } from '../types';
import { t } from '../lib/i18n';

let moving = false;

/**
 * There used to be two ways to keep something: bookmarks and boards. Old bookmarks move once into a private board
 * called "Saved". A bookmark whose content is not loaded stays where it is and is tried again on a later visit.
 */
export function MoveBookmarks() {
  const { user, profile } = useAuth();
  const news = useNews();
  const posts = usePosts();
  const toast = useToast();
  const loaded = news.status === 'ok' && posts.ready;
  const count = profile?.bookmarks.length ?? 0;

  useEffect(() => {
    if (!user || !profile || !loaded || !count || moving) return;
    const items = profile.bookmarks.map(id => news.byId(id) ?? posts.byId(id)).filter((x): x is FeedItem => !!x);
    if (!items.length) return;
    moving = true;
    (async () => {
      // Asked from the server here: a half-loaded list must not lead to a second "Saved" board.
      const snap = await getDocs(query(collection(db, 'boards'), where('ownerId', '==', user.uid)));
      const own = snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Board, 'id'>) }));
      const missing = items.filter(i => !own.some(b => b.savedSrc?.includes(i.id)));
      if (missing.length) {
        // Only a private board nobody else is on: bookmarks were private.
        const target = own.find(b => (b.name === 'Saved' || b.name === t('Saved')) && b.visibility === 'private' && !b.collaborators?.length)?.id
          ?? await createBoardDoc(user.uid, { name: t('Saved'), description: '', visibility: 'private', collaborative: false, cover: { seed: COVERS[0].seed, motif: COVERS[0].motif } });
        for (const i of missing) await saveItemToBoard(target, i);
      }
      await updateDoc(doc(db, 'users', user.uid), 'bookmarks', arrayRemove(...items.map(i => i.id)));
      if (missing.length) toast(t("Your bookmarks are now in the “Saved” board"), 'ok');
    })()
      .catch(e => console.error('bookmarks', e)) // nothing is removed unless it was saved
      .finally(() => { moving = false; });
  }, [user?.uid, loaded, count]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
