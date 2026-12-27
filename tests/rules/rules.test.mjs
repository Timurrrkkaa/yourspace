// What one account may and may not do. Alice and Bob are friends; Eve is a stranger.
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { movePrivateData } from '../../src/lib/privateData.ts';

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-yourspace', firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
});
after(() => env.cleanup());

const as = uid => env.authenticatedContext(uid).firestore();
const nobody = () => env.unauthenticatedContext().firestore();
const person = (username, extra = {}) => ({ name: username, username, private: false, friends: [], ...extra });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    const put = (path, data) => setDoc(doc(db, path), data);
    await put('users/alice', person('alice', { friends: ['bob'] }));
    await put('users/bob', person('bob', { friends: ['alice'] }));
    await put('users/eve', person('eve'));
    await put('users/shy', person('shy', { private: true }));
    await put('usernames/alice', { uid: 'alice' });
    await put('chats/alice_bob', { members: ['alice', 'bob'], lastMessage: 'hi', lastAt: 1, lastFrom: 'alice' });
    await put('chats/alice_bob/messages/m1', { from: 'alice', text: 'hi', createdAt: 1 });
    await put('boards/private', { ownerId: 'alice', visibility: 'private', collaborators: [], name: 'p', pinCount: 0, savedSrc: [] });
    await put('boards/shared', { ownerId: 'alice', visibility: 'private', collaborators: ['bob'], name: 's', pinCount: 1, savedSrc: [] });
    await put('boards/shared/pins/pin', { title: 'x' });
    await put('posts/p1', { authorId: 'alice', status: 'approved' });
    await put('posts/p1/comments/c1', { authorId: 'bob', text: 'nice' });
    await put('notifs/alice/items/n1', { read: false, text: 't' });
    await put('pushSubs/alice', { subs: [] });
    await put('avatars/alice', { img: 'x' });
  });
});

test('signed-out visitors read nothing', async () => {
  for (const path of ['users/alice', 'boards/private', 'chats/alice_bob', 'posts/p1']) await assertFails(getDoc(doc(nobody(), path)));
});

test('a private profile opens only for its owner; others cannot edit a profile', async () => {
  await assertFails(getDoc(doc(as('eve'), 'users/shy')));
  await assertSucceeds(getDoc(doc(as('shy'), 'users/shy')));
  await assertFails(updateDoc(doc(as('eve'), 'users/alice'), { bio: 'hacked' }));
  await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { bio: 'me', lang: 'fr' }));
  await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { photo: 'https://evil.example/x.jpg' }));
});

test('a username cannot be taken over', async () => {
  await assertFails(setDoc(doc(as('eve'), 'usernames/alice'), { uid: 'eve' }));
  await assertFails(deleteDoc(doc(as('eve'), 'usernames/alice')));
});

test('a third account cannot read or write a conversation', async () => {
  await assertFails(getDoc(doc(as('eve'), 'chats/alice_bob')));
  await assertFails(getDocs(collection(as('eve'), 'chats/alice_bob/messages')));
  await assertFails(setDoc(doc(as('eve'), 'chats/alice_bob/messages/x'), { from: 'eve', text: 'x', createdAt: 2 }));
  await assertSucceeds(getDocs(collection(as('bob'), 'chats/alice_bob/messages')));
  await assertSucceeds(setDoc(doc(as('bob'), 'chats/alice_bob/messages/m2'), { from: 'bob', text: 'yo', createdAt: 2 }));
  await assertFails(deleteDoc(doc(as('bob'), 'chats/alice_bob/messages/m1')));
  await assertFails(updateDoc(doc(as('bob'), 'chats/alice_bob/messages/m1'), { text: 'changed' }));
});

test('a stranger cannot start a chat, and a blocked person cannot write', async () => {
  const eve = as('eve');
  const b = writeBatch(eve);
  b.set(doc(eve, 'chats/alice_eve'), { members: ['alice', 'eve'], lastMessage: 'x', lastAt: 1, lastFrom: 'eve' });
  await assertFails(b.commit());
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'private/alice'), { blocked: ['bob'] }));
  await assertFails(updateDoc(doc(as('bob'), 'chats/alice_bob'), { lastMessage: 'again', lastAt: 3, lastFrom: 'bob' }));
});

test('private boards stay private', async () => {
  await assertFails(getDoc(doc(as('eve'), 'boards/private')));
  await assertFails(getDoc(doc(as('bob'), 'boards/private')));
  await assertFails(getDocs(collection(as('eve'), 'boards/shared/pins')));
  await assertFails(getDocs(query(collection(as('eve'), 'boards'), where('ownerId', '==', 'alice'))));
});

test('a collaborator adds items and can leave, but cannot take over or delete', async () => {
  const bob = as('bob');
  await assertSucceeds(setDoc(doc(bob, 'boards/shared/pins/new'), { title: 'from bob' }));
  await assertFails(deleteDoc(doc(bob, 'boards/shared')));
  await assertFails(updateDoc(doc(bob, 'boards/shared'), { name: 'mine now' }));
  await assertFails(updateDoc(doc(bob, 'boards/shared'), { visibility: 'public' }));
  await assertFails(updateDoc(doc(bob, 'boards/shared'), { collaborators: arrayUnion('eve') }));
  await assertSucceeds(updateDoc(doc(bob, 'boards/shared'), { collaborators: arrayRemove('bob') }));
});

test('the owner can only invite friends', async () => {
  await assertFails(updateDoc(doc(as('alice'), 'boards/private'), { collaborators: ['eve'] }));
  await assertSucceeds(updateDoc(doc(as('alice'), 'boards/private'), { collaborators: ['bob'] }));
});

test('photos: nobody publishes directly, likes are one per person, comments belong to their author', async () => {
  await assertFails(setDoc(doc(as('eve'), 'posts/p2'), { authorId: 'eve', status: 'approved' }));
  await assertFails(deleteDoc(doc(as('eve'), 'posts/p1')));
  await assertSucceeds(setDoc(doc(as('eve'), 'posts/p1/likes/eve'), { at: 1 }));
  await assertFails(setDoc(doc(as('eve'), 'posts/p1/likes/bob'), { at: 1 }));
  await assertFails(setDoc(doc(as('eve'), 'posts/p1/comments/c2'), { authorId: 'eve', text: 'spam' }));
  await assertFails(deleteDoc(doc(as('eve'), 'posts/p1/comments/c1')));
  await assertSucceeds(deleteDoc(doc(as('alice'), 'posts/p1/comments/c1')));
});

test('server-only and owner-only data', async () => {
  const eve = as('eve');
  for (const path of ['notifs/alice/items/n1', 'pushSubs/alice', 'avatars/alice', 'reviews/r', 'userReports/r', 'postReports/r', 'photoLimits/alice', 'commentLimits/alice', 'photoCache/unsplash']) {
    await assertFails(getDoc(doc(eve, path)));
  }
  await assertFails(setDoc(doc(eve, 'notifs/alice/items/fake'), { text: 'fake' }));
  await assertFails(setDoc(doc(as('alice'), 'photoLimits/alice'), { n: 0 }));
  await assertSucceeds(updateDoc(doc(as('alice'), 'notifs/alice/items/n1'), { read: true }));
});

test('last seen is shown to friends only', async () => {
  await assertSucceeds(setDoc(doc(as('alice'), 'lastSeen/alice'), { at: serverTimestamp(), on: true }));
  await assertSucceeds(getDoc(doc(as('bob'), 'lastSeen/alice')));
  await assertFails(getDoc(doc(as('eve'), 'lastSeen/alice')));
});

test('personal lists are for their owner only, and cannot sit in the profile', async () => {
  const alice = as('alice');
  await assertSucceeds(setDoc(doc(alice, 'private/alice'), { notes: [{ id: '1', text: 'secret' }] }));
  await assertSucceeds(getDoc(doc(alice, 'private/alice')));
  for (const other of [as('bob'), as('eve'), nobody()]) await assertFails(getDoc(doc(other, 'private/alice')));
  await assertFails(setDoc(doc(as('eve'), 'private/alice'), { notes: [] }));
  await assertFails(getDocs(collection(as('eve'), 'private')));
  for (const field of ['notes', 'reminders', 'liked', 'bookmarks', 'hidden', 'catAdj', 'blocked']) {
    await assertFails(updateDoc(doc(alice, 'users/alice'), { [field]: ['x'] }));
  }
});

test('an older account is moved without losing anything', async () => {
  const note = (id, text) => ({ id, text });
  await env.withSecurityRulesDisabled(async c => {
    await updateDoc(doc(c.firestore(), 'users/alice'), { notes: [note('old', 'a'), note('both', 'b')], blocked: ['eve'], catAdj: { Travel: 1 } });
    await setDoc(doc(c.firestore(), 'private/alice'), { notes: [note('both', 'b'), note('new', 'c')], catAdj: { Travel: 2, Sports: 1 } });
  });
  const alice = as('alice');
  await movePrivateData({ doc, runTransaction, deleteField }, alice, 'alice');
  const open = (await getDoc(doc(alice, 'users/alice'))).data();
  const mine = (await getDoc(doc(alice, 'private/alice'))).data();
  for (const field of ['notes', 'blocked', 'catAdj']) assert.equal(open[field], undefined);
  assert.deepEqual(mine.notes.map(n => n.id).sort(), ['both', 'new', 'old']);
  assert.deepEqual(mine.blocked, ['eve']);
  assert.deepEqual(mine.catAdj, { Travel: 2, Sports: 1 });
  assert.equal(open.name, 'alice');
  await assertSucceeds(updateDoc(doc(alice, 'users/alice'), { bio: 'still editable' }));
});

test('a profile that still holds old lists can be cleaned but not left as is', async () => {
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'users/alice'), { notes: [] }));
  await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { bio: 'x' }));
  await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { notes: deleteField() }));
});

test('board pictures: only checked uploads or known photo links, also when bypassing the app', async () => {
  const bob = as('bob');
  const checked = 'data:image/jpeg;base64,/9j/checked', other = 'data:image/jpeg;base64,/9j/other';
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'approved/' + createHash('sha256').update(checked).digest('hex')), { at: 1 }));
  const add = (id, data) => setDoc(doc(bob, 'boards/shared/pins/' + id), { title: 't', url: '', ...data });
  await assertSucceeds(add('a', { img: checked }));
  await assertSucceeds(add('b', { img: 'https://images.unsplash.com/photo-1' }));
  await assertSucceeds(add('c', { img: 'https://ichef.bbci.co.uk/news/800/x.jpg' }));
  await assertSucceeds(add('d', { img: null }));
  await assertFails(add('e', { img: other }));
  await assertFails(add('f', { img: 'https://evil.example/x.jpg' }));
  await assertFails(add('g', { img: 'https://unsplash.com.evil.example/x.jpg' }));
  await assertSucceeds(add('w', { img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/960px-X.jpg' }));
  await assertFails(add('x', { img: 'https://upload.wikimedia.org.evil.example/x.jpg' }));
  await assertFails(add('h', { img: null, url: 'javascript:alert(1)' }));
  await assertFails(updateDoc(doc(bob, 'boards/shared/pins/a'), { img: other }));
  const alice = as('alice');
  await assertSucceeds(updateDoc(doc(alice, 'boards/private'), { cover: { img: checked } }));
  await assertFails(updateDoc(doc(alice, 'boards/private'), { cover: { img: other } }));
  await assertFails(setDoc(doc(alice, 'boards/new'), { ownerId: 'alice', visibility: 'public', collaborators: [], cover: { img: other } }));
});

test('an item added before the check can still be edited', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'boards/shared/pins/old'), { title: 't', img: 'data:image/jpeg;base64,old' }));
  await assertSucceeds(updateDoc(doc(as('bob'), 'boards/shared/pins/old'), { note: 'hello', createdAt: 5 }));
});

test('a board comment cannot be signed with somebody else\'s name', async () => {
  const comment = authorName => ({ authorId: 'bob', authorName, text: 'hi', createdAt: 1 });
  await assertFails(setDoc(doc(as('bob'), 'boards/shared/pins/pin/comments/x'), comment('alice')));
  await assertSucceeds(setDoc(doc(as('bob'), 'boards/shared/pins/pin/comments/y'), comment('bob')));
});
