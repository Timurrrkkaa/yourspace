import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import type { Board, Pin } from '../types';

interface BoardsCtx { boards: Board[]; ready: boolean }
const Ctx = createContext<BoardsCtx>({ boards: [], ready: false });
export const useBoards = () => useContext(Ctx);

export function BoardsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [boards, setBoards] = useState<Board[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!user) return;
    // Your own boards + boards where a friend added you as a collaborator.
    let own: Board[] = [], shared: Board[] = [];
    const publish = () => {
      const list = [...own, ...shared.filter(s => !own.some(o => o.id === s.id))];
      list.sort((a, b) => b.createdAt - a.createdAt);
      setBoards(list);
      setReady(true);
    };
    const toBoards = (snap: { docs: { id: string; data: () => unknown }[] }) => snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Board, 'id'>) }));
    const u1 = onSnapshot(query(collection(db, 'boards'), where('ownerId', '==', user.uid)), snap => { own = toBoards(snap); publish(); }, err => { console.error('boards', err); setReady(true); });
    const u2 = onSnapshot(query(collection(db, 'boards'), where('collaborators', 'array-contains', user.uid)), snap => { shared = toBoards(snap); publish(); }, err => console.error('shared boards', err));
    return () => { u1(); u2(); };
  }, [user]);

  return <Ctx.Provider value={{ boards, ready }}>{children}</Ctx.Provider>;
}

/** Live list of pins for one board. */
export function usePins(boardId: string | undefined) {
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!boardId) return;
    setLoading(true);
    return onSnapshot(collection(db, 'boards', boardId, 'pins'), snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Pin, 'id'>) }));
      list.sort((a, b) => b.createdAt - a.createdAt);
      setPins(list);
      setLoading(false);
    }, err => { console.error('pins', err); setLoading(false); });
  }, [boardId]);
  return { pins, loading };
}
