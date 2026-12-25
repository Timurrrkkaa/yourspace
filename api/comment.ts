// Comments on community photos. The text is checked by OpenAI moderation before it is stored; only this server can
// create a comment (the Firestore rules forbid it from the browser).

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

type ModResult = { flagged?: boolean; category_scores?: Record<string, number> };
type Verdict = 'ok' | 'review' | 'refuse';
const RANK: Record<Verdict, number> = { ok: 0, review: 1, refuse: 2 };

function judge(x: ModResult): { v: Verdict; top: string } {
  const s = x.category_scores ?? {};
  const g = (k: string) => s[k] ?? 0;
  const selfHarm = Math.max(g('self-harm'), g('self-harm/intent'), g('self-harm/instructions'));
  // Clear violations: refused straight away.
  const refuse = g('sexual/minors') >= 0.05 || g('sexual') >= 0.6 || g('violence/graphic') >= 0.6 || selfHarm >= 0.6
    || g('hate') >= 0.6 || g('hate/threatening') >= 0.3 || g('harassment/threatening') >= 0.5 || g('illicit/violent') >= 0.6;
  // Doubtful: kept private until a human decides.
  const doubt = !!x.flagged || g('sexual') >= 0.2 || g('violence/graphic') >= 0.2 || g('violence') >= 0.5 || selfHarm >= 0.2
    || g('hate') >= 0.2 || g('harassment') >= 0.5 || g('illicit') >= 0.5;
  const top = Object.entries(s).sort((m, n) => n[1] - m[1]).slice(0, 3).map(([k, n]) => `${k}=${n.toFixed(2)}`).join(', ');
  return { v: refuse ? 'refuse' : doubt ? 'review' : 'ok', top };
}

async function moderate(input: unknown[]): Promise<{ v: Verdict; top: string }> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('moderation-unavailable');
  const r = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: 'omni-moderation-latest', input }),
  });
  if (!r.ok) throw new Error('moderation-unavailable');
  const results = ((await r.json()) as { results?: ModResult[] }).results ?? [];
  if (!results.length) throw new Error('moderation-unavailable');
  return results.map(judge).reduce((w, c) => (RANK[c.v] > RANK[w.v] ? c : w));
}


const DAILY_COMMENTS = 40;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Comments are not set up yet.' }); return; }
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const postId = String(req.body?.postId ?? '');
  const text = String(req.body?.text ?? '').replace(/\s+/g, ' ').trim();
  if (!token || !/^[A-Za-z0-9]{10,40}$/.test(postId) || text.length < 1 || text.length > 300) { res.status(400).json({ error: 'Write a comment of 1 to 300 characters.' }); return; }
  if (/(https?:\/\/|www\.)/i.test(text) || /\+?\d[\d .-]{8,}\d/.test(text)) {
    res.status(422).json({ error: 'Comments cannot contain links or phone numbers (anti-spam rule).' }); return;
  }
  try {
    const who = await verifyToken(token);
    if (!who) { res.status(401).json({ error: 'Please sign in again.' }); return; }
    if (!who.verified) { res.status(403).json({ error: 'Please verify your email address before commenting.' }); return; }
    const uid = who.uid;

    const post = await getDoc(`posts/${postId}`);
    if (!post?.fields || str(post.fields.status) !== 'approved') { res.status(404).json({ error: 'This photo is no longer available.' }); return; }
    const [me, author, secret] = await Promise.all([getDoc(`users/${uid}`), getDoc(`users/${str(post.fields.authorId)}`), getDoc(`private/${str(post.fields.authorId)}`)]);
    const blocked = [author, secret].flatMap(d => d?.fields?.blocked?.arrayValue?.values ?? []).map(str);
    if (blocked.includes(uid)) { res.status(403).json({ error: 'You cannot comment on this photo.' }); return; }

    const day = new Date().toISOString().slice(0, 10);
    const lim = await getDoc(`commentLimits/${uid}`);
    const n = str(lim?.fields?.day) === day ? Number(lim?.fields?.n?.integerValue ?? 0) : 0;
    if (n >= DAILY_COMMENTS) { res.status(429).json({ error: `Limit reached: ${DAILY_COMMENTS} comments per day.` }); return; }

    const verdict = await moderate([{ type: 'text', text }]);
    if (verdict.v !== 'ok') { res.status(422).json({ error: 'This comment was refused by the automatic safety check. Please keep it kind (see the Community rules).' }); return; }

    await fs('PATCH', `/commentLimits/${uid}`, { fields: { day: { stringValue: day }, n: { integerValue: String(n + 1) } } });
    const w = await fs('POST', `/posts/${postId}/comments`, { fields: {
      authorId: { stringValue: uid }, authorName: { stringValue: str(me?.fields?.name) }, authorUsername: { stringValue: str(me?.fields?.username) },
      text: { stringValue: text }, createdAt: { integerValue: String(Date.now()) },
    } });
    if (!w.ok) throw new Error(`firestore-comment-${w.status}`);
    // Tell the photo's author (best effort; never blocks the comment).
    const authorId = str(post.fields.authorId);
    if (authorId && authorId !== uid) {
      try {
        const cid = String(((await w.json()) as { name?: string }).name ?? '').split('/').pop() || String(Date.now());
        await fs('PATCH', `/notifs/${authorId}/items/comment_${cid}`, { fields: {
          type: { stringValue: 'comment' }, fromId: { stringValue: uid }, fromName: { stringValue: str(me?.fields?.name).slice(0, 60) },
          text: { stringValue: `${str(me?.fields?.name).slice(0, 40) || 'Someone'} commented on your photo: ${text.slice(0, 80)}` },
          link: { stringValue: 'feed' }, at: { integerValue: String(Date.now()) }, read: { booleanValue: false },
        } });
      } catch { /* ignore */ }
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'moderation-unavailable') { res.status(503).json({ error: 'The safety check is unavailable right now. Please try again later.' }); return; }
    console.error('comment failed', msg);
    res.status(500).json({ error: 'Could not post the comment.', detail: msg.slice(0, 160) });
  }
}
