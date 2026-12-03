import type { AgendaRule, Clause } from '../types';

export interface ParsedConstitution {
  title: string;
  preamble: string;
  clauses: Clause[];
}

const CLAUSE = /^([A-Z]{1,3}-\d{1,3})\s*[·:.-]\s*(.+)$/;
const SECTION = /^(?:[૦-૯]+\.\s+.+|પરિશિષ્ટ\s.+|Appendix\s.+)$/;
const SOURCE_PREFIX = /^(સ્રોત|Source)\s*:\s*/;
const BARE_SOURCE = /^(X §|P «|D §|V2 |M[12] )/;
const END = /^(મૂળ સ્રોતો|«ચકાસણી બાકી» અને અમલ)/;

/**
 * Splits a constitution text (as exported from the approved Google Doc) into clauses.
 * Clause headings look like "AC-17 · Joint Academic Meeting (…)"; a "સ્રોત:" line gives sources.
 */
export function parseConstitution(text: string, deptId: string, effectiveDate: string): ParsedConstitution {
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const clauses: Clause[] = [];
  const pre: string[] = [];
  let section = '';
  let cur: { code: string; title: string; body: string[]; sources: string[]; section: string } | null = null;

  const flush = () => {
    if (!cur) return;
    const body = cur.body.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    clauses.push({
      id: `${deptId}-${cur.code}`.toLowerCase(),
      deptId,
      code: cur.code,
      section: cur.section,
      order: clauses.length,
      agendaRule: 'asNeeded',
      current: {
        version: 1,
        title: cur.title,
        body,
        sources: cur.sources.join(' '),
        effectiveDate,
        reason: 'મંજૂર આવૃત્તિ ૧',
      },
      history: [],
    });
    cur = null;
  };

  let ended = false;
  for (const line of lines) {
    if (ended) break;
    if (END.test(line) && clauses.length + (cur ? 1 : 0) > 0) {
      flush();
      ended = true;
      continue;
    }
    const c = line.match(CLAUSE);
    if (c) {
      flush();
      cur = { code: c[1], title: c[2].trim(), body: [], sources: [], section };
      continue;
    }
    if (SECTION.test(line) && !BARE_SOURCE.test(line)) {
      flush();
      section = line;
      continue;
    }
    if (!cur) {
      if (line) pre.push(line);
      continue;
    }
    if (SOURCE_PREFIX.test(line)) cur.sources.push(line.replace(SOURCE_PREFIX, ''));
    else if (BARE_SOURCE.test(line)) cur.sources.push(line);
    else cur.body.push(line);
  }
  flush();
  return { title: pre[0] ?? '', preamble: pre.join('\n'), clauses };
}

/** Default agenda rules for the approved Academic Constitution v1 (AC-17, AC-18). */
export const ACADEMIC_AGENDA_RULES: Record<string, AgendaRule> = {
  'AC-17': 'every', // class assistants review is a standing item of the joint weekly meeting
  'AC-13': 'monthFirst', // language assemblies prep in the first joint meeting of the month
};
