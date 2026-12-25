// Voice messages in a chat. The audio is transcribed by OpenAI and the transcript is moderated BEFORE anything is stored.
// Only this server writes voice messages (the Firestore rules forbid it from the browser).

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



const DAILY_VOICE = 60;
async function countVoice(uid: string) {
  const day = new Date().toISOString().slice(0, 10);
  const id = `v_${uid}`;
  const d = await getDoc(`photoLimits/${id}`);
  const n = str(d?.fields?.day) === day ? Number(d?.fields?.n?.integerValue ?? 0) : 0;
  if (n >= DAILY_VOICE) throw new Error('rate');
  const now = Date.now();
  if (now - Number(d?.fields?.last?.integerValue ?? 0) < 60_000) throw new Error('fast'); // one voice message per minute per person
  const w = await fs('PATCH', `/photoLimits/${id}`, { fields: { day: { stringValue: day }, n: { integerValue: String(n + 1) }, last: { integerValue: String(now) } } });
  if (!w.ok) throw new Error(`firestore-limit-${w.status}`);
}

async function transcribe(buf: Buffer, mime: string): Promise<string> {
  const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'webm';
  // Groq has a free tier (no card) and an OpenAI-compatible endpoint; OpenAI is the paid fallback.
  const providers: { url: string; key?: string; models: string[] }[] = [
    { url: 'https://api.groq.com/openai/v1/audio/transcriptions', key: process.env.GROQ_API_KEY, models: ['whisper-large-v3-turbo'] },
    { url: 'https://api.openai.com/v1/audio/transcriptions', key: process.env.OPENAI_API_KEY, models: ['gpt-4o-mini-transcribe', 'whisper-1'] },
  ];
  let last = 0; let tried = false;
  for (const p of providers) {
    if (!p.key) continue;
    for (const model of p.models) {
      tried = true;
      const form = new FormData();
      form.append('model', model);
      form.append('file', new Blob([buf as unknown as BlobPart], { type: mime }), `voice.${ext}`);
      const r = await fetch(p.url, { method: 'POST', headers: { authorization: `Bearer ${p.key}` }, body: form });
      if (r.ok) return String(((await r.json()) as { text?: string }).text ?? '');
      last = r.status;
      console.error('transcribe failed', new URL(p.url).host, model, r.status, (await r.text().catch(() => '')).slice(0, 300));
    }
  }
  if (!tried) throw new Error('moderation-unavailable');
  throw new Error(`transcribe-${last}`);
}

export const maxDuration = 30;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Voice messages are not set up yet.' }); return; }
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const audio = String(req.body?.audio ?? '');
  const to = String(req.body?.to ?? '');
  const dur = Number(req.body?.dur);
  const m = audio.match(/^data:[^,]{0,120}?;base64,([A-Za-z0-9+/=]+)$/);
  if (!token || !m || audio.length > 700_000 || !(dur >= 1 && dur <= 60) || !/^[A-Za-z0-9]{10,60}$/.test(to)) {
    const why = !m ? `format ${audio.slice(0, 40).replace(/[A-Za-z0-9+/=]{20,}$/, '')}` : audio.length > 700_000 ? 'size' : !(dur >= 1 && dur <= 60) ? 'duration' : 'recipient';
    res.status(400).json({ error: `Invalid voice message (${why}).` }); return;
  }
  const buf = Buffer.from(m[1], 'base64');
  const box = buf.subarray(4, 8).toString('latin1');
  const isWebm = ['1a45dfa3', '18538067', '1f43b675', '1c53bb6b', '1549a966', '1654ae6b'].includes(buf.subarray(0, 4).toString('hex'));
  const isMp4 = ['ftyp', 'styp', 'moof', 'moov', 'mdat', 'free', 'skip', 'wide'].includes(box);
  const isOgg = buf.subarray(0, 4).toString('latin1') === 'OggS';
  const isWav = buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WAVE';
  const isMp3 = buf.subarray(0, 3).toString('latin1') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  const mime = isMp4 ? 'audio/mp4' : isOgg ? 'audio/ogg' : isWav ? 'audio/wav' : isMp3 ? 'audio/mpeg' : 'audio/webm';
  if (!(isWebm || isMp4 || isOgg || isWav || isMp3)) {
    console.error('voice bad header', buf.subarray(0, 12).toString('hex'), String(audio.slice(0, 60)));
    res.status(400).json({ error: `This is not a valid recording (${buf.subarray(0, 8).toString('hex')}).` }); return;
  }

  try {
    const who = await verifyToken(token);
    if (!who) { res.status(401).json({ error: 'Please sign in again.' }); return; }
    if (!who.verified) { res.status(403).json({ error: 'Please verify your email address before sending voice messages.' }); return; }
    const uid = who.uid;
    if (to === uid) { res.status(400).json({ error: 'Bad request.' }); return; }
    const chatId = [uid, to].sort().join('_');
    const [chat, me, other, mine, theirs] = await Promise.all([getDoc(`chats/${chatId}`), getDoc(`users/${uid}`), getDoc(`users/${to}`), getDoc(`private/${uid}`), getDoc(`private/${to}`)]);
    const list = (d: FsDoc | null, f: string) => (d?.fields?.[f]?.arrayValue?.values ?? []).map(str);
    if (!other || [...list(other, 'blocked'), ...list(theirs, 'blocked')].includes(uid) || [...list(me, 'blocked'), ...list(mine, 'blocked')].includes(to)) { res.status(403).json({ error: 'You cannot send a voice message to this person.' }); return; }
    // Only in an open conversation: a request must be accepted first, and a new one needs friends on both sides.
    if (chat ? !!chat.fields?.status : !(list(me, 'friends').includes(to) && list(other, 'friends').includes(uid))) { res.status(403).json({ error: 'Photos and voice messages are for friends who added you back, or once your request is accepted.' }); return; }
    await countVoice(uid);
    const text = (await transcribe(buf, mime)).trim();
    // Anything doubtful is refused: nobody reviews audio, so there is no "keep for review" path here.
    if (text && (await moderate([text.slice(0, 4000)])).v !== 'ok') {
      res.status(422).json({ error: 'This voice message was refused by the automatic safety check. See the Community rules.' }); return;
    }
    const now = Date.now();
    const w = await fs('POST', `/chats/${chatId}/messages`, { fields: {
      from: { stringValue: uid }, text: { stringValue: '' }, audio: { stringValue: `data:${mime};base64,${m[1]}` }, dur: { integerValue: String(Math.round(dur)) }, createdAt: { integerValue: String(now) },
    } });
    if (!w.ok) throw new Error(`firestore-message-${w.status}`);
    const mask = ['members', 'lastMessage', 'lastAt', 'lastFrom'].map(f => `updateMask.fieldPaths=${f}`).join('&');
    const c = await fs('PATCH', `/chats/${chatId}?${mask}`, { fields: {
      members: { arrayValue: { values: [uid, to].sort().map(s => ({ stringValue: s })) } },
      lastMessage: { stringValue: '🎤 Voice message' }, lastAt: { integerValue: String(now) }, lastFrom: { stringValue: uid },
    } });
    if (!c.ok) throw new Error(`firestore-chat-${c.status}`);
    res.status(200).json({ ok: true, chatId });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'fast') { res.status(429).json({ error: 'One voice message per minute. Please wait a little.' }); return; }
    if (msg === 'rate') { res.status(429).json({ error: 'Daily voice message limit reached. Try again tomorrow.' }); return; }
    if (msg.startsWith('transcribe-')) { res.status(503).json({ error: 'The safety check is unavailable right now. Try again later.' }); return; }
    if (msg === 'moderation-unavailable') { res.status(503).json({ error: 'The safety check is unavailable right now. Try again later.' }); return; }
    console.error('voice failed', msg);
    res.status(500).json({ error: 'Could not send the voice message.' });
  }
}
