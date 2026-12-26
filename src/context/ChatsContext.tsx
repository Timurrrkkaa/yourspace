import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { markChatRead, useChats, type Chat } from '../lib/chat';
import { t, preview } from '../lib/i18n';

interface ChatsCtx { chats: Chat[]; requests: Chat[]; declined: Chat[]; unreadCount: number; isUnread: (c: Chat) => boolean; markRead: (chatId: string) => void }
const Ctx = createContext<ChatsCtx>(null as unknown as ChatsCtx);
export const useChatsCtx = () => useContext(Ctx);

export function ChatsProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const uid = user?.uid ?? '';
  const blocked = profile?.blocked ?? [];
  const all = useChats(uid).filter(c => !blocked.includes(c.members.find(m => m !== uid) ?? ''));
  // Requests received wait apart until answered; declined ones disappear for the person who declined.
  const incoming = (c: Chat) => !!c.status && c.by !== uid;
  const chats = all.filter(c => !incoming(c));
  const requests = all.filter(c => incoming(c) && c.status === 'request');
  const declined = all.filter(c => incoming(c) && c.status === 'declined');
  const isUnread = (c: Chat) => !c.status && c.lastFrom !== uid && c.lastAt > (c.reads?.[uid] ?? 0);
  const unreadCount = chats.filter(isUnread).length + requests.length;

  // Browser notification when a new message arrives while the app is open in the background or on another page.
  const startedAt = useRef(Date.now());
  const notified = useRef(new Map<string, number>());
  useEffect(() => {
    for (const c of [...chats, ...requests]) {
      if (c.lastFrom === uid || c.lastAt <= startedAt.current || c.lastAt <= (notified.current.get(c.id) ?? 0)) continue;
      notified.current.set(c.id, c.lastAt);
      const watching = !document.hidden && document.hasFocus() && window.location.hash.startsWith(`#social/${c.id}`);
      if (!watching && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification(t('New message on YourSpace'), { body: c.status ? t('Message request') : preview(c.lastMessage), tag: c.id }); } catch { /* unsupported */ }
      }
    }
  }, [chats, requests, uid]);

  useEffect(() => {
    document.title = unreadCount ? `(${unreadCount}) YourSpace` : 'YourSpace';
  }, [unreadCount]);

  const markRead = (chatId: string) => { if (uid) markChatRead(chatId, uid).catch(() => {}); };
  return <Ctx.Provider value={{ chats, requests, declined, unreadCount, isUnread, markRead }}>{children}</Ctx.Provider>;
}
