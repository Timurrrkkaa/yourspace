// Reports and moderator decisions, run against the local copy of the database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';

const EMULATOR = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'}`;
const ROOT = 'projects/demo-yourspace/databases/(default)/documents';
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
  project_id: 'demo-yourspace', client_email: 'test@demo-yourspace.invalid',
  private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
});
process.env.ADMIN_UIDS = 'boss';
process.env.VITE_CONTACT_EMAIL = 'help@example.com';

const real = globalThis.fetch;
let caller = 'r1';
const json = body => new Response(JSON.stringify(body), { status: 200 });
globalThis.fetch = (url, options) => {
  const u = String(url);
  if (u.startsWith('https://oauth2.googleapis.com/')) return json({ access_token: 'owner' });
  if (u.startsWith('https://identitytoolkit.googleapis.com/')) return json({ users: [{ localId: caller, emailVerified: true }] });
  return real(u.replace('https://firestore.googleapis.com', EMULATOR), options);
};
const { default: report } = await import('../../api/report.ts');
const { default: review } = await import('../../api/review.ts');

const api = (path, options = {}) => real(`${EMULATOR}/v1/${ROOT}${path}`, { ...options, headers: { authorization: 'Bearer owner', 'content-type': 'application/json' } });
const str = v => ({ stringValue: v });
const put = async (path, fields) => assert.ok((await api(`/${path}`, { method: 'PATCH', body: JSON.stringify({ fields }) })).ok, path);
const get = async path => { const r = await api(`/${path}`); return r.status === 404 ? null : (await r.json()).fields ?? {}; };

async function send(handler, who, body) {
  caller = who;
  const out = {};
  const res = { status(code) { out.status = code; return res; }, json(data) { out.body = data; }, end() {} };
  await handler({ method: 'POST', headers: { authorization: 'Bearer token' }, body }, res);
  return out;
}
const POST = 'photo00000001';
const photo = () => put(`posts/${POST}`, { authorId: str('author'), status: str('approved'), img: str('data:x'), reportCount: { integerValue: '0' } });

test('three reports hide a photo and tell its author; a restored photo stays up', async () => {
  await photo();
  for (const who of ['r1', 'r2']) assert.equal((await send(report, who, { postId: POST })).body.hidden, false);
  assert.equal((await send(report, 'r3', { postId: POST })).body.hidden, true);
  assert.match((await get(`notifs/author/items/hidden_${POST}`)).text.stringValue, /hidden.*help@example\.com/);

  assert.equal((await send(review, 'r1', { action: 'approve', id: POST })).status, 403);
  assert.equal((await send(review, 'boss', { action: 'approve', id: POST })).status, 200);
  assert.ok(await get(`notifs/author/items/restored_${POST}`));
  for (const who of ['r1', 'r2', 'r3', 'r4']) assert.equal((await send(report, who, { postId: POST })).body.hidden, false);
  assert.equal((await get(`posts/${POST}`)).status.stringValue, 'approved');
  const log = (await (await api('/modlog')).json()).documents;
  assert.ok(log.some(d => d.fields.by.stringValue === 'boss' && d.fields.postId.stringValue === POST));

  assert.equal((await send(review, 'boss', { action: 'remove', postId: POST })).status, 200);
  assert.equal(await get(`posts/${POST}`), null);
  assert.ok(await get(`notifs/author/items/removed_${POST}`));
});

test('one person cannot report without limit', async () => {
  for (let i = 0; i < 11; i++) {
    const id = `bulkphoto${String(i).padStart(4, '0')}`;
    await put(`posts/${id}`, { authorId: str('author'), status: str('approved') });
    assert.equal((await send(report, 'sweeper', { postId: id })).status, i < 10 ? 200 : 429);
  }
});
