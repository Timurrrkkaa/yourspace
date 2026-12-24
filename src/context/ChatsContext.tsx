import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { markChatRead, useChats, type Chat } from '../lib/chat';
import { t, preview } from '../lib/i18n';

interface ChatsCtx { chats: Chat[]; unreadCount: number; isUnread: (c: Chat) => boolean; markRead: (chatId: string) => void }
const Ctx = createContext<ChatsCtx>(null as unknown as ChatsCtx);
export const useChatsCtx = () => useContext(Ctx);

export function ChatsProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const uid = user?.uid ?? '';
  const blocked = profile?.blocked ?? [];
  const chats = useChats(uid).filter(c => !blocked.includes(c.members.find(m => m !== uid) ?? ''));
  const isUnread = (c: Chat) => c.lastFrom !== uid && c.lastAt > (c.reads?.[uid] ?? 0);
  const unreadCount = chats.filter(isUnread).length;

  // Browser notification when a new message arrives while the app is open in the background or on another page.
  const startedAt = useRef(Date.now());
  const notified = useRef(new Map<string, number>());
  useEffect(() => {
    for (const c of chats) {
      if (c.lastFrom === uid || c.lastAt <= startedAt.current || c.lastAt <= (notified.current.get(c.id) ?? 0)) continue;
      notified.current.set(c.id, c.lastAt);
      const watching = !document.hidden && document.hasFocus() && window.location.hash.startsWith(`#social/${c.id}`);
      if (!watching && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification(t('New message on YourSpace'), { body: preview(c.lastMessage), tag: c.id }); } catch { /* unsupported */ }
      }
    }
  }, [chats, uid]);

  useEffect(() => {
    document.title = unreadCount ? `(${unreadCount}) YourSpace` : 'YourSpace';
  }, [unreadCount]);

  const markRead = (chatId: string) => { if (uid) markChatRead(chatId, uid).catch(() => {}); };
  return <Ctx.Provider value={{ chats, unreadCount, isUnread, markRead }}>{children}</Ctx.Provider>;
}
