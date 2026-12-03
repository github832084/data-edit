// Generates private-seed/constitution-academic.json from the private constitution text (not committed).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseConstitution, ACADEMIC_AGENDA_RULES } from '../src/logic/constitutionParse';
const [src, out] = process.argv.slice(2);
const p = parseConstitution(readFileSync(src, 'utf8'), 'academic', '2026-12-02');
for (const c of p.clauses) c.agendaRule = ACADEMIC_AGENDA_RULES[c.code] ?? 'asNeeded';
writeFileSync(out, JSON.stringify(p, null, 1));
console.log(p.title, p.clauses.length, p.clauses.map((c) => c.code + (c.current.sources ? '' : '(no src)')).join(' '));
console.log(JSON.stringify(p.clauses[16], null, 1).slice(0, 1500));
