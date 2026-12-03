import { useState } from 'react';
import { Icon, MeetingBadge, TaskBadge, link, useApp } from '../components/ui';
import {
  ACTION_TEXT, canPlan, canSeeMeeting, deptById, deptLabel, isHead, mainDepartments, memberName, planningReminders, rootOf,
  taskActionOps, taskActions, type TaskAction,
} from '../logic/core';
import { fmtDate, fmtDateTime, fmtShort, nowIST, todayIST } from '../logic/dates';
import type { Task } from '../types';

const OPEN = ['open', 'inProgress', 'submitted'];

export function MySeva() {
  const { db, me, readOnly, run } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const now = nowIST();
  const myTasks = db.tasks.filter((t) => t.assignee === me.id && OPEN.includes(t.status)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const toVerify = db.tasks.filter((t) => t.status === 'submitted' && t.assignee !== me.id && isHead(me, t.deptId));
  const orphan = db.tasks.filter((t) => OPEN.includes(t.status) && isHead(me, t.deptId) && !db.members.find((m) => m.id === t.assignee)?.active);
  const toFinalize = db.meetings.filter((m) => m.status === 'scheduled' && m.date <= todayIST() && canPlan(me, m.deptId));
  const reminders = planningReminders(db).filter((r) => r.to.includes(me.id));
  const upcoming = db.meetings
    .filter((m) => (m.status === 'scheduled' || (m.status === 'draft' && canPlan(me, m.deptId))) && m.date >= todayIST() && canSeeMeeting(me, m))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 6);
  const notices = db.notices.filter((n) => n.to === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  const decisions = db.meetings.filter((m) => m.status === 'finalized' && canSeeMeeting(me, m))
    .flatMap((m) => m.items.filter((i) => i.outcome === 'decision').map((i) => ({ m, i })))
    .sort((a, b) => b.m.date.localeCompare(a.m.date)).slice(0, 5);
  const waiting = reminders.length + toVerify.length + toFinalize.length + orphan.length;

  return (
    <div className="stack">
      <div className="grid g5">
        {mainDepartments(db).map((d) => {
          const n = myTasks.filter((t) => rootOf(db, t.deptId)?.id === d.id).length;
          return (
            <a key={d.id} className="card dept-tile" href={L(`/departments/${d.id}`)}>
              <div className="ico"><Icon name={d.icon ?? 'layers'} size={26} /></div>
              <div className="l">{d.nameEn}<br /><span className="sub">{d.nameGu}</span></div>
              <div className="n">{n}</div>
            </a>
          );
        })}
      </div>

      <div className="grid g2">
        <div className="stack">
          <section className="card">
            <div className="card-head"><h2><Icon name="bell" /> મારા નિર્ણયની રાહમાં</h2><span className="chip">{waiting}</span></div>
            {waiting === 0 && <div className="empty">હમણાં કંઈ બાકી નથી.</div>}
            <ul className="list">
              {reminders.map((r) => (
                <li key={r.deptId + r.series.id}>
                  <span className="chip warn">યાદ</span>
                  <div className="grow">
                    <b>{r.series.name}</b> ગોઠવવાની બાકી છે
                    <div className="meta">{deptLabel(deptById(db, r.deptId))} · {fmtShort(r.period[0])} – {fmtShort(r.period[1])} · દર સોમવારે ૮:૦૦ IST યાદ</div>
                  </div>
                  {!readOnly && <a className="btn sm primary" href={L(`/meetings?new=${r.deptId}:${r.series.id}`)}>બેઠક ગોઠવો</a>}
                </li>
              ))}
              {toFinalize.map((m) => (
                <li key={m.id}>
                  <span className="chip">નોંધ</span>
                  <div className="grow"><a href={L(`/meetings/${m.id}`)}>{m.title}</a> — બેઠક થઈ ગઈ; નોંધ ભરી ફાઇનલ કરવાની બાકી<div className="meta">{fmtDate(m.date)}</div></div>
                </li>
              ))}
              {orphan.map((t) => (
                <li key={t.id}>
                  <span className="chip bad">ફરી સોંપવાની બાકી</span>
                  <div className="grow"><a href={L(`/seva/${t.id}`)}>{t.title}</a><div className="meta">{memberName(db, t.assignee)}ની ઍક્સેસ બંધ છે</div></div>
                </li>
              ))}
              {toVerify.map((t) => (
                <li key={t.id}>
                  <span className="chip warn">ચકાસણી</span>
                  <div className="grow"><a href={L(`/seva/${t.id}`)}>{t.title}</a><div className="meta">{memberName(db, t.assignee)} · {deptLabel(rootOf(db, t.deptId))}</div></div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card">
            <div className="card-head"><h2><Icon name="calendar" /> આગામી બેઠકો</h2><a href={L('/meetings')}>બધી જુઓ →</a></div>
            {upcoming.length === 0 && <div className="empty">કોઈ આગામી બેઠક નથી.</div>}
            <table className="t">
              <tbody>
                {upcoming.map((m) => (
                  <tr key={m.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{fmtShort(m.date)}<div className="sub">{m.start}–{m.end}</div></td>
                    <td><a href={L(`/meetings/${m.id}`)}>{m.title}</a> {m.status === 'draft' && <MeetingBadge s="draft" />}</td>
                    <td><span className="chip">{deptById(db, m.deptId)?.nameEn}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <div className="card-head"><h2><Icon name="check" /> તાજેતરના નિર્ણયો</h2></div>
            {decisions.length === 0 && <div className="empty">હજી કોઈ નિર્ણય નથી.</div>}
            <ul className="list">
              {decisions.map(({ m, i }) => (
                <li key={i.id}>
                  <span className="chip">{deptById(db, m.deptId)?.nameEn}</span>
                  <div className="grow"><a href={L(`/meetings/${m.id}#${i.id}`)}>{i.title}</a><div className="meta">{i.notes.slice(0, 140)}</div></div>
                  <span className="meta">{fmtShort(m.date)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <div className="card-head"><h2>મને સોંપેલી સેવાઓ</h2><span className="chip">{myTasks.length}</span></div>
            {myTasks.length === 0 && <div className="empty">હમણાં કોઈ સેવા સોંપેલી નથી.</div>}
            <ul className="list">
              {myTasks.map((t) => (
                <li key={t.id}>
                  <div className="grow">
                    <a href={L(`/seva/${t.id}`)}>{t.title}</a>
                    <div className="meta">{rootOf(db, t.deptId)?.nameEn} · સમયમર્યાદા {fmtDateTime(t.dueAt)}</div>
                  </div>
                  {t.dueAt < now ? <span className="chip bad">મોડું</span> : <TaskBadge s={t.status} />}
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <div className="card-head"><h2>સંદેશા</h2>
              {!readOnly && notices.some((n) => !n.read) && (
                <button className="btn sm" onClick={() => run(notices.filter((n) => !n.read).map((n) => ({ col: 'notices', id: n.id, data: { ...n, read: true } })))}>બધા વાંચ્યા</button>
              )}
            </div>
            {notices.length === 0 && <div className="empty">કોઈ સંદેશ નથી.</div>}
            <ul className="list">
              {notices.map((n) => (
                <li key={n.id}>
                  {!n.read && <span className="chip">નવો</span>}
                  <div className="grow"><a href={L(n.link)}>{n.title}</a><div className="meta" style={{ whiteSpace: 'pre-line' }}>{n.body.split('\n').slice(0, 2).join('\n')}</div></div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

export function TaskPage({ id }: { id: string }) {
  const { db, me, readOnly, run } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const t = db.tasks.find((x) => x.id === id);
  const [text, setText] = useState('');
  const [who, setWho] = useState('');
  if (!t) return <div className="card">સેવા મળી નથી.</div>;
  const mt = db.meetings.find((m) => m.id === t.meetingId);
  const allowed = t.assignee === me.id || isHead(me, t.deptId) || canPlan(me, t.deptId);
  if (!allowed) return <div className="card">આ સેવા જોવાની પરવાનગી નથી.</div>;
  const clause = db.clauses.find((c) => c.id === t.clauseId);
  const actions = readOnly ? [] : taskActions(db, me, t);
  const act = async (a: TaskAction) => {
    if (await run(() => taskActionOps(db, me, t, a, text, who), ACTION_TEXT[a])) { setText(''); setWho(''); }
  };

  return (
    <div className="grid g2">
      <div className="stack">
        <section className="card">
          <div className="card-head"><h2>{t.title}</h2><TaskBadge s={t.status} /></div>
          <table className="t"><tbody>
            <tr><td>જવાબદાર</td><td>{memberName(db, t.assignee)}</td></tr>
            <tr><td>વિભાગ</td><td>{deptLabel(deptById(db, t.deptId))}</td></tr>
            <tr><td>કામનો સમય</td><td>{fmtDateTime(t.workAt)}</td></tr>
            <tr><td>સમયમર્યાદા</td><td>{fmtDateTime(t.dueAt)} {t.dueAt < nowIST() && OPEN.includes(t.status) && <span className="chip bad">મોડું</span>}</td></tr>
            <tr><td>પૂર્ણતા</td><td>{t.needsVerification ? 'હેડની ચકાસણી પછી પૂર્ણ ગણાય' : 'જવાબદાર સભ્ય પૂર્ણ નોંધી શકે'}</td></tr>
            {t.details && <tr><td>વિગત</td><td style={{ whiteSpace: 'pre-wrap' }}>{t.details}</td></tr>}
          </tbody></table>
        </section>
        <section className="card">
          <h2>મૂળ નિર્ણય</h2>
          <p style={{ whiteSpace: 'pre-wrap' }}>{t.decision}</p>
          {mt && <div className="meta">બેઠક: <a href={L(`/meetings/${mt.id}#${t.itemId}`)}>{mt.title}</a>, {fmtDate(mt.date)}</div>}
          {clause && (
            <div className="clause-ref">
              બંધારણ: <a href={L(`/clause/${clause.id}`)}>{t.clauseCode} · આવૃત્તિ {t.clauseVersion}</a>
              {clause.current.version !== t.clauseVersion && <> — <span className="chip warn">હવે આવૃત્તિ {clause.current.version} અમલમાં</span></>}
            </div>
          )}
        </section>
        {actions.length > 0 && (
          <section className="card">
            <h2>આગળનું પગલું</h2>
            <div className="form" style={{ marginTop: 10 }}>
              <label className="field wide">નોંધ / કારણ<textarea value={text} onChange={(e) => setText(e.target.value)} /></label>
              {actions.includes('reassign') && (
                <label className="field">નવા જવાબદાર (ફરી સોંપવા માટે)
                  <select value={who} onChange={(e) => setWho(e.target.value)}>
                    <option value="">—</option>
                    {db.members.filter((m) => m.active && m.id !== t.assignee).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
              )}
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              {actions.map((a) => (
                <button key={a} className={`btn ${['done', 'submit', 'approve', 'start'].includes(a) ? 'primary' : ''} ${a === 'cancel' ? 'danger' : ''}`} onClick={() => act(a)}
                  disabled={(a === 'note' && !text.trim()) || (a === 'reassign' && !who)}>
                  {BTN[a]}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <section className="card">
        <h2>ઇતિહાસ</h2>
        <ul className="timeline" style={{ marginTop: 10 }}>
          {[...t.log].reverse().map((l, i) => <li key={i}><b>{memberName(db, l.by)}</b> — {l.text}<div className="meta">{fmtDateTime(l.at)}</div></li>)}
        </ul>
      </section>
    </div>
  );
}

const BTN: Record<TaskAction, string> = {
  start: 'કામ શરૂ કર્યું', note: 'પ્રગતિ નોંધો', done: 'પૂર્ણ થયું', submit: 'ચકાસણી માટે જમા કરો',
  approve: 'મંજૂર કરો — પૂર્ણ', return: 'સુધારા માટે પરત', cancel: 'સેવા રદ કરો', reassign: 'ફરી સોંપો',
};

export type { Task };
