// What an attacker would try, without the app: direct calls to every server function and to the database.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, arrayUnion, writeBatch } from 'firebase/firestore';

Object.assign(process.env, {
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'demo-yourspace', client_email: 'test@demo-yourspace.invalid',
    private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
  VITE_FIREBASE_API_KEY: 'test', VITE_VAPID_PUBLIC_KEY: 'test', VAPID_PRIVATE_KEY: 'test', CRON_SECRET: 'cron-secret',
  ADMIN_UIDS: 'boss', UNSPLASH_ACCESS_KEY: 'test', OPENAI_API_KEY: 'test', GROQ_API_KEY: 'test',
});

const EMULATOR = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'}`;
const real = globalThis.fetch;
const reached = []; // anything a rejected request still managed to trigger
globalThis.fetch = (url, options) => {
  const u = String(url);
  if (u.startsWith('https://identitytoolkit.googleapis.com/')) return new Response('{"error":"INVALID_ID_TOKEN"}', { status: 400 });
  if (u.startsWith('https://oauth2.googleapis.com/')) return new Response('{"access_token":"owner"}', { status: 200 });
  if (u.startsWith(EMULATOR)) return real(url, options);
  reached.push(u);
  return new Response('{}', { status: 500 });
};

const forged = `x.${Buffer.from(JSON.stringify({ sub: 'boss', user_id: 'boss', auth_time: Math.floor(Date.now() / 1000) })).toString('base64url')}.x`;
const jpeg = 'data:image/jpeg;base64,/9j/4AAQ';
const bodies = {
  comment: { postId: 'photo00000001', text: 'hi' },
  event: { type: 'erase' },
  notify: { chatId: 'victim_attacker00' },
  photo: { kind: 'board', image: jpeg },
  post: { image: jpeg, cat: 'Travel', ratio: 1, caption: '' },
  'report-user': { userId: 'victim0000', reason: 'spam' },
  report: { postId: 'photo00000001' },
  review: { action: 'list' },
  'unsplash-download': { url: 'https://api.unsplash.com/photos/abc/download' },
  voice: { audio: 'data:audio/webm;base64,GkXfo0FCQkI=', to: 'victim0000', dur: 2 },
};

async function hit(name, { method = 'POST', authorization, body } = {}) {
  const { default: handler } = await import(`../../api/${name}.ts`);
  const out = { status: 200 };
  const res = { status(c) { out.status = c; return res; }, json(d) { out.body = d; return res; }, end() { return res; }, setHeader() {} };
  await handler({ method, headers: authorization ? { authorization } : {}, body, query: {} }, res);
  return out;
}

test('every server function is covered by this attack', () => {
  const all = readdirSync(new URL('../../api', import.meta.url)).map(f => f.replace('.ts', '')).sort();
  assert.deepEqual(all, [...Object.keys(bodies), 'daily', 'news'].sort()); // news is public on purpose
});

test('no sign-in, a forged token or a wrong method never gets through', async () => {
  for (const [name, body] of Object.entries(bodies)) {
    for (const attempt of [{ body }, { body, authorization: `Bearer ${forged}` }, { method: 'GET' }]) {
      const out = await hit(name, attempt);
      const refused = out.status >= 400 || out.body?.ok === false;
      assert.ok(refused, `${name} answered ${out.status} to ${JSON.stringify(Object.keys(attempt))}`);
      assert.ok(!JSON.stringify(out.body ?? '').includes('detail'), `${name} leaks internal details`);
    }
  }
  for (const authorization of [undefined, 'Bearer guess', 'Bearer ']) assert.equal((await hit('daily', { method: 'GET', authorization })).status, 401);
  assert.deepEqual(reached, [], 'a refused request reached an outside service');
});

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-yourspace', firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
});
after(() => env.cleanup());

test('a signed-in attacker cannot read or write what is not theirs', async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const put = (p, d) => setDoc(doc(c.firestore(), p), d);
    await put('users/victim', { name: 'v', username: 'victim', private: false, friends: [] });
    await put('users/mallory', { name: 'm', username: 'mallory', private: false, friends: [] });
    await put('private/victim', { notes: [] });
    await put('boards/b', { ownerId: 'victim', visibility: 'private', collaborators: [] });
    await put('posts/p', { authorId: 'victim', status: 'approved' });
    await put('chats/victim_x', { members: ['victim', 'x'] });
  });
  const m = env.authenticatedContext('mallory').firestore();
  for (const path of ['private/victim', 'boards/b', 'chats/victim_x', 'pushSubs/victim', 'reviews/r', 'modlog/x', 'approved/x', 'photoCache/unsplash']) {
    await assertFails(getDoc(doc(m, path)));
  }
  for (const name of ['private', 'chats', 'modlog', 'reviews', 'userReports']) await assertFails(getDocs(collection(m, name)));
  for (const path of ['posts/new', 'approved/x', 'modlog/x', 'reviews/x', 'notifs/victim/items/x', 'photoLimits/mallory', 'commentLimits/mallory', 'postReports/p', 'anything/else']) {
    await assertFails(setDoc(doc(m, path), { x: 1 }));
  }
  await assertFails(updateDoc(doc(m, 'boards/b'), { collaborators: arrayUnion('mallory') }));
  await assertFails(updateDoc(doc(m, 'boards/b'), { ownerId: 'mallory' }));
  await assertFails(updateDoc(doc(m, 'posts/p'), { authorId: 'mallory' }));
  await assertFails(updateDoc(doc(m, 'users/victim'), { friends: arrayUnion('mallory') }));
  await assertFails(setDoc(doc(m, 'usernames/victim'), { uid: 'mallory' }));
});

// KNOWN WEAKNESS, kept here on purpose until it is decided: "friends" is one-way, so anyone can add a person and
// write to them. Change this test to assertFails when messages require that the other person added you back.
test('known: a stranger who adds you can write to you (blocking stops it)', async () => {
  const m = env.authenticatedContext('mallory').firestore();
  await assertSucceeds(updateDoc(doc(m, 'users/mallory'), { friends: ['victim'] }));
  const b = writeBatch(m);
  b.set(doc(m, 'chats/mallory_victim'), { members: ['mallory', 'victim'], lastMessage: 'spam', lastAt: 1, lastFrom: 'mallory' });
  b.set(doc(m, 'chats/mallory_victim/messages/1'), { from: 'mallory', text: 'spam', createdAt: 1 });
  await assertSucceeds(b.commit());
});
