import { useState } from 'react';
import { Icon, Modal, link, useApp } from '../components/ui';
import { deptLabel, mainDepartments } from '../logic/core';
import { nowIST } from '../logic/dates';
import type { Member } from '../types';

export function AdminPage() {
  const { db, me, run, store } = useApp();
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [editing, setEditing] = useState<Member | 'new' | null>(null);
  const [copied, setCopied] = useState(false);
  if (!me.isAdmin) return <div className="card">આ પાનું માત્ર મહાવિદ્યાલયની અધિકૃત વ્યક્તિ માટે છે.</div>;

  const depts = mainDepartments(db);
  const list = db.members
    .filter((m) => (m.name + m.email + (m.designation ?? '')).toLowerCase().includes(q.toLowerCase()))
    .filter((m) => !dept || m.headOf.includes(dept) || m.plannerOf.includes(dept) || m.memberOf.includes(dept))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const siteUrl = db.settings.appUrl || location.origin + location.pathname;
  const orphan = db.tasks.filter((t) => ['open', 'inProgress', 'submitted'].includes(t.status) && !db.members.find((m) => m.id === t.assignee)?.active);
  const copy = async () => {
    try { await navigator.clipboard.writeText(siteUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { prompt('લિંક કોપી કરો:', siteUrl); }
  };

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head"><h2>સભ્યયાદી ({db.members.filter((m) => m.active).length} સક્રિય)</h2>
          <div className="row">
            <button className="btn" onClick={copy}><Icon name="link" size={16} /> {copied ? 'કોપી થઈ ✓' : 'સાઇટ લિંક કોપી કરો'}</button>
            <button className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" size={16} /> નવો સભ્ય</button>
          </div>
        </div>
        <p className="sub">નવા સભ્યને ઉમેર્યા પછી સાઇટની લિંક મોકલો. તે પોતાના Google ખાતાથી (આ જ ઈમેલ) સાઇન ઇન કરે એટલે તેને પોતાનું કાર્યપાનું દેખાશે.</p>
        <div className="row" style={{ margin: '10px 0' }}>
          <input className="in" placeholder="નામ / ઈમેલ શોધો" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="in" value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">બધા વિભાગ</option>
            {depts.map((d) => <option key={d.id} value={d.id}>{deptLabel(d)}</option>)}
          </select>
        </div>
        <table className="t">
          <thead><tr><th>સભ્ય</th><th>ભૂમિકા</th><th>સ્થિતિ</th><th></th></tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id}>
                <td>{m.name}<div className="sub">{m.email} · {m.designation}</div></td>
                <td>
                  <div className="row" style={{ gap: 4 }}>
                    {m.isAdmin && <span className="chip">Admin</span>}
                    {m.headOf.map((d) => <span key={'h' + d} className="chip">હેડ: {db.departments.find((x) => x.id === d)?.nameEn}</span>)}
                    {m.plannerOf.map((d) => <span key={'p' + d} className="chip">આયોજક: {db.departments.find((x) => x.id === d)?.nameEn}</span>)}
                    {m.memberOf.filter((d) => depts.some((x) => x.id === d)).map((d) => <span key={'m' + d} className="chip gray">{db.departments.find((x) => x.id === d)?.nameEn}</span>)}
                  </div>
                </td>
                <td>{m.active ? <span className="chip ok">સક્રિય</span> : <span className="chip bad">બંધ</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn sm" onClick={() => setEditing(m)}>ફેરફાર</button>{' '}
                  {m.id !== me.id && <a className="btn sm" href={link('/', m.id)} target="_blank" rel="noopener"><Icon name="eye" size={14} /> યુઝર વ્યૂ</a>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {orphan.length > 0 && (
        <section className="card">
          <h2>ફરી સોંપવાની બાકી ({orphan.length})</h2>
          <p className="sub">આ સેવાઓના જવાબદાર સભ્યની ઍક્સેસ બંધ છે. વિભાગના હેડ સેવા ખોલી કારણ સાથે «ફરી સોંપો» કરે.</p>
          <ul className="list">{orphan.map((t) => <li key={t.id}><a href={`#/seva/${t.id}`}>{t.title}</a></li>)}</ul>
        </section>
      )}

      <section className="card">
        <h2>સંદેશ ગોઠવણી</h2>
        <div className="form" style={{ marginTop: 10 }}>
          <label className="check wide">
            <input type="checkbox" checked={db.settings.emailEnabled} disabled={store.demo}
              onChange={(e) => {
                if (e.target.checked && !confirm('હવેથી બેઠક અને સેવાના સંદેશા સભ્યોને ઈમેલથી પણ જશે. ચાલુ કરવું છે?')) return;
                run([{ col: 'settings', id: 'app', data: { ...db.settings, emailEnabled: e.target.checked } }], 'સાચવ્યું');
              }} />
            ઈમેલથી સંદેશા મોકલો (બંધ હોય ત્યારે માત્ર એપમાં દેખાય) {store.demo && '— ડેમોમાં બંધ'}
          </label>
          <label className="field wide">સાઇટની લિંક (ઈમેલમાં જાય)
            <input defaultValue={db.settings.appUrl} placeholder={location.origin + location.pathname}
              onBlur={(e) => e.target.value !== db.settings.appUrl && run([{ col: 'settings', id: 'app', data: { ...db.settings, appUrl: e.target.value.trim() } }], 'સાચવ્યું')} />
          </label>
        </div>
      </section>

      {editing && <MemberEditor m={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function MemberEditor({ m, onClose }: { m?: Member; onClose: () => void }) {
  const { db, me, run } = useApp();
  const depts = mainDepartments(db);
  const [f, setF] = useState<Member>(m ?? { id: '', email: '', name: '', designation: '', active: true, isAdmin: false, headOf: [], plannerOf: [], memberOf: [], createdAt: nowIST() });
  const toggle = (key: 'headOf' | 'plannerOf' | 'memberOf', id: string, on: boolean) =>
    setF({ ...f, [key]: on ? [...new Set([...f[key], id])] : f[key].filter((x) => x !== id) });
  const email = f.email.trim().toLowerCase();
  const exists = !m && db.members.some((x) => x.id === email);
  const valid = f.name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && !exists;

  const save = async () => {
    const next: Member = { ...f, id: m?.id ?? email, email: m?.email ?? email, name: f.name.trim() };
    if (m && m.active && !next.active) {
      const open = db.tasks.filter((t) => t.assignee === m.id && ['open', 'inProgress', 'submitted'].includes(t.status)).length;
      if (!confirm(`${m.name}ની ઍક્સેસ બંધ કરવી છે?${open ? ` તેમની ${open} અધૂરી સેવા હેડને «ફરી સોંપવાની બાકી» તરીકે દેખાશે.` : ''}`)) return;
    }
    if (await run([{ col: 'members', id: next.id, data: next as never }], 'સભ્ય સાચવ્યા')) onClose();
  };

  return (
    <Modal title={m ? 'સભ્યની વિગત' : 'નવો સભ્ય'} onClose={onClose}>
      <div className="form">
        <label className="field wide">નામ<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field wide">સાઇન-ઇન ઈમેલ (Google ખાતું)<input value={f.email} disabled={!!m} onChange={(e) => setF({ ...f, email: e.target.value })} />{exists && <span style={{ color: 'var(--bad)' }}>આ ઈમેલ પહેલેથી છે</span>}</label>
        <label className="field wide">હોદ્દો<input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></label>
      </div>
      <table className="t" style={{ marginTop: 12 }}>
        <thead><tr><th>વિભાગ</th><th>હેડ</th><th>આયોજક</th><th>સભ્ય</th></tr></thead>
        <tbody>
          {depts.map((d) => (
            <tr key={d.id}>
              <td>{d.nameEn}<div className="sub">{d.nameGu}</div></td>
              <td><input type="checkbox" aria-label="હેડ" checked={f.headOf.includes(d.id)} onChange={(e) => toggle('headOf', d.id, e.target.checked)} /></td>
              <td><input type="checkbox" aria-label="આયોજક" checked={f.plannerOf.includes(d.id)} onChange={(e) => toggle('plannerOf', d.id, e.target.checked)} /></td>
              <td><input type="checkbox" aria-label="સભ્ય" checked={f.memberOf.includes(d.id)} onChange={(e) => toggle('memberOf', d.id, e.target.checked)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ marginTop: 12 }}>
        <label className="check"><input type="checkbox" checked={f.isAdmin} disabled={m?.id === me.id} onChange={(e) => setF({ ...f, isAdmin: e.target.checked })} /> અધિકૃત વ્યક્તિ (Admin)</label>
        <label className="check"><input type="checkbox" checked={f.active} disabled={m?.id === me.id} onChange={(e) => setF({ ...f, active: e.target.checked })} /> સક્રિય</label>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
        <button className="btn" onClick={onClose}>રહેવા દો</button>
        <button className="btn primary" disabled={!valid && !m} onClick={save}>સાચવો</button>
      </div>
    </Modal>
  );
}
