import { describe, expect, it } from 'vitest';
import { demoDB } from '../src/seed/demo';
import { applyOps } from '../src/data/store';
import {
  buildDraftAgenda, cancelOps, checkMinutes, createMeetingOps, finalizeOps, planningReminders, scheduleOps, taskActionOps, taskActions,
} from '../src/logic/core';
import { parseConstitution } from '../src/logic/constitutionParse';
import { addDays, mondayOf, todayIST } from '../src/logic/dates';
import type { DB } from '../src/types';

const HEAD = 'acad.head@demo.local';
const PLANNER = 'acad.planner@demo.local';
const T1 = 'teacher1@demo.local';
const member = (db: DB, id: string) => db.members.find((m) => m.id === id)!;

describe('decision → seva → constitution flow', () => {
  it('seed: finalized meeting created seva, amendment and a deferred item', () => {
    const db = demoDB();
    const ac09 = db.clauses.find((c) => c.code === 'AC-09')!;
    expect(ac09.current.version).toBe(2);
    expect(ac09.history[0].version).toBe(1);
    expect(ac09.current.meetingId).toBeTruthy();
    expect(db.tasks).toHaveLength(1);
    expect(db.tasks[0].clauseCode).toBe('AC-17');
  });

  it('next draft agenda carries standing clause, open seva and deferred item with references', () => {
    const db = demoDB();
    const date = addDays(mondayOf(todayIST()), 2);
    const items = buildDraftAgenda(db, 'academic', 'weekly', date);
    const sources = items.map((i) => i.source);
    expect(sources).toContain('clause');
    expect(sources).toContain('openTask');
    expect(sources).toContain('deferred');
    const def = items.find((i) => i.source === 'deferred')!;
    expect(def.deferReason).toBeTruthy();
    expect(def.refMeetingId).toBeTruthy();
    // AC-17 is standing ("every"); AC-09 is "asNeeded" so it is not auto-added
    expect(items.some((i) => i.title.startsWith('AC-17'))).toBe(true);
    expect(items.some((i) => i.title.startsWith('AC-09'))).toBe(false);
  });

  it('deferred item is carried once; cancelling the meeting releases it', () => {
    let db = demoDB();
    const date = addDays(mondayOf(todayIST()), 9);
    const r = createMeetingOps(db, PLANNER, { deptId: 'academic', seriesId: 'weekly', title: 'x', date, start: '10:00', end: '11:00', place: 'p' });
    db = applyOps(db, r.ops);
    expect(buildDraftAgenda(db, 'academic', 'weekly', date).some((i) => i.source === 'deferred')).toBe(false);
    db = applyOps(db, cancelOps(db, PLANNER, db.meetings.find((m) => m.id === r.id)!, 'reason'));
    expect(buildDraftAgenda(db, 'academic', 'weekly', date).some((i) => i.source === 'deferred')).toBe(true);
  });

  it('finalize is blocked until every item has an outcome and seva are complete', () => {
    let db = demoDB();
    const date = addDays(todayIST(), 1);
    const r = createMeetingOps(db, PLANNER, { deptId: 'academic', seriesId: 'weekly', title: 'x', date, start: '10:00', end: '11:00', place: 'p' });
    db = applyOps(db, r.ops);
    let m = db.meetings.find((x) => x.id === r.id)!;
    db = applyOps(db, scheduleOps(db, PLANNER, m));
    expect(db.notices.some((n) => n.to === T1 && n.title.includes('બેઠક'))).toBe(true);
    m = structuredClone(db.meetings.find((x) => x.id === r.id)!);
    expect(checkMinutes(db, m).filter((p) => p.blocking).length).toBeGreaterThan(0);
    expect(() => finalizeOps(db, HEAD, m)).toThrow();

    for (const it of m.items) { it.outcome = 'info'; it.notes = 'ok'; }
    const ac17 = db.clauses.find((c) => c.code === 'AC-17')!;
    m.items.push({ id: 'n1', title: 'નવી કલમ', source: 'added', outcome: 'decision', notes: 'નવી કલમ ઉમેરો', tasks: [
      { id: 'd1', title: 'કામ', details: '', assignee: T1, workAt: `${date}T10:00`, dueAt: `${addDays(date, 3)}T17:00`, needsVerification: false },
    ], amendment: { clauseId: '', kind: 'new', code: 'AC-29', title: 'નવો નિયમ', body: 'લખાણ', reason: 'જરૂર', effectiveDate: date } });
    m.items.push({ id: 'c1', title: 'AC-17', source: 'added', clauseId: ac17.id, outcome: 'decision', notes: 'બદલો', tasks: [],
      amendment: { clauseId: ac17.id, kind: 'change', code: 'AC-17', title: ac17.current.title, body: 'નવું લખાણ', reason: 'કારણ', effectiveDate: date } });
    expect(checkMinutes(db, m).filter((p) => p.blocking)).toEqual([]);
    db = applyOps(db, finalizeOps(db, HEAD, m));

    const fin = db.meetings.find((x) => x.id === r.id)!;
    expect(fin.status).toBe('finalized');
    const nc = db.clauses.find((c) => c.code === 'AC-29')!;
    expect(nc.current.meetingId).toBe(r.id);
    const newTask = db.tasks.find((t) => t.meetingId === r.id)!;
    expect(newTask.clauseCode).toBe('AC-29');
    const c17 = db.clauses.find((c) => c.code === 'AC-17')!;
    expect(c17.current.version).toBe(ac17.current.version + 1);
    expect(c17.current.body).toBe('નવું લખાણ');
    expect(c17.history.at(-1)!.body).toBe(ac17.current.body);
    // old seva keeps the clause version it was assigned under
    expect(db.tasks.find((t) => t.clauseCode === 'AC-17')!.clauseVersion).toBe(ac17.current.version);
    expect(db.notices.some((n) => n.to === T1 && n.title.startsWith('નવી સેવા'))).toBe(true);
  });

  it('verification-required seva: assignee submits, head approves; head cannot approve own seva', () => {
    let db = demoDB();
    const t = db.tasks[0];
    expect(t.needsVerification).toBe(true);
    expect(taskActions(db, member(db, T1), t)).toContain('submit');
    expect(taskActions(db, member(db, T1), t)).not.toContain('done');
    db = applyOps(db, taskActionOps(db, member(db, T1), t, 'submit', ''));
    const t2 = db.tasks[0];
    expect(t2.status).toBe('submitted');
    expect(() => taskActionOps(db, member(db, T1), t2, 'approve', '')).toThrow();
    expect(() => taskActionOps(db, member(db, HEAD), t2, 'return', '')).toThrow(); // reason required
    db = applyOps(db, taskActionOps(db, member(db, HEAD), t2, 'approve', ''));
    expect(db.tasks[0].status).toBe('done');
    const own = { ...t2, assignee: HEAD };
    expect(taskActions(db, member(db, HEAD), own)).not.toContain('approve');
  });

  it('Monday 08:00 IST planning reminder goes to the head until a meeting exists that week', () => {
    let db = demoDB();
    const mon = addDays(mondayOf(todayIST()), 14);
    const before = planningReminders(db, `${mon}T07:59`).filter((r) => r.deptId === 'academic');
    expect(before).toHaveLength(0);
    const at8 = planningReminders(db, `${mon}T08:00`).filter((r) => r.deptId === 'academic');
    expect(at8).toHaveLength(1);
    expect(at8[0].to).toEqual([HEAD]);
    const r = createMeetingOps(db, PLANNER, { deptId: 'academic', seriesId: 'weekly', title: 'x', date: addDays(mon, 3), start: '10:00', end: '11:00', place: 'p' });
    db = applyOps(db, r.ops);
    expect(planningReminders(db, `${mon}T09:00`).filter((x) => x.deptId === 'academic')).toHaveLength(0);
    // monthly series reminds from the first Monday of the month
    expect(planningReminders(db, `${mon}T09:00`).some((x) => x.deptId === 'online')).toBe(true);
  });
});

describe('constitution parser', () => {
  it('splits clauses, keeps numbered lists inside a clause and collects sources', () => {
    const txt = `Test Constitution\n\n૧. વિભાગ\n\nAC-01 · પહેલી\n\nલખાણ\n1. એક\n2. બે\n\nસ્રોત: X §1\n\nAC-02 · બીજી\nબીજું\nસ્રોત: P «a»\n\nમૂળ સ્રોતો\n• X`;
    const p = parseConstitution(txt, 'academic', '2026-12-02');
    expect(p.clauses.map((c) => c.code)).toEqual(['AC-01', 'AC-02']);
    expect(p.clauses[0].current.body).toContain('2. બે');
    expect(p.clauses[0].current.sources).toBe('X §1');
    expect(p.clauses[0].section).toBe('૧. વિભાગ');
  });
});
