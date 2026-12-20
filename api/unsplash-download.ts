// Unsplash API terms: tell Unsplash when a photo is used (here: saved to a board). The access key stays on the server.

const API_KEY = process.env.VITE_FIREBASE_API_KEY ?? '';

async function signedIn(token: string): Promise<boolean> {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  return r.ok;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  const key = process.env.UNSPLASH_ACCESS_KEY;
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const url = String(req.body?.url ?? '');
  if (!key || !token || !/^https:\/\/api\.unsplash\.com\/photos\/[A-Za-z0-9_-]+\/download(\?[A-Za-z0-9_=&%.-]*)?$/.test(url)) { res.status(200).json({ ok: false }); return; }
  try {
    if (!(await signedIn(token))) { res.status(401).json({ ok: false }); return; }
    const response = await fetch(url, { headers: { authorization: `Client-ID ${key}`, 'accept-version': 'v1' } });
    console.log('Unsplash download status:', response.status);
    if (!response.ok) { res.status(502).json({ ok: false }); return; }
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Unsplash error:', error instanceof Error ? error.message : error);
    res.status(500).json({ ok: false });
  }
}
