// In-app notifications (bell). Only this server writes them, and only for events it can verify itself.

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


const strs = (v?: FsValue) => (v?.arrayValue?.values ?? []).map(x => x.stringValue ?? '');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Not set up.' }); return; }
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const type = String(req.body?.type ?? '');
  const to = String(req.body?.to ?? '');
  const ref = String(req.body?.ref ?? '');
  if (!token || !['friend', 'invite', 'like'].includes(type) || !/^[A-Za-z0-9]{10,60}$/.test(to) || (type !== 'friend' && !/^[A-Za-z0-9_-]{6,60}$/.test(ref))) { res.status(400).json({ error: 'Bad request.' }); return; }
  try {
    const who = await verifyToken(token);
    if (!who || who.uid === to) { res.status(401).json({ error: 'Please sign in again.' }); return; }
    const uid = who.uid;
    const [me, target] = await Promise.all([getDoc(`users/${uid}`), getDoc(`users/${to}`)]);
    if (!me || !target || strs(target.fields?.blocked).includes(uid)) { res.status(200).json({ ok: true }); return; } // silently nothing
    const name = (str(me.fields?.name) || 'Someone').slice(0, 40);
    let id = ''; let text = ''; let link = '';
    if (type === 'friend') {
      if (!strs(me.fields?.friends).includes(to)) { res.status(403).json({ error: 'Not allowed.' }); return; }
      id = `friend_${uid}`; text = `${name} added you as a friend`; link = 'social';
    } else if (type === 'invite') {
      const b = await getDoc(`boards/${ref}`);
      if (!b?.fields || str(b.fields.ownerId) !== uid || !strs(b.fields.collaborators).includes(to)) { res.status(403).json({ error: 'Not allowed.' }); return; }
      id = `invite_${ref}`; text = `${name} invited you to the board "${str(b.fields.name).slice(0, 40)}"`; link = `boards/${ref}`;
    } else {
      const p = await getDoc(`posts/${ref}`);
      if (!p?.fields || str(p.fields.authorId) !== to || str(p.fields.status) !== 'approved') { res.status(403).json({ error: 'Not allowed.' }); return; }
      if (!(await getDoc(`posts/${ref}/likes/${uid}`))) { res.status(403).json({ error: 'Not allowed.' }); return; }
      id = `like_${ref}_${uid}`; text = `${name} liked your photo`; link = 'feed';
    }
    if (await getDoc(`notifs/${to}/items/${id}`)) { res.status(200).json({ ok: true }); return; } // already told: never spam
    const w = await fs('PATCH', `/notifs/${to}/items/${id}`, { fields: {
      type: { stringValue: type }, fromId: { stringValue: uid }, fromName: { stringValue: name }, text: { stringValue: text },
      link: { stringValue: link }, at: { integerValue: String(Date.now()) }, read: { booleanValue: false },
    } });
    if (!w.ok) throw new Error(`firestore-${w.status}`);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('event failed', e instanceof Error ? e.message : '');
    res.status(500).json({ error: 'Could not send the notification.' });
  }
}
