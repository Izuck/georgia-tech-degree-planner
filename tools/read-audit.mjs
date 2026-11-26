// Reads a DegreeWorks audit with audit.js and prints what it understood, for checking the reader
// against a new audit. Nothing is written or sent anywhere.
//   node tools/read-audit.mjs <audit.pdf | audit.txt> [--json] [--text]
//     --json   print the whole parsed audit
//     --text   read the PDF as plain text, the way pasted text is read
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
(0, eval)(fs.readFileSync(path.join(ROOT, 'audit.js'), 'utf8'));
const { GTAudit } = globalThis;

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('usage: node tools/read-audit.mjs <audit.pdf | audit.txt> [--json] [--text]'); process.exit(2); }
const buf = fs.readFileSync(file);
const isPdf = buf.subarray(0, 4).toString('latin1') === '%PDF';
let A;
if (isPdf) {
  const r = await GTAudit.readPdf(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  A = args.includes('--text') ? GTAudit.parseAudit(r.text) : r.audit;
} else A = GTAudit.parseAudit(buf.toString('utf8'));

if (args.includes('--json')) { console.log(JSON.stringify(A, null, 1)); process.exit(0); }

const ICON = { complete: '[x]', 'in-progress': '[~]', incomplete: '[ ]', 'nearly-complete': '[?]', unknown: '[.]' };
const course = (c) => `${c.id} ${c.title} | ${c.grade || '-'} | ${c.inProgress ? '(' + c.credits + ')' : c.credits} | ${c.season} ${c.year}${c.repeated ? ' (R)' : ''}${c.src ? ' <- ' + c.src : ''}`;
console.log(`read as ${A.format}`);
console.log(`${A.degree || '(degree not found)'} | audit ${A.date} | ${A.classification} | GPA ${A.gpa} | catalog ${A.catalog} | ${A.applied} of ${A.required} credits`);
console.log('info:', JSON.stringify(A.info));
for (const b of A.blocks) {
  console.log(`\n== ${b.title} [${b.status}] (${b.kind})${b.catalog ? ' catalog ' + b.catalog : ''}${b.creditsRequired != null ? ` ${b.creditsApplied}/${b.creditsRequired} cr` : ''}`);
  for (const r of b.remarks) console.log(`   remark: ${r}`);
  const show = (n, d) => {
    const pad = '  '.repeat(d + 1);
    console.log(`${pad}${ICON[n.status] || '[.]'} ${n.label}`);
    for (const c of n.courses) console.log(`${pad}      ${course(c)}`);
    for (const a of n.applied) console.log(`${pad}      ${a.name}${a.value ? ' = ' + a.value : ''}`);
    if (n.needed) console.log(`${pad}      NEEDED: ${n.needed.length > 110 ? n.needed.slice(0, 110) + '…' : n.needed}${n.rule ? '\n' + pad + '      rule: ' + JSON.stringify(n.rule) : ''}`);
    for (const t of n.notes) console.log(`${pad}      note: ${t}`);
    for (const ch of n.children) show(ch, d + 1);
  };
  for (const n of b.requirements) show(n, 0);
  if (b.includes.length) console.log(`   includes: ${b.includes.join(' | ')}`);
}
for (const s of A.sections) {
  console.log(`\n-- ${s.title} (${s.kind}) ${s.classesApplied ?? '?'} classes, ${s.creditsApplied ?? '?'} credits stated; ${s.courses.length} classes read`);
  for (const c of s.courses) console.log(`      ${course(c)}`);
  for (const r of s.rows) console.log(`      row: ${JSON.stringify(r)}`);
  for (const t of s.text) console.log(`      ${t}`);
}
console.log(`\ncourses: ${A.courses.length} (${A.courses.filter((c) => c.transfer).length} transfer/AP/exam, ${A.courses.filter((c) => c.inProgress).length} in progress)`);
console.log('requirements:', JSON.stringify(A.counts));
console.log(`still needed (${A.needed.length}):`);
for (const n of A.needed) console.log(`   - ${n}`);
if (A.warnings.length) { console.log('warnings:'); for (const w of A.warnings) console.log(`   ! ${w}`); }
