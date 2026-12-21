import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';

export interface Notif { id: string; type: string; fromId: string; fromName: string; text: string; link: string; at: number; read: boolean }
interface Ctx { items: Notif[]; unread: number; markRead: (id: string) => void; markAll: () => void; remove: (id: string) => void }
const C = createContext<Ctx>({ items: [], unread: 0, markRead: () => {}, markAll: () => {}, remove: () => {} });
export const useNotifs = () => useContext(C);

/** The bell: the last 30 notifications written for you by the server. */
export function NotifsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<Notif[]>([]);
  useEffect(() => {
    if (!user) return;
    return onSnapshot(query(collection(db, 'notifs', user.uid, 'items'), orderBy('at', 'desc'), limit(30)),
      snap => setItems(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Notif, 'id'>) }))),
      err => console.error('notifs', err));
  }, [user]);

  const markRead = (id: string) => { if (user) void updateDoc(doc(db, 'notifs', user.uid, 'items', id), { read: true }).catch(() => {}); };
  const markAll = () => {
    if (!user) return;
    const b = writeBatch(db);
    items.filter(i => !i.read).forEach(i => b.update(doc(db, 'notifs', user.uid, 'items', i.id), { read: true }));
    void b.commit().catch(() => {});
  };
  const remove = (id: string) => { if (user) void deleteDoc(doc(db, 'notifs', user.uid, 'items', id)).catch(() => {}); };
  return <C.Provider value={{ items, unread: items.filter(i => !i.read).length, markRead, markAll, remove }}>{children}</C.Provider>;
}
