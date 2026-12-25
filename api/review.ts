// Moderator tools: list doubtful/reported posts, approve, reject, remove. Only the account ids in ADMIN_UIDS can use it.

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

const admins = () => (process.env.ADMIN_UIDS ?? '').split(',').map(s => s.trim()).filter(Boolean);
const id = (v: unknown) => (/^[A-Za-z0-9]{10,40}$/.test(String(v)) ? String(v) : '');
const del = (path: string) => fs('DELETE', path);

/** Who did what, and when (server only): kept to answer complaints. */
async function record(by: string, action: string, postId: string, authorId: string) {
  const w = await fs('POST', '/modlog', { fields: {
    by: { stringValue: by }, action: { stringValue: action }, postId: { stringValue: postId }, authorId: { stringValue: authorId }, at: { integerValue: String(Date.now()) },
  } });
  if (!w.ok) console.error('modlog failed', w.status);
}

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
  const action = String(req.body?.action ?? '');
  try {
    const who = token ? await verifyToken(token) : null;
    if (!who) { res.status(401).json({ error: 'Please sign in again.' }); return; }
    if (!admins().includes(who.uid)) { res.status(403).json({ error: 'Moderators only.' }); return; }

    if (action === 'list') {
      const q = await fs('POST', ':runQuery', { structuredQuery: { from: [{ collectionId: 'reviews' }], limit: 12 } });
      if (!q.ok) throw new Error(`firestore-query-${q.status}`);
      const items = ((await q.json()) as { document?: FsDoc }[]).flatMap(x => {
        const d = x.document; if (!d?.fields) return [];
        const f = d.fields;
        return [{ id: String(d.name).split('/').pop(), kind: str(f.kind), authorId: str(f.authorId), author: str(f.authorUsername), caption: str(f.caption), cat: str(f.cat), img: str(f.img), scores: str(f.scores), createdAt: Number(f.createdAt?.integerValue ?? 0) }];
      });
      res.status(200).json({ items }); return;
    }

    if (action === 'remove') { // delete any post (and its reports / review copy)
      const pid = id(req.body?.postId); if (!pid) { res.status(400).json({ error: 'Bad request' }); return; }
      const found = await getDoc(`posts/${pid}`);
      const author = str(found?.fields?.authorId);
      await Promise.all([del(`/posts/${pid}`), del(`/postReports/${pid}`), del(`/reviews/${pid}`)]);
      if (found) {
        await record(who.uid, 'remove', pid, author);
        if (author !== who.uid) await tellAuthor(author, 'removed', pid, 'Your photo was removed by a moderator because it breaks the Community rules.');
      }
      res.status(200).json({ ok: true }); return;
    }

    const rid = id(req.body?.id);
    if (!rid || (action !== 'approve' && action !== 'reject')) { res.status(400).json({ error: 'Bad request' }); return; }
    const rv = await getDoc(`reviews/${rid}`);
    if (!rv?.fields) { res.status(404).json({ error: 'Already handled.' }); return; }
    const kind = str(rv.fields.kind);
    const { kind: _k, scores: _s, ...post } = rv.fields; void _k; void _s;

    if (action === 'approve') {
      const w = kind === 'reported'
        ? await fs('PATCH', `/posts/${rid}`, { fields: { ...post, status: { stringValue: 'approved' }, reportCount: { integerValue: '0' }, cleared: { booleanValue: true } } })
        : await fs('POST', '/posts', { fields: { ...post, status: { stringValue: 'approved' }, reportCount: { integerValue: '0' }, createdAt: { integerValue: String(Date.now()) } } });
      if (!w.ok) throw new Error(`firestore-approve-${w.status}`);
      if (kind === 'reported') await del(`/postReports/${rid}`);
    } else if (kind === 'reported') {
      await Promise.all([del(`/posts/${rid}`), del(`/postReports/${rid}`)]);
    }
    await del(`/reviews/${rid}`);
    const author = str(rv.fields.authorId);
    await record(who.uid, `${action} ${kind}`, rid, author);
    if (action === 'approve') await tellAuthor(author, 'restored', rid, kind === 'reported' ? 'Your photo was restored by a moderator.' : 'Your photo was approved and published.');
    else await tellAuthor(author, 'removed', rid, kind === 'reported' ? 'Your photo was removed by a moderator because it breaks the Community rules.' : 'Your photo was not published: a moderator found that it breaks the Community rules.');
    res.status(200).json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    console.error('review failed', msg);
    res.status(500).json({ error: 'Could not complete the action.', detail: msg.slice(0, 160) });
  }
}
