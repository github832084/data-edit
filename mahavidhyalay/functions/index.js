// Monday 08:00 IST "plan your meeting" email. In-app reminders are shown by the app itself;
// this only adds the email, and only when Admin has switched email on.
// Emails are delivered by the "Trigger Email from Firestore" extension, which sends every
// document written to the `mail` collection.
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { dueReminders } from './reminders.js';

initializeApp();

export const mondayPlanningReminder = onSchedule(
  { schedule: '0 8 * * 1', timeZone: 'Asia/Kolkata', region: 'asia-south1' },
  async () => {
    const fs = getFirestore();
    const settings = (await fs.doc('settings/app').get()).data() ?? {};
    if (!settings.emailEnabled) return;
    const [depts, members, meetings] = await Promise.all(
      ['departments', 'members', 'meetings'].map(async (c) => (await fs.collection(c).get()).docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const batch = fs.batch();
    for (const r of dueReminders({ depts, members, meetings, today })) {
      for (const to of r.to) {
        batch.set(fs.collection('mail').doc(`plan-${r.deptId}-${r.seriesId}-${today}-${to}`), {
          to,
          message: {
            subject: `બેઠક ગોઠવો: ${r.seriesName}`,
            text: `${r.seriesName} માટે દિવસ અને સમય નક્કી કરવાના બાકી છે.\n\n${settings.appUrl || ''}#/meetings?new=${r.deptId}:${r.seriesId}`,
          },
        });
      }
    }
    await batch.commit();
  },
);
