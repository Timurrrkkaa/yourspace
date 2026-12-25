// What an attacker would try, without the app: direct calls to every server function and to the database.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteField, doc, getDoc, getDocs, setDoc, updateDoc, arrayUnion, writeBatch } from 'firebase/firestore';

Object.assign(process.env, {
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'demo-yourspace', client_email: 'test@demo-yourspace.invalid',
    private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
  VITE_FIREBASE_API_KEY: 'test', VITE_VAPID_PUBLIC_KEY: 'test', VAPID_PRIVATE_KEY: 'test', CRON_SECRET: 'cron-secret',
  ADMIN_UIDS: 'boss', UNSPLASH_ACCESS_KEY: 'test', OPENAI_API_KEY: 'test', GROQ_API_KEY: 'test',
});

const real = globalThis.fetch;
const reached = []; // anything a rejected request still managed to trigger
globalThis.fetch = (url, options) => {
  const u = String(url);
  if (u.startsWith('https://identitytoolkit.googleapis.com/')) return new Response('{"error":"INVALID_ID_TOKEN"}', { status: 400 });
  if (u.startsWith('https://oauth2.googleapis.com/')) return new Response('{"access_token":"owner"}', { status: 200 });
  if (/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])[:\/]/.test(u)) return real(url, options); // the local test database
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

// A stranger may send one text request. Nothing more gets through until the other person accepts.
test('message requests: one text, answered only by the person who received it', async () => {
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'users/mallory'), { friends: [] }));
  const m = env.authenticatedContext('mallory').firestore();
  const v = env.authenticatedContext('victim').firestore();
  await assertSucceeds(updateDoc(doc(m, 'users/mallory'), { friends: ['victim'] }));
  const chat = 'chats/mallory_victim';
  const head = { members: ['mallory', 'victim'], lastMessage: 'hello', lastAt: 1, lastFrom: 'mallory' };
  const msg = { from: 'mallory', text: 'hello', createdAt: 1 };
  const start = (data, id = 'request', body = msg, path = chat) => { const b = writeBatch(m); b.set(doc(m, path), data); b.set(doc(m, `${path}/messages/${id}`), body); return b.commit(); };
  await assertFails(start(head)); // not mutual: cannot open a normal conversation
  await assertFails(start({ ...head, status: 'request', by: 'victim' }));
  await assertFails(start({ ...head, status: 'request', by: 'mallory' }, 'other'));
  await assertFails(start({ ...head, status: 'request', by: 'mallory' }, 'request', { ...msg, share: { id: 'a', title: 't', source: 's', kind: 'news' } }));
  await assertFails(start({ ...head, members: ['mallory', 'victim'], status: 'request', by: 'mallory' }, 'request', msg, 'chats/victim_mallory'));
  await assertSucceeds(start({ ...head, status: 'request', by: 'mallory' }));
  await assertFails(setDoc(doc(m, `${chat}/messages/2`), msg));
  await assertFails(updateDoc(doc(m, chat), { lastMessage: 'spam', lastAt: 2 }));
  await assertFails(updateDoc(doc(m, `${chat}/messages/request`), { text: 'changed' }));
  await assertFails(updateDoc(doc(m, chat), { status: deleteField(), by: deleteField() }));
  await assertFails(setDoc(doc(v, `${chat}/messages/3`), { from: 'victim', text: 'hi', createdAt: 2 }));
  await assertSucceeds(updateDoc(doc(v, chat), { status: 'declined' }));
  await assertFails(updateDoc(doc(m, chat), { status: 'request' }));
  await assertSucceeds(updateDoc(doc(v, chat), { status: deleteField(), by: deleteField() }));
  await assertSucceeds(setDoc(doc(m, `${chat}/messages/4`), msg));
  await assertSucceeds(setDoc(doc(v, `${chat}/messages/5`), { from: 'victim', text: 'hi', createdAt: 3 }));
  await assertSucceeds(updateDoc(doc(v, chat), { lastMessage: 'hi', lastAt: 3, lastFrom: 'victim' }));
});

test('friends on both sides write without a request', async () => {
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'users/ann'), { name: 'a', username: 'ann', private: false, friends: ['ben'] });
    await setDoc(doc(c.firestore(), 'users/ben'), { name: 'b', username: 'ben', private: false, friends: ['ann'] });
  });
  const a = env.authenticatedContext('ann').firestore();
  const b = writeBatch(a);
  b.set(doc(a, 'chats/ann_ben'), { members: ['ann', 'ben'], lastMessage: 'yo', lastAt: 1, lastFrom: 'ann' }, { merge: true });
  b.set(doc(a, 'chats/ann_ben/messages/1'), { from: 'ann', text: 'yo', createdAt: 1 });
  await assertSucceeds(b.commit());
});
