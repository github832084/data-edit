// Runs the app's real write batches against firestore.rules in the emulator:
//   npx firebase emulators:exec --only firestore --project demo-mv "npx vitest run tests/rules.emu.test.ts"
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { demoDB } from '../src/seed/demo';
import { applyOps, clean } from '../src/data/store';
import { createMeetingOps, finalizeOps, scheduleOps, taskActionOps } from '../src/logic/core';
import { addDays, todayIST } from '../src/logic/dates';
import type { DB, Op } from '../src/types';

let env: RulesTestEnvironment;
let db: DB;
const as = (email: string) => env.authenticatedContext(email, { email, email_verified: true }).firestore();
const commit = (fs: ReturnType<typeof as>, ops: Op[]) => {
  const b = fs.batch();
  for (const op of ops) {
    const ref = op.col === 'mail' ? fs.collection('mail').doc() : fs.collection(op.col).doc(op.id);
    op.data === null ? b.delete(ref) : b.set(ref, clean(op.data));
  }
  return b.commit();
};

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-mv', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
  db = demoDB();
  await env.withSecurityRulesDisabled(async (c) => {
    const fs = c.firestore();
    const all: Op[] = [
      ...(['members', 'departments', 'clauses', 'meetings', 'tasks'] as const).flatMap((col) => (db[col] as { id: string }[]).map((d) => ({ col, id: d.id, data: d as never }))),
      { col: 'settings', id: 'app', data: db.settings as never },
      { col: 'settings', id: 'bootstrap', data: { by: 'seed' } },
    ];
    await commit(fs as never, all);
  });
});
afterAll(() => env?.cleanup());

describe('firestore.rules with real app batches', () => {
  it('outsider cannot read; member can', async () => {
    await assertFails(as('stranger@x.com').collection('meetings').get());
    await assertSucceeds(as('teacher1@demo.local').collection('meetings').get());
    await assertSucceeds(as('teacher1@demo.local').collection('tasks').get());
  });

  it('teacher cannot create a meeting or change the constitution', async () => {
    const r = createMeetingOps(db, 'teacher1@demo.local', { deptId: 'academic', seriesId: 'weekly', title: 'x', date: addDays(todayIST(), 2), start: '10:00', end: '11:00', place: 'p' });
    await assertFails(commit(as('teacher1@demo.local'), r.ops));
    const c = db.clauses[0];
    await assertFails(commit(as('teacher1@demo.local'), [{ col: 'clauses', id: c.id, data: { ...c, agendaRule: 'every' } as never }]));
  });

  it('planner drafts and schedules; only head finalizes; finalized minutes are locked', async () => {
    const date = addDays(todayIST(), 2);
    const r = createMeetingOps(db, 'acad.planner@demo.local', { deptId: 'academic', seriesId: 'weekly', title: 'x', date, start: '10:00', end: '11:00', place: 'p' });
    await assertSucceeds(commit(as('acad.planner@demo.local'), r.ops));
    db = applyOps(db, r.ops);
    const s = scheduleOps(db, 'acad.planner@demo.local', db.meetings.find((m) => m.id === r.id)!);
    await assertSucceeds(commit(as('acad.planner@demo.local'), s));
    db = applyOps(db, s);
    const m = structuredClone(db.meetings.find((x) => x.id === r.id)!);
    for (const it of m.items) { it.outcome = 'info'; it.notes = 'ok'; }
    const c = db.clauses.find((x) => x.code === 'AC-17')!;
    m.items[0] = { ...m.items[0], outcome: 'decision', notes: 'd', clauseId: c.id,
      tasks: [{ id: 'q', title: 'w', details: '', assignee: 'teacher1@demo.local', workAt: `${date}T10:00`, dueAt: `${addDays(date, 2)}T17:00`, needsVerification: true }],
      amendment: { clauseId: c.id, kind: 'change', code: c.code, title: c.current.title, body: 'new', reason: 'r', effectiveDate: date } };
    const f = finalizeOps(db, 'acad.head@demo.local', m);
    await assertFails(commit(as('acad.planner@demo.local'), f));
    await assertSucceeds(commit(as('acad.head@demo.local'), f));
    db = applyOps(db, f);
    const fin = db.meetings.find((x) => x.id === r.id)!;
    await assertFails(commit(as('acad.head@demo.local'), [{ col: 'meetings', id: fin.id, data: { ...fin, title: 'changed' } as never }]));

    // assignee may submit but not mark verification-required seva done; head approves
    const t = db.tasks.find((x) => x.meetingId === r.id)!;
    const teacher = db.members.find((x) => x.id === 'teacher1@demo.local')!;
    await assertFails(commit(as('teacher1@demo.local'), [{ col: 'tasks', id: t.id, data: { ...t, status: 'done' } as never }]));
    const sub = taskActionOps(db, teacher, t, 'submit', '');
    await assertSucceeds(commit(as('teacher1@demo.local'), sub));
    db = applyOps(db, sub);
    const head = db.members.find((x) => x.id === 'acad.head@demo.local')!;
    await assertSucceeds(commit(as('acad.head@demo.local'), taskActionOps(db, head, db.tasks.find((x) => x.id === t.id)!, 'approve', '')));
    // another member cannot touch someone else's seva
    await assertFails(commit(as('teacher2@demo.local'), [{ col: 'tasks', id: t.id, data: { ...t, status: 'inProgress' } as never }]));
  });

  it('notices are private to the recipient; members registry only admin edits', async () => {
    await assertFails(as('teacher2@demo.local').collection('notices').where('to', '==', 'teacher1@demo.local').get());
    await assertSucceeds(as('teacher1@demo.local').collection('notices').where('to', '==', 'teacher1@demo.local').get());
    const t1 = db.members.find((m) => m.id === 'teacher1@demo.local')!;
    await assertFails(commit(as('acad.head@demo.local'), [{ col: 'members', id: t1.id, data: { ...t1, isAdmin: true } as never }]));
    await assertSucceeds(commit(as('admin@demo.local'), [{ col: 'members', id: t1.id, data: { ...t1, designation: 'x' } as never }]));
  });

  it('email queue is blocked while email is switched off', async () => {
    await assertFails(as('acad.head@demo.local').collection('mail').add({ to: 'a@b.c', message: { subject: 's', text: 't' } }));
  });
});

describe('first sign-in bootstrap', () => {
  it('works only on an empty system', async () => {
    const fresh = await initializeTestEnvironment({ projectId: 'demo-boot', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
    const fs = fresh.authenticatedContext('first@x.com', { email: 'first@x.com', email_verified: true }).firestore();
    const b = fs.batch();
    b.set(fs.collection('settings').doc('bootstrap'), { by: 'first@x.com' });
    b.set(fs.collection('settings').doc('app'), { emailEnabled: false, appUrl: '' });
    b.set(fs.collection('members').doc('first@x.com'), { name: 'A', email: 'first@x.com', active: true, isAdmin: true, headOf: [], plannerOf: [], memberOf: [] });
    b.set(fs.collection('departments').doc('academic'), { nameEn: 'Academic' });
    await assertSucceeds(b.commit());
    const fs2 = fresh.authenticatedContext('second@x.com', { email: 'second@x.com', email_verified: true }).firestore();
    const b2 = fs2.batch();
    b2.set(fs2.collection('settings').doc('bootstrap'), { by: 'second@x.com' });
    b2.set(fs2.collection('members').doc('second@x.com'), { name: 'B', email: 'second@x.com', active: true, isAdmin: true, headOf: [], plannerOf: [], memberOf: [] });
    await assertFails(b2.commit());
    await fresh.cleanup();
  });
});
