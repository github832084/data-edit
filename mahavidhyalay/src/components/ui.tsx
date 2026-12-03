import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { DB, Member, Op, TaskStatus, MeetingStatus } from '../types';
import type { Store } from '../data/store';

export interface Ctx {
  db: DB;
  me: Member;
  store: Store;
  /** Admin's read-only "view as member" tab. */
  readOnly: boolean;
  run: (ops: Op[] | (() => Op[]), okText?: string) => Promise<boolean>;
  go: (path: string) => void;
}

export const AppCtx = createContext<Ctx>(null as never);
export const useApp = () => useContext(AppCtx);

export function link(path: string, viewAs?: string) {
  return '#' + (viewAs ? `/as/${encodeURIComponent(viewAs)}` : '') + path;
}

const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  scroll: 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4M9 8h7M9 12h7M9 16h4',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.7l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.3 7l-.1-.1A2 2 0 1 1 7 4.1l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  check: 'M4 4h16v16H4zM8 12l3 3 5-6',
  book: 'M3 5a2 2 0 0 1 2-2h5v17H5a2 2 0 0 0-2 2zM21 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z',
  laptop: 'M4 5h16v11H4zM2 19h20',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 11a2.5 2.5 0 1 0 0-5M21 20a5 5 0 0 0-4-5',
  lotus: 'M12 20c-4 0-8-3-9-7 3 0 6 1 9 4 3-3 6-4 9-4-1 4-5 7-9 7zM12 17c-2-3-2-7 0-11 2 4 2 8 0 11z',
  building: 'M3 21h18M4 10h16M12 3l9 5H3zM6 10v9M10 10v9M14 10v9M18 10v9',
  menu: 'M4 6h16M4 12h16M4 18h16',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  plus: 'M12 5v14M5 12h14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name] ?? ICONS.layers} />
    </svg>
  );
}

const TASK_STATUS: Record<TaskStatus, [string, string]> = {
  open: ['બાકી', 'gray'], inProgress: ['ચાલુ', ''], submitted: ['ચકાસણી બાકી', 'warn'], done: ['પૂર્ણ', 'ok'], cancelled: ['રદ', 'bad'],
};
export const TaskBadge = ({ s }: { s: TaskStatus }) => <span className={`chip ${TASK_STATUS[s][1]}`}>{TASK_STATUS[s][0]}</span>;

const MEETING_STATUS: Record<MeetingStatus, [string, string]> = {
  draft: ['ડ્રાફ્ટ', 'gray'], scheduled: ['નક્કી', ''], finalized: ['નોંધ ફાઇનલ', 'ok'], cancelled: ['રદ', 'bad'],
};
export const MeetingBadge = ({ s }: { s: MeetingStatus }) => <span className={`chip ${MEETING_STATUS[s][1]}`}>{MEETING_STATUS[s][0]}</span>;

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Ask for a required reason, then run. */
export function useReasonPrompt() {
  const [state, setState] = useState<{ title: string; resolve: (v: string | null) => void } | null>(null);
  const [text, setText] = useState('');
  const ask = (title: string) => new Promise<string | null>((resolve) => { setText(''); setState({ title, resolve }); });
  const close = (v: string | null) => { state?.resolve(v); setState(null); };
  const el = state && (
    <Modal title={state.title} onClose={() => close(null)}>
      <textarea className="in" style={{ width: '100%' }} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="કારણ લખો" />
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={() => close(null)}>રહેવા દો</button>
        <button className="btn primary" disabled={!text.trim()} onClick={() => close(text.trim())}>આગળ વધો</button>
      </div>
    </Modal>
  );
  return { ask, el };
}
