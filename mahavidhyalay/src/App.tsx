import { useEffect, useMemo, useState } from 'react';
import type { DB, Op } from './types';
import type { AuthState, Store } from './data/store';
import { me as findMe } from './data/store';
import { AppCtx, Icon, link, type Ctx } from './components/ui';
import { planningReminders } from './logic/core';
import { MySeva, TaskPage } from './pages/MySeva';
import { MeetingsPage } from './pages/Meetings';
import { MeetingPage } from './pages/MeetingDetail';
import { DepartmentsPage, DepartmentPage } from './pages/Departments';
import { ConstitutionPage, ClausePage } from './pages/Constitution';
import { AdminPage } from './pages/Admin';

function useHash() {
  const [h, setH] = useState(() => location.hash.slice(1) || '/');
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return h;
}

export function App({ store }: { store: Store }) {
  const [db, setDb] = useState<DB | null>(null);
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const [toast, setToast] = useState<{ text: string; err?: boolean } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const hash = useHash();

  useEffect(() => store.onAuth(setAuth), [store]);
  useEffect(() => store.subscribe((d) => setDb(d)), [store]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); } }, [toast]);
  useEffect(() => setMenuOpen(false), [hash]);

  // "#/as/<email>/path" = admin's read-only view of a member's own screens
  const asMatch = hash.match(/^\/as\/([^/]+)(\/.*)?$/);
  const viewAs = asMatch ? decodeURIComponent(asMatch[1]) : undefined;
  const path = asMatch ? asMatch[2] || '/' : hash;

  const signedIn = db && auth.status === 'ready' ? findMe(db, auth.email) : undefined;
  const target = viewAs && db && signedIn?.isAdmin ? findMe(db, viewAs) : undefined;
  const me = target ?? signedIn;
  const readOnly = !!target;

  const ctx: Ctx | null = useMemo(() => {
    if (!db || !me) return null;
    return {
      db, me, store, readOnly,
      go: (p: string) => { location.hash = link(p, readOnly ? me.id : undefined).slice(1); },
      run: async (ops: Op[] | (() => Op[]), okText?: string) => {
        if (readOnly) { setToast({ text: 'આ માત્ર જોવા માટેનો વ્યૂ છે', err: true }); return false; }
        try {
          const list = typeof ops === 'function' ? ops() : ops;
          await store.commit(list);
          if (okText) setToast({ text: okText });
          return true;
        } catch (e) {
          setToast({ text: e instanceof Error ? e.message : String(e), err: true });
          return false;
        }
      },
    };
  }, [db, me, store, readOnly]);

  if (auth.status === 'loading' || !db) return <div className="center-card">લોડ થાય છે…</div>;
  if (auth.status === 'signedOut') return <SignIn store={store} />;
  if (auth.status === 'bootstrap') return <Bootstrap store={store} email={auth.email!} />;
  if (auth.status === 'noAccess' || !signedIn) return <NoAccess store={store} email={auth.email} />;
  if (!ctx) return null;

  const reminders = planningReminders(db).filter((r) => r.to.includes(me!.id));
  const unread = db.notices.filter((n) => n.to === me!.id && !n.read).length;
  const nav: [string, string, string, number?][] = [
    ['/', 'home', 'મારી સેવા (My Seva)', reminders.length + unread || undefined],
    ['/meetings', 'calendar', 'બેઠકો (Meetings)'],
    ['/departments', 'layers', 'વિભાગો (Departments)'],
    ['/constitution', 'scroll', 'બંધારણ (Constitution)'],
  ];
  if (me!.isAdmin && !readOnly) nav.push(['/admin', 'gear', 'વહીવટ (Admin)']);
  const active = (p: string) => (p === '/' ? path === '/' || path.startsWith('/seva') : path.startsWith(p) || (p === '/constitution' && path.startsWith('/clause')));

  return (
    <AppCtx.Provider value={ctx}>
      <div className="shell">
        <aside className={`side ${menuOpen ? 'open' : ''}`} onClick={(e) => e.target === e.currentTarget && setMenuOpen(false)}>
          <div className="brand">Sanskrit Mahavidhyalay<small>સંસ્કૃત મહાવિદ્યાલય — વ્યવસ્થાપન</small></div>
          <nav>
            {nav.map(([p, ic, label, n]) => (
              <a key={p} href={link(p, readOnly ? me!.id : undefined)} className={active(p) ? 'on' : ''}>
                <Icon name={ic} /> {label} {n ? <span className="count">{n}</span> : null}
              </a>
            ))}
          </nav>
          <div className="foot">
            {me!.name}<br />
            {!store.demo && !readOnly && <button onClick={() => store.signOut()}>સાઇન આઉટ</button>}
          </div>
        </aside>
        <div className="main">
          {store.demo && !readOnly && <DemoBar />}
          {readOnly && <div className="banner view"><Icon name="eye" size={16} /> માત્ર જોવા માટે: <b>{me!.name}</b>ને જે દેખાય છે તે જ સ્ક્રીન. અહીંથી કંઈ બદલાતું નથી; સાચવેલા ફેરફારો આપમેળે દેખાય છે.</div>}
          <header className="top">
            <button className="menu" aria-label="મેનૂ" onClick={() => setMenuOpen(true)}><Icon name="menu" /></button>
            <h1>{title(path)}</h1>
            <div className="who">{me!.name}<br /><span className="sub">{me!.designation}</span></div>
          </header>
          <main className="page">{route(path)}</main>
        </div>
      </div>
      {toast && <div className={`toast ${toast.err ? 'err' : ''}`}>{toast.text}</div>}
    </AppCtx.Provider>
  );
}

function title(path: string) {
  if (path.startsWith('/meetings')) return 'બેઠકો';
  if (path.startsWith('/departments')) return 'વિભાગો';
  if (path.startsWith('/constitution') || path.startsWith('/clause')) return 'બંધારણ';
  if (path.startsWith('/admin')) return 'વહીવટ';
  if (path.startsWith('/seva')) return 'સેવા';
  return 'મારી સેવા';
}

function route(path: string) {
  const [, a, b] = path.split(/[?#]/)[0].split('/');
  switch (a) {
    case 'meetings': return b ? <MeetingPage id={b} /> : <MeetingsPage />;
    case 'departments': return b ? <DepartmentPage id={b} /> : <DepartmentsPage />;
    case 'constitution': return <ConstitutionPage deptId={b} />;
    case 'clause': return <ClausePage id={b} />;
    case 'seva': return <TaskPage id={b} />;
    case 'admin': return <AdminPage />;
    default: return <MySeva />;
  }
}

function DemoBar() {
  const { db, me, store } = useAppSafe();
  return (
    <div className="banner">
      <b>ડેમો</b> — નમૂનાનો ડેટા, આ બ્રાઉઝરમાં જ. કોઈ ઈમેલ જતો નથી.
      <span>આ સભ્ય તરીકે જુઓ:</span>
      <select value={me.id} onChange={(e) => store.switchUser?.(e.target.value)}>
        {db.members.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.designation}</option>)}
      </select>
      <button className="btn sm" onClick={() => confirm('ડેમોનો ડેટા શરૂઆતની સ્થિતિમાં લાવવો છે?') && store.reset?.()}>ડેમો ફરી શરૂ કરો</button>
    </div>
  );
}

import { useApp as useAppSafe } from './components/ui';

function SignIn({ store }: { store: Store }) {
  return (
    <div className="card center-card">
      <h1>Sanskrit Mahavidhyalay</h1>
      <p className="sub">સંસ્કૃત મહાવિદ્યાલય — વ્યવસ્થાપન</p>
      <button className="btn primary" onClick={() => store.signIn()}>Google ખાતાથી સાઇન ઇન કરો</button>
    </div>
  );
}

function NoAccess({ store, email }: { store: Store; email?: string }) {
  return (
    <div className="card center-card">
      <h2>ઍક્સેસ મળી નથી</h2>
      <p className="sub">{email} સભ્યયાદીમાં નથી અથવા સક્રિય નથી. મહાવિદ્યાલયની અધિકૃત વ્યક્તિને આ ઈમેલ ઉમેરવા કહો.</p>
      <button className="btn" onClick={() => store.signOut()}>બીજા ખાતાથી સાઇન ઇન</button>
    </div>
  );
}

function Bootstrap({ store, email }: { store: Store; email: string }) {
  const [name, setName] = useState('');
  return (
    <div className="card center-card">
      <h2>પ્રથમ ગોઠવણી</h2>
      <p className="sub">સિસ્ટમ હજી ખાલી છે. {email} ને મહાવિદ્યાલયની અધિકૃત વ્યક્તિ (Admin) તરીકે ગોઠવવું છે? પાંચેય વિભાગ અને તેમની શાખાઓ આપમેળે ઉમેરાશે.</p>
      <input className="in" style={{ width: '100%' }} placeholder="તમારું નામ" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn primary" disabled={!name.trim()} onClick={() => store.bootstrap?.(name.trim())}>Admin તરીકે શરૂ કરો</button>
    </div>
  );
}
