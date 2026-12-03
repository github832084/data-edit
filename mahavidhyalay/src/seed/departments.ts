import type { Department } from '../types';

// Approved department tree (DEPARTMENT-TREE-GU.md + later approved additions).
// Format: [id, English, Gujarati, children]
type Node = [string, string, string, Node[]?];

const tree: { node: Node; icon: string; prefix: string; series: Department['series'] }[] = [
  {
    icon: 'book',
    prefix: 'AC',
    series: [{ id: 'weekly', name: 'Joint Academic Meeting (સંયુક્ત એકેડેમિક બેઠક)', frequency: 'weekly', reminderTo: 'head' }],
    node: ['academic', 'Academic', 'એકેડેમિક', [
      ['smv', 'SMV — College under Somnath Sanskrit University', 'SMV — સોમનાથ સંસ્કૃત યુનિવર્સિટી હેઠળની કોલેજ', [
        ['smv-teaching', 'Teaching and Academic Operations', 'શિક્ષણ અને શૈક્ષણિક સંચાલન'],
        ['smv-exams', 'Examinations and Assessment', 'પરીક્ષા અને મૂલ્યાંકન'],
        ['smv-admin', 'College Administration', 'કોલેજ વહીવટ'],
      ]],
      ['ysm', 'YSM — College under Central Sanskrit University', 'YSM — સેન્ટ્રલ સંસ્કૃત યુનિવર્સિટી હેઠળની કોલેજ', [
        ['ysm-teaching', 'Teaching and Academic Operations', 'શિક્ષણ અને શૈક્ષણિક સંચાલન'],
        ['ysm-exams', 'Examinations and Assessment', 'પરીક્ષા અને મૂલ્યાંકન'],
        ['ysm-admin', 'College Administration', 'કોલેજ વહીવટ'],
      ]],
      ['common', 'Common Academic Activities and Development', 'સામાન્ય શૈક્ષણિક પ્રવૃત્તિઓ અને વિકાસ', [
        ['supplementary', 'Supplementary Studies', 'પૂરક અભ્યાસ'],
        ['language', 'Language Training and Assemblies', 'ભાષાપ્રશિક્ષણ અને ભાષાકીય સભા આયોજન'],
        ['research', 'Research and Faculty Development', 'સંશોધન અને શિક્ષક વિકાસ'],
      ]],
      ['specialized', 'Specialized Courses', 'વિશેષ અભ્યાસક્રમો', [
        ['karmakand', 'Karmakand', 'કર્મકાંડ'],
        ['jyotish', 'Jyotish', 'જ્યોતિષ'],
        ['vastu', 'Vastu', 'વાસ્તુ'],
        ['sanskrit-teaching', 'Sanskrit Teaching', 'સંસ્કૃત શિક્ષણ'],
      ]],
    ]],
  },
  {
    icon: 'laptop',
    prefix: 'OC',
    series: [
      { id: 'monthly', name: 'Monthly Joint Meeting (માસિક સંયુક્ત બેઠક)', frequency: 'monthly', reminderTo: 'head' },
      { id: 'siddhanta', name: 'Siddhanta Sarvasva Meeting (સિદ્ધાન્તસર્વસ્વ બેઠક)', frequency: 'quarterly', reminderTo: 'planner' },
    ],
    node: ['online', 'Online Courses', 'ઑનલાઇન કોર્સ', [
      ['oc-sltd', 'Sanskrit Learning and Teaching Diploma', 'સંસ્કૃત લર્નિંગ એન્ડ ટીચિંગ ડિપ્લોમા'],
      ['oc-gita', 'Shrimad Bhagavad Gita Swaminarayan Bhashya Diploma', 'શ્રીમદ્ ભગવદ્ગીતા સ્વામિનારાયણ ભાષ્ય ડિપ્લોમા'],
      ['oc-diksha', 'Satsang Diksha Study', 'સત્સંગદીક્ષા અધ્યયન'],
      ['oc-siddhanta', 'Siddhanta Sarvasva', 'સિદ્ધાન્તસર્વસ્વ'],
    ]],
  },
  {
    icon: 'people',
    prefix: 'NR',
    series: [{ id: 'monthly', name: 'Monthly NRI Meeting (માસિક NRI બેઠક)', frequency: 'monthly', reminderTo: 'head' }],
    node: ['nri', 'NRI', 'એનઆરઆઈ', [
      ['nri-admissions', 'Admissions and Registration', 'પ્રવેશ અને નોંધણી'],
      ['nri-studies', 'Studies, Satsang and Progress Reporting', 'અભ્યાસ, સત્સંગ અને પ્રગતિ અહેવાલ'],
      ['nri-stay', 'Accommodation and Special Programmes', 'નિવાસ અને વિશેષ કાર્યક્રમો'],
    ]],
  },
  {
    icon: 'lotus',
    prefix: 'SS',
    series: [{ id: 'weekly', name: 'Weekly Satsang Meeting (સાપ્તાહિક સત્સંગ બેઠક)', frequency: 'weekly', reminderTo: 'head' }],
    node: ['satsang', 'Satsang', 'સત્સંગ', [
      ['katha', 'Katha', 'કથા'],
      ['satsang-study', 'Satsang Study and Training', 'સત્સંગ અધ્યયન અને તાલીમ'],
      ['sabha', 'Sabha', 'સભા'],
      ['samuh-puja', 'Samuh Puja', 'સમૂહપૂજા'],
      ['ssp', 'SSP Examination', 'SSP પરીક્ષા'],
    ]],
  },
  {
    icon: 'building',
    prefix: 'IA',
    series: [
      { id: 'weekly', name: 'Weekly Administration Meeting (સાપ્તાહિક વ્યવસ્થાપન બેઠક)', frequency: 'weekly', reminderTo: 'head' },
      { id: 'staff', name: 'Staff Sevak Meeting (સ્ટાફ સેવક બેઠક)', frequency: 'weekly', reminderTo: 'planner' },
    ],
    node: ['administration', 'Institutional Administration', 'મહાવિદ્યાલય વ્યવસ્થાપન', [
      ['discipline', 'Discipline', 'શિસ્ત'],
      ['operations', 'Operations & Facilities', 'સંચાલન અને સુવિધાઓ'],
      ['media', 'Media and Technical Services', 'મીડિયા અને ટેકનિકલ સેવા'],
      ['publicity', 'Publicity and Reporting', 'પ્રચાર અને અહેવાલ'],
      ['library', 'Library', 'ગ્રંથાલય'],
      ['events', 'Event Arrangements', 'કાર્યક્રમ વ્યવસ્થા'],
      ['sports', 'Sports and Health', 'રમતગમત અને આરોગ્ય'],
      ['visitors', 'Visitor and Alumni Relations', 'મુલાકાતી અને પૂર્વ વિદ્યાર્થી સંપર્ક'],
      ['it', 'IT Support', 'આઈટી સહાય'],
      ['maintenance', 'Maintenance', 'જાળવણી'],
      ['stores', 'Stores', 'કોઠાર'],
      ['notice-board', 'Notice Board', 'નોટિસ બોર્ડ'],
      ['smruti', 'Smruti & Pradashan', 'સ્મૃતિ અને પ્રદર્શન'],
    ]],
  },
];

export function seedDepartments(): Department[] {
  const out: Department[] = [];
  const walk = (n: Node, parentId: string | null, order: number, extra?: Partial<Department>) => {
    const [id, nameEn, nameGu, children] = n;
    out.push({ id, nameEn, nameGu, parentId, order, ...extra });
    children?.forEach((c, i) => walk(c, id, i));
  };
  tree.forEach((t, i) => walk(t.node, null, i, { icon: t.icon, series: t.series, clausePrefix: t.prefix }));
  return out;
}
