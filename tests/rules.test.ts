import { readFileSync } from 'node:fs';
import { RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, increment, setDoc, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-nhaka', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    for (const role of ['admin', 'reviewer', 'pending']) await setDoc(doc(ctx.firestore(), 'users', role), { uid: role, role });
    await setDoc(doc(ctx.firestore(), 'settings', 'public'), { showPending: true });
  });
});
const as = (uid: string) => env.authenticatedContext(uid).firestore();
const marker = (db: ReturnType<typeof as>) => doc(db, 'settings', 'content');

/** The same writes as commitContent in src/lib/firebase/repo.ts. */
function save(uid: string) {
  const db = as(uid);
  const b = writeBatch(db);
  b.set(doc(db, 'totems', 'mhofu'), { id: 'mhofu', status: 'unresolved' });
  b.set(doc(db, 'history', `h${Math.random()}`), { by: uid });
  b.set(marker(db), { version: increment(1) }, { merge: true });
  return b.commit();
}

it('lets reviewers and admins save, raising the version each time', async () => {
  await assertSucceeds(save('reviewer'));
  await assertSucceeds(save('admin'));
  expect((await getDoc(marker(as('reviewer')))).data()).toEqual({ version: 2 });
});

it('lets anyone read the settings and the version', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(marker(db)));
  await assertSucceeds(getDoc(doc(db, 'settings', 'public')));
});

it('refuses saves from unapproved accounts', () => assertFails(save('pending')));

it('refuses any other change to the version', async () => {
  await assertSucceeds(save('reviewer'));
  for (const uid of ['reviewer', 'admin']) {
    await assertFails(setDoc(marker(as(uid)), { version: 99 }));
    await assertFails(setDoc(marker(as(uid)), { version: 2, extra: true }));
    await assertFails(deleteDoc(marker(as(uid))));
  }
  await assertFails(setDoc(marker(env.unauthenticatedContext().firestore()), { version: 2 }));
});

it('still keeps the pending switch for admins only', async () => {
  await assertFails(setDoc(doc(as('reviewer'), 'settings', 'public'), { showPending: false }));
  await assertSucceeds(setDoc(doc(as('admin'), 'settings', 'public'), { showPending: false }));
});
