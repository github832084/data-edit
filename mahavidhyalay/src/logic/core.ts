import type {
  AgendaItem, Clause, ClauseVersion, DB, Department, DraftTask, Meeting, MeetingSeries, Member, Op, Task, TaskStatus,
} from '../types';
import { addDays, firstMondayOfMonth, fmtDate, fmtDateTime, mondayOf, monthEnd, nowIST, quarterStart } from './dates';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// ---------- lookups ----------

export const deptById = (db: DB, id: string) => db.departments.find((d) => d.id === id);
export const memberById = (db: DB, id: string) => db.members.find((m) => m.id === id);
export const memberName = (db: DB, id: string) => memberById(db, id)?.name ?? id;
export const deptLabel = (d?: Department) => (d ? `${d.nameEn} (${d.nameGu})` : '');
export const mainDepartments = (db: DB) =>
  db.departments.filter((d) => d.parentId === null).sort((a, b) => a.order - b.order);
export const children = (db: DB, id: string) =>
  db.departments.filter((d) => d.parentId === id).sort((a, b) => a.order - b.order);

/** Main department a branch belongs to. */
export function rootOf(db: DB, id: string): Department | undefined {
  let d = deptById(db, id);
  while (d && d.parentId) d = deptById(db, d.parentId);
  return d;
}

// ---------- permissions ----------

export const isHead = (m: Member | undefined, deptId: string) => !!m && m.active && (m.isAdmin || m.headOf.includes(deptId));
export const canPlan = (m: Member | undefined, deptId: string) =>
  !!m && m.active && (m.isAdmin || m.headOf.includes(deptId) || m.plannerOf.includes(deptId));
export const inDept = (m: Member | undefined, deptId: string) =>
  !!m && (m.isAdmin || m.headOf.includes(deptId) || m.plannerOf.includes(deptId) || m.memberOf.includes(deptId));

export function canSeeMeeting(m: Member | undefined, mt: Meeting) {
  if (!m) return false;
  if (canPlan(m, mt.deptId)) return true;
  if (mt.status === 'draft') return false;
  return mt.invitees.includes(m.id) || inDept(m, mt.deptId);
}

export const deptMembers = (db: DB, deptId: string) =>
  db.members.filter((m) => m.active && (m.headOf.includes(deptId) || m.plannerOf.includes(deptId) || m.memberOf.includes(deptId)));

export const headsOf = (db: DB, deptId: string) => db.members.filter((m) => m.active && m.headOf.includes(deptId));
export const plannersOf = (db: DB, deptId: string) => db.members.filter((m) => m.active && m.plannerOf.includes(deptId));

// ---------- logging / notifications ----------

export const logEntry = (by: string, text: string) => ({ at: nowIST(), by, text });

function noticeOps(db: DB, to: string[], title: string, body: string, link: string): Op[] {
  const ops: Op[] = [];
  const unique = [...new Set(to)];
  for (const email of unique) {
    const id = uid();
    ops.push({ col: 'notices', id, data: { id, to: email, title, body, link, read: false, createdAt: nowIST() } });
    if (db.settings.emailEnabled) {
      const url = (db.settings.appUrl || '') + '#' + link;
      ops.push({
        col: 'mail',
        id: uid(),
        data: { to: email, message: { subject: title, text: `${body}\n\n${url}` } },
      });
    }
  }
  return ops;
}

// ---------- agenda ----------

export function primarySeries(d?: Department): MeetingSeries | undefined {
  return d?.series?.[0];
}

export function periodOf(freq: MeetingSeries['frequency'], date: string): [string, string] {
  if (freq === 'weekly') {
    const s = mondayOf(date);
    return [s, addDays(s, 6)];
  }
  if (freq === 'monthly') return [date.slice(0, 8) + '01', monthEnd(date)];
  const s = quarterStart(date);
  return [s, monthEnd(addDays(s, 62))];
}

const activeMeetings = (db: DB, deptId: string, seriesId?: string) =>
  db.meetings.filter((m) => m.deptId === deptId && m.status !== 'cancelled' && (!seriesId || m.seriesId === seriesId));

/** Draft agenda: standing constitution clauses, open seva from earlier meetings, and deferred items. */
export function buildDraftAgenda(db: DB, deptId: string, seriesId: string | undefined, date: string, excludeMeetingId?: string): AgendaItem[] {
  const dept = deptById(db, deptId);
  const items: AgendaItem[] = [];
  const isPrimary = !seriesId || seriesId === primarySeries(dept)?.id;

  if (isPrimary) {
    const firstOfMonth = !activeMeetings(db, deptId, seriesId).some(
      (m) => m.id !== excludeMeetingId && m.date.slice(0, 7) === date.slice(0, 7) && m.date < date,
    );
    for (const c of db.clauses.filter((x) => x.deptId === deptId && !x.current.removed).sort((a, b) => a.order - b.order)) {
      if (c.agendaRule === 'every' || (c.agendaRule === 'monthFirst' && firstOfMonth)) {
        items.push(clauseItem(c));
      }
    }
  }

  for (const t of db.tasks.filter((x) => x.deptId === deptId && ['open', 'inProgress', 'submitted'].includes(x.status))) {
    items.push({
      id: uid(),
      title: `બાકી સેવા: ${t.title} — ${memberName(db, t.assignee)} (સમયમર્યાદા ${fmtDateTime(t.dueAt)})`,
      source: 'openTask',
      refTaskId: t.id,
      refMeetingId: t.meetingId,
      clauseId: t.clauseId,
      clauseVersion: t.clauseVersion,
      notes: '',
      tasks: [],
    });
  }

  for (const m of db.meetings.filter((x) => x.deptId === deptId && x.status === 'finalized' && x.id !== excludeMeetingId)) {
    for (const it of m.items) {
      if (it.outcome === 'deferred' && !carriedInto(db, it.id, excludeMeetingId)) {
        items.push({
          id: uid(),
          title: it.title,
          source: 'deferred',
          refMeetingId: m.id,
          refItemId: it.id,
          clauseId: it.clauseId,
          clauseVersion: it.clauseId ? db.clauses.find((c) => c.id === it.clauseId)?.current.version : undefined,
          deferReason: it.deferReason,
          notes: '',
          tasks: [],
        });
      }
    }
  }
  return items;
}

/** Meeting (not cancelled) whose agenda took up this deferred item, if any. */
export function carriedInto(db: DB, itemId: string, excludeMeetingId?: string): Meeting | undefined {
  return db.meetings.find((m) => m.id !== excludeMeetingId && m.status !== 'cancelled' && m.items.some((i) => i.refItemId === itemId));
}

export function clauseItem(c: Clause): AgendaItem {
  return {
    id: uid(),
    title: `${c.code} · ${c.current.title}`,
    source: 'clause',
    clauseId: c.id,
    clauseVersion: c.current.version,
    notes: '',
    tasks: [],
  };
}

/** Ops to create a new draft meeting (also marks carried-forward deferred items). */
export function createMeetingOps(db: DB, by: string, input: {
  deptId: string; seriesId?: string; title: string; date: string; start: string; end: string; place: string;
}): { id: string; ops: Op[] } {
  const id = uid();
  const items = buildDraftAgenda(db, input.deptId, input.seriesId, input.date);
  const invitees = deptMembers(db, input.deptId).map((m) => m.id);
  const meeting: Meeting = {
    id, ...input, status: 'draft', invitees, items, createdBy: by,
    log: [logEntry(by, 'બેઠકનો ડ્રાફ્ટ બનાવ્યો; એજન્ડા બંધારણ, બાકી સેવા અને મુલતવી મુદ્દા પરથી આપમેળે ભરાયો')],
  };
  const ops: Op[] = [{ col: 'meetings', id, data: meeting as never }];
  return { id, ops };
}

// ---------- scheduling ----------

export function scheduleOps(db: DB, by: string, m: Meeting): Op[] {
  const dept = deptById(db, m.deptId);
  const next: Meeting = { ...m, status: 'scheduled', log: [...m.log, logEntry(by, 'બેઠક નક્કી કરી અને આમંત્રિતોને જાણ કરી')] };
  const agenda = m.items.map((it, i) => `${i + 1}. ${it.title}`).join('\n');
  return [
    { col: 'meetings', id: m.id, data: next as never },
    ...noticeOps(
      db, m.invitees,
      `બેઠક: ${m.title}`,
      `${deptLabel(dept)}\n${fmtDate(m.date)}, ${m.start}–${m.end}, ${m.place}\n\nએજન્ડા:\n${agenda}`,
      `/meetings/${m.id}`,
    ),
  ];
}

export function rescheduleOps(db: DB, by: string, m: Meeting, patch: { date: string; start: string; end: string; place: string }, reason: string): Op[] {
  const prev = `${fmtDate(m.date)} ${m.start}–${m.end}, ${m.place}`;
  const next: Meeting = { ...m, ...patch, log: [...m.log, logEntry(by, `સમય બદલ્યો (અગાઉ ${prev}). કારણ: ${reason}`)] };
  const ops: Op[] = [{ col: 'meetings', id: m.id, data: next as never }];
  if (m.status === 'scheduled') {
    ops.push(...noticeOps(db, m.invitees, `બેઠકનો સમય બદલાયો: ${m.title}`,
      `નવો સમય: ${fmtDate(patch.date)}, ${patch.start}–${patch.end}, ${patch.place}\nકારણ: ${reason}`, `/meetings/${m.id}`));
  }
  return ops;
}

export function cancelOps(db: DB, by: string, m: Meeting, reason: string): Op[] {
  const next: Meeting = { ...m, status: 'cancelled', cancelReason: reason, log: [...m.log, logEntry(by, `બેઠક રદ કરી. કારણ: ${reason}`)] };
  // a cancelled meeting no longer counts as carrying deferred items, so they return to the next draft
  const ops: Op[] = [{ col: 'meetings', id: m.id, data: next as never }];
  if (m.status === 'scheduled') ops.push(...noticeOps(db, m.invitees, `બેઠક રદ: ${m.title}`, `કારણ: ${reason}`, `/meetings/${m.id}`));
  return ops;
}

// ---------- finalize ----------

export interface Problem { itemId?: string; text: string; blocking: boolean }

export function checkMinutes(db: DB, m: Meeting): Problem[] {
  const out: Problem[] = [];
  if (!m.items.length) out.push({ text: 'એજન્ડામાં એક પણ મુદ્દો નથી', blocking: true });
  for (const it of m.items) {
    const p = (text: string, blocking = true) => out.push({ itemId: it.id, text, blocking });
    if (!it.outcome) p('પરિણામ નોંધવાનું બાકી: નિર્ણય / માત્ર માહિતી / મુલતવી');
    if (it.outcome === 'deferred' && !it.deferReason?.trim()) p('મુલતવી રાખવાનું કારણ લખો');
    if (it.outcome === 'decision' && !it.notes.trim()) p('નિર્ણય શું લેવાયો તે લખો');
    if (it.outcome !== 'decision' && (it.tasks.length || it.amendment)) p('સેવા કે બંધારણ સુધારો માત્ર «નિર્ણય» પરિણામમાંથી બને');
    if (it.outcome === 'decision' && !it.clauseId && !it.amendment && it.tasks.length) p('બંધારણની કોઈ કલમ જોડાયેલી નથી', false);
    for (const t of it.tasks) {
      const who = memberById(db, t.assignee);
      if (!t.title.trim()) p('સેવાનું નામ લખો');
      if (!who || !who.active) p(`«${t.title || 'સેવા'}»: નોંધાયેલ સક્રિય જવાબદાર સભ્ય પસંદ કરો`);
      if (!t.workAt) p(`«${t.title || 'સેવા'}»: કામનો સમય નક્કી કરો`);
      if (!t.dueAt) p(`«${t.title || 'સેવા'}»: સમયમર્યાદા નક્કી કરો`);
      if (t.workAt && t.dueAt && t.dueAt < t.workAt) p(`«${t.title}»: સમયમર્યાદા કામના સમય પછી હોવી જોઈએ`);
      if (t.dueAt && t.dueAt < nowIST()) p(`«${t.title}»: સમયમર્યાદા વીતી ગઈ છે — નવી તારીખ નક્કી કરો`);
    }
    const a = it.amendment;
    if (a) {
      if (!a.reason.trim()) p('બંધારણ સુધારાનું કારણ લખો');
      if (a.kind !== 'remove' && (!a.title.trim() || !a.body.trim())) p('સુધારેલી કલમનું શીર્ષક અને લખાણ જરૂરી છે');
      if (a.kind === 'new' && !a.code.trim()) p('નવી કલમનો ક્રમાંક લખો');
      if (a.kind === 'new' && db.clauses.some((c) => c.deptId === m.deptId && c.code === a.code.trim())) p(`ક્રમાંક ${a.code} પહેલેથી છે`);
      if (a.kind !== 'new' && !db.clauses.some((c) => c.id === a.clauseId)) p('સુધારવાની કલમ પસંદ કરો');
      if (!a.effectiveDate) p('સુધારાની અમલ તારીખ નક્કી કરો');
    }
  }
  return out;
}

export function finalizeOps(db: DB, by: string, m: Meeting): Op[] {
  if (checkMinutes(db, m).some((p) => p.blocking)) throw new Error('નોંધ અધૂરી છે');
  const dept = deptById(db, m.deptId);
  const ops: Op[] = [];
  const now = nowIST();
  const clauses = new Map(db.clauses.map((c) => [c.id, structuredClone(c)]));
  const items = m.items.map((it) => ({ ...it }));

  for (const it of items) {
    // constitution amendment → new clause version linked to this meeting decision
    const a = it.amendment;
    if (a) {
      const src = `બેઠક «${m.title}», ${fmtDate(m.date)} — મુદ્દો: ${it.title}`;
      if (a.kind === 'new') {
        const id = `${m.deptId}-${a.code.trim()}`.toLowerCase();
        const order = Math.max(-1, ...[...clauses.values()].filter((c) => c.deptId === m.deptId).map((c) => c.order)) + 1;
        const c: Clause = {
          id, deptId: m.deptId, code: a.code.trim(), section: 'બેઠકના નિર્ણયથી ઉમેરાયેલી કલમો', order, agendaRule: 'asNeeded',
          current: { version: 1, title: a.title, body: a.body, sources: src, effectiveDate: a.effectiveDate, reason: a.reason, meetingId: m.id, itemId: it.id, approvedBy: by },
          history: [],
        };
        clauses.set(id, c);
        it.clauseId = id;
        it.clauseVersion = 1;
      } else {
        const c = clauses.get(a.clauseId)!;
        const v: ClauseVersion = {
          version: c.current.version + 1,
          title: a.kind === 'remove' ? c.current.title : a.title,
          body: a.kind === 'remove' ? c.current.body : a.body,
          sources: src,
          effectiveDate: a.effectiveDate,
          reason: a.reason,
          meetingId: m.id,
          itemId: it.id,
          approvedBy: by,
          removed: a.kind === 'remove',
        };
        c.history = [...c.history, c.current];
        c.current = v;
        it.clauseId = c.id;
        it.clauseVersion = v.version;
      }
      ops.push({ col: 'clauses', id: it.clauseId!, data: clauses.get(it.clauseId!) as never });
    }

    for (const dt of it.tasks) {
      const clause = it.clauseId ? clauses.get(it.clauseId) : undefined;
      const t: Task = {
        id: uid(), deptId: m.deptId, meetingId: m.id, itemId: it.id,
        decision: it.notes.slice(0, 500),
        clauseId: clause?.id, clauseCode: clause?.code, clauseVersion: clause?.current.version,
        title: dt.title, details: dt.details, assignee: dt.assignee, workAt: dt.workAt, dueAt: dt.dueAt,
        needsVerification: dt.needsVerification, status: 'open', createdAt: now,
        log: [logEntry(by, `બેઠક «${m.title}»ના નિર્ણયથી સોંપાઈ`)],
      };
      ops.push({ col: 'tasks', id: t.id, data: t as never });
      ops.push(...noticeOps(db, [dt.assignee], `નવી સેવા: ${dt.title}`,
        `${deptLabel(dept)} — બેઠક «${m.title}»\nકામનો સમય: ${fmtDateTime(dt.workAt)}\nસમયમર્યાદા: ${fmtDateTime(dt.dueAt)}`, `/seva/${t.id}`));
    }
  }

  ops.push({
    col: 'meetings', id: m.id,
    data: { ...m, items, status: 'finalized', finalizedBy: by, finalizedAt: now, log: [...m.log, logEntry(by, 'નોંધ ફાઇનલ કરી')] } as never,
  });
  return ops;
}

// ---------- tasks ----------

export type TaskAction = 'start' | 'note' | 'done' | 'submit' | 'approve' | 'return' | 'cancel' | 'reassign';

export function taskActions(db: DB, me: Member | undefined, t: Task): TaskAction[] {
  if (!me) return [];
  const mine = t.assignee === me.id;
  const head = isHead(me, t.deptId) && !mine; // a head never approves own seva
  const a: TaskAction[] = [];
  if (['done', 'cancelled'].includes(t.status)) return a;
  if (mine && t.status === 'open') a.push('start');
  if (mine || head) a.push('note');
  if (mine && t.status !== 'submitted') a.push(t.needsVerification ? 'submit' : 'done');
  if (head && t.status === 'submitted') a.push('approve', 'return');
  if (isHead(me, t.deptId)) a.push('reassign', 'cancel');
  return a;
}

const STATUS_AFTER: Partial<Record<TaskAction, TaskStatus>> = {
  start: 'inProgress', done: 'done', submit: 'submitted', approve: 'done', return: 'inProgress', cancel: 'cancelled',
};

export const ACTION_TEXT: Record<TaskAction, string> = {
  start: 'કામ શરૂ કર્યું', note: 'પ્રગતિ નોંધ', done: 'પૂર્ણ કર્યું', submit: 'ચકાસણી માટે જમા કર્યું',
  approve: 'ચકાસીને મંજૂર કર્યું', return: 'સુધારા માટે પરત મોકલ્યું', cancel: 'સેવા રદ કરી', reassign: 'જવાબદાર બદલ્યા',
};

export function taskActionOps(db: DB, me: Member, t: Task, action: TaskAction, text: string, newAssignee?: string): Op[] {
  if (!taskActions(db, me, t).includes(action)) throw new Error('આ કામ માટે પરવાનગી નથી');
  if (['return', 'cancel', 'reassign'].includes(action) && !text.trim()) throw new Error('કારણ લખવું જરૂરી છે');
  const next: Task = { ...t, status: STATUS_AFTER[action] ?? t.status, log: [...t.log, logEntry(me.id, ACTION_TEXT[action] + (text ? `: ${text}` : ''))] };
  const ops: Op[] = [];
  if (action === 'reassign') {
    if (!newAssignee || !memberById(db, newAssignee)?.active) throw new Error('નવા જવાબદાર સભ્ય પસંદ કરો');
    next.assignee = newAssignee;
    next.log[next.log.length - 1].text = `જવાબદાર બદલ્યા: ${memberName(db, t.assignee)} → ${memberName(db, newAssignee)}. કારણ: ${text}`;
    ops.push(...noticeOps(db, [newAssignee], `સેવા સોંપાઈ: ${t.title}`, `સમયમર્યાદા: ${fmtDateTime(t.dueAt)}`, `/seva/${t.id}`));
  }
  if (action === 'submit') ops.push(...noticeOps(db, headsOf(db, t.deptId).map((h) => h.id).filter((h) => h !== t.assignee), `ચકાસણી બાકી: ${t.title}`, `${memberName(db, t.assignee)} દ્વારા જમા`, `/seva/${t.id}`));
  if (action === 'return' || action === 'approve' || action === 'cancel') ops.push(...noticeOps(db, [t.assignee], `${ACTION_TEXT[action]}: ${t.title}`, text, `/seva/${t.id}`));
  ops.unshift({ col: 'tasks', id: t.id, data: next as never });
  return ops;
}

// ---------- reminders ----------

export interface PlanningReminder { deptId: string; series: MeetingSeries; to: string[]; period: [string, string] }

/**
 * "Plan your meeting" reminders. From Monday 08:00 IST (weekly), the first Monday 08:00 of the month (monthly)
 * or of the quarter (quarterly), until a meeting of that series is created for the period.
 */
export function planningReminders(db: DB, now = nowIST()): PlanningReminder[] {
  const date = now.slice(0, 10);
  const out: PlanningReminder[] = [];
  for (const d of mainDepartments(db)) {
    for (const s of d.series ?? []) {
      const period = periodOf(s.frequency, date);
      const start = s.frequency === 'weekly' ? period[0] : firstMondayOfMonth(period[0]);
      if (`${date}T${now.slice(11, 16)}` < `${start}T08:00`) continue;
      const exists = activeMeetings(db, d.id, s.id).some((m) => m.date >= period[0] && m.date <= period[1]);
      if (exists) continue;
      const planners = plannersOf(db, d.id);
      const people = s.reminderTo === 'planner' && planners.length ? planners : headsOf(db, d.id);
      out.push({ deptId: d.id, series: s, to: people.map((p) => p.id), period });
    }
  }
  return out;
}

/** Draft-task default times: next day 10:00 work slot, deadline one week after the meeting at 17:00. */
export function defaultTaskTimes(meetingDate: string): Pick<DraftTask, 'workAt' | 'dueAt'> {
  return { workAt: `${addDays(meetingDate, 1)}T10:00`, dueAt: `${addDays(meetingDate, 7)}T17:00` };
}

/** All agenda items (across meetings) that referred to a clause — its discussion history. */
export function clauseDiscussions(db: DB, clauseId: string) {
  const out: { meeting: Meeting; item: AgendaItem }[] = [];
  for (const m of db.meetings) for (const it of m.items) if (it.clauseId === clauseId && m.status !== 'cancelled') out.push({ meeting: m, item: it });
  return out.sort((a, b) => b.meeting.date.localeCompare(a.meeting.date));
}
