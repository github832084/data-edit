// Same rule as src/logic/core.ts planningReminders(), evaluated on Monday 08:00 IST.
const d = (s) => new Date(s + 'T00:00:00Z');
const f = (x) => x.toISOString().slice(0, 10);
const add = (s, n) => { const x = d(s); x.setUTCDate(x.getUTCDate() + n); return f(x); };
const monthEnd = (s) => { const x = d(s.slice(0, 8) + '01'); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return f(x); };

export function dueReminders({ depts, members, meetings, today }) {
  const out = [];
  const isFirstMonday = Number(today.slice(8)) <= 7;
  const month = Number(today.slice(5, 7));
  for (const dept of depts.filter((x) => x.parentId === null)) {
    for (const s of dept.series ?? []) {
      let period;
      if (s.frequency === 'weekly') period = [today, add(today, 6)];
      else if (s.frequency === 'monthly') { if (!isFirstMonday) continue; period = [today.slice(0, 8) + '01', monthEnd(today)]; }
      else { if (!isFirstMonday || (month - 1) % 3 !== 0) continue; period = [today.slice(0, 8) + '01', monthEnd(add(today.slice(0, 8) + '01', 62))]; }
      const exists = meetings.some((m) => m.deptId === dept.id && m.seriesId === s.id && m.status !== 'cancelled' && m.date >= period[0] && m.date <= period[1]);
      if (exists) continue;
      const act = members.filter((m) => m.active);
      const planners = act.filter((m) => (m.plannerOf ?? []).includes(dept.id));
      const heads = act.filter((m) => (m.headOf ?? []).includes(dept.id));
      const to = (s.reminderTo === 'planner' && planners.length ? planners : heads).map((m) => m.id);
      if (to.length) out.push({ deptId: dept.id, seriesId: s.id, seriesName: s.name, to });
    }
  }
  return out;
}
