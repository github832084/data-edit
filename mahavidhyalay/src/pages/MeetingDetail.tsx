import { useEffect, useMemo, useState } from 'react';
import { Icon, MeetingBadge, Modal, TaskBadge, link, useApp, useReasonPrompt } from '../components/ui';
import {
  canPlan, canSeeMeeting, cancelOps, carriedInto, checkMinutes, clauseDiscussions, clauseItem, defaultTaskTimes, deptById, deptLabel,
  deptMembers, finalizeOps, isHead, logEntry, memberName, rescheduleOps, scheduleOps, uid,
} from '../logic/core';
import { fmtDate, fmtDateTime, todayIST } from '../logic/dates';
import type { AgendaItem, Amendment, Clause, DraftTask, Meeting, Outcome } from '../types';

const SOURCE_LABEL: Record<AgendaItem['source'], string> = {
  clause: 'બંધારણનો નિયમિત મુદ્દો', openTask: 'બાકી સેવા', deferred: 'મુલતવી મુદ્દો', added: 'ઉમેરેલો મુદ્દો',
};
const OUTCOME: [Outcome, string][] = [['decision', 'નિર્ણય લેવાયો'], ['info', 'માત્ર માહિતી'], ['deferred', 'મુલતવી']];

export function MeetingPage({ id }: { id: string }) {
  const { db, me, readOnly, run } = useApp();
  const saved = db.meetings.find((m) => m.id === id);
  const [draft, setDraft] = useState<Meeting | null>(null);
  const [showProblems, setShowProblems] = useState(false);
  const [edit, setEdit] = useState(false);
  const [pickClause, setPickClause] = useState(false);
  const reason = useReasonPrompt();
  // true while this screen holds unsaved edits; otherwise it follows the saved meeting live
  const [dirty, setDirty] = useState(false);

  useEffect(() => { if (saved && !dirty) setDraft(structuredClone(saved)); }, [saved, dirty]);
  useEffect(() => {
    const anchor = location.hash.split('#')[2];
    if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const problems = useMemo(() => (draft ? checkMinutes(db, draft) : []), [db, draft]);
  if (!saved || !draft) return <div className="card">બેઠક મળી નથી.</div>;
  if (!canSeeMeeting(me, saved)) return <div className="card">આ બેઠક જોવાની પરવાનગી નથી.</div>;

  const m = draft;
  const dept = deptById(db, m.deptId);
  const planner = canPlan(me, m.deptId) && !readOnly;
  const head = isHead(me, m.deptId) && !readOnly;
  const editingAgenda = planner && m.status === 'draft';
  const editingMinutes = planner && m.status === 'scheduled';
  const set = (patch: Partial<Meeting>) => { setDraft({ ...m, ...patch }); setDirty(true); };
  const setItem = (iid: string, patch: Partial<AgendaItem>) => set({ items: m.items.map((x) => (x.id === iid ? { ...x, ...patch } : x)) });
  const save = async (text = 'સાચવ્યું') => { if (await run([{ col: 'meetings', id: m.id, data: m as never }], text)) setDirty(false); };
  const blocking = problems.filter((p) => p.blocking);

  const schedule = async () => {
    if (!m.invitees.length) return alert('ઓછામાં ઓછો એક આમંત્રિત સભ્ય પસંદ કરો');
    await run(scheduleOps(db, me.id, m), 'બેઠક નક્કી — આમંત્રિતોને જાણ કરી');
  };
  const finalize = async () => {
    setShowProblems(true);
    if (blocking.length) return;
    if (!confirm('નોંધ ફાઇનલ કરવી છે? ત્યાર પછી સેવાઓ જવાબદારને દેખાશે અને બંધારણના સુધારા લાગુ થશે.')) return;
    await run(() => finalizeOps(db, me.id, m), 'નોંધ ફાઇનલ — સેવાઓ સોંપાઈ');
  };
  const reschedule = async () => setEdit(true);
  const cancel = async () => {
    const r = await reason.ask('બેઠક રદ કરવાનું કારણ');
    if (r) await run(cancelOps(db, me.id, saved, r), 'બેઠક રદ');
  };
  const addItem = (it: AgendaItem) => set({ items: [...m.items, it], log: m.log });
  const move = (i: number, d: number) => {
    const items = [...m.items];
    const [x] = items.splice(i, 1);
    items.splice(i + d, 0, x);
    set({ items });
  };

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head" style={{ alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ fontSize: '1.25rem' }}>{m.title}</h2>
            <div className="sub">{deptLabel(dept)}</div>
            <div style={{ marginTop: 6 }}>{fmtDate(m.date)} · {m.start}–{m.end} · {m.place}</div>
            {m.status === 'cancelled' && <div className="chip bad" style={{ marginTop: 6 }}>રદ: {m.cancelReason}</div>}
          </div>
          <MeetingBadge s={m.status} />
        </div>
        {planner && (
          <div className="row no-print">
            {editingAgenda && <button className="btn primary" onClick={schedule} disabled={dirty}>નક્કી કરો અને આમંત્રિતોને જાણ કરો</button>}
            {(m.status === 'draft' || m.status === 'scheduled') && <button className="btn" onClick={reschedule} disabled={dirty}>સમય / સ્થળ બદલો</button>}
            {(m.status === 'draft' || m.status === 'scheduled') && <button className="btn danger" onClick={cancel} disabled={dirty}>બેઠક રદ કરો</button>}
            {dirty && <button className="btn primary" onClick={() => save()}>ફેરફાર સાચવો</button>}
            {dirty && <span className="chip warn">સાચવવાનું બાકી</span>}
            {m.status === 'scheduled' && head && <button className="btn primary" onClick={finalize} disabled={dirty}>નોંધ ફાઇનલ કરો</button>}
            {m.status === 'scheduled' && !head && <span className="sub">નોંધ તૈયાર થયા પછી વિભાગના હેડ ફાઇનલ કરશે.</span>}
          </div>
        )}
        {m.status !== 'draft' && <div className="row no-print" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => print()}>છાપો / PDF</button></div>}
        {editingMinutes && m.date > todayIST() && <p className="sub">બેઠકના દિવસે દરેક મુદ્દાનું પરિણામ અહીં નોંધો.</p>}
      </section>

      {showProblems && problems.length > 0 && (
        <section className="card" style={{ borderColor: blocking.length ? '#f1b8b8' : undefined }}>
          <h3>{blocking.length ? 'ફાઇનલ કરતાં પહેલાં આટલું પૂરું કરો' : 'ધ્યાનમાં લો'}</h3>
          <ul className="problems">{problems.map((p, i) => <li key={i} className={p.blocking ? '' : 'soft'}>{p.itemId ? `મુદ્દો ${m.items.findIndex((x) => x.id === p.itemId) + 1}: ` : ''}{p.text}</li>)}</ul>
        </section>
      )}

      <section>
        <div className="page-head" style={{ marginBottom: 10 }}>
          <h2>એજન્ડા {m.status === 'finalized' ? 'અને નોંધ' : ''}</h2>
          {(editingAgenda || editingMinutes) && (
            <div className="row">
              <button className="btn sm" onClick={() => setPickClause(true)}><Icon name="scroll" size={15} /> બંધારણની કલમ ઉમેરો</button>
              <button className="btn sm" onClick={() => addItem({ id: uid(), title: '', source: 'added', notes: '', tasks: [] })}><Icon name="plus" size={15} /> નવો મુદ્દો</button>
            </div>
          )}
        </div>
        {m.items.length === 0 && <div className="card empty">એજન્ડામાં હજી કોઈ મુદ્દો નથી.</div>}
        {m.items.map((it, i) => (
          <ItemCard key={it.id} m={m} it={it} n={i + 1} agendaMode={editingAgenda} minutesMode={editingMinutes}
            problems={showProblems ? problems.filter((p) => p.itemId === it.id) : []}
            onChange={(p) => setItem(it.id, p)}
            onRemove={() => set({ items: m.items.filter((x) => x.id !== it.id) })}
            onMove={(d) => move(i, d)} first={i === 0} last={i === m.items.length - 1} />
        ))}
      </section>

      <div className="grid g2">
        <Invitees m={m} editable={editingAgenda} onChange={(invitees) => set({ invitees })} />
        <section className="card">
          <h2>ઇતિહાસ</h2>
          <ul className="timeline" style={{ marginTop: 10 }}>
            {[...m.log].reverse().map((l, i) => <li key={i}><b>{memberName(db, l.by)}</b> — {l.text}<div className="meta">{fmtDateTime(l.at)}</div></li>)}
          </ul>
        </section>
      </div>

      {pickClause && <ClausePicker deptId={m.deptId} onClose={() => setPickClause(false)} onPick={(c) => { addItem(clauseItem(c)); setPickClause(false); }} />}
      {edit && <EditTime m={saved} onClose={() => setEdit(false)} />}
      {reason.el}
    </div>
  );

  function EditTime({ m: mt, onClose }: { m: Meeting; onClose: () => void }) {
    const [f, setF] = useState({ date: mt.date, start: mt.start, end: mt.end, place: mt.place, reason: '' });
    const ok = async () => {
      const ops = rescheduleOps(db, me.id, mt, { date: f.date, start: f.start, end: f.end, place: f.place }, f.reason);
      if (await run(ops, 'સમય બદલાયો')) onClose();
    };
    return (
      <Modal title="સમય / સ્થળ બદલો" onClose={onClose}>
        <div className="form">
          <label className="field">તારીખ<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="field">સ્થળ<input value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></label>
          <label className="field">શરૂ<input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
          <label className="field">પૂરી<input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
          <label className="field wide">કારણ<textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
        </div>
        <p className="sub">{mt.status === 'scheduled' ? 'આમંત્રિતોને નવા સમયની જાણ થશે. અગાઉનો સમય ઇતિહાસમાં રહેશે.' : ''}</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>રહેવા દો</button>
          <button className="btn primary" disabled={!f.reason.trim()} onClick={ok}>સાચવો</button>
        </div>
      </Modal>
    );
  }
}

function ItemCard(props: {
  m: Meeting; it: AgendaItem; n: number; agendaMode: boolean; minutesMode: boolean; problems: { text: string; blocking: boolean }[];
  onChange: (p: Partial<AgendaItem>) => void; onRemove: () => void; onMove: (d: number) => void; first: boolean; last: boolean;
}) {
  const { db, me, readOnly } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const { m, it, agendaMode, minutesMode, onChange } = props;
  const clause = db.clauses.find((c) => c.id === it.clauseId);
  const finalized = m.status === 'finalized';
  const refMeeting = it.refMeetingId ? db.meetings.find((x) => x.id === it.refMeetingId) : undefined;
  const refTask = it.refTaskId ? db.tasks.find((t) => t.id === it.refTaskId) : undefined;
  const tasksMade = finalized ? db.tasks.filter((t) => t.meetingId === m.id && t.itemId === it.id) : [];
  const editable = agendaMode || minutesMode;
  const members = db.members.filter((x) => x.active);
  const dmIds = new Set(deptMembers(db, m.deptId).map((x) => x.id));
  const sortedMembers = [...members].sort((a, b) => Number(dmIds.has(b.id)) - Number(dmIds.has(a.id)));
  const setTask = (tid: string, p: Partial<DraftTask>) => onChange({ tasks: it.tasks.map((t) => (t.id === tid ? { ...t, ...p } : t)) });
  const addTask = () => onChange({ tasks: [...it.tasks, { id: uid(), title: '', details: '', assignee: '', needsVerification: false, ...defaultTaskTimes(m.date) }] });
  const setAmend = (p: Partial<Amendment> | null) =>
    onChange({ amendment: p === null ? undefined : { ...(it.amendment ?? { clauseId: clause?.id ?? '', kind: clause ? 'change' : 'new', code: '', title: clause?.current.title ?? '', body: clause?.current.body ?? '', reason: '', effectiveDate: m.date }), ...p } });

  return (
    <div className={`item ${props.problems.some((p) => p.blocking) ? 'bad' : ''}`} id={it.id}>
      <div className="item-head">
        <div className="item-num">{props.n}</div>
        <div className="grow" style={{ flex: 1, minWidth: 0 }}>
          {editable && it.source === 'added' && !it.clauseId ? (
            <input className="in" style={{ width: '100%', fontWeight: 600 }} placeholder="મુદ્દાનું શીર્ષક" value={it.title} onChange={(e) => onChange({ title: e.target.value })} />
          ) : <h3>{it.title}</h3>}
          <div className="row" style={{ marginTop: 4, gap: 6 }}>
            <span className="chip gray">{SOURCE_LABEL[it.source]}</span>
            {finalized && it.outcome && <span className={`chip ${it.outcome === 'decision' ? 'ok' : it.outcome === 'deferred' ? 'warn' : ''}`}>{OUTCOME.find((o) => o[0] === it.outcome)?.[1]}</span>}
            {it.outcome === 'deferred' && finalized && carriedInto(db, it.id) && <a className="chip warn" href={L(`/meetings/${carriedInto(db, it.id)!.id}`)}>આગલી બેઠકમાં લીધો →</a>}
          </div>
        </div>
        {agendaMode && (
          <div className="row" style={{ gap: 4 }}>
            <button className="btn sm" disabled={props.first} onClick={() => props.onMove(-1)} aria-label="ઉપર">↑</button>
            <button className="btn sm" disabled={props.last} onClick={() => props.onMove(1)} aria-label="નીચે">↓</button>
            <button className="btn sm danger" onClick={props.onRemove}>કાઢો</button>
          </div>
        )}
      </div>

      {/* context: where this item came from */}
      {it.source === 'deferred' && refMeeting && (
        <div className="clause-ref">મૂળ બેઠક: <a href={L(`/meetings/${refMeeting.id}#${it.refItemId}`)}>{refMeeting.title}, {fmtDate(refMeeting.date)}</a> — મુલતવીનું કારણ: {it.deferReason}</div>
      )}
      {it.source === 'openTask' && refTask && (
        <div className="clause-ref">સેવા: <a href={L(`/seva/${refTask.id}`)}>{refTask.title}</a> <TaskBadge s={refTask.status} /> · મૂળ નિર્ણય: {refTask.decision.slice(0, 160)}</div>
      )}
      {clause ? <ClauseContext clause={clause} version={it.clauseVersion} meetingId={m.id} /> : editable && (
        <div className="row" style={{ marginTop: 8 }}>
          <select className="in" value="" onChange={(e) => { const c = db.clauses.find((x) => x.id === e.target.value); if (c) onChange({ clauseId: c.id, clauseVersion: c.current.version }); }}>
            <option value="">બંધારણની કલમ જોડો…</option>
            {db.clauses.filter((c) => c.deptId === m.deptId && !c.current.removed).sort((a, b) => a.order - b.order).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.current.title}</option>)}
          </select>
        </div>
      )}

      {/* minutes */}
      {minutesMode && (
        <div className="sub-box">
          <div className="outcomes" role="group" aria-label="પરિણામ">
            {OUTCOME.map(([o, l]) => <button key={o} className={it.outcome === o ? 'on' : ''} onClick={() => onChange({ outcome: o })}>{l}</button>)}
          </div>
          <label className="field" style={{ marginTop: 10 }}>{it.outcome === 'decision' ? 'નિર્ણય' : 'નોંધ'}
            <textarea value={it.notes} onChange={(e) => onChange({ notes: e.target.value })} />
          </label>
          {it.outcome === 'deferred' && (
            <label className="field" style={{ marginTop: 8 }}>મુલતવી રાખવાનું કારણ (આગલી બેઠકના એજન્ડામાં આપમેળે આવશે)
              <input value={it.deferReason ?? ''} onChange={(e) => onChange({ deferReason: e.target.value })} />
            </label>
          )}
          {it.outcome === 'decision' && (
            <>
              <h3 style={{ marginTop: 14 }}>આ નિર્ણયથી સોંપાતી સેવા</h3>
              {it.tasks.map((t) => (
                <div key={t.id} className="card" style={{ marginTop: 8, padding: 12 }}>
                  <div className="form">
                    <label className="field wide">સેવા<input value={t.title} onChange={(e) => setTask(t.id, { title: e.target.value })} /></label>
                    <label className="field">જવાબદાર સભ્ય
                      <select value={t.assignee} onChange={(e) => setTask(t.id, { assignee: e.target.value })}>
                        <option value="">પસંદ કરો</option>
                        {sortedMembers.map((x) => <option key={x.id} value={x.id}>{x.name}{dmIds.has(x.id) ? '' : ' (બીજો વિભાગ)'}</option>)}
                      </select>
                    </label>
                    <label className="field">કામનો સમય<input type="datetime-local" value={t.workAt} onChange={(e) => setTask(t.id, { workAt: e.target.value })} /></label>
                    <label className="field">સમયમર્યાદા<input type="datetime-local" value={t.dueAt} onChange={(e) => setTask(t.id, { dueAt: e.target.value })} /></label>
                    <label className="check"><input type="checkbox" checked={t.needsVerification} onChange={(e) => setTask(t.id, { needsVerification: e.target.checked })} /> હેડની ચકાસણી પછી પૂર્ણ</label>
                    <label className="field wide">વિગત<textarea value={t.details} onChange={(e) => setTask(t.id, { details: e.target.value })} /></label>
                  </div>
                  <button className="btn sm danger" style={{ marginTop: 8 }} onClick={() => onChange({ tasks: it.tasks.filter((x) => x.id !== t.id) })}>સેવા કાઢો</button>
                </div>
              ))}
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn sm" onClick={addTask}><Icon name="plus" size={14} /> સેવા ઉમેરો</button>
                {!it.amendment && <button className="btn sm" onClick={() => setAmend({})}><Icon name="scroll" size={14} /> બંધારણમાં સુધારો / નવી કલમ</button>}
              </div>
              {it.amendment && <AmendmentEditor m={m} a={it.amendment} onChange={setAmend} />}
            </>
          )}
        </div>
      )}

      {/* finalized minutes */}
      {finalized && (
        <div style={{ marginTop: 10 }}>
          {it.notes && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{it.notes}</p>}
          {it.outcome === 'deferred' && <p className="sub">મુલતવીનું કારણ: {it.deferReason}</p>}
          {tasksMade.length > 0 && (
            <ul className="list">
              {tasksMade.map((t) => (
                <li key={t.id}><div className="grow"><a href={L(`/seva/${t.id}`)}>{t.title}</a><div className="meta">{memberName(db, t.assignee)} · સમયમર્યાદા {fmtDateTime(t.dueAt)}</div></div><TaskBadge s={t.status} /></li>
              ))}
            </ul>
          )}
          {it.amendment && <div className="clause-ref">બંધારણ સુધારો: {it.amendment.kind === 'new' ? 'નવી કલમ' : it.amendment.kind === 'remove' ? 'કલમ રદ' : 'કલમમાં ફેરફાર'} — <a href={L(`/clause/${it.clauseId}`)}>{clause?.code} · આવૃત્તિ {it.clauseVersion}</a>, અમલ {fmtDate(it.amendment.effectiveDate)}. કારણ: {it.amendment.reason}</div>}
        </div>
      )}
      {props.problems.length > 0 && <ul className="problems">{props.problems.map((p, i) => <li key={i} className={p.blocking ? '' : 'soft'}>{p.text}</li>)}</ul>}
    </div>
  );
}

/** Shows the linked clause and its history: earlier amendments and earlier meetings where it was discussed. */
function ClauseContext({ clause, version, meetingId }: { clause: Clause; version?: number; meetingId: string }) {
  const { db, me, readOnly } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const [open, setOpen] = useState(false);
  const earlier = clauseDiscussions(db, clause.id).filter((d) => d.meeting.id !== meetingId && d.meeting.status === 'finalized');
  const amendments = [...clause.history, clause.current].filter((v) => v.meetingId);
  return (
    <div className="clause-ref">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span>બંધારણ: <a href={L(`/clause/${clause.id}`)}>{clause.code} · {clause.current.title}</a> (આવૃત્તિ {clause.current.version}{version && version !== clause.current.version ? `; એજન્ડા બન્યો ત્યારે ${version}` : ''})</span>
        <button className="btn sm" onClick={() => setOpen(!open)}>{open ? 'બંધ કરો' : 'કલમ અને ઇતિહાસ'}</button>
      </div>
      {(amendments.length > 0 || earlier.length > 0) && (
        <div className="meta" style={{ marginTop: 4 }}>
          {amendments.length > 0 && <>છેલ્લો સુધારો: <a href={L(`/meetings/${amendments[amendments.length - 1].meetingId}#${amendments[amendments.length - 1].itemId}`)}>આવૃત્તિ {amendments[amendments.length - 1].version}, {fmtDate(amendments[amendments.length - 1].effectiveDate)}</a>. </>}
          {earlier.length > 0 && <>અગાઉ {earlier.length} બેઠકમાં ચર્ચા — છેલ્લે <a href={L(`/meetings/${earlier[0].meeting.id}#${earlier[0].item.id}`)}>{fmtDate(earlier[0].meeting.date)}</a>.</>}
        </div>
      )}
      {open && (
        <div style={{ marginTop: 8 }}>
          <div className="clause-body">{clause.current.body}</div>
          {earlier.length > 0 && (
            <>
              <h3 style={{ marginTop: 10 }}>અગાઉની ચર્ચાઓ</h3>
              <ul className="timeline">
                {earlier.map(({ meeting, item }) => (
                  <li key={item.id}><a href={L(`/meetings/${meeting.id}#${item.id}`)}>{meeting.title}, {fmtDate(meeting.date)}</a> — {OUTCOME.find((o) => o[0] === item.outcome)?.[1]}{item.notes ? `: ${item.notes.slice(0, 160)}` : ''}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function AmendmentEditor({ m, a, onChange }: { m: Meeting; a: Amendment; onChange: (p: Partial<Amendment> | null) => void }) {
  const { db } = useApp();
  const clauses = db.clauses.filter((c) => c.deptId === m.deptId && !c.current.removed).sort((x, y) => x.order - y.order);
  const prefix = deptById(db, m.deptId)?.clausePrefix ?? 'K';
  const nextCode = () => {
    const nums = db.clauses.filter((c) => c.deptId === m.deptId && c.code.startsWith(prefix + '-')).map((c) => Number(c.code.split('-')[1]) || 0);
    return `${prefix}-${String(Math.max(0, ...nums) + 1).padStart(2, '0')}`;
  };
  const old = db.clauses.find((c) => c.id === a.clauseId);
  return (
    <div className="card" style={{ marginTop: 10, padding: 12, borderColor: 'var(--indigo-100)' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3>બંધારણમાં સુધારો</h3>
        <button className="btn sm danger" onClick={() => onChange(null)}>સુધારો કાઢો</button>
      </div>
      <div className="form" style={{ marginTop: 8 }}>
        <label className="field">પ્રકાર
          <select value={a.kind} onChange={(e) => {
            const kind = e.target.value as Amendment['kind'];
            onChange(kind === 'new' ? { kind, clauseId: '', code: nextCode(), title: '', body: '' } : { kind });
          }}>
            <option value="change">હાલની કલમમાં ફેરફાર</option>
            <option value="new">નવી કલમ ઉમેરવી</option>
            <option value="remove">કલમ રદ કરવી</option>
          </select>
        </label>
        {a.kind === 'new' ? (
          <label className="field">નવો ક્રમાંક<input value={a.code} onChange={(e) => onChange({ code: e.target.value })} /></label>
        ) : (
          <label className="field">કલમ
            <select value={a.clauseId} onChange={(e) => { const c = db.clauses.find((x) => x.id === e.target.value); onChange({ clauseId: e.target.value, code: c?.code ?? '', title: c?.current.title ?? '', body: c?.current.body ?? '' }); }}>
              <option value="">પસંદ કરો</option>
              {clauses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.current.title}</option>)}
            </select>
          </label>
        )}
        <label className="field">અમલ તારીખ<input type="date" value={a.effectiveDate} onChange={(e) => onChange({ effectiveDate: e.target.value })} /></label>
        {a.kind !== 'remove' && <label className="field wide">શીર્ષક<input value={a.title} onChange={(e) => onChange({ title: e.target.value })} /></label>}
        {a.kind !== 'remove' && <label className="field wide">નવું લખાણ<textarea style={{ minHeight: 120 }} value={a.body} onChange={(e) => onChange({ body: e.target.value })} /></label>}
        <label className="field wide">કારણ<input value={a.reason} onChange={(e) => onChange({ reason: e.target.value })} /></label>
      </div>
      {a.kind === 'change' && old && old.current.body !== a.body && (
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
          <div><div className="sub">હાલનું</div><div className="diff-old">{old.current.body}</div></div>
          <div><div className="sub">નવું</div><div className="diff-new">{a.body}</div></div>
        </div>
      )}
      <p className="sub">હેડ નોંધ ફાઇનલ કરે ત્યારે બંધારણમાં નવી આવૃત્તિ બનશે અને તેમાં આ બેઠકની લિંક રહેશે.</p>
    </div>
  );
}

function Invitees({ m, editable, onChange }: { m: Meeting; editable: boolean; onChange: (ids: string[]) => void }) {
  const { db } = useApp();
  const [all, setAll] = useState(false);
  const dm = new Set(deptMembers(db, m.deptId).map((x) => x.id));
  const list = db.members.filter((x) => x.active && (all || dm.has(x.id) || m.invitees.includes(x.id)));
  return (
    <section className="card">
      <div className="card-head"><h2>આમંત્રિત સભ્યો ({m.invitees.length})</h2>
        {editable && <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> બધા સભ્યો બતાવો</label>}
      </div>
      {editable ? (
        <div style={{ display: 'grid', gap: 4 }}>
          {list.map((x) => (
            <label key={x.id} className="check">
              <input type="checkbox" checked={m.invitees.includes(x.id)} onChange={(e) => onChange(e.target.checked ? [...m.invitees, x.id] : m.invitees.filter((i) => i !== x.id))} />
              {x.name} <span className="sub">{x.designation}</span>
            </label>
          ))}
        </div>
      ) : (
        <ul className="list">{m.invitees.map((i) => <li key={i}>{memberName(db, i)}</li>)}</ul>
      )}
    </section>
  );
}

function ClausePicker({ deptId, onClose, onPick }: { deptId: string; onClose: () => void; onPick: (c: Clause) => void }) {
  const { db } = useApp();
  const [q, setQ] = useState('');
  const list = db.clauses.filter((c) => c.deptId === deptId && !c.current.removed && (c.code + c.current.title + c.current.body).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.order - b.order);
  return (
    <Modal title="બંધારણની કલમ એજન્ડામાં ઉમેરો" onClose={onClose}>
      <input className="in" style={{ width: '100%' }} autoFocus placeholder="શોધો" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="list" style={{ marginTop: 8 }}>
        {list.map((c) => (
          <li key={c.id}><div className="grow"><b>{c.code}</b> · {c.current.title}<div className="meta">{c.current.body.slice(0, 120)}</div></div><button className="btn sm" onClick={() => onPick(c)}>ઉમેરો</button></li>
        ))}
        {list.length === 0 && <li className="empty">આ વિભાગના બંધારણમાં કલમ નથી. «નવો મુદ્દો» ઉમેરી, નિર્ણયમાંથી નવી કલમ બનાવી શકાય.</li>}
      </ul>
    </Modal>
  );
}

export { logEntry };
