// Validates degree JSON files against tools/SCHEMA.md.
//   node tools/validate.mjs data/degrees/<id>.json [more files...]
// Exit code 1 if any file has errors. Warnings do not fail.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = {};
await import('file://' + path.join(ROOT, 'data', 'courses.js').replace(/\\/g, '/'));
const CAT = window.GT_CATALOG.courses;
const ID_RE = /^[A-Z]{2,4} \d{4}[A-Z]?$/;
const SEASONS = ['Fall', 'Spring', 'Summer'];

let failed = false;
for (const file of process.argv.slice(2)) {
  const errors = [];
  const warnings = [];
  let d;
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.log(`${file}\n  ERROR invalid JSON: ${e.message}`); failed = true; continue; }
  const info = d.courseInfo || {};
  const unknown = new Set();
  const credit = (id) => (CAT[id]?.c || info[id]?.credits || 3);
  const checkCourse = (id, where) => {
    if (typeof id !== 'string' || !ID_RE.test(id)) { errors.push(`${where}: bad course id ${JSON.stringify(id)} (expected "SUBJ NNNN")`); return; }
    if (!CAT[id] && !(info[id] && info[id].title && info[id].credits != null)) unknown.add(id);
  };
  for (const k of ['id', 'name', 'degree', 'college', 'catalogYear']) if (typeof d[k] !== 'string' || !d[k]) errors.push(`missing string "${k}"`);
  if (typeof d.totalCredits !== 'number') errors.push('missing number "totalCredits"');
  if (!Array.isArray(d.sources) || !d.sources.length) errors.push('"sources" must be a non-empty array of URLs');
  if (d.id && path.basename(file) !== d.id + '.json') errors.push(`file name should be ${d.id}.json`);

  const groupIds = new Set();
  // returns [minCredits, hasFill]
  const checkGroups = (groups, where) => {
    let total = 0; let fill = false;
    if (!Array.isArray(groups)) { errors.push(`${where}: "groups" must be an array`); return [0, false]; }
    for (const g of groups) {
      const gw = `${where} > ${g.name || g.id || '?'}`;
      if (!g.id || !g.name) errors.push(`${gw}: group needs id and name`);
      if (groupIds.has(where + g.id)) errors.push(`${gw}: duplicate group id ${g.id}`);
      groupIds.add(where + g.id);
      if (!Array.isArray(g.items) || !g.items.length) { errors.push(`${gw}: group needs a non-empty items array`); continue; }
      g.items.forEach((it, i) => {
        const iw = `${gw} [item ${i + 1}]`;
        if (it.type === 'course') {
          checkCourse(it.course, iw);
          if (!it.shared) total += credit(it.course);
        } else if (it.type === 'choose') {
          if (!it.label) errors.push(`${iw}: choose needs a label`);
          if (!Number.isInteger(it.count) || it.count < 1) errors.push(`${iw}: choose needs integer count >= 1`);
          if (!Array.isArray(it.options) || it.options.length < 1) { errors.push(`${iw}: choose needs options`); return; }
          if (it.count > it.options.length) errors.push(`${iw}: count ${it.count} exceeds ${it.options.length} options`);
          const sizes = it.options.map((o) => {
            const ids = Array.isArray(o) ? o : [o];
            ids.forEach((c) => checkCourse(c, iw));
            return ids.reduce((s, c) => s + credit(c), 0);
          }).sort((a, b) => a - b);
          if (!it.shared) total += sizes.slice(0, it.count || 1).reduce((a, b) => a + b, 0);
        } else if (it.type === 'credits') {
          if (!it.label) errors.push(`${iw}: credits needs a label`);
          if (typeof it.credits !== 'number' || it.credits <= 0) errors.push(`${iw}: credits needs a positive number "credits"`);
          // a description is optional: add one only when the label and course list do not make the rule clear
          if (!it.description && it.pool && !it.pool.any && !(it.options && it.options.length) && !it.pool.subjects) warnings.push(`${iw}: say in a few words which courses count`);
          (it.options || []).forEach((c) => checkCourse(c, iw));
          if (!(it.options && it.options.length) && !it.pool) errors.push(`${iw}: credits needs "options" and/or "pool"`);
          if (it.pool) {
            const okKeys = ['subjects', 'minLevel', 'maxLevel', 'flag', 'any', 'exclude'];
            for (const k of Object.keys(it.pool)) if (!okKeys.includes(k)) errors.push(`${iw}: unknown pool key "${k}"`);
            if (it.pool.flag && !['humanities', 'social-science', 'ethics'].includes(it.pool.flag)) errors.push(`${iw}: bad pool.flag`);
            (it.pool.exclude || []).forEach((c) => checkCourse(c, iw));
          }
          if (!it.shared) total += it.credits || 0;
        } else if (it.type === 'fill') {
          fill = true;
        } else errors.push(`${iw}: unknown item type ${JSON.stringify(it.type)}`);
      });
    }
    return [total, fill];
  };

  const [base, baseFill] = checkGroups(d.groups, 'groups');
  const report = [];
  const conc = d.concentrations;
  if (conc == null) {
    report.push(`minimum credits listed: ${base} (totalCredits ${d.totalCredits})`);
    if (!baseFill && base !== d.totalCredits) warnings.push(`listed requirements add up to ${base} credits but totalCredits is ${d.totalCredits} - recheck for missing/extra items (ok only if you can explain the difference in "notes")`);
    if (baseFill && base > d.totalCredits) warnings.push(`requirements (${base}) exceed totalCredits ${d.totalCredits}`);
  } else {
    if (!conc.label) errors.push('concentrations.label missing');
    if (!Number.isInteger(conc.pick) || conc.pick < 1) errors.push('concentrations.pick must be an integer >= 1');
    if (typeof conc.required !== 'boolean') errors.push('concentrations.required must be true/false');
    if (!Array.isArray(conc.options) || !conc.options.length) errors.push('concentrations.options must be a non-empty array');
    const seen = new Set();
    for (const o of conc.options || []) {
      if (!o.id || !o.name) errors.push('concentration option needs id and name');
      if (seen.has(o.id)) errors.push(`duplicate concentration id ${o.id}`);
      seen.add(o.id);
      const [c, f] = checkGroups(o.groups, `concentration ${o.name}`);
      const sum = base + c;
      report.push(`${conc.label} "${o.name}": own ${c} cr; with shared requirements ${sum} (totalCredits ${d.totalCredits})${baseFill || f ? ' +fill' : ''}`);
      if (conc.pick === 1 && !(baseFill || f) && sum !== d.totalCredits) warnings.push(`${conc.label} "${o.name}": requirements add up to ${sum} credits but totalCredits is ${d.totalCredits} - recheck`);
      if (conc.pick === 1 && (baseFill || f) && sum > d.totalCredits) warnings.push(`${conc.label} "${o.name}": requirements (${sum}) exceed totalCredits ${d.totalCredits}`);
    }
    if (conc.required === false && !baseFill && base !== d.totalCredits) warnings.push(`optional concentrations, but shared requirements add up to ${base}, not ${d.totalCredits}`);
  }

  for (const [id, ci] of Object.entries(info)) {
    if (!ID_RE.test(id)) errors.push(`courseInfo: bad course id "${id}"`);
    if (ci.offered) {
      if (!Array.isArray(ci.offered) || ci.offered.some((s) => !SEASONS.includes(s))) errors.push(`courseInfo ${id}: "offered" must be a subset of ${JSON.stringify(SEASONS)}`);
      if (!ci.offeredNote) warnings.push(`courseInfo ${id}: add "offeredNote" quoting the source`);
    }
    for (const k of ['coreqs', 'concurrentOk']) for (const c of ci[k] || []) if (!ID_RE.test(c)) errors.push(`courseInfo ${id}.${k}: bad course id "${c}"`);
    if (!CAT[id] && !(ci.title && ci.credits != null)) errors.push(`courseInfo ${id}: not in course_index.txt, so "title" and "credits" are required`);
  }
  if (unknown.size) errors.push(`courses not in data/course_index.txt and lacking courseInfo title+credits (fix typos, or add courseInfo entries if the catalog really lists them): ${[...unknown].sort().join(', ')}`);

  console.log(`${file}`);
  report.forEach((r) => console.log('  info  ' + r));
  warnings.forEach((w) => console.log('  WARN  ' + w));
  errors.forEach((e) => console.log('  ERROR ' + e));
  console.log(`  => ${errors.length} error(s), ${warnings.length} warning(s)`);
  if (errors.length) failed = true;
}
process.exit(failed ? 1 : 0);
