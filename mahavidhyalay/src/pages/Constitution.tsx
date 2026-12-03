import { useState } from 'react';
import { Modal, link, useApp } from '../components/ui';
import { clauseDiscussions, deptById, deptLabel, isHead, mainDepartments, memberName } from '../logic/core';
import { parseConstitution } from '../logic/constitutionParse';
import { fmtDate, todayIST } from '../logic/dates';
import type { AgendaRule, Clause, DB } from '../types';

const RULES: [AgendaRule, string][] = [
  ['every', 'દરેક નિયમિત બેઠકમાં'],
  ['monthFirst', 'મહિનાની પહેલી બેઠકમાં'],
  ['asNeeded', 'જરૂર મુજબ'],
];

export function ConstitutionPage({ deptId }: { deptId?: string }) {
  const { db, me, readOnly, run, go } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const depts = mainDepartments(db);
  const id = deptId || depts[0]?.id;
  const dept = deptById(db, id);
  const clauses = db.clauses.filter((c) => c.deptId === id).sort((a, b) => a.order - b.order);
  const sections = [...new Set(clauses.map((c) => c.section))];
  const head = isHead(me, id) && !readOnly;
  const [importing, setImporting] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const amended = clauses.filter((c) => c.history.length > 0).length;

  return (
    <div>
      <div className="tabs">
        {depts.map((d) => <button key={d.id} className={d.id === id ? 'on' : ''} onClick={() => go(`/constitution/${d.id}`)}>{d.nameEn} ({d.nameGu})</button>)}
      </div>
      <div className="page-head">
        <div>
          <h2>{deptLabel(dept)} — બંધારણ</h2>
          <div className="sub">{clauses.length} કલમ · {amended} કલમમાં બેઠકના નિર્ણયથી સુધારો · ફેરફાર માત્ર બેઠકના ફાઇનલ નિર્ણયથી થાય છે</div>
        </div>
        <div className="row no-print">
          <label className="check"><input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} /> રદ કલમો પણ</label>
          {clauses.length > 0 && <button className="btn" onClick={() => download(db, id)}>ફાઇલ ડાઉનલોડ</button>}
          {clauses.length > 0 && <button className="btn" onClick={() => print()}>છાપો / PDF</button>}
          {head && clauses.length === 0 && <button className="btn primary" onClick={() => setImporting(true)}>મંજૂર બંધારણ આયાત કરો</button>}
        </div>
      </div>
      {clauses.length === 0 && (
        <div className="card empty">
          આ વિભાગનું મંજૂર બંધારણ હજી ઉમેરાયું નથી. {head ? '«મંજૂર બંધારણ આયાત કરો»થી Google Docનું લખાણ મૂકો, અથવા બેઠકના નિર્ણયમાંથી નવી કલમ ઉમેરો.' : 'વિભાગના હેડ તે ઉમેરશે.'}
        </div>
      )}
      {sections.map((s) => (
        <section key={s} className="card" style={{ marginBottom: 14 }}>
          <h2 style={{ marginBottom: 6 }}>{s}</h2>
          <ul className="list">
            {clauses.filter((c) => c.section === s && (showRemoved || !c.current.removed)).map((c) => (
              <li key={c.id}>
                <div className="grow">
                  <a href={L(`/clause/${c.id}`)}><b>{c.code}</b> · {c.current.title}</a>
                  <div className="row" style={{ gap: 6, marginTop: 3 }}>
                    <span className="chip">આવૃત્તિ {c.current.version}</span>
                    {c.current.removed && <span className="chip bad">રદ</span>}
                    {c.current.meetingId && <a className="chip ok" href={L(`/meetings/${c.current.meetingId}#${c.current.itemId}`)}>સુધારો: {fmtDate(c.current.effectiveDate)}</a>}
                    {c.agendaRule !== 'asNeeded' && <span className="chip gray">એજન્ડા: {RULES.find((r) => r[0] === c.agendaRule)?.[1]}</span>}
                  </div>
                  <div className="meta clause-body" style={{ marginTop: 4 }}>{c.current.body.slice(0, 220)}{c.current.body.length > 220 ? '…' : ''}</div>
                </div>
                {head && (
                  <select className="in no-print" title="એજન્ડામાં ક્યારે આવે" value={c.agendaRule} onChange={(e) => run([{ col: 'clauses', id: c.id, data: { ...c, agendaRule: e.target.value } as never }], 'એજન્ડા નિયમ સાચવ્યો')}>
                    {RULES.map(([r, l]) => <option key={r} value={r}>{l}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {importing && dept && <ImportModal deptId={dept.id} onClose={() => setImporting(false)} />}
    </div>
  );
}

function ImportModal({ deptId, onClose }: { deptId: string; onClose: () => void }) {
  const { run } = useApp();
  const [text, setText] = useState('');
  const [date, setDate] = useState(todayIST());
  const parsed = text.trim() ? parseConstitution(text, deptId, date) : null;
  const save = async () => {
    if (!parsed) return;
    if (await run(parsed.clauses.map((c) => ({ col: 'clauses' as const, id: c.id, data: c as never })), `${parsed.clauses.length} કલમ ઉમેરાઈ`)) onClose();
  };
  return (
    <Modal title="મંજૂર બંધારણ આયાત કરો" onClose={onClose}>
      <p className="sub">મંજૂર Google Doc નું આખું લખાણ અહીં પેસ્ટ કરો અથવા .txt ફાઇલ પસંદ કરો. «AC-01 · શીર્ષક» પ્રકારના મથાળાથી કલમો અલગ પડશે અને «સ્રોત:» લાઇન સંદર્ભ તરીકે સચવાશે.</p>
      <input type="file" accept=".txt,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
      <textarea className="in" style={{ width: '100%', minHeight: 160, marginTop: 8 }} value={text} onChange={(e) => setText(e.target.value)} />
      <label className="field" style={{ marginTop: 8 }}>અમલ તારીખ<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {parsed && <p className="sub">મળેલી કલમો: {parsed.clauses.length} — {parsed.clauses.slice(0, 8).map((c) => c.code).join(', ')}{parsed.clauses.length > 8 ? '…' : ''}</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>રહેવા દો</button>
        <button className="btn primary" disabled={!parsed?.clauses.length} onClick={save}>સાચવો</button>
      </div>
    </Modal>
  );
}

/** Current constitution as a text file, with each clause's amendment trail and meeting reference. */
export function constitutionText(db: DB, deptId: string): string {
  const d = deptById(db, deptId);
  const clauses = db.clauses.filter((c) => c.deptId === deptId).sort((a, b) => a.order - b.order);
  const out = [`${deptLabel(d)} — બંધારણ`, `તારીખ ${fmtDate(todayIST())} મુજબની અમલી આવૃત્તિ`, ''];
  let sec = '';
  for (const c of clauses) {
    if (c.section !== sec) { sec = c.section; out.push('', sec, ''); }
    out.push(`${c.code} · ${c.current.title}${c.current.removed ? ' [રદ]' : ''}`, '', c.current.body, '');
    if (c.current.sources) out.push(`સ્રોત: ${c.current.sources}`);
    const trail = [...c.history, c.current].filter((v) => v.meetingId);
    for (const v of trail) {
      const mt = db.meetings.find((m) => m.id === v.meetingId);
      out.push(`સુધારો — આવૃત્તિ ${v.version}, અમલ ${fmtDate(v.effectiveDate)}: ${v.reason}. બેઠક: ${mt?.title ?? ''} (${mt ? fmtDate(mt.date) : ''}), મંજૂર: ${memberName(db, v.approvedBy ?? '')}`);
    }
    out.push('');
  }
  return out.join('\n');
}

function download(db: DB, deptId: string) {
  const blob = new Blob([constitutionText(db, deptId)], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `constitution-${deptId}-${todayIST()}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function ClausePage({ id }: { id: string }) {
  const { db, me, readOnly } = useApp();
  const L = (p: string) => link(p, readOnly ? me.id : undefined);
  const c = db.clauses.find((x) => x.id === id);
  if (!c) return <div className="card">કલમ મળી નથી.</div>;
  const versions = [...c.history, c.current].reverse();
  const talks = clauseDiscussions(db, c.id).filter((t) => t.meeting.status !== 'draft' || isHead(me, c.deptId));
  const tasks = db.tasks.filter((t) => t.clauseId === c.id);
  return (
    <div className="grid g2">
      <div className="stack">
        <section className="card">
          <div className="sub"><a href={L(`/constitution/${c.deptId}`)}>← {deptLabel(deptById(db, c.deptId))} — બંધારણ</a> · {c.section}</div>
          <h2 style={{ marginTop: 6, fontSize: '1.2rem' }}>{c.code} · {c.current.title}</h2>
          <div className="row" style={{ gap: 6, margin: '6px 0 12px' }}>
            <span className="chip">આવૃત્તિ {c.current.version}</span>
            <span className="chip gray">અમલ {fmtDate(c.current.effectiveDate)}</span>
            {c.current.removed && <span className="chip bad">રદ</span>}
          </div>
          <div className="clause-body">{c.current.body}</div>
          {c.current.sources && <p className="sub" style={{ marginTop: 12 }}>સ્રોત: {c.current.sources}</p>}
        </section>
        <section className="card">
          <h2>આવૃત્તિઓ</h2>
          <ul className="timeline" style={{ marginTop: 10 }}>
            {versions.map((v, i) => <VersionRow key={v.version} c={c} v={v} prev={versions[i + 1]} L={L} />)}
          </ul>
        </section>
      </div>
      <div className="stack">
        <section className="card">
          <h2>આ કલમ પર બેઠકોમાં ચર્ચા</h2>
          {talks.length === 0 && <div className="empty">હજી કોઈ બેઠકમાં ચર્ચા નથી.</div>}
          <ul className="list">
            {talks.map(({ meeting, item }) => (
              <li key={item.id}><div className="grow"><a href={L(`/meetings/${meeting.id}#${item.id}`)}>{meeting.title}</a><div className="meta">{fmtDate(meeting.date)}{item.notes ? ` — ${item.notes.slice(0, 120)}` : ''}</div></div></li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2>આ કલમ હેઠળ સોંપાયેલી સેવાઓ</h2>
          {tasks.length === 0 && <div className="empty">કોઈ સેવા નથી.</div>}
          <ul className="list">
            {tasks.filter((t) => t.assignee === me.id || isHead(me, t.deptId)).map((t) => (
              <li key={t.id}><div className="grow"><a href={L(`/seva/${t.id}`)}>{t.title}</a><div className="meta">{memberName(db, t.assignee)} · આવૃત્તિ {t.clauseVersion}</div></div></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function VersionRow({ c, v, prev, L }: { c: Clause; v: Clause['current']; prev?: Clause['current']; L: (p: string) => string }) {
  const { db } = useApp();
  const [open, setOpen] = useState(false);
  const mt = v.meetingId ? db.meetings.find((m) => m.id === v.meetingId) : undefined;
  return (
    <li>
      <b>આવૃત્તિ {v.version}</b> · અમલ {fmtDate(v.effectiveDate)} {v.removed && <span className="chip bad">રદ</span>}
      <div>{v.reason}</div>
      {mt && <div className="meta">બેઠક: <a href={L(`/meetings/${mt.id}#${v.itemId}`)}>{mt.title}, {fmtDate(mt.date)}</a> · મંજૂર: {memberName(db, v.approvedBy ?? '')}</div>}
      {prev && (prev.body !== v.body || prev.title !== v.title) && <button className="btn sm" style={{ marginTop: 4 }} onClick={() => setOpen(!open)}>{open ? 'બંધ' : 'શું બદલાયું?'}</button>}
      {open && prev && (
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
          <div className="diff-old">{prev.title}{'\n\n'}{prev.body}</div>
          <div className="diff-new">{v.title}{'\n\n'}{v.body}</div>
        </div>
      )}
      {c.current.version === v.version && null}
    </li>
  );
}
