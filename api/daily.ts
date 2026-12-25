// Morning digest (Vercel cron, once a day): a push notification to people who have reminders due today or overdue.
// Protected by CRON_SECRET: Vercel sends it as "Authorization: Bearer <CRON_SECRET>".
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

type FsValue = { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; nullValue?: null; arrayValue?: { values?: FsValue[] }; mapValue?: { fields?: Record<string, FsValue> } };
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
  const secret = process.env.CRON_SECRET;
  const pub = process.env.VITE_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) { res.status(401).json({ error: 'Unauthorized' }); return; }
  if (!pub || !priv || !process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Push not configured' }); return; }
  try {
    setVapidDetails('mailto:noreply@yourspace.app', pub, priv);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
    const q = await fs('POST', ':runQuery', { structuredQuery: { from: [{ collectionId: 'pushSubs' }], limit: 500 } });
    if (!q.ok) throw new Error(`firestore-query-${q.status}`);
    const rows = ((await q.json()) as { document?: FsDoc }[]).flatMap(r => (r.document ? [r.document] : []));
    let users = 0, sent = 0;
    for (const d of rows) {
      const uid = String(d.name).split('/').pop() ?? '';
      const subs = (d.fields?.subs?.arrayValue?.values ?? []).map(str).filter(Boolean).slice(-5);
      if (!uid || !subs.length) continue;
      const [me, secret] = await Promise.all([getDoc(`users/${uid}`), getDoc(`private/${uid}`)]);
      const todo = ((secret?.fields?.reminders ?? me?.fields?.reminders)?.arrayValue?.values ?? []).flatMap(v => {
        const f = v.mapValue?.fields;
        const due = str(f?.due);
        return f && !f.done?.booleanValue && due && due <= today ? [{ text: str(f.text), late: due < today }] : [];
      });
      if (!todo.length) continue;
      users++;
      const first = todo.slice(0, 3).map(t => t.text).join(' · ');
      const body = todo.length > 3 ? `${first} · +${todo.length - 3} more` : first;
      const n = todo.length, l = str(me?.fields?.lang);
      const ru = n % 10 === 1 && n % 100 !== 11 ? 'дело' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'дела' : 'дел';
      const title = l === 'fr' ? `Tu as ${n} ${n === 1 ? 'chose' : 'choses'} aujourd’hui` : l === 'ru' ? `На сегодня: ${n} ${ru}` : n === 1 ? 'You have 1 thing today' : `You have ${n} things today`;
      const payload = JSON.stringify({ title, body, tag: 'daily', url: '/#today' });
      const out = await Promise.allSettled(subs.map(async s => sendNotification(subscription(s), payload, { TTL: 6 * 3600 })));
      sent += out.filter(o => o.status === 'fulfilled').length;
    }
    res.status(200).json({ users, sent });
  } catch (e) {
    console.error('daily failed', e instanceof Error ? e.message : e);
    res.status(500).json({ error: 'Digest failed' });
  }
}
