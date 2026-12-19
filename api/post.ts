// Publishes a community photo. The image is checked by OpenAI's free moderation model BEFORE it is
// written to Firestore, and only this server (service account) can create posts: the Firestore rules
// forbid creating them from the browser, so the check cannot be skipped.
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const CATS = ['Lifestyle', 'Motivation', 'Business', 'Technology', 'Travel', 'Sports', 'Culture', 'Education', 'Photography', 'Personal development'];
const MAX_IMAGE_CHARS = 450_000;
const MAX_PER_DAY = 10;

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

function admin() {
  if (!getApps().length) initializeApp({ credential: cert(serviceAccount()) });
  return { auth: getAuth(), db: getFirestore() };
}

type ModResult = { flagged?: boolean; category_scores?: Record<string, number> };

/** true = the content may be published. Fails closed if the check cannot run. */
async function passesModeration(image: string, caption: string): Promise<boolean> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('moderation-unavailable');
  const input: unknown[] = [{ type: 'image_url', image_url: { url: image } }];
  if (caption) input.push({ type: 'text', text: caption });
  const r = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: 'omni-moderation-latest', input }),
  });
  if (!r.ok) throw new Error('moderation-unavailable');
  const results = ((await r.json()) as { results?: ModResult[] }).results ?? [];
  if (!results.length) throw new Error('moderation-unavailable');
  return results.every(x => {
    const s = x.category_scores ?? {};
    return !x.flagged && (s['sexual'] ?? 0) < 0.35 && (s['violence/graphic'] ?? 0) < 0.4 && (s['self-harm'] ?? 0) < 0.4 && (s['sexual/minors'] ?? 0) < 0.05;
  });
}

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

  try {
    const { auth, db } = admin();
    const uid = (await auth.verifyIdToken(token)).uid;

    const mine = await db.collection('posts').where('authorId', '==', uid).select('createdAt').get();
    const since = Date.now() - 86_400_000;
    if (mine.docs.filter(d => (d.get('createdAt') as number) > since).length >= MAX_PER_DAY) {
      res.status(429).json({ code: 'rate', error: `Limit reached: ${MAX_PER_DAY} photos per day.` }); return;
    }

    const user = (await db.doc(`users/${uid}`).get()).data();
    if (!user) { res.status(403).json({ code: 'no-profile', error: 'Finish creating your profile first.' }); return; }

    if (!(await passesModeration(image, caption))) {
      res.status(422).json({ code: 'refused', error: 'This photo was refused by the automatic safety check. Posts must not contain nudity, graphic violence or self-harm.' }); return;
    }

    const ref = db.collection('posts').doc();
    await ref.set({
      authorId: uid, authorName: String(user.name ?? ''), authorUsername: String(user.username ?? ''),
      img: image, ratio, caption, cat, status: 'approved', reportCount: 0, createdAt: Date.now(), ts: FieldValue.serverTimestamp(),
    });
    res.status(200).json({ id: ref.id });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'moderation-unavailable') { res.status(503).json({ code: 'moderation', error: 'The safety check is unavailable right now. Please try again later.' }); return; }
    if (/id token|argument "idtoken"|auth\/|decoding/i.test(msg)) { res.status(401).json({ code: 'auth', error: 'Please sign in again.' }); return; }
    console.error('post failed', msg);
    res.status(500).json({ code: 'server', error: 'Could not publish the photo.', detail: msg.slice(0, 160) });
  }
}
