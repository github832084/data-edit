import { useState } from 'react';
import { Icon, MeetingBadge, TaskBadge, link, useApp } from '../components/ui';
import { canPlan, canSeeMeeting, children, deptById, deptLabel, deptMembers, headsOf, isHead, mainDepartments, memberName, plannersOf, rootOf, uid } from '../logic/core';
import { fmtDate, fmtDateTime } from '../logic/dates';
import type { Department } from '../types';

const FREQ = { weekly: 'સાપ્તાહિક', monthly: 'માસિક', quarterly: 'ત્રિમાસિક' };

export function DepartmentsPage() {
  const { db, me, readOnly } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
      {mainDepartments(db).map((d) => {
        const open = db.tasks.filter((t) => rootOf(db, t.deptId)?.id === d.id && ['open', 'inProgress', 'submitted'].includes(t.status)).length;
        return (
          <section key={d.id} className="card">
            <div className="card-head">
              <h2><Icon name={d.icon ?? 'layers'} /> <a href={L(`/departments/${d.id}`)}>{deptLabel(d)}</a></h2>
            </div>
            <div className="meta">હેડ: {headsOf(db, d.id).map((m) => m.name).join(', ') || '—'} · આયોજક: {plannersOf(db, d.id).map((m) => m.name).join(', ') || '—'}</div>
            <div className="meta">બેઠક: {(d.series ?? []).map((s) => `${FREQ[s.frequency]} — ${s.name.split(' (')[0]}`).join('; ')}</div>
            <div className="row" style={{ margin: '8px 0' }}><span className="chip">{open} બાકી સેવા</span><span className="chip gray">{db.clauses.filter((c) => c.deptId === d.id).length} કલમ</span></div>
            <Tree id={d.id} />
          </section>
        );
      })}
    </div>
  );
}

function Tree({ id }: { id: string }) {
  const { db } = useApp();
  const kids = children(db, id);
  if (!kids.length) return null;
  return (
    <ul className="tree">
      {kids.map((k) => <li key={k.id}>{k.nameEn} <span className="sub">({k.nameGu})</span><Tree id={k.id} /></li>)}
    </ul>
  );
}

export function DepartmentPage({ id }: { id: string }) {
  const { db, me, readOnly, run } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const d = deptById(db, id);
  const [adding, setAdding] = useState<string | null>(null);
  const [name, setName] = useState({ en: '', gu: '' });
  if (!d) return <div className="card">વિભાગ મળ્યો નથી.</div>;
  const root = rootOf(db, id)!;
  const members = deptMembers(db, root.id);
  const tasks = db.tasks.filter((t) => rootOf(db, t.deptId)?.id === root.id && ['open', 'inProgress', 'submitted'].includes(t.status))
    .filter((t) => t.assignee === me.id || canPlan(me, root.id)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const meetings = db.meetings.filter((m) => m.deptId === root.id && canSeeMeeting(me, m)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const admin = me.isAdmin && !readOnly;

  const addBranch = async (parentId: string) => {
    if (!name.en.trim() || !name.gu.trim()) return;
    const nid = uid();
    const dept: Department = { id: nid, nameEn: name.en.trim(), nameGu: name.gu.trim(), parentId, order: children(db, parentId).length };
    if (await run([{ col: 'departments', id: nid, data: dept as never }], 'શાખા ઉમેરાઈ')) { setAdding(null); setName({ en: '', gu: '' }); }
  };

  const branches = (pid: string): JSX.Element => (
    <ul className="tree">
      {children(db, pid).map((k) => (
        <li key={k.id}>{k.nameEn} <span className="sub">({k.nameGu})</span>
          {admin && <button className="btn sm" style={{ marginLeft: 6 }} onClick={() => setAdding(k.id)}>+ પેટાશાખા</button>}
          {adding === k.id && addForm(k.id)}
          {branches(k.id)}
        </li>
      ))}
    </ul>
  );
  const addForm = (pid: string) => (
    <div className="row" style={{ margin: '6px 0' }}>
      <input className="in" placeholder="English name" value={name.en} onChange={(e) => setName({ ...name, en: e.target.value })} />
      <input className="in" placeholder="ગુજરાતી નામ" value={name.gu} onChange={(e) => setName({ ...name, gu: e.target.value })} />
      <button className="btn sm primary" onClick={() => addBranch(pid)}>ઉમેરો</button>
      <button className="btn sm" onClick={() => setAdding(null)}>રહેવા દો</button>
    </div>
  );

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head"><h2 style={{ fontSize: '1.2rem' }}><Icon name={root.icon ?? 'layers'} /> {deptLabel(d)}</h2>
          <a className="btn" href={L(`/constitution/${root.id}`)}><Icon name="scroll" size={16} /> બંધારણ</a></div>
        <div className="meta">હેડ: {headsOf(db, root.id).map((m) => m.name).join(', ') || '— (વહીવટમાંથી નીમો)'} · બેઠક આયોજક: {plannersOf(db, root.id).map((m) => m.name).join(', ') || '—'}</div>
        <ul className="list" style={{ marginTop: 8 }}>
          {(root.series ?? []).map((s) => (
            <li key={s.id}><span className="chip">{FREQ[s.frequency]}</span><div className="grow">{s.name}<div className="meta">યાદ: {s.frequency === 'weekly' ? 'દર સોમવારે' : 'પહેલા સોમવારે'} ૮:૦૦ IST, {s.reminderTo === 'head' ? 'હેડને' : 'આયોજકને'}</div></div></li>
          ))}
        </ul>
      </section>
      <div className="grid g2">
        <div className="stack">
          <section className="card">
            <h2>બાકી સેવાઓ</h2>
            {tasks.length === 0 && <div className="empty">કોઈ બાકી સેવા નથી.</div>}
            <ul className="list">
              {tasks.map((t) => (
                <li key={t.id}><div className="grow"><a href={L(`/seva/${t.id}`)}>{t.title}</a><div className="meta">{memberName(db, t.assignee)} · {fmtDateTime(t.dueAt)}</div></div><TaskBadge s={t.status} /></li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h2>બેઠકો</h2>
            <ul className="list">
              {meetings.map((m) => <li key={m.id}><div className="grow"><a href={L(`/meetings/${m.id}`)}>{m.title}</a><div className="meta">{fmtDate(m.date)}</div></div><MeetingBadge s={m.status} /></li>)}
            </ul>
            {meetings.length === 0 && <div className="empty">હજી કોઈ બેઠક નથી.</div>}
          </section>
        </div>
        <div className="stack">
          <section className="card">
            <div className="card-head"><h2>શાખાઓ</h2>{admin && <button className="btn sm" onClick={() => setAdding(root.id)}>+ શાખા</button>}</div>
            {adding === root.id && addForm(root.id)}
            {branches(root.id)}
          </section>
          <section className="card">
            <h2>સભ્યો ({members.length})</h2>
            <ul className="list">
              {members.map((m) => (
                <li key={m.id}><div className="grow">{m.name}<div className="meta">{m.designation}</div></div>
                  {m.headOf.includes(root.id) && <span className="chip">હેડ</span>}
                  {m.plannerOf.includes(root.id) && <span className="chip">આયોજક</span>}
                </li>
              ))}
            </ul>
            {isHead(me, root.id) && !me.isAdmin && <p className="sub">સભ્યો અને ભૂમિકાઓ મહાવિદ્યાલયની અધિકૃત વ્યક્તિ «વહીવટ»માંથી ગોઠવે છે.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
