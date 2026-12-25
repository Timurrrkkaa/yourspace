// Reports a community photo. Three different reporters hide it (the image data is erased).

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

type FsValue = { stringValue?: string; integerValue?: string; doubleValue?: number; nullValue?: null; booleanValue?: boolean; arrayValue?: { values?: FsValue[] } };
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

const HIDE_AT = 3;
const DAILY_REPORTS = 10;

/** Tells the author what happened to their photo and why, in their notifications. Never blocks the action itself. */
async function tellAuthor(authorId: string, kind: string, postId: string, text: string) {
  if (!authorId) return;
  const contact = (process.env.VITE_CONTACT_EMAIL ?? '').trim();
  const full = contact && kind !== 'restored' ? `${text} To contest this, write to ${contact}.` : text;
  try {
    await fs('PATCH', `/notifs/${authorId}/items/${kind}_${postId}`, { fields: {
      type: { stringValue: 'moderation' }, text: { stringValue: full }, link: { stringValue: 'feed' },
      at: { integerValue: String(Date.now()) }, read: { booleanValue: false },
    } });
  } catch (e) { console.error('tell author', e instanceof Error ? e.message : ''); }
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Not set up yet.' }); return; }
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const postId = String(req.body?.postId ?? '');
  if (!token || !/^[A-Za-z0-9]{10,40}$/.test(postId)) { res.status(400).json({ error: 'Bad request' }); return; }

  try {
    const who = await verifyToken(token);
    if (!who) { res.status(401).json({ error: 'Please sign in again.' }); return; }
    if (!who.verified) { res.status(403).json({ error: 'Please verify your email address before reporting.' }); return; }
    const uid = who.uid;
    const post = await getDoc(`posts/${postId}`);
    if (!post || str(post.fields?.authorId) === uid) { res.status(200).json({ hidden: false }); return; }

    const rep = await getDoc(`postReports/${postId}`);
    const by = (rep?.fields?.by?.arrayValue?.values ?? []).map(str);
    if (by.includes(uid)) { res.status(200).json({ hidden: str(post.fields?.status) !== 'approved' }); return; }
    // A few reports a day per person: enough for real problems, too few to sweep the Feed.
    const day = new Date().toISOString().slice(0, 10);
    const lim = await getDoc(`photoLimits/r_${uid}`);
    const n = str(lim?.fields?.day) === day ? Number(lim?.fields?.n?.integerValue ?? 0) : 0;
    if (n >= DAILY_REPORTS) { res.status(429).json({ error: 'Daily report limit reached. Try again tomorrow.' }); return; }
    await fs('PATCH', `/photoLimits/r_${uid}`, { fields: { day: { stringValue: day }, n: { integerValue: String(n + 1) } } });
    by.push(uid);

    const w = await fs('PATCH', `/postReports/${postId}`, { fields: { by: { arrayValue: { values: by.map(s => ({ stringValue: s })) } } } });
    if (!w.ok) throw new Error(`firestore-report-${w.status}`);

    // A photo a moderator has already checked and restored is not hidden automatically again.
    const hide = by.length >= HIDE_AT && !post.fields?.cleared?.booleanValue && str(post.fields?.status) === 'approved';
    if (hide && post.fields) {
      // Keep the original in "reviews" (server only) so a moderator can restore it if the reports were unfair.
      const keep = await fs('PATCH', `/reviews/${postId}`, { fields: { ...post.fields, kind: { stringValue: 'reported' }, scores: { stringValue: `${by.length} reports` } } });
      if (!keep.ok) throw new Error(`firestore-keep-${keep.status}`);
    }
    const mask = ['reportCount', ...(hide ? ['status', 'img'] : [])].map(f => `updateMask.fieldPaths=${f}`).join('&');
    const u = await fs('PATCH', `/posts/${postId}?${mask}`, { fields: {
      reportCount: { integerValue: String(by.length) },
      ...(hide ? { status: { stringValue: 'hidden' }, img: { nullValue: null } } : {}),
    } });
    if (!u.ok) throw new Error(`firestore-update-${u.status}`);
    if (hide) await tellAuthor(str(post.fields?.authorId), 'hidden', postId, 'Your photo was hidden after several reports. A moderator will check it.');
    res.status(200).json({ hidden: hide });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    console.error('report failed', msg);
    res.status(500).json({ error: 'Could not send the report.', detail: msg.slice(0, 160) });
  }
}
