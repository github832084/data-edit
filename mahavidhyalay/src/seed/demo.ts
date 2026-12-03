import type { Clause, DB, Member } from '../types';
import { seedDepartments } from './departments';
import { addDays, mondayOf, nowIST, todayIST } from '../logic/dates';
import { createMeetingOps, finalizeOps, scheduleOps } from '../logic/core';
import { applyOps, emptyDB } from '../data/store';

// Sample people only (no real names or addresses).
const P = (id: string, name: string, designation: string, roles: Partial<Member> = {}): Member => ({
  id: `${id}@demo.local`, email: `${id}@demo.local`, name, designation, active: true, isAdmin: false,
  headOf: [], plannerOf: [], memberOf: [], createdAt: '2026-12-01T09:00', ...roles,
});

export const demoMembers: Member[] = [
  P('admin', 'અધિકૃત વ્યક્તિ (નમૂનો)', 'Institutional Admin', { isAdmin: true }),
  P('acad.head', 'એકેડેમિક હેડ (નમૂનો)', 'Academic Head', { headOf: ['academic'] }),
  P('acad.planner', 'બેઠક આયોજક (નમૂનો)', 'Academic Coordinator', { plannerOf: ['academic'] }),
  P('teacher1', 'શિક્ષક ૧ (નમૂનો)', 'Class Teacher, SMV', { memberOf: ['academic', 'smv-teaching'] }),
  P('teacher2', 'શિક્ષક ૨ (નમૂનો)', 'Class Teacher, YSM', { memberOf: ['academic', 'ysm-teaching'] }),
  P('exam', 'પરીક્ષા સેવક (નમૂનો)', 'Exam Coordinator', { memberOf: ['academic', 'smv-exams'] }),
  P('oc.head', 'ઑનલાઇન કોર્સ હેડ (નમૂનો)', 'Online Courses Head', { headOf: ['online'], memberOf: ['academic'] }),
  P('satsang.head', 'સત્સંગ હેડ (નમૂનો)', 'Satsang Head', { headOf: ['satsang'] }),
  P('sevak1', 'સેવક ૧ (નમૂનો)', 'Sevak', { memberOf: ['satsang', 'administration'] }),
];

/** Short sample clauses used when the private constitution file is not bundled. */
function sampleClauses(): Clause[] {
  const mk = (code: string, title: string, body: string, rule: Clause['agendaRule'], order: number): Clause => ({
    id: `academic-${code}`.toLowerCase(), deptId: 'academic', code, section: 'નમૂનો', order, agendaRule: rule,
    current: { version: 1, title, body, sources: 'નમૂનાનું લખાણ', effectiveDate: '2026-12-02', reason: 'મંજૂર આવૃત્તિ ૧' },
    history: [],
  });
  return [
    mk('AC-13', 'Language Training and Assemblies', 'ત્રણેય માસિક ભાષા સભાઓની તૈયારી (નમૂનો).', 'monthFirst', 0),
    mk('AC-17', 'Joint Academic Meeting', 'દર અઠવાડિયે સંયુક્ત એકેડેમિક બેઠક; વર્ગસહાયકોની સમીક્ષા નિયમિત મુદ્દો (નમૂનો).', 'every', 1),
    mk('AC-09', 'પરીક્ષા પહેલાં સ્વતૈયારી', 'પરીક્ષા પહેલાં ઓછામાં ઓછા ૧૦ દિવસ સ્વતૈયારી (નમૂનો).', 'asNeeded', 2),
  ];
}

export function demoDB(constitution?: { clauses: Clause[] }): DB {
  let db: DB = { ...emptyDB(), members: demoMembers, departments: seedDepartments(), clauses: constitution?.clauses ?? sampleClauses() };
  db.settings = { id: 'app', emailEnabled: false, appUrl: '' };

  // One finalized Academic meeting last week with a decision, seva and a constitution amendment,
  // so the next draft agenda shows carry-forward, open seva and the clause history link.
  const lastMon = addDays(mondayOf(todayIST()), -7);
  const date = addDays(lastMon, 2);
  const head = 'acad.head@demo.local';
  let r = createMeetingOps(db, 'acad.planner@demo.local', {
    deptId: 'academic', seriesId: 'weekly', title: 'સંયુક્ત એકેડેમિક બેઠક', date, start: '10:00', end: '11:00', place: 'સભાખંડ',
  });
  db = applyOps(db, r.ops);
  let m = db.meetings.find((x) => x.id === r.id)!;
  db = applyOps(db, scheduleOps(db, 'acad.planner@demo.local', m));
  m = structuredClone(db.meetings.find((x) => x.id === r.id)!);
  const ac09 = db.clauses.find((c) => c.code === 'AC-09');
  const ac17 = db.clauses.find((c) => c.code === 'AC-17');
  for (const it of m.items) {
    if (it.clauseId === ac17?.id) {
      it.outcome = 'decision';
      it.notes = 'વર્ગસહાયકોની સમીક્ષા કરી. SMVના વર્ગસહાયકોની સાપ્તાહિક હાજરીની યાદી તૈયાર કરવી.';
      it.tasks = [{ id: 't1', title: 'વર્ગસહાયકોની હાજરી યાદી તૈયાર કરવી', details: 'SMVના બધા વર્ગ', assignee: 'teacher1@demo.local',
        workAt: `${addDays(todayIST(), 1)}T10:00`, dueAt: `${addDays(todayIST(), 3)}T17:00`, needsVerification: true }];
    } else {
      it.outcome = 'info';
      it.notes = 'માહિતી આપી.';
    }
  }
  if (ac09) {
    m.items.push({
      id: 'amend1', title: `${ac09.code} · ${ac09.current.title}`, source: 'added', clauseId: ac09.id, clauseVersion: ac09.current.version,
      outcome: 'decision', notes: 'સ્વતૈયારીના દિવસોમાં પુસ્તકાલય ખુલ્લું રાખવાનો ઉમેરો કરવો.', tasks: [],
      amendment: { clauseId: ac09.id, kind: 'change', code: ac09.code, title: ac09.current.title,
        body: ac09.current.body + '\n\nસ્વતૈયારીના દિવસોમાં ગ્રંથાલય સવારે ૮ થી રાત્રે ૯ સુધી ખુલ્લું રહેશે.',
        reason: 'વિદ્યાર્થીઓને વાંચન માટે સ્થળ મળે', effectiveDate: date },
    });
  }
  m.items.push({ id: 'def1', title: 'સેમિનારની તારીખ નક્કી કરવી', source: 'added', outcome: 'deferred', deferReason: 'યુનિવર્સિટીનું કેલેન્ડર આવવાનું બાકી', notes: '', tasks: [] });
  db = applyOps(db, finalizeOps(db, head, m));
  db.meetings = db.meetings.map((x) => (x.id === m.id ? { ...x, finalizedAt: `${date}T12:00`, log: x.log.map((l) => ({ ...l, at: `${date}T12:00` })) } : x));
  db.tasks = db.tasks.map((t) => ({ ...t, createdAt: `${date}T12:00` }));
  db.notices = db.notices.map((n) => ({ ...n, createdAt: nowIST() }));
  return db;
}
