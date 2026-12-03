import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import type { Store } from './data/store';
import { createLocalStore } from './data/localStore';

async function start() {
  // Demo build (or no Firebase config) runs on sample data in the browser only.
  const store: Store =
    import.meta.env.VITE_DEMO || !import.meta.env.VITE_FIREBASE_PROJECT_ID
      ? createLocalStore()
      : (await import('./data/firestoreStore')).createFirestoreStore();
  createRoot(document.getElementById('root')!).render(<App store={store} />);
}
start();
