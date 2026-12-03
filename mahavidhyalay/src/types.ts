// Data model. Each top-level type is one Firestore collection.

export type Role = 'head' | 'planner' | 'member';

export interface Member {
  id: string; // lower-case sign-in email
  name: string;
  email: string;
  active: boolean;
  isAdmin: boolean;
  headOf: string[]; // department ids
  plannerOf: string[];
  memberOf: string[];
  designation?: string;
  createdAt: string;
}

export type Frequency = 'weekly' | 'monthly' | 'quarterly';

export interface MeetingSeries {
  id: string;
  name: string;
  frequency: Frequency;
  /** Who gets the Monday 08:00 IST "plan your meeting" reminder. */
  reminderTo: 'head' | 'planner';
}

export interface Department {
  id: string;
  nameEn: string;
  nameGu: string;
  parentId: string | null;
  order: number;
  icon?: string;
  /** Only main departments hold regular meetings. */
  series?: MeetingSeries[];
  /** Short code used for new clause numbers, e.g. AC, OC. */
  clausePrefix?: string;
}

/** When a clause comes onto the draft agenda automatically. */
export type AgendaRule = 'every' | 'monthFirst' | 'asNeeded';

export interface ClauseVersion {
  version: number;
  title: string;
  body: string;
  sources: string;
  effectiveDate: string; // YYYY-MM-DD
  reason: string;
  /** Meeting decision that made this version (empty for the originally approved text). */
  meetingId?: string;
  itemId?: string;
  approvedBy?: string;
  removed?: boolean;
}

export interface Clause {
  id: string;
  deptId: string;
  code: string; // AC-17
  section: string;
  order: number;
  agendaRule: AgendaRule;
  current: ClauseVersion;
  history: ClauseVersion[]; // older versions, oldest first
}

export type Outcome = 'decision' | 'info' | 'deferred';

export interface DraftTask {
  id: string;
  title: string;
  details: string;
  assignee: string; // member id
  workAt: string; // YYYY-MM-DDTHH:mm (IST)
  dueAt: string; // YYYY-MM-DDTHH:mm (IST)
  needsVerification: boolean;
}

export interface Amendment {
  /** Existing clause id, or empty for a new clause. */
  clauseId: string;
  kind: 'change' | 'new' | 'remove';
  code: string;
  title: string;
  body: string;
  reason: string;
  effectiveDate: string;
}

export type ItemSource = 'clause' | 'openTask' | 'deferred' | 'added';

export interface AgendaItem {
  id: string;
  title: string;
  source: ItemSource;
  clauseId?: string;
  clauseVersion?: number;
  refTaskId?: string;
  refMeetingId?: string;
  refItemId?: string;
  outcome?: Outcome;
  notes: string;
  deferReason?: string;
  tasks: DraftTask[];
  amendment?: Amendment;
}

export type MeetingStatus = 'draft' | 'scheduled' | 'finalized' | 'cancelled';

export interface LogEntry {
  at: string;
  by: string;
  text: string;
}

export interface Meeting {
  id: string;
  deptId: string;
  seriesId?: string;
  title: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:mm
  end: string;
  place: string;
  status: MeetingStatus;
  invitees: string[];
  items: AgendaItem[];
  cancelReason?: string;
  createdBy: string;
  finalizedBy?: string;
  finalizedAt?: string;
  log: LogEntry[];
}

export type TaskStatus = 'open' | 'inProgress' | 'submitted' | 'done' | 'cancelled';

export interface Task {
  id: string;
  deptId: string;
  meetingId: string;
  itemId: string;
  decision: string; // excerpt of the decision notes
  clauseId?: string;
  clauseCode?: string;
  clauseVersion?: number;
  title: string;
  details: string;
  assignee: string;
  workAt: string;
  dueAt: string;
  needsVerification: boolean;
  status: TaskStatus;
  log: LogEntry[];
  createdAt: string;
}

export interface Notice {
  id: string;
  to: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface Settings {
  id: 'app';
  emailEnabled: boolean;
  appUrl: string;
}

export interface DB {
  members: Member[];
  departments: Department[];
  clauses: Clause[];
  meetings: Meeting[];
  tasks: Task[];
  notices: Notice[];
  settings: Settings;
}

export type Collection = 'members' | 'departments' | 'clauses' | 'meetings' | 'tasks' | 'notices' | 'settings' | 'mail';

export interface Op {
  col: Collection;
  id: string;
  /** Full document; `null` deletes it. */
  data: Record<string, unknown> | null;
}
