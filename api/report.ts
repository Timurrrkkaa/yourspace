// Reports a community photo. Three different reporters hide it (the image data is erased).
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const HIDE_AT = 3;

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Not set up yet.' }); return; }
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const postId = String(req.body?.postId ?? '');
  if (!token || !/^[A-Za-z0-9]{10,40}$/.test(postId)) { res.status(400).json({ error: 'Bad request' }); return; }

  try {
    const { auth, db } = admin();
    const uid = (await auth.verifyIdToken(token)).uid;
    const postRef = db.doc(`posts/${postId}`);
    const repRef = db.doc(`postReports/${postId}`);
    const hidden = await db.runTransaction(async tx => {
      const [post, rep] = await Promise.all([tx.get(postRef), tx.get(repRef)]);
      if (!post.exists || post.get('authorId') === uid) return false;
      const who: string[] = rep.exists ? (rep.get('by') as string[]) : [];
      if (who.includes(uid)) return post.get('status') !== 'approved';
      const n = who.length + 1;
      tx.set(repRef, { by: FieldValue.arrayUnion(uid) }, { merge: true });
      if (n >= HIDE_AT) { tx.update(postRef, { reportCount: n, status: 'hidden', img: null }); return true; }
      tx.update(postRef, { reportCount: n });
      return false;
    });
    res.status(200).json({ hidden });
  } catch (e) {
    console.error('report failed', e instanceof Error ? e.message : e);
    res.status(500).json({ error: 'Could not send the report.', detail: (e instanceof Error ? e.message : '').slice(0, 160) });
  }
}
