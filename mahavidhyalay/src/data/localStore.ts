import type { DB, Op } from '../types';
import type { AuthState, Store } from './store';
import { applyOps } from './store';
import { demoDB } from '../seed/demo';

// Demo store: sample data in this browser only. Nothing leaves the page and no email is sent.
const KEY = 'mv-demo-db-v1';
const USER_KEY = 'mv-demo-user';

const privateSeeds = import.meta.glob('../../private-seed/*.json', { eager: true, import: 'default' }) as Record<string, { clauses: DB['clauses'] }>;
const constitution = Object.entries(privateSeeds).find(([k]) => k.endsWith('constitution-academic.json'))?.[1];

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* storage unavailable */ }
  return demoDB(constitution);
}

export function createLocalStore(): Store {
  let db = load();
  let user = (() => { try { return localStorage.getItem(USER_KEY); } catch { return null; } })() || 'acad.head@demo.local';
  const subs = new Set<(db: DB) => void>();
  const authSubs = new Set<(a: AuthState) => void>();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore */ } };
  const emit = () => subs.forEach((s) => s(db));
  const emitAuth = () => authSubs.forEach((s) => s({ status: 'ready', email: user }));

  return {
    demo: true,
    subscribe(cb) { subs.add(cb); cb(db); return () => subs.delete(cb); },
    async commit(ops: Op[]) { db = applyOps(db, ops); save(); emit(); },
    onAuth(cb) { authSubs.add(cb); cb({ status: 'ready', email: user }); return () => authSubs.delete(cb); },
    async signIn() { /* demo */ },
    async signOut() { /* demo */ },
    switchUser(id: string) { user = id; try { localStorage.setItem(USER_KEY, id); } catch { /* ignore */ } emitAuth(); },
    reset() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } db = demoDB(constitution); emit(); },
  };
}
