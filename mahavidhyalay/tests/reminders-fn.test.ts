import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module
import { dueReminders } from '../functions/reminders.js';
import { demoDB } from '../src/seed/demo';

describe('server Monday reminder', () => {
  it('weekly every Monday, monthly only first Monday, skips when a meeting exists', () => {
    const db = demoDB();
    const base = { depts: db.departments, members: db.members, meetings: db.meetings };
    const first = dueReminders({ ...base, today: '2027-02-01' }).map((r: { deptId: string }) => r.deptId);
    expect(first).toContain('academic');
    expect(first).toContain('online');
    const second = dueReminders({ ...base, today: '2027-02-08' }).map((r: { deptId: string }) => r.deptId);
    expect(second).toContain('academic');
    expect(second).not.toContain('online');
    const withMeeting = dueReminders({ ...base, meetings: [{ deptId: 'academic', seriesId: 'weekly', status: 'scheduled', date: '2027-02-10' }], today: '2027-02-08' });
    expect(withMeeting.some((r: { deptId: string }) => r.deptId === 'academic')).toBe(false);
  });
});
