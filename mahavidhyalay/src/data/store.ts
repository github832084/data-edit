import type { DB, Member, Op } from '../types';

export interface AuthState {
  status: 'loading' | 'signedOut' | 'noAccess' | 'ready' | 'bootstrap';
  email?: string;
  error?: string;
}

/** The app reads one live snapshot of the data and writes through atomic batches of whole documents. */
export interface Store {
  demo: boolean;
  subscribe(cb: (db: DB) => void): () => void;
  commit(ops: Op[]): Promise<void>;
  onAuth(cb: (a: AuthState) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** First sign-in on an empty system: make this account the institutional admin. */
  bootstrap?(name: string): Promise<void>;
  /** Demo only: act as another member. */
  switchUser?(id: string): void;
  reset?(): void;
}

export const emptyDB = (): DB => ({
  members: [], departments: [], clauses: [], meetings: [], tasks: [], notices: [],
  settings: { id: 'app', emailEnabled: false, appUrl: '' },
});

/** Firestore rejects `undefined`; JSON round-trip drops those keys. */
export const clean = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export function applyOps(db: DB, ops: Op[]): DB {
  const next: DB = { ...db };
  for (const op of ops) {
    if (op.col === 'mail') continue;
    if (op.col === 'settings') {
      if (op.data) next.settings = clean(op.data) as never;
      continue;
    }
    const list = [...(next[op.col] as { id: string }[])];
    const i = list.findIndex((x) => x.id === op.id);
    if (op.data === null) { if (i >= 0) list.splice(i, 1); }
    else if (i >= 0) list[i] = clean(op.data) as never;
    else list.push(clean(op.data) as never);
    (next as unknown as Record<string, unknown>)[op.col] = list;
  }
  return next;
}

export const me = (db: DB, email?: string): Member | undefined => db.members.find((m) => m.id === email);
