// Moderated image uploads that are not feed posts: profile photos ("avatar") and photos sent in a chat ("chat").
// The image is checked by OpenAI moderation BEFORE it is stored. Only this server writes the approved copy, and the
// Firestore rules only accept a profile photo that matches it / forbid image messages from the browser.

import { createHash, createSign } from 'node:crypto';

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


const DAILY_IMAGES = 40;
const verdictOk = (v: { v: Verdict }) => v.v === 'ok';

/** Counts this user's moderated uploads today (server-only doc). Throws a coded error over the limit. */
async function countUpload(uid: string) {
  const day = new Date().toISOString().slice(0, 10);
  const d = await getDoc(`photoLimits/${uid}`);
  const n = str(d?.fields?.day) === day ? Number(d?.fields?.n?.integerValue ?? 0) : 0;
  if (n >= DAILY_IMAGES) throw new Error('rate');
  const w = await fs('PATCH', `/photoLimits/${uid}`, { fields: { day: { stringValue: day }, n: { integerValue: String(n + 1) } } });
  if (!w.ok) throw new Error(`firestore-limit-${w.status}`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Photo upload is not set up yet.' }); return; }
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const kind = String(req.body?.kind ?? '');
  const image = String(req.body?.image ?? '');
  const max = kind === 'avatar' ? 150_000 : kind === 'board' ? 700_000 : 330_000;
  if (!token || (kind !== 'avatar' && kind !== 'chat' && kind !== 'board') || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > max) {
    res.status(400).json({ error: 'Invalid photo.' }); return;
  }
  const prefix = 'data:image/jpeg;base64,';
  const head = Buffer.from(image.slice(prefix.length, prefix.length + 40), 'base64');
  if (!(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) { res.status(400).json({ error: 'This file is not a valid JPEG photo.' }); return; }

  try {
    const who = await verifyToken(token);
    if (!who) { res.status(401).json({ error: 'Please sign in again.' }); return; }
    const uid = who.uid;

    if (kind === 'chat') {
      if (!who.verified) { res.status(403).json({ error: 'Please verify your email address before sending photos.' }); return; }
      const to = String(req.body?.to ?? '');
      const ratio = Number(req.body?.ratio);
      if (!/^[A-Za-z0-9]{10,60}$/.test(to) || to === uid || !(ratio > 0.3 && ratio < 3)) { res.status(400).json({ error: 'Bad request.' }); return; }
      const chatId = [uid, to].sort().join('_');
      const [chat, me, other, mine, theirs] = await Promise.all([getDoc(`chats/${chatId}`), getDoc(`users/${uid}`), getDoc(`users/${to}`), getDoc(`private/${uid}`), getDoc(`private/${to}`)]);
      const list = (d: FsDoc | null, f: string) => (d?.fields?.[f]?.arrayValue?.values ?? []).map(str);
      if (!other || [...list(other, 'blocked'), ...list(theirs, 'blocked')].includes(uid) || [...list(me, 'blocked'), ...list(mine, 'blocked')].includes(to)) { res.status(403).json({ error: 'You cannot send a photo to this person.' }); return; }
      // Only in an open conversation: a request must be accepted first, and a new one needs friends on both sides.
      if (chat ? !!chat.fields?.status : !(list(me, 'friends').includes(to) && list(other, 'friends').includes(uid))) { res.status(403).json({ error: 'Photos and voice messages are for friends who added you back, or once your request is accepted.' }); return; }
      await countUpload(uid);
      if (!verdictOk(await moderate([{ type: 'image_url', image_url: { url: image } }]))) {
        res.status(422).json({ error: 'This photo was refused by the automatic safety check. See the Community rules.' }); return;
      }
      const now = Date.now();
      const m = await fs('POST', `/chats/${chatId}/messages`, { fields: {
        from: { stringValue: uid }, text: { stringValue: '' }, img: { stringValue: image }, ratio: { doubleValue: ratio }, createdAt: { integerValue: String(now) },
      } });
      if (!m.ok) throw new Error(`firestore-message-${m.status}`);
      const mask = ['members', 'lastMessage', 'lastAt', 'lastFrom'].map(f => `updateMask.fieldPaths=${f}`).join('&');
      const c = await fs('PATCH', `/chats/${chatId}?${mask}`, { fields: {
        members: { arrayValue: { values: [uid, to].sort().map(s => ({ stringValue: s })) } },
        lastMessage: { stringValue: '📷 Photo' }, lastAt: { integerValue: String(now) }, lastFrom: { stringValue: uid },
      } });
      if (!c.ok) throw new Error(`firestore-chat-${c.status}`);
      res.status(200).json({ ok: true, chatId }); return;
    }

    // Board photo: the rules accept an uploaded picture only if its fingerprint is in "approved" (server only).
    if (kind === 'board') {
      const print = createHash('sha256').update(image).digest('hex');
      if (await getDoc(`approved/${print}`)) { res.status(200).json({ ok: true }); return; }
      await countUpload(uid);
      if (!verdictOk(await moderate([{ type: 'image_url', image_url: { url: image } }]))) {
        res.status(422).json({ error: 'This photo was refused by the automatic safety check. See the Community rules.' }); return;
      }
      const a = await fs('PATCH', `/approved/${print}`, { fields: { at: { integerValue: String(Date.now()) } } });
      if (!a.ok) throw new Error(`firestore-approved-${a.status}`);
      res.status(200).json({ ok: true }); return;
    }

    // Profile photo: approved copy stored in avatars/{uid}; the rules only accept this exact image as the profile photo.
    await countUpload(uid);
    if (!verdictOk(await moderate([{ type: 'image_url', image_url: { url: image } }]))) {
      res.status(422).json({ error: 'This profile photo was refused by the automatic safety check. Please choose another one.' }); return;
    }
    const w = await fs('PATCH', `/avatars/${uid}`, { fields: { img: { stringValue: image }, at: { integerValue: String(Date.now()) } } });
    if (!w.ok) throw new Error(`firestore-avatar-${w.status}`);
    res.status(200).json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'moderation-unavailable') { res.status(503).json({ error: 'The safety check is unavailable right now. Please try again later.' }); return; }
    if (msg === 'rate') { res.status(429).json({ error: `Limit reached: ${DAILY_IMAGES} photos per day.` }); return; }
    console.error('photo failed', msg);
    res.status(500).json({ error: 'Could not upload the photo.' });
  }
}
