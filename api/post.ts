// Publishes a community photo. The image is checked by OpenAI's free moderation model BEFORE it is
// written to Firestore, and only this server (service account) can create posts: the Firestore rules
// forbid creating them from the browser, so the check cannot be skipped.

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

const CATS = ['Lifestyle', 'Motivation', 'Business', 'Technology', 'Travel', 'Sports', 'Culture', 'Education', 'Photography', 'Personal development'];
const MAX_IMAGE_CHARS = 450_000;
const MAX_PER_DAY = 10;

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

/** Checks the photo and the caption (together, then the text alone). Fails closed if the check cannot run. */
async function checkPost(image: string, caption: string): Promise<{ v: Verdict; top: string }> {
  const parts: { v: Verdict; top: string }[] = [await moderate(caption ? [{ type: 'image_url', image_url: { url: image } }, { type: 'text', text: caption }] : [{ type: 'image_url', image_url: { url: image } }])];
  if (caption) parts.push(await moderate([{ type: 'text', text: caption }]));
  return parts.reduce((w, c) => (RANK[c.v] > RANK[w.v] ? c : w));
}

const MAX_PENDING = 5;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ code: 'not-configured', error: 'Publishing is not set up yet.' }); return; }

  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const image = String(req.body?.image ?? '');
  const caption = String(req.body?.caption ?? '').trim().slice(0, 140);
  const cat = String(req.body?.cat ?? '');
  const ratio = Number(req.body?.ratio);
  if (!token || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > MAX_IMAGE_CHARS || !CATS.includes(cat) || !(ratio > 0.3 && ratio < 3)) {
    res.status(400).json({ code: 'bad-request', error: 'Invalid photo or category.' }); return;
  }

  const head = Buffer.from(image.slice('data:image/jpeg;base64,'.length, 'data:image/jpeg;base64,'.length + 40), 'base64');
  if (!(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) { res.status(400).json({ code: 'bad-request', error: 'This file is not a valid JPEG photo.' }); return; }

  if (/(https?:\/\/|www\.)/i.test(caption) || /\+?\d[\d .-]{8,}\d/.test(caption)) {
    res.status(422).json({ code: 'refused', error: 'Captions cannot contain links or phone numbers (anti-spam rule).' }); return;
  }

  try {
    const who = await verifyToken(token);
    if (!who) { res.status(401).json({ code: 'auth', error: 'Please sign in again.' }); return; }
    if (!who.verified) { res.status(403).json({ code: 'unverified', error: 'Please verify your email address first (check your inbox), then try again.' }); return; }
    const uid = who.uid;

    // Rate limit: how many photos in the last 24 h?
    const q = await fs('POST', ':runQuery', { structuredQuery: {
      from: [{ collectionId: 'posts' }],
      where: { fieldFilter: { field: { fieldPath: 'authorId' }, op: 'EQUAL', value: { stringValue: uid } } },
      select: { fields: [{ fieldPath: 'createdAt' }] }, limit: 50,
    } });
    if (!q.ok) throw new Error(`firestore-query-${q.status}`);
    const since = Date.now() - 86_400_000;
    const recent = ((await q.json()) as { document?: FsDoc }[]).filter(x => Number(x.document?.fields?.createdAt?.integerValue ?? 0) > since).length;
    if (recent >= MAX_PER_DAY) { res.status(429).json({ code: 'rate', error: `Limit reached: ${MAX_PER_DAY} photos per day.` }); return; }

    const user = await getDoc(`users/${uid}`);
    if (!user) { res.status(403).json({ code: 'no-profile', error: 'Finish creating your profile first.' }); return; }

    const verdict = await checkPost(image, caption);
    if (verdict.v === 'refuse') {
      res.status(422).json({ code: 'refused', error: 'This post was refused by the automatic safety check. See the Community rules: no nudity, graphic violence, self-harm, hate or harassment.' }); return;
    }

    const base = {
      authorId: { stringValue: uid }, authorName: { stringValue: str(user.fields?.name) }, authorUsername: { stringValue: str(user.fields?.username) },
      img: { stringValue: image }, ratio: { doubleValue: ratio }, caption: { stringValue: caption }, cat: { stringValue: cat },
      createdAt: { integerValue: String(Date.now()) },
    };

    if (verdict.v === 'review') {
      // Doubtful: not published. Kept in "reviews" (server only) until a moderator approves or rejects it.
      const mine = await fs('POST', ':runQuery', { structuredQuery: {
        from: [{ collectionId: 'reviews' }],
        where: { fieldFilter: { field: { fieldPath: 'authorId' }, op: 'EQUAL', value: { stringValue: uid } } },
        select: { fields: [{ fieldPath: 'kind' }] }, limit: 50,
      } });
      if (!mine.ok) throw new Error(`firestore-query-${mine.status}`);
      const pending = ((await mine.json()) as { document?: FsDoc }[]).filter(x => str(x.document?.fields?.kind) === 'pending').length;
      if (pending >= MAX_PENDING) { res.status(429).json({ code: 'rate', error: 'You already have photos waiting for review. Please wait for a decision.' }); return; }
      const rv = await fs('POST', '/reviews', { fields: { ...base, kind: { stringValue: 'pending' }, scores: { stringValue: verdict.top } } });
      if (!rv.ok) throw new Error(`firestore-review-${rv.status}`);
      res.status(202).json({ pending: true }); return;
    }

    const created = await fs('POST', '/posts', { fields: { ...base, status: { stringValue: 'approved' }, reportCount: { integerValue: '0' } } });
    if (!created.ok) throw new Error(`firestore-create-${created.status}`);
    res.status(200).json({ id: String(((await created.json()) as FsDoc).name ?? '').split('/').pop() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'moderation-unavailable') { res.status(503).json({ code: 'moderation', error: 'The safety check is unavailable right now. Please try again later.' }); return; }
    console.error('post failed', msg);
    res.status(500).json({ code: 'server', error: 'Could not publish the photo.', detail: msg.slice(0, 160) });
  }
}
