// Three jobs, in one file because the free Vercel plan allows 12 server functions:
// in-app notifications (only this server writes them, for events it can verify), erasing an account,
// and the moderator's backup.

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

type FsValue = { stringValue?: string; integerValue?: string; doubleValue?: number; nullValue?: null; arrayValue?: { values?: FsValue[] }; mapValue?: { fields?: Record<string, FsValue> } };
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

// ---- Delete account: everything a person left anywhere. Safe to run again if it stops half-way. ----
const TIME_BUDGET = 45_000;
export const config = { maxDuration: 60 };

const root = () => `projects/${serviceAccount().projectId}/databases/(default)/documents`;
const full = (path: string) => `${root()}/${path}`;
const idOf = (d: FsDoc) => String(d.name).split('/').pop() ?? '';
const relative = (d: FsDoc) => String(d.name).slice(root().length + 1);
type Write = Record<string, unknown>;

async function commit(writes: Write[]) {
  for (let i = 0; i < writes.length; i += 300) {
    const r = await fs('POST', ':commit', { writes: writes.slice(i, i + 300) });
    if (!r.ok) throw new Error(`firestore-commit-${r.status}`);
  }
}
const remove = (paths: string[]) => commit(paths.map(p => ({ delete: full(p) })));
const dropFromArrays = (path: string, fields: string[], uid: string): Write => ({
  transform: { document: full(path), fieldTransforms: fields.map(fieldPath => ({ fieldPath, removeAllFromArray: { values: [{ stringValue: uid }] } })) },
});

/** Every document of a collection, asking only for the fields that are needed (photos and audio stay on the server). */
async function list(path: string, fields: string[]): Promise<FsDoc[]> {
  const out: FsDoc[] = [];
  const mask = (fields.length ? fields : ['__name__']).map(f => `mask.fieldPaths=${f}`).join('&');
  let page = '';
  do {
    const r = await fs('GET', `/${path}?pageSize=300&${mask}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
    if (!r.ok) throw new Error(`firestore-list-${r.status}`);
    const j = (await r.json()) as { documents?: FsDoc[]; nextPageToken?: string };
    out.push(...(j.documents ?? []));
    page = j.nextPageToken ?? '';
  } while (page);
  return out;
}

async function where(parent: string, collectionId: string, field: string, value: string, op = 'EQUAL'): Promise<FsDoc[]> {
  const r = await fs('POST', `${parent ? `/${parent}` : ''}:runQuery`, { structuredQuery: {
    from: [{ collectionId }], select: { fields: [{ fieldPath: '__name__' }] },
    where: { fieldFilter: { field: { fieldPath: field }, op, value: { stringValue: value } } },
  } });
  if (!r.ok) throw new Error(`firestore-query-${r.status}`);
  return ((await r.json()) as { document?: FsDoc }[]).flatMap(x => (x.document ? [x.document] : []));
}

/** True when everything is gone; false when time ran out and the app should call again. */
async function eraseAccount(uid: string, deadline: number): Promise<boolean> {
  const late = () => Date.now() > deadline;
  const key = `\`${uid}\``;

  // Conversations: their messages, voice notes and photos, quotes of them, reactions and read marks.
  for (const chat of await where('', 'chats', 'members', uid, 'ARRAY_CONTAINS')) {
    if (late()) return false;
    const path = relative(chat);
    const writes: Write[] = [];
    for (const m of await list(`${path}/messages`, ['from', 'replyTo', 'reactions'])) {
      const f = m.fields ?? {};
      if (str(f.from) === uid) { writes.push({ delete: m.name }); continue; }
      const gone = [
        ...(str(f.replyTo?.mapValue?.fields?.from) === uid ? ['replyTo'] : []),
        ...(f.reactions?.mapValue?.fields?.[uid] ? [`reactions.${key}`] : []),
      ];
      if (gone.length) writes.push({ update: { name: m.name, fields: {} }, updateMask: { fieldPaths: gone } });
    }
    const info = await getDoc(path);
    const mine = str(info?.fields?.lastFrom) === uid;
    writes.push({
      update: { name: chat.name, fields: mine ? { lastMessage: { stringValue: '' } } : {} },
      updateMask: { fieldPaths: [`reads.${key}`, `typing.${key}`, ...(mine ? ['lastMessage'] : [])] },
    });
    await commit(writes);
  }

  // Shared photos (with their likes and comments), then likes and comments left on other people's photos.
  for (const post of await list('posts', ['authorId'])) {
    if (late()) return false;
    const path = relative(post), id = idOf(post);
    if (str(post.fields?.authorId) === uid) {
      const below = [...await list(`${path}/likes`, []), ...await list(`${path}/comments`, [])].map(relative);
      await remove([...below, `postReports/${id}`, `reviews/${id}`, path]);
    } else {
      const gone = (await where(path, 'comments', 'authorId', uid)).map(relative);
      if (await getDoc(`${path}/likes/${uid}`)) gone.push(`${path}/likes/${uid}`);
      await remove(gone);
    }
  }
  await remove((await where('', 'reviews', 'authorId', uid)).map(relative));

  // Boards: their own disappear; on other people's, they leave and their comments go.
  for (const board of await list('boards', ['ownerId', 'collaborators'])) {
    if (late()) return false;
    const path = relative(board);
    const own = str(board.fields?.ownerId) === uid;
    const gone: string[] = [];
    for (const pin of await list(`${path}/pins`, [])) {
      const comments = own ? await list(`${relative(pin)}/comments`, []) : await where(relative(pin), 'comments', 'authorId', uid);
      gone.push(...comments.map(relative), ...(own ? [relative(pin)] : []));
    }
    await remove(own ? [...gone, path] : gone);
    if (!own && strs(board.fields?.collaborators).includes(uid)) await commit([dropFromArrays(path, ['collaborators'], uid)]);
  }

  // Other people: friend and block lists, and the notifications this person caused.
  for (const person of await list('users', ['friends', 'blocked'])) {
    if (late()) return false;
    const other = idOf(person);
    if (other === uid) continue;
    if (strs(person.fields?.friends).includes(uid) || strs(person.fields?.blocked).includes(uid)) await commit([dropFromArrays(`users/${other}`, ['friends', 'blocked'], uid)]);
    await remove((await where(`notifs/${other}`, 'items', 'fromId', uid)).map(relative));
  }
  for (const secret of await list('private', ['blocked'])) {
    if (late()) return false;
    if (idOf(secret) !== uid && strs(secret.fields?.blocked).includes(uid)) await commit([dropFromArrays(relative(secret), ['blocked'], uid)]);
  }

  // Their own records, the profile last so that an interrupted run can be started again.
  const me = await getDoc(`users/${uid}`);
  const username = str(me?.fields?.username);
  const name = username ? await getDoc(`usernames/${username}`) : null;
  await remove([
    ...(await list(`notifs/${uid}/items`, [])).map(relative),
    ...(await where('', 'userReports', 'by', uid)).map(relative),
    ...(str(name?.fields?.uid) === uid ? [`usernames/${username}`] : []),
    `pushSubs/${uid}`, `presence/${uid}`, `lastSeen/${uid}`, `avatars/${uid}`,
    `photoLimits/${uid}`, `photoLimits/v_${uid}`, `photoLimits/r_${uid}`, `commentLimits/${uid}`, `users/${uid}`, `private/${uid}`,
  ]);
  return true;
}

// ---- Backup, for the moderator only: profiles, usernames, boards, their items and shared photos. Never messages. ----
type Cursor = { step: number; page: string; boards: string[] };
const STEPS = ['users', 'private', 'usernames', 'posts', 'modlog', 'boards'];

/** One small slice at a time (a server answer is limited in size and documents may carry pictures). */
async function backupSlice(c: Cursor): Promise<{ docs: { path: string; fields: unknown }[]; next: Cursor | null }> {
  const pins = c.step >= STEPS.length;
  if (pins && !c.boards.length) return { docs: [], next: null };
  const path = pins ? `boards/${c.boards[0]}/pins` : STEPS[c.step];
  const r = await fs('GET', `/${path}?pageSize=4${c.page ? `&pageToken=${encodeURIComponent(c.page)}` : ''}`);
  if (!r.ok) throw new Error(`firestore-list-${r.status}`);
  const j = (await r.json()) as { documents?: FsDoc[]; nextPageToken?: string };
  const found = j.documents ?? [];
  const boards = path === 'boards' ? [...c.boards, ...found.map(idOf)] : c.boards;
  const next = j.nextPageToken ? { ...c, page: j.nextPageToken, boards }
    : pins ? { ...c, page: '', boards: boards.slice(1) }
    : { step: c.step + 1, page: '', boards };
  return { docs: found.map(d => ({ path: relative(d), fields: d.fields ?? {} })), next };
}

const isModerator = (uid: string) => (process.env.ADMIN_UIDS ?? '').split(',').map(s => s.trim()).includes(uid);

/** Erasing needs a password or Google confirmation made in the last few minutes. */
function signedInRecently(token: string) {
  try {
    const at = Number((JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { auth_time?: number }).auth_time);
    return Date.now() / 1000 - at < 600;
  } catch { return false; }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(503).json({ error: 'Not set up.' }); return; }
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const type = String(req.body?.type ?? '');
  const to = String(req.body?.to ?? '');
  const ref = String(req.body?.ref ?? '');
  if (type === 'backup') {
    try {
      const who = token ? await verifyToken(token) : null;
      if (!who || !isModerator(who.uid)) { res.status(403).json({ error: 'Moderators only.' }); return; }
      const c = (req.body?.cursor ?? {}) as Partial<Cursor>;
      const boards = Array.isArray(c.boards) ? c.boards.filter(id => /^[A-Za-z0-9_-]{1,60}$/.test(id)) : [];
      res.status(200).json(await backupSlice({ step: Number(c.step) || 0, page: String(c.page ?? ''), boards }));
    } catch (e) {
      console.error('backup failed', e instanceof Error ? e.message : '');
      res.status(500).json({ error: 'Could not make the backup.' });
    }
    return;
  }
  if (type === 'erase') {
    try {
      // The token is checked with Google first; only then is its sign-in time trusted.
      const who = token ? await verifyToken(token) : null;
      if (!who || !signedInRecently(token)) { res.status(401).json({ error: 'Please sign in again.' }); return; }
      res.status(200).json({ done: await eraseAccount(who.uid, Date.now() + TIME_BUDGET) });
    } catch (e) {
      console.error('erase failed', e instanceof Error ? e.message : '');
      res.status(500).json({ error: 'Could not delete the account. Try again.' });
    }
    return;
  }
  if (!token || !['friend', 'invite', 'like'].includes(type) || !/^[A-Za-z0-9]{10,60}$/.test(to) || (type !== 'friend' && !/^[A-Za-z0-9_-]{6,60}$/.test(ref))) { res.status(400).json({ error: 'Bad request.' }); return; }
  try {
    const who = await verifyToken(token);
    if (!who || who.uid === to) { res.status(401).json({ error: 'Please sign in again.' }); return; }
    const uid = who.uid;
    const [me, target, secret] = await Promise.all([getDoc(`users/${uid}`), getDoc(`users/${to}`), getDoc(`private/${to}`)]);
    if (!me || !target || [...strs(target.fields?.blocked), ...strs(secret?.fields?.blocked)].includes(uid)) { res.status(200).json({ ok: true }); return; } // silently nothing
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
