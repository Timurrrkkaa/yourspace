// Sends a web-push notification to the other person of a chat. Everything is read with the server's service
// account, so membership is checked here in code and the Firestore rules can keep push data owner-only.
import { sendNotification, setVapidDetails } from 'web-push';
import { createSign } from 'node:crypto';

// ---- Minimal Firebase access with a service account (no firebase-admin: lighter and reliable on Vercel) ----
const API_KEY = process.env.VITE_FIREBASE_API_KEY ?? '';

function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT ?? '';
  let sa: { project_id?: string; client_email?: string; private_key?: string } = {};
  try { sa = JSON.parse(raw); } catch {
    // Pasted with real line breaks inside the key: pull the three fields out by hand.
    sa = {
      project_id: raw.match(/"project_id"\s*:\s*"([^"]+)"/)?.[1],
      client_email: raw.match(/"client_email"\s*:\s*"([^"]+)"/)?.[1],
      private_key: raw.match(/-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----/)?.[0],
    };
  }
  if (!sa.project_id || !sa.client_email || !sa.private_key) throw new Error('service-account-invalid');
  return { projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, '\n') };
}

let cached: { token: string; exp: number } | null = null;
async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const { clientEmail, privateKey } = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: clientEmail, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(privateKey, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  if (!r.ok) throw new Error(`token-exchange-failed-${r.status}`);
  const j = (await r.json()) as { access_token: string; expires_in?: number };
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cached.token;
}

type FsValue = { stringValue?: string; integerValue?: string; doubleValue?: number; nullValue?: null; arrayValue?: { values?: FsValue[] } };
type FsDoc = { name?: string; fields?: Record<string, FsValue> };
const docsUrl = () => `https://firestore.googleapis.com/v1/projects/${serviceAccount().projectId}/databases/(default)/documents`;
const str = (v?: FsValue) => v?.stringValue ?? '';

async function fs(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${docsUrl()}${path}`, {
    method, headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
}
async function getDoc(path: string): Promise<FsDoc | null> {
  const r = await fs('GET', `/${path}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`firestore-get-${r.status}`);
  return (await r.json()) as FsDoc;
}

/** Who is calling? Verifies the Firebase ID token with Google. */
async function verifyToken(token: string): Promise<{ uid: string; verified: boolean } | null> {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  const u = r.ok ? ((await r.json()) as { users?: { localId: string; emailVerified?: boolean }[] }).users?.[0] : undefined;
  return u ? { uid: u.localId, verified: !!u.emailVerified } : null;
}


// The address comes from the browser, so it is checked: only the real push services, never any other server.
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
function subscription(s: string) {
  const sub = JSON.parse(s) as Parameters<typeof sendNotification>[0];
  const u = new URL(sub.endpoint);
  if (u.protocol !== 'https:' || u.port || !PUSH_HOSTS.test(u.hostname)) throw new Error('unknown push service');
  return sub;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  try {
    await run(req, res);
  } catch (e) {
    console.error('notify failed', e instanceof Error ? e.message : e);
    res.status(500).json({ error: 'Push failed' });
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  const pub = process.env.VITE_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv || !API_KEY || !process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Push not configured' }); return; }

  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const isTest = req.body?.test === true;
  const chatId = String(req.body?.chatId ?? '');
  if (!token || (!isTest && !/^[A-Za-z0-9_-]{10,200}$/.test(chatId))) { res.status(400).json({ error: 'Bad request' }); return; }

  // 1. Who is calling?
  const who = await verifyToken(token);
  if (!who) { res.status(401).json({ error: 'Not signed in' }); return; }
  const uid = who.uid;

  if (isTest) {
    // Self-test: push to the caller's own devices and report what happened.
    const mine = await getDoc(`pushSubs/${uid}`);
    const list = (mine?.fields?.subs?.arrayValue?.values ?? []).map(str).filter(Boolean).slice(-5);
    setVapidDetails('mailto:noreply@yourspace.app', pub, priv);
    const out = await Promise.allSettled(list.map(async s => sendNotification(subscription(s), JSON.stringify({ title: 'YourSpace', body: 'Test notification: it works!', tag: 'test', url: '/#social' }), { TTL: 600 })));
    res.status(200).json({
      saved: list.length,
      sent: out.filter(r => r.status === 'fulfilled').length,
      errors: out.flatMap(r => (r.status === 'rejected' ? [String((r.reason as { statusCode?: number; message?: string }).statusCode ?? (r.reason as Error).message)] : [])),
    });
    return;
  }

  // 2. The chat must exist, include the caller, and the caller must have just written the last message.
  const chat = await getDoc(`chats/${chatId}`);
  const members = (chat?.fields?.members?.arrayValue?.values ?? []).map(str);
  const lastAt = Number(chat?.fields?.lastAt?.integerValue ?? 0);
  if (!chat || !members.includes(uid) || str(chat.fields?.lastFrom) !== uid || Date.now() - lastAt > 60_000) {
    res.status(403).json({ error: 'Not allowed' }); return;
  }
  const other = members.find(m => m !== uid);
  if (!other) { res.status(204).end(); return; }

  // One push per message: refuse replays of the same message.
  if (Number(chat.fields?.notifiedAt?.integerValue ?? 0) >= lastAt) { res.status(200).json({ sent: 0, skipped: 'already notified' }); return; }
  await fs('PATCH', `/chats/${chatId}?updateMask.fieldPaths=notifiedAt`, { fields: { notifiedAt: { integerValue: String(lastAt) } } }).catch(() => null);

  // Skip the push when the recipient is looking at this very conversation right now.
  const presence = await getDoc(`presence/${other}`);
  if (presence && str(presence.fields?.chat) === chatId && Date.now() - Number(presence.fields?.at?.integerValue ?? 0) < 45_000) {
    res.status(200).json({ sent: 0, skipped: 'recipient is viewing the chat' }); return;
  }

  // 3. Recipient subscriptions + sender name.
  const status = str(chat.fields?.status);
  if (status === 'declined') { res.status(200).json({ sent: 0, skipped: 'declined' }); return; }
  const [subDoc, me, them] = await Promise.all([getDoc(`pushSubs/${other}`), getDoc(`users/${uid}`), getDoc(`users/${other}`)]);
  const subs = (subDoc?.fields?.subs?.arrayValue?.values ?? []).map(str).filter(Boolean).slice(-5);
  const payload = JSON.stringify({ title: str(me?.fields?.name) || 'New message', body: status === 'request' ? ({ fr: 'Demande de message', ru: 'Запрос на переписку' }[str(them?.fields?.lang)] ?? 'Message request') : str(chat.fields?.lastMessage), tag: chatId, url: '/#social' });

  setVapidDetails('mailto:noreply@yourspace.app', pub, priv);
  const results = await Promise.allSettled(subs.map(async s => sendNotification(subscription(s), payload, { TTL: 3600, urgency: 'high' })));
  res.status(200).json({ sent: results.filter(r => r.status === 'fulfilled').length });
}
