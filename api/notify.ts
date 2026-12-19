// Sends a web-push notification to the other person of a chat. No service account needed:
// everything is read through the Firestore REST API with the caller's own ID token, so the
// Firestore rules decide what the caller may see (they must be a member of the chat).
import { sendNotification, setVapidDetails } from 'web-push';

const API_KEY = process.env.VITE_FIREBASE_API_KEY ?? '';
const PROJECT = process.env.VITE_FIREBASE_PROJECT_ID ?? '';
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

type FsValue = { stringValue?: string; integerValue?: string; arrayValue?: { values?: FsValue[] } };
type FsDoc = { fields?: Record<string, FsValue> };

async function getDoc(path: string, token: string): Promise<FsDoc | null> {
  const r = await fetch(`${DOCS}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  return r.ok ? ((await r.json()) as FsDoc) : null;
}
const str = (v?: FsValue) => v?.stringValue ?? '';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  const pub = process.env.VITE_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv || !API_KEY || !PROJECT) { res.status(503).json({ error: 'Push not configured' }); return; }

  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const isTest = req.body?.test === true;
  const chatId = String(req.body?.chatId ?? '');
  if (!token || (!isTest && !/^[A-Za-z0-9_-]{10,200}$/.test(chatId))) { res.status(400).json({ error: 'Bad request' }); return; }

  // 1. Who is calling?
  const who = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  const uid: string | undefined = who.ok ? ((await who.json()) as { users?: { localId: string }[] }).users?.[0]?.localId : undefined;
  if (!uid) { res.status(401).json({ error: 'Not signed in' }); return; }

  if (isTest) {
    // Self-test: push to the caller's own devices and report what happened.
    const mine = await getDoc(`pushSubs/${uid}`, token);
    const list = (mine?.fields?.subs?.arrayValue?.values ?? []).map(str).filter(Boolean).slice(-5);
    setVapidDetails('mailto:noreply@yourspace.app', pub, priv);
    const out = await Promise.allSettled(list.map(s => sendNotification(JSON.parse(s), JSON.stringify({ title: 'YourSpace', body: 'Test notification: it works!', tag: 'test', url: '/#social' }), { TTL: 600 })));
    res.status(200).json({
      saved: list.length,
      sent: out.filter(r => r.status === 'fulfilled').length,
      errors: out.flatMap(r => (r.status === 'rejected' ? [String((r.reason as { statusCode?: number; message?: string }).statusCode ?? (r.reason as Error).message)] : [])),
    });
    return;
  }

  // 2. The chat must exist, include the caller, and the caller must have just written the last message.
  const chat = await getDoc(`chats/${chatId}`, token);
  const members = (chat?.fields?.members?.arrayValue?.values ?? []).map(str);
  const lastAt = Number(chat?.fields?.lastAt?.integerValue ?? 0);
  if (!chat || !members.includes(uid) || str(chat.fields?.lastFrom) !== uid || Date.now() - lastAt > 60_000) {
    res.status(403).json({ error: 'Not allowed' }); return;
  }
  const other = members.find(m => m !== uid);
  if (!other) { res.status(204).end(); return; }

  // Skip the push when the recipient is looking at this very conversation right now.
  const presence = await getDoc(`presence/${other}`, token);
  if (presence && str(presence.fields?.chat) === chatId && Date.now() - Number(presence.fields?.at?.integerValue ?? 0) < 45_000) {
    res.status(200).json({ sent: 0, skipped: 'recipient is viewing the chat' }); return;
  }

  // 3. Recipient subscriptions + sender name.
  const [subDoc, me] = await Promise.all([getDoc(`pushSubs/${other}`, token), getDoc(`users/${uid}`, token)]);
  const subs = (subDoc?.fields?.subs?.arrayValue?.values ?? []).map(str).filter(Boolean).slice(-5);
  const payload = JSON.stringify({ title: str(me?.fields?.name) || 'New message', body: str(chat.fields?.lastMessage), tag: chatId, url: '/#social' });

  setVapidDetails('mailto:noreply@yourspace.app', pub, priv);
  const results = await Promise.allSettled(subs.map(s => sendNotification(JSON.parse(s), payload, { TTL: 3600 })));
  res.status(200).json({ sent: results.filter(r => r.status === 'fulfilled').length });
}
