// All times are stored and shown in India Standard Time as plain strings:
// dates 'YYYY-MM-DD', times 'HH:mm', date-times 'YYYY-MM-DDTHH:mm'.

export function nowIST(d: Date = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '00';
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`;
}

export const todayIST = (d?: Date) => nowIST(d).slice(0, 10);

const toUTC = (ymd: string) => new Date(ymd + 'T00:00:00Z');
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(ymd: string, n: number): string {
  const d = toUTC(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

/** 0 = Monday … 6 = Sunday */
export const weekday = (ymd: string) => (toUTC(ymd).getUTCDay() + 6) % 7;

export const mondayOf = (ymd: string) => addDays(ymd, -weekday(ymd));

export function firstMondayOfMonth(ymd: string): string {
  const first = ymd.slice(0, 8) + '01';
  const w = weekday(first);
  return addDays(first, w === 0 ? 0 : 7 - w);
}

export function quarterStart(ymd: string): string {
  const m = Number(ymd.slice(5, 7));
  const qm = Math.floor((m - 1) / 3) * 3 + 1;
  return `${ymd.slice(0, 4)}-${String(qm).padStart(2, '0')}-01`;
}

export function monthEnd(ymd: string): string {
  const d = toUTC(ymd.slice(0, 8) + '01');
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return fmt(d);
}

const GU_DIGITS = '૦૧૨૩૪૫૬૭૮૯';
export const guNum = (s: string | number) => String(s).replace(/\d/g, (c) => GU_DIGITS[Number(c)]);

const MONTHS = ['જાન્યુ', 'ફેબ્રુ', 'માર્ચ', 'એપ્રિલ', 'મે', 'જૂન', 'જુલાઈ', 'ઑગ', 'સપ્ટે', 'ઑક્ટો', 'નવે', 'ડિસે'];
const DAYS = ['સોમ', 'મંગળ', 'બુધ', 'ગુરુ', 'શુક્ર', 'શનિ', 'રવિ'];

export function fmtDate(ymd: string): string {
  if (!ymd) return '';
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${DAYS[weekday(ymd.slice(0, 10))]}, ${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function fmtDateTime(dt: string): string {
  if (!dt) return '';
  return `${fmtDate(dt.slice(0, 10))}, ${dt.slice(11, 16)}`;
}

export function fmtShort(ymd: string): string {
  const [, m, d] = ymd.slice(0, 10).split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}
