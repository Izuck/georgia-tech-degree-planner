// Checks audit.js against made-up audits laid out the way DegreeWorks lays out its PDF, covering
// cases one student's audit will not have: minors, letter grades, repeats, withdrawn classes,
// exceptions, wrapped lines and page breaks. No real student data is used.
//   node tools/test-audit.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
(0, eval)(fs.readFileSync(path.join(ROOT, 'audit.js'), 'utf8'));
const { GTAudit } = globalThis;

let failed = 0; let passed = 0;
const eq = (name, got, want) => {
  const a = JSON.stringify(got); const b = JSON.stringify(want);
  if (a === b) passed++; else { failed++; console.log(`FAIL ${name}\n   got  ${a}\n   want ${b}`); }
};

// ------------------------------------------------------------------ a stand-in for the DegreeWorks page template
const COLOR = { complete: [0, 0.502, 0.302], 'in-progress': [0.1569, 0.4549, 0.7333], incomplete: [0.8314, 0.1569, 0.1569], 'nearly-complete': [0.5412, 0.4157, 0], prerequisite: [0.0078, 0.4196, 0.7843] };
const GREY = [0.3569, 0.3686, 0.3961];
function sheet(opts = {}) {
  const L = { items: [], marks: [], pages: 1 };
  let page = 1; let y = 30;
  const colors = opts.colors || COLOR;
  const wOf = (text, size) => text.length * size * 0.5;
  const T = (x, text, o = {}) => { const size = o.size || 8; L.items.push({ page, x, y: y + (o.dy || 0), w: wOf(text, size), text, size, bold: !!o.bold, color: o.color || [0, 0, 0] }); return x + wOf(text, size); };
  const run = (x, pieces) => { for (const p of pieces) x = typeof p === 'string' ? T(x, p) : T(x, p.b, { bold: true }); };
  const head = () => { const keep = y; y = 21; T(56.7, 'Georgia Tech'); T(423.2, 'Buzz, George P - 900000000'); y = keep; };
  const api = {
    L,
    newPage() { page++; L.pages = page; y = 21; head(); y = 41.6; },
    intro(pairs, gpa) {
      head(); y = 45.7; T(28.3, 'Georgia Tech', { bold: true, size: 12 });
      y = 76.6; T(28.3, 'Student name', { bold: true }); T(125, 'Buzz, George P', { color: GREY });
      y = 79.2; T(314, 'Degree progress', { bold: true, size: 10 });
      y = 97.5; T(28.3, 'Student ID', { bold: true }); T(125, '900000000', { color: GREY });
      y = 102.5; T(326, 'Overall GPA', { color: GREY });
      y = 118.3; T(28.3, 'Degree', { bold: true }); T(125, pairs.Degree, { color: GREY });
      y = 121.9; T(326, gpa, { bold: true, size: 16 });
      y = 139.2; T(28.3, 'Audit date', { bold: true }); T(125, pairs['Audit date'], { color: GREY });
      y = 183.6; let x = 28.3;
      for (const [k, v] of Object.entries(pairs)) {
        if (k === 'Degree' || k === 'Audit date') continue;
        if (x > 430) { x = 28.3; y += 9.6; }
        x = T(x, k + ' ', { bold: true }); x = T(x, v + '   ', { color: GREY });
      }
      y += 46;
    },
    block(title, status, meta, o = {}) {
      T(28.3, title, { bold: true, size: 14 });
      if (o.title2) { y += 16; T(28.3, o.title2, { bold: true, size: 14 }); }
      if (status) T(28.3 + wOf(title, 14) + 12, status, { color: colors[status === 'COMPLETE' ? 'complete' : status === 'INCOMPLETE' ? 'incomplete' : 'in-progress'] });
      y += 23.4; let x = 28.3;
      for (const m of meta) { T(x, m, { color: GREY }); x += 90; }
      y += 21;
      if (o.remark) { T(28.3, o.remark); y += 15; }
      if (o.cols !== false) api.cols();
      y += 34;
    },
    cols() { [['Course', 222.7], ['Title', 280.5], ['Grade', 417.6], ['Credits', 450.1], ['Term', 482.6], ['Repeated', 548.5]].forEach(([t, x]) => T(x, t, { bold: true, size: 6 })); },
    // a requirement row: icon, label, then the lines of its right-hand side
    req(depth, kind, label, lines = [], o = {}) {
      const mx = 32.7 + depth * 5.83;
      if (kind === 'nearly-complete') { L.marks.push({ page, x: mx, y: y - 4.2, w: 1.1, color: colors[kind] }, { page, x: mx, y: y - 3.4, w: 8.6, color: colors[kind] }, { page, x: mx, y: y - 1.4, w: 1.1, color: colors[kind] }); } else L.marks.push({ page, x: mx, y: y - 3.4, w: kind === 'incomplete' ? 7.2 : 8.4, color: colors[kind] });
      const labels = Array.isArray(label) ? label : [label];
      labels.forEach((t, i) => T(i ? 28.3 : mx + 7.4, t, { dy: i * 9.6 }));
      const start = y; y += 0.2;
      for (const ln of lines) {
        if (ln.page) { api.newPage(); if (ln.cols) { api.cols(); y += 30; } continue; }
        if (ln.c) { const [id, title, grade, cr, term, rep] = ln.c; T(224.7, id); T(282.1, title); if (grade) T(429.8, grade + ' '); T(462.1, cr); T(483.1, term); if (rep) T(548.5, rep); y += ln.gap || 27.1; } else if (ln.title) { y -= (ln.back || 27.1) - 9.6; T(282.1, ln.title); y += (ln.back || 27.1) - 9.6; } else if (ln.sat) { y -= 15; T(229.7, 'Satisfied by:', { bold: true }); T(287.1, ln.sat); y += 15; } else if (ln.need) { T(224.7, 'Still needed:', { bold: true }); run(289.3, ln.need); if (ln.prereq) L.marks.push({ page, x: 368.4, y: y - 4.4, w: 6.5, color: colors.prerequisite }); y += 12; } else if (ln.more) { T(289.3, ln.more); y += 12; } else if (ln.opt) { run(300.7, ln.opt); y += 12; } else if (ln.non) { T(226.7, ln.non[0], { dy: -2.6 }); T(350.8, ln.non[1], { dy: -2.6 }); y += 12; } else if (ln.note) { T(224.7, ln.note[0], { bold: true }); T(289.3, ln.note[1]); y += 12; }
      }
      y = Math.max(y, start + Math.max(28.5, labels.length * 9.6 + 14));
      if (o.after) { y -= 6; for (const t of o.after) { T(28.3, t.t, { bold: t.b, color: t.b ? undefined : COLOR.prerequisite }); y += 9.6; } y += 10; }
    },
    gap(n = 20) { y += n; },
    section(title, stated, heads, rows) {
      T(28.3, title, { bold: true, size: 14 });
      let x = 28.3 + wOf(title, 14) + 20;
      for (const s of stated) { T(x, s, { color: GREY }); x += 85; }
      y += 21.5;
      const xs = heads.length === 6 ? [28.3, 117.2, 344.9, 389.3, 433.7, 539.2] : heads.map((_, i) => 28.3 + i * 90);
      heads.forEach((h, i) => T(xs[i], h, { bold: true, size: 6 }));
      y += 21.7;
      for (const r of rows) {
        if (r.sat) { y -= 5; T(33.3, 'Satisfied by:', { bold: true }); T(122.2, r.sat); y += 12.6; continue; }
        r.forEach((cell, i) => { if (cell) T(xs[i], cell); });
        y += 17;
      }
      y += 26;
    },
    legend() {
      y += 20; T(28.3, 'Legend', { bold: true, size: 10 }); y += 18;
      const row = (kx, kind, tx, text) => { L.marks.push({ page, x: kx, y: y - 2.1, w: 8, color: colors[kind] }); T(tx, text, { size: 6, color: GREY }); };
      row(32.7, 'complete', 56.1, 'Complete'); row(310.3, 'incomplete', 333.8, 'Not complete'); y += 14.5;
      row(32.7, 'in-progress', 56.1, 'Complete (with classes in-progress)'); row(310.3, 'nearly-complete', 333.8, 'Nearly complete - see advisor'); y += 14.4;
      row(32.7, 'prerequisite', 56.1, 'Prerequisite'); T(307.5, '@', { bold: true, size: 6, color: GREY }); T(333.8, 'Any course number', { size: 6, color: GREY }); y += 35;
      T(28.3, 'Disclaimer', { bold: true, size: 10 }); y += 12; T(28.3, 'You are encouraged to use this degree audit report as a guide. CS 1301 Intro to Computing A 3 Fall 2020', { size: 6, color: GREY });
    },
  };
  return api;
}

// ------------------------------------------------------------------ 1. a senior with a minor, grades, a repeat and a withdrawal
{
  const s = sheet();
  s.intro({ Degree: 'BS in Computer Science', 'Audit date': '04/02/2027 10:41 AM', Level: 'Undergraduate Semester', Classification: 'Senior', Major: 'Computer Science', Program: 'BSCS', College: 'College of Computing', Concentration: 'Intelligence', Minor: 'Mathematics' }, '3.42');
  s.block('BSCS - Institute and Other Requirements', 'INCOMPLETE', ['Credits required: 126', 'Credits applied:  118', 'Catalog year:  2023-2024', 'GPA: 3.42'], { cols: false });
  s.req(0, 'incomplete', ['The BS in Computer Science degree requires a', 'total of 126 credit hours for degree completion.'], [{ need: ['8 Credits needed'] }]);
  s.req(0, 'complete', '2.0 Overall GPA Required');
  s.req(0, 'complete', 'CPC- English - BOR', [{ non: ['CPC-English (BOR)', 'Y'] }]);
  s.req(0, 'nearly-complete', 'Minor in Mathematics', [], { after: [{ t: 'Blocks included in this block', b: true }, { t: 'BSCS - Major Requirements' }, { t: 'Minor in Mathematics' }] });
  s.gap();
  s.block('BSCS - Major Requirements', 'INCOMPLETE', ['Catalog year:  2023-2024', 'GPA: 3.50']);
  s.req(0, 'incomplete', 'CS CORE');
  s.req(1, 'complete', 'Intro to Object Oriented Prog', [{ c: ['CS 1331', 'Intro-Object Orient Prog', 'A', '3', 'Fall 2023'] }]);
  s.req(1, 'complete', 'Data Structures & Algorithms', [{ c: ['CS 1332', 'Data Struct & Algorithms', 'B', '3', 'Spring 2024', '(R)'] }]);
  s.req(1, 'in-progress', 'Design & Analysis of Algorithms', [{ c: ['CS 3510', 'Dsgn&Analysis-Algorithms', 'IP', '(3)', 'Spring 2027'] }]);
  s.req(1, 'complete', 'Honors Algorithms Substitute', [{ c: ['CS 3511', 'Design and Analysis of Algorithms,', 'A', '3', 'Fall 2026'] }, { title: 'Honors' }, { note: ['Exception by:', 'Advisor, Example on 01/15/2027'] }]);
  s.req(1, 'incomplete', 'Ethics', [{ c: ['CS 3001', 'Computing & Society', 'S', '3', 'Summer 2025'] }, { page: true, cols: true }, { need: ['3', ' Credits in ', { b: 'HTS' }, ' 2@', ' or 3@ or 4@', ' Except ', { b: 'HTS' }, ' 2100'], prereq: true }]);
  s.req(1, 'incomplete', 'Capstone', [{ need: ['Choose from 1 of the following:'] }]);
  s.req(2, 'incomplete', 'Junior Design', [{ opt: [{ b: '2' }, ' Classes in ', { b: 'CS' }, ' 3311 and 3312'] }]);
  s.req(2, 'incomplete', 'Research Option', [{ opt: [{ b: '9' }, ' Credits in ', { b: 'CS' }, ' 2698 or 4699', ' or ', { b: 'LMC' }, ' 3403'] }]);
  s.req(1, 'incomplete', 'Free Electives', [{ need: ['6', ' Credits in ', { b: '@' }, ' @ with attribute = FREE'] }]);
  s.req(1, 'incomplete', 'Upper Division', [{ need: ['1', ' Class in ', { b: 'CS' }, ' 4000:4999'] }, { more: 'or see your advisor for an approved substitute.' }]);
  s.gap();
  s.block('Minor in Mathematics', 'IN-PROGRESS', ['Credits required: 15', 'Credits applied:  15', 'Catalog year:  2023-2024', 'GPA: 3.00'], { title2: 'and Discrete Structures' });
  s.req(0, 'in-progress', 'Minor Courses', [{ c: ['MATH 3012', 'Applied Combinatorics', 'B', '3', 'Fall 2025'] }, { c: ['MATH 3406', 'Second Course Linear Alg', 'IP', '(3)', 'Spring 2027'] }, { c: ['MATH 2X06', 'Transfer Linear Algebra', 'TA', '3', 'Fall 2022'] }, { sat: 'MAT 2400 - Linear Algebra - Some State University' }]);
  s.gap();
  s.section('Fall Through', ['Credits applied: 4', 'Classes applied: 2'], ['Course', 'Title', 'Grade', 'Credits', 'Term', 'Repeated'], [['GT 1000', 'First-Year Seminar', 'A ', '1', 'Fall 2023'], ['CS 2XXX', 'CS Elective', 'T ', '3', 'Summer 2023'], { sat: 'CSA5 - Transfer Course - *Advanced Placement, Col Board' }]);
  s.section('Insufficient', ['Credits applied: 0', 'Classes applied: 2'], ['Course', 'Title', 'Grade', 'Credits', 'Term', 'Repeated'], [['CS 1332', 'Data Struct & Algorithms', 'W ', '0', 'Fall 2023', '(R)'], ['PHYS 2212', 'Intro Physics II', 'F ', '0', 'Spring 2024']]);
  s.section('In-progress and Preregistered', ['Credits applied: 6', 'Classes applied: 2'], ['Course', 'Title', 'Grade', 'Credits', 'Term', 'Repeated'], [['CS 3510', 'Dsgn&Analysis-Algorithms', 'IP ', '(3)', 'Spring 2027'], ['MATH 3406', 'Second Course Linear Alg', 'IP ', '(3)', 'Spring 2027']]);
  s.section('Exceptions', [], ['Type', 'Description', 'Date', 'Who', 'Block'], [['Force Complete', 'CS 3511 for 3510', '01/15/2027', 'Advisor', 'Major']]);
  s.legend();

  const A = GTAudit.parseAudit(s.L);
  eq('1 format', A.format, 'pdf');
  eq('1 header', [A.degree, A.date, A.classification, A.gpa, A.catalog, A.required, A.applied], ['BS in Computer Science', '04/02/2027', 'Senior', '3.42', '2023-2024', 126, 118]);
  eq('1 info', A.info, { degree: 'BS in Computer Science', 'audit date': '04/02/2027 10:41 AM', level: 'Undergraduate Semester', classification: 'Senior', major: 'Computer Science', program: 'BSCS', college: 'College of Computing', concentration: 'Intelligence', minor: 'Mathematics' });
  eq('1 no name or id anywhere', /Buzz|900000000/.test(JSON.stringify(A)), false);
  eq('1 blocks', A.blocks.map((b) => [b.title, b.kind, b.status]), [['BSCS - Institute and Other Requirements', 'degree', 'incomplete'], ['BSCS - Major Requirements', 'major', 'incomplete'], ['Minor in Mathematics and Discrete Structures', 'minor', 'in-progress']]);
  const inst = A.blocks[0];
  eq('1 wrapped label', inst.requirements[0].label, 'The BS in Computer Science degree requires a total of 126 credit hours for degree completion.');
  eq('1 statuses', inst.requirements.map((n) => n.status), ['incomplete', 'complete', 'complete', 'nearly-complete']);
  eq('1 non-course', inst.requirements[2].applied, [{ name: 'CPC-English (BOR)', value: 'Y' }]);
  eq('1 includes', [inst.includes, inst.requirements[3].label], [['BSCS - Major Requirements', 'Minor in Mathematics'], 'Minor in Mathematics']);
  const core = A.blocks[1].requirements[0];
  eq('1 tree', [A.blocks[1].requirements.length, core.label, core.children.map((n) => n.label)], [1, 'CS CORE', ['Intro to Object Oriented Prog', 'Data Structures & Algorithms', 'Design & Analysis of Algorithms', 'Honors Algorithms Substitute', 'Ethics', 'Capstone', 'Free Electives', 'Upper Division']]);
  eq('1 grade and repeat', core.children[1].courses.map((c) => [c.id, c.grade, c.credits, c.repeated, c.inProgress]), [['CS 1332', 'B', 3, true, false]]);
  eq('1 wrapped title and note', [core.children[3].courses[0].title, core.children[3].notes], ['Design and Analysis of Algorithms, Honors', ['Exception by: Advisor, Example on 01/15/2027']]);
  eq('1 row across a page break', [core.children[4].courses.map((c) => c.id), core.children[4].needed], [['CS 3001'], '3 Credits in HTS 2@ or 3@ or 4@ Except HTS 2100']);
  eq('1 rule with except', core.children[4].rule, { type: 'courses', count: 3, unit: 'credits', courses: ['HTS 2@', 'HTS 3@', 'HTS 4@'], op: 'or', except: ['HTS 2100'] });
  eq('1 choose', [core.children[5].rule, core.children[5].children.map((n) => n.rule)], [{ type: 'choose', count: 1 }, [{ type: 'courses', count: 2, unit: 'classes', courses: ['CS 3311', 'CS 3312'], op: 'and' }, { type: 'courses', count: 9, unit: 'credits', courses: ['CS 2698', 'CS 4699', 'LMC 3403'], op: 'or' }]]);
  eq('1 wildcard rule', core.children[6].rule, { type: 'courses', count: 6, unit: 'credits', courses: ['@ @'], op: 'or', attribute: 'FREE' });
  eq('1 range and wrapped advice', [core.children[7].needed, core.children[7].rule], ['1 Class in CS 4000:4999 or see your advisor for an approved substitute.', { type: 'courses', count: 1, unit: 'classes', courses: ['CS 4000:4999'], op: 'or', qualifier: 'see your advisor for an approved substitute.' }]);
  const minor = A.blocks[2].requirements[0];
  eq('1 minor courses', minor.courses.map((c) => [c.id, c.grade, c.transfer, c.src]), [['MATH 3012', 'B', false, ''], ['MATH 3406', 'IP', false, ''], ['MATH 2X06', 'TA', true, 'Transfer: Some State University (MAT 2400)']]);
  eq('1 sections', A.sections.map((x) => [x.title, x.kind, x.classesApplied, x.courses.length, x.rows.length]), [['Fall Through', 'fallthrough', 2, 2, 0], ['Insufficient', 'insufficient', 2, 2, 0], ['In-progress and Preregistered', 'in-progress', 2, 2, 0], ['Exceptions', 'exceptions', null, 0, 1]]);
  eq('1 exceptions table', A.sections[3].rows[0], { Type: 'Force Complete', Description: 'CS 3511 for 3510', Date: '01/15/2027', Who: 'Advisor', Block: 'Major' });
  eq('1 same course in two terms', A.courses.filter((c) => c.id === 'CS 1332').map((c) => [c.grade, c.season, c.year, c.sec]), [['B', 'Spring', 2024, 'CS CORE'], ['W', 'Fall', 2023, 'Insufficient']]);
  eq('1 course count', A.courses.length, 12);
  eq('1 legend text is not read as a course', A.courses.some((c) => c.id === 'CS 1301'), false);
  eq('1 counts', A.counts, { complete: 5, inProgress: 2, incomplete: 5, nearlyComplete: 1 });
  eq('1 needed', A.needed, ['8 Credits needed', 'Minor in Mathematics', 'Ethics: 3 Credits in HTS 2@ or 3@ or 4@ Except HTS 2100', 'Capstone: Choose from 1 of the following: 2 Classes in CS 3311 and 3312; 9 Credits in CS 2698 or 4699 or LMC 3403', 'Free Electives: 6 Credits in @ @ with attribute = FREE', 'Upper Division: 1 Class in CS 4000:4999 or see your advisor for an approved substitute.']);
  eq('1 warnings', A.warnings, []);
}

// ------------------------------------------------------------------ 2. one page, no legend, slightly different icon colours
{
  const s = sheet({ colors: { complete: [0.1, 0.55, 0.25], 'in-progress': [0.2, 0.4, 0.8], incomplete: [0.8, 0.1, 0.1], 'nearly-complete': [0.6, 0.45, 0.05], prerequisite: [0.0078, 0.4196, 0.7843] } });
  s.intro({ Degree: 'BS in Mechanical Engineering', 'Audit date': '08/20/2026 9:00 AM', Level: 'Undergraduate Semester', Classification: 'Freshman', Major: 'Mechanical Engineering', Program: 'BSME', College: 'College of Engineering' }, '0.00');
  s.block('BSME - Major Requirements', 'INCOMPLETE', ['Credits required: 129', 'Credits applied:  7', 'Catalog year:  2026-2027', 'GPA: 0.00']);
  s.req(0, 'in-progress', 'Calculus', [{ c: ['MATH 1551', 'Differential Calculus', 'IP', '(2)', 'Fall 2026'] }]);
  s.req(0, 'complete', 'Chemistry', [{ c: ['CHEM 1310', 'General Chemistry', 'T', '4', 'Summer 2026'] }, { sat: 'CHEM5 - Transfer Course - *Advanced Placement, Col Board' }]);
  s.req(0, 'incomplete', 'Statics', [{ need: ['1', ' Class in ', { b: 'COE' }, ' 2001'] }]);
  s.section('In-progress and Preregistered', ['Credits applied: 3', 'Classes applied: 1'], ['Course', 'Title', 'Grade', 'Credits', 'Term', 'Repeated'], [['MATH 1551', 'Differential Calculus', 'IP ', '(2)', 'Fall 2026']]);
  const A = GTAudit.parseAudit(s.L);
  eq('2 statuses by hue', A.blocks[0].requirements.map((n) => [n.label, n.status]), [['Calculus', 'in-progress'], ['Chemistry', 'complete'], ['Statics', 'incomplete']]);
  eq('2 header', [A.degree, A.date, A.gpa, A.required, A.applied], ['BS in Mechanical Engineering', '08/20/2026', '0.00', 129, 7]);
  eq('2 AP credit', A.courses.find((c) => c.id === 'CHEM 1310').src, 'AP credit (CHEM5)');
  eq('2 credit check warns', A.warnings, ['In-progress and Preregistered: the audit lists 3 credits but 2 were read.']);
}

// ------------------------------------------------------------------ 3. advice lines
{
  const R = GTAudit.parseRule;
  eq('3 or list', R('1 Class in ECE 2035 or 2036'), { type: 'courses', count: 1, unit: 'classes', courses: ['ECE 2035', 'ECE 2036'], op: 'or' });
  eq('3 title', R('1 Class in ECE 4873 with title = ST: Culminating Design'), { type: 'courses', count: 1, unit: 'classes', courses: ['ECE 4873'], op: 'or', title: 'ST: Culminating Design' });
  eq('3 mixed subjects', R('12 Credits in CS 4@ or CSE 6@ or ISYE 3133'), { type: 'courses', count: 12, unit: 'credits', courses: ['CS 4@', 'CSE 6@', 'ISYE 3133'], op: 'or' });
  eq('3 lab suffix', R('2 Classes in PHYS 2211 and 2212 and BIOS 1107L'), { type: 'courses', count: 2, unit: 'classes', courses: ['PHYS 2211', 'PHYS 2212', 'BIOS 1107L'], op: 'and' });
  eq('3 choose', R('Choose from 2 of the following:'), { type: 'choose', count: 2 });
  eq('3 see', R('See BSEE - Major Requirements section'), { type: 'see', block: 'BSEE - Major Requirements' });
  eq('3 credits', R('39 Credits needed'), { type: 'credits', count: 39 });
  eq('3 prose', R('At least 45 credits must be taken in residence.'), null);
}

// ------------------------------------------------------------------ 4. pasted text
{
  const text = [
    'Student name Buzz, George P', 'Student ID 900000000', 'Degree BS in Computer Science', 'Audit date 04/02/2027 10:41 AM',
    'Level Undergraduate Semester Classification Senior Major Computer Science Program BSCS College College of Computing',
    'BSCS - Major Requirements INCOMPLETE', 'Credits required: 126 Credits applied: 118 Catalog year: 2023-2024 GPA: 3.42',
    'Course Title Grade Credits Term Repeated', 'CS CORE',
    'Intro to Object Oriented Prog CS 1331 Intro-Object Orient Prog A 3 Fall 2023',
    'Lab Science PHYS 2211 Intro Physics I T 4 Summer 2023', 'Satisfied by: PHYSC I5 - Transfer Course - *Advanced Placement, Col Board',
    'Algorithms CS 3510 Dsgn&Analysis-Algorithms IP (3) Spring 2027',
    'Ethics Still needed: 3 Credits in HTS 2@ or 3@',
    'Capstone Still needed: Choose from 1 of the following:', 'Junior Design 2 Classes in CS 3311 and 3312', 'Research Option 9 Credits in CS 2698 or 4699',
    'Fall Through Credits applied: 1 Classes applied: 1', 'Course Title Grade Credits Term Repeated', 'GT 1000 First-Year Seminar A- 1 Fall 2023',
    'Legend', 'Complete Not complete',
  ].join('\n');
  const A = GTAudit.parseAudit(text);
  eq('4 format', A.format, 'text');
  eq('4 header', [A.degree, A.date, A.classification, A.catalog, A.required, A.applied], ['BS in Computer Science', '04/02/2027', 'Senior', '2023-2024', 126, 118]);
  eq('4 no name or id', /Buzz|900000000/.test(JSON.stringify(A)), false);
  eq('4 courses', A.courses.map((c) => [c.id, c.grade, c.credits, c.season, c.year, c.transfer, c.inProgress, c.sec]), [['CS 1331', 'A', 3, 'Fall', 2023, false, false, 'CS CORE'], ['PHYS 2211', 'T', 4, 'Summer', 2023, true, false, 'CS CORE'], ['CS 3510', 'IP', 3, 'Spring', 2027, false, true, 'CS CORE'], ['GT 1000', 'A-', 1, 'Fall', 2023, false, false, 'Fall Through']]);
  eq('4 source', A.courses[1].src, 'AP credit (PHYSC I5)');
  eq('4 needed', A.needed, ['Ethics: 3 Credits in HTS 2@ or 3@', 'Capstone: Choose from 1 of the following: 2 Classes in CS 3311 and 3312; 9 Credits in CS 2698 or 4699']);
  eq('4 statuses', A.blocks[0].requirements.map((n) => n.status), ['complete', 'complete', 'in-progress', 'incomplete', 'incomplete']);
  eq('4 warnings', A.warnings, []);
}

// ------------------------------------------------------------------ 5. things that are not audits
{
  eq('5 empty text', GTAudit.parseAudit('').courses, []);
  eq('5 unrelated text', GTAudit.parseAudit('hello there\nthis is not an audit').courses, []);
  eq('5 empty layout', GTAudit.parseAudit({ items: [], marks: [], pages: 0 }).blocks, []);
  let threw = false;
  try { await GTAudit.extractPdf(new TextEncoder().encode('not a pdf').buffer); } catch { threw = true; }
  eq('5 not a pdf', threw, true);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
