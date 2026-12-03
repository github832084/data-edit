import { useEffect, useState } from 'react';
import { Icon, MeetingBadge, Modal, link, useApp } from '../components/ui';
import { canPlan, canSeeMeeting, createMeetingOps, deptById, deptLabel, mainDepartments, memberName, primarySeries } from '../logic/core';
import { addDays, fmtDate, fmtShort, guNum, mondayOf, todayIST, weekday } from '../logic/dates';

export function MeetingsPage() {
  const { db, me, readOnly } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const [tab, setTab] = useState<'upcoming' | 'past' | 'calendar'>('upcoming');
  const [dept, setDept] = useState('');
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [creating, setCreating] = useState<string | null>(q.get('new'));
  const plannable = mainDepartments(db).filter((d) => canPlan(me, d.id));
  const today = todayIST();
  const visible = db.meetings.filter((m) => canSeeMeeting(me, m) && (!dept || m.deptId === dept));
  const upcoming = visible.filter((m) => m.date >= today && m.status !== 'finalized').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const past = visible.filter((m) => m.date < today || m.status === 'finalized').sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div>
      <div className="page-head">
        <div className="row">
          <select className="in" value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">બધા વિભાગ</option>
            {mainDepartments(db).map((d) => <option key={d.id} value={d.id}>{deptLabel(d)}</option>)}
          </select>
        </div>
        {plannable.length > 0 && !readOnly && <button className="btn primary" onClick={() => setCreating('')}><Icon name="plus" size={16} /> નવી બેઠક</button>}
      </div>
      <div className="tabs">
        <button className={tab === 'upcoming' ? 'on' : ''} onClick={() => setTab('upcoming')}>આગામી ({guNum(upcoming.length)})</button>
        <button className={tab === 'past' ? 'on' : ''} onClick={() => setTab('past')}>થઈ ગયેલી ({guNum(past.length)})</button>
        <button className={tab === 'calendar' ? 'on' : ''} onClick={() => setTab('calendar')}>કૅલેન્ડર</button>
      </div>
      {tab === 'calendar' ? <CalendarView dept={dept} /> : (
        <div className="card">
          <table className="t">
            <thead><tr><th>તારીખ</th><th>બેઠક</th><th>સ્થિતિ</th><th>વિભાગ</th><th>એજન્ડા</th></tr></thead>
            <tbody>
              {(tab === 'upcoming' ? upcoming : past).map((m) => (
                <tr key={m.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(m.date)}<div className="sub">{m.start}–{m.end}</div></td>
                  <td><a href={L(`/meetings/${m.id}`)}>{m.title}</a></td>
                  <td><MeetingBadge s={m.status} /></td>
                  <td>{deptById(db, m.deptId)?.nameEn}</td>
                  <td>{guNum(m.items.length)} મુદ્દા</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(tab === 'upcoming' ? upcoming : past).length === 0 && <div className="empty">કોઈ બેઠક નથી.</div>}
        </div>
      )}
      {creating !== null && <NewMeeting initial={creating} onClose={() => { setCreating(null); if (q.get('new')) location.hash = L('/meetings'); }} />}
    </div>
  );
}

function NewMeeting({ initial, onClose }: { initial: string; onClose: () => void }) {
  const { db, me, run, go } = useApp();
  const plannable = mainDepartments(db).filter((d) => canPlan(me, d.id));
  const [d0, s0] = initial.split(':');
  const [deptId, setDeptId] = useState(plannable.some((d) => d.id === d0) ? d0 : plannable[0]?.id ?? '');
  const dept = deptById(db, deptId);
  const [seriesId, setSeriesId] = useState(s0 || primarySeries(dept)?.id || '');
  const series = dept?.series?.find((s) => s.id === seriesId);
  const [f, setF] = useState({ title: '', date: addDays(todayIST(), 1), start: '10:00', end: '11:00', place: 'સભાખંડ' });
  useEffect(() => { if (!dept?.series?.some((s) => s.id === seriesId)) setSeriesId(primarySeries(dept)?.id ?? ''); }, [deptId]); // eslint-disable-line
  const title = f.title || series?.name.split(' (')[1]?.replace(')', '') || series?.name || 'બેઠક';

  const create = async () => {
    const r = createMeetingOps(db, me.id, { deptId, seriesId: seriesId || undefined, title, date: f.date, start: f.start, end: f.end, place: f.place });
    if (await run(r.ops, 'ડ્રાફ્ટ બન્યો — એજન્ડા આપમેળે ભરાયો')) { onClose(); go(`/meetings/${r.id}`); }
  };
  return (
    <Modal title="નવી બેઠક" onClose={onClose}>
      <div className="form">
        <label className="field wide">વિભાગ
          <select value={deptId} onChange={(e) => setDeptId(e.target.value)}>{plannable.map((d) => <option key={d.id} value={d.id}>{deptLabel(d)}</option>)}</select>
        </label>
        <label className="field wide">બેઠકનો પ્રકાર
          <select value={seriesId} onChange={(e) => setSeriesId(e.target.value)}>
            {dept?.series?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value="">વધારાની / ખાસ બેઠક</option>
          </select>
        </label>
        <label className="field wide">શીર્ષક<input value={f.title} placeholder={title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="field">તારીખ<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="field">સ્થળ<input value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></label>
        <label className="field">શરૂ<input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
        <label className="field">પૂરી<input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
      </div>
      <p className="sub">એજન્ડાનો ડ્રાફ્ટ બંધારણના નિયમિત મુદ્દા, બાકી સેવાઓ અને મુલતવી મુદ્દા પરથી આપમેળે બનશે. પછી તમે ઉમેરો-ઘટાડો કરી શકો.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>રહેવા દો</button>
        <button className="btn primary" disabled={!deptId || !f.date} onClick={create}>ડ્રાફ્ટ બનાવો</button>
      </div>
    </Modal>
  );
}

function CalendarView({ dept }: { dept: string }) {
  const { db, me, readOnly } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const first = month + '-01';
  const start = mondayOf(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const meetings = db.meetings.filter((m) => canSeeMeeting(me, m) && m.status !== 'cancelled' && (!dept || m.deptId === dept));
  const tasks = db.tasks.filter((t) => (t.assignee === me.id || canPlan(me, t.deptId)) && !['done', 'cancelled'].includes(t.status) && (!dept || t.deptId === dept));
  const shift = (n: number) => { const d = new Date(first + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  return (
    <div className="card">
      <div className="card-head">
        <button className="btn sm" onClick={() => shift(-1)}>←</button>
        <h2>{fmtDate(first).split(', ')[1].replace(/^\d+ /, '')}</h2>
        <button className="btn sm" onClick={() => shift(1)}>→</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 4, fontSize: '0.8rem' }}>
        {['સોમ', 'મંગળ', 'બુધ', 'ગુરુ', 'શુક્ર', 'શનિ', 'રવિ'].map((d) => <div key={d} className="sub" style={{ textAlign: 'center' }}>{d}</div>)}
        {days.map((d) => (
          <div key={d} style={{ minHeight: 78, border: '1px solid var(--line)', borderRadius: 6, padding: 4, background: d === todayIST() ? 'var(--indigo-50)' : '#fff', opacity: d.slice(0, 7) === month ? 1 : 0.45, overflow: 'hidden' }}>
            <div style={{ fontWeight: weekday(d) === 0 ? 600 : 400 }}>{Number(d.slice(8))}</div>
            {meetings.filter((m) => m.date === d).map((m) => <a key={m.id} href={L(`/meetings/${m.id}`)} className="chip" style={{ display: 'block', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.start} {m.title}</a>)}
            {tasks.filter((t) => t.dueAt.slice(0, 10) === d).map((t) => <a key={t.id} href={L(`/seva/${t.id}`)} className="chip warn" style={{ display: 'block', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }} title={memberName(db, t.assignee)}>⏱ {t.title}</a>)}
          </div>
        ))}
      </div>
      <p className="sub">વાદળી: બેઠક · નારંગી: સેવાની સમયમર્યાદા ({fmtShort(days[0])} – {fmtShort(days[41])})</p>
    </div>
  );
}
