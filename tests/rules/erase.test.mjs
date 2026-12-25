// "Delete account": after erasing Alice, nothing of hers is left and Bob's things are untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';

const EMULATOR = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'}`;
const ROOT = 'projects/demo-yourspace/databases/(default)/documents';
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
  project_id: 'demo-yourspace', client_email: 'test@demo-yourspace.invalid',
  private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
});

// Google's sign-in services are faked; database calls go to the local copy ("Bearer owner" is its administrator).
const real = globalThis.fetch;
let caller = 'alice';
const json = body => new Response(JSON.stringify(body), { status: 200 });
globalThis.fetch = (url, options) => {
  const u = String(url);
  if (u.startsWith('https://oauth2.googleapis.com/')) return json({ access_token: 'owner' });
  if (u.startsWith('https://identitytoolkit.googleapis.com/')) return json({ users: [{ localId: caller, emailVerified: true }] });
  return real(u.replace('https://firestore.googleapis.com', EMULATOR), options);
};
const { default: handler } = await import('../../api/event.ts');

const value = v => Array.isArray(v) ? { arrayValue: { values: v.map(value) } }
  : typeof v === 'string' ? { stringValue: v }
  : typeof v === 'number' ? { integerValue: String(v) }
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };
const api = (path, options = {}) => real(`${EMULATOR}/v1/${ROOT}${path}`, { ...options, headers: { authorization: 'Bearer owner', 'content-type': 'application/json' } });
const put = async (path, data) => assert.ok((await api(`/${path}`, { method: 'PATCH', body: JSON.stringify({ fields: value(data).mapValue.fields }) })).ok, path);
const get = async path => { const r = await api(`/${path}`); return r.status === 404 ? null : (await r.json()).fields ?? {}; };

const token = age => `x.${Buffer.from(JSON.stringify({ auth_time: Math.floor(Date.now() / 1000) - age })).toString('base64url')}.x`;
const erase = (age = 5) => send({ type: 'erase' }, age);
async function send(body, age = 5) {
  const out = {};
  const res = { status(code) { out.status = code; return res; }, json(data) { out.body = data; }, end() {} };
  await handler({ method: 'POST', headers: { authorization: `Bearer ${token(age)}` }, body }, res);
  return out;
}

const gone = [
  'users/alice', 'usernames/alice', 'avatars/alice', 'pushSubs/alice', 'presence/alice', 'lastSeen/alice',
  'photoLimits/alice', 'photoLimits/v_alice', 'commentLimits/alice', 'notifs/alice/items/n1', 'notifs/bob/items/like_p2_alice',
  'chats/alice_bob/messages/mine', 'posts/p1', 'posts/p1/likes/bob', 'posts/p1/comments/c1', 'postReports/p1', 'reviews/waiting',
  'posts/p2/likes/alice', 'posts/p2/comments/byAlice', 'boards/hers', 'boards/hers/pins/a', 'boards/hers/pins/a/comments/k1',
  'boards/his/pins/b/comments/byAlice', 'userReports/alice_eve', 'private/alice',
];
const kept = ['users/bob', 'chats/alice_bob/messages/his', 'posts/p2', 'posts/p2/likes/eve', 'posts/p2/comments/byBob', 'boards/his', 'boards/his/pins/b', 'boards/his/pins/b/comments/byBob', 'notifs/bob/items/like_p2_eve'];

test('an old sign-in cannot erase', async () => {
  await put('users/alice', { username: 'alice' });
  assert.equal((await erase(3600)).status, 401);
  assert.ok(await get('users/alice'));
});

test('erasing removes everything of that person and nothing else', async () => {
  for (const path of [...gone, ...kept]) await put(path, { x: 'x' });
  await put('users/alice', { username: 'alice', friends: ['bob'] });
  await put('users/bob', { username: 'bob', friends: ['alice', 'eve'], blocked: ['alice'] });
  await put('usernames/alice', { uid: 'alice' });
  await put('private/bob', { blocked: ['alice', 'eve'] });
  await put('chats/alice_bob', { members: ['alice', 'bob'], lastMessage: 'secret', lastFrom: 'alice', reads: { alice: 1, bob: 2 } });
  await put('chats/alice_bob/messages/mine', { from: 'alice', text: 'secret' });
  await put('chats/alice_bob/messages/his', { from: 'bob', text: 'yo', replyTo: { from: 'alice', text: 'secret' }, reactions: { alice: '👍', bob: '🔥' } });
  await put('posts/p1', { authorId: 'alice' });
  await put('posts/p2', { authorId: 'bob' });
  await put('posts/p2/comments/byAlice', { authorId: 'alice' });
  await put('posts/p2/comments/byBob', { authorId: 'bob' });
  await put('reviews/waiting', { authorId: 'alice' });
  await put('boards/hers', { ownerId: 'alice', collaborators: ['bob'] });
  await put('boards/his', { ownerId: 'bob', collaborators: ['alice', 'eve'] });
  await put('boards/his/pins/b/comments/byAlice', { authorId: 'alice' });
  await put('boards/his/pins/b/comments/byBob', { authorId: 'bob' });
  await put('userReports/alice_eve', { by: 'alice' });
  await put('notifs/bob/items/like_p2_alice', { fromId: 'alice' });
  await put('notifs/bob/items/like_p2_eve', { fromId: 'eve' });

  const out = await erase();
  assert.deepEqual(out, { status: 200, body: { done: true } });
  for (const path of gone) assert.equal(await get(path), null, `still there: ${path}`);
  for (const path of kept) assert.ok(await get(path), `wrongly removed: ${path}`);

  assert.deepEqual((await get('private/bob')).blocked.arrayValue.values, [{ stringValue: 'eve' }]);
  const bob = await get('users/bob');
  assert.deepEqual(bob.friends.arrayValue.values, [{ stringValue: 'eve' }]);
  assert.equal(bob.blocked.arrayValue.values?.length ?? 0, 0);
  assert.deepEqual((await get('boards/his')).collaborators.arrayValue.values, [{ stringValue: 'eve' }]);
  const his = await get('chats/alice_bob/messages/his');
  assert.equal(his.replyTo, undefined);
  assert.deepEqual(Object.keys(his.reactions.mapValue.fields), ['bob']);
  const chat = await get('chats/alice_bob');
  assert.equal(chat.lastMessage.stringValue, '');
  assert.deepEqual(Object.keys(chat.reads.mapValue.fields), ['bob']);

  assert.equal((await erase()).body.done, true, 'running it again is harmless');
});

test('the backup is for the moderator only and has no messages', async () => {
  process.env.ADMIN_UIDS = 'boss';
  assert.equal((await send({ type: 'backup' })).status, 403);
  caller = 'boss';
  const paths = [];
  let cursor = {};
  while (cursor) {
    const out = await send({ type: 'backup', cursor });
    assert.equal(out.status, 200);
    paths.push(...out.body.docs.map(d => d.path));
    cursor = out.body.next;
  }
  caller = 'alice';
  for (const path of ['users/bob', 'posts/p2', 'boards/his', 'boards/his/pins/b']) assert.ok(paths.includes(path), path);
  assert.ok(!paths.some(p => p.startsWith('chats')));
});
