import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut as fbSignOut, type User } from 'firebase/auth';
import { collection, doc, getDoc, getFirestore, onSnapshot, query, where, writeBatch, type Unsubscribe } from 'firebase/firestore';
import type { DB, Op } from '../types';
import { clean, emptyDB, type AuthState, type Store } from './store';
import { seedDepartments } from '../seed/departments';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const COLS = ['members', 'departments', 'clauses', 'meetings', 'tasks'] as const;

export function createFirestoreStore(): Store {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const fs = getFirestore(app);
  let db: DB = emptyDB();
  const subs = new Set<(db: DB) => void>();
  let unsubs: Unsubscribe[] = [];
  const emit = () => subs.forEach((s) => s(db));

  const listen = (email: string) => {
    unsubs.forEach((u) => u());
    unsubs = COLS.map((c) =>
      onSnapshot(collection(fs, c), (snap) => {
        db = { ...db, [c]: snap.docs.map((d) => ({ ...d.data(), id: d.id })) };
        emit();
      }),
    );
    unsubs.push(onSnapshot(query(collection(fs, 'notices'), where('to', '==', email)), (snap) => {
      db = { ...db, notices: snap.docs.map((d) => ({ ...d.data(), id: d.id })) as DB['notices'] };
      emit();
    }));
    unsubs.push(onSnapshot(doc(fs, 'settings', 'app'), (d) => {
      if (d.exists()) { db = { ...db, settings: { ...db.settings, ...d.data(), id: 'app' } }; emit(); }
    }));
  };

  return {
    demo: false,
    subscribe(cb) { subs.add(cb); cb(db); return () => subs.delete(cb); },
    async commit(ops: Op[]) {
      // Firestore batches hold up to 500 writes; meeting finalization is far below that.
      const b = writeBatch(fs);
      for (const op of ops) {
        const ref = op.col === 'mail' ? doc(collection(fs, 'mail')) : doc(fs, op.col, op.id);
        if (op.data === null) b.delete(ref);
        else b.set(ref, clean(op.data));
      }
      await b.commit();
    },
    onAuth(cb) {
      return onAuthStateChanged(auth, async (u: User | null) => {
        if (!u || !u.email) { unsubs.forEach((x) => x()); cb({ status: 'signedOut' }); return; }
        const email = u.email.toLowerCase();
        try {
          const m = await getDoc(doc(fs, 'members', email));
          if (m.exists() && m.data().active) { listen(email); cb({ status: 'ready', email }); return; }
          const boot = await getDoc(doc(fs, 'settings', 'bootstrap')).catch(() => null);
          cb({ status: boot && !boot.exists() ? 'bootstrap' : 'noAccess', email });
        } catch (e) {
          cb({ status: 'noAccess', email, error: String(e) });
        }
      });
    },
    async signIn() { await signInWithPopup(auth, new GoogleAuthProvider()); },
    async signOut() { await fbSignOut(auth); },
    async bootstrap(name: string) {
      const u = auth.currentUser;
      if (!u?.email) return;
      const email = u.email.toLowerCase();
      const b = writeBatch(fs);
      b.set(doc(fs, 'settings', 'bootstrap'), { by: email, at: new Date().toISOString() });
      b.set(doc(fs, 'settings', 'app'), { emailEnabled: false, appUrl: location.origin + location.pathname });
      b.set(doc(fs, 'members', email), {
        name, email, active: true, isAdmin: true, headOf: [], plannerOf: [], memberOf: [], designation: 'Institutional Admin',
        createdAt: new Date().toISOString().slice(0, 16),
      });
      for (const d of seedDepartments()) b.set(doc(fs, 'departments', d.id), clean(d));
      await b.commit();
      location.reload();
    },
  };
}
