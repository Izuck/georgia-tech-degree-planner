(() => {
  'use strict';

  // ------------------------------------------------------------------ data
  const CAT = window.GT_CATALOG || { terms: [], termCounts: [0, 0, 0], courses: {} };
  const DEGREES = (window.GT_DEGREES || []).slice().sort((a, b) =>
    (a.college || '').localeCompare(b.college || '') || a.name.localeCompare(b.name));
  const SEASONS = ['Fall', 'Spring', 'Summer'];
  const TC = CAT.termCounts;
  const ID_RE = /^[A-Z]{2,4} \d{4}[A-Z]?$/;

  // Department/catalog facts gathered per degree, merged across all degrees.
  const MINORS = (window.GT_MINORS || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  const MINOR_RULES = window.GT_MINOR_RULES || null;
  const MINOR_RULE_SUMMARY = ['15–18 hours, at least 9 at 3000+', 'Minimum grade C', 'No Core IMPACTS courses', 'Letter grade only', 'At most 3 hours shared with another minor'];
  const INFO = {};
  for (const d of [...DEGREES, ...MINORS]) {
    for (const [id, ci] of Object.entries(d.courseInfo || {})) {
      const t = (INFO[id] ||= {});
      for (const k of ['title', 'credits', 'offered', 'offeredNote', 'offeredSource']) if (t[k] == null && ci[k] != null) t[k] = ci[k];
      for (const k of ['coreqs', 'concurrentOk']) if (ci[k]) t[k] = [...new Set([...(t[k] || []), ...ci[k]])];
      if (ci.note && !(t.notes || []).includes(ci.note)) (t.notes ||= []).push(ci.note);
    }
  }

  const SEARCH = Object.entries(CAT.courses).map(([id, c]) => ({ id, key: id.replace(' ', ''), title: c.t.toLowerCase() }));

  // ------------------------------------------------------------------ helpers
  const $ = (s, r = document) => r.querySelector(s);
  // One small authored icon set (16px, 1.75 stroke) so the interface never leans on text glyphs.
  const ICONS = {
    check: '<path d="M3.5 8.5l3 3 6-7"/>',
    x: '<path d="M4 4l8 8M12 4l-8 8"/>',
    plus: '<path d="M8 3.5v9M3.5 8h9"/>',
    alert: '<path d="M8 2.5l6 10.5H2z"/><path d="M8 6.5v3M8 11.3v.2"/>',
    info: '<circle cx="8" cy="8" r="5.75"/><path d="M8 7.3v3.5M8 5.1v.2"/>',
    more: '<circle cx="3.5" cy="8" r=".6"/><circle cx="8" cy="8" r=".6"/><circle cx="12.5" cy="8" r=".6"/>',
    undo: '<path d="M5.5 3.5l-3 3 3 3"/><path d="M2.5 6.5H9a3.75 3.75 0 010 7.5H6.5"/>',
    clock: '<circle cx="8" cy="8" r="5.75"/><path d="M8 4.8V8l2.2 1.6"/>',
    trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>',
    arrow: '<path d="M3 8h10M9.5 4.5L13 8l-3.5 3.5"/>',
    reqs: '<path d="M7 4.5h6.5M7 8h6.5M7 11.5h6.5"/><path d="M2.5 4.3l.9.9 1.6-1.9M2.5 7.8l.9.9 1.6-1.9M2.5 11.3l.9.9 1.6-1.9"/>',
    person: '<circle cx="8" cy="5.3" r="2.6"/><path d="M2.8 13.6c.8-2.5 2.8-3.8 5.2-3.8s4.4 1.3 5.2 3.8"/>',
    search: '<circle cx="7" cy="7" r="4.3"/><path d="M10.3 10.3l3.4 3.4"/>',
    sidebar: '<rect x="2" y="3" width="12" height="10" rx="1.6"/><path d="M6.2 3v10"/>',
    panel: '<rect x="2" y="3" width="12" height="10" rx="1.6"/><path d="M2 9.6h12"/>',
    chevron: '<path d="M4.5 6.5L8 10l3.5-3.5"/>',
  };
  const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  // Official pages are shown as short named links instead of raw addresses.
  const URL_RE = /https?:\/\/[^\s<>"')]+[^\s<>"').,;:]/g;
  function linkName(u) {
    let h = ''; let p = '';
    try { const x = new URL(u); h = x.hostname.replace(/^www\./, ''); p = x.pathname.toLowerCase(); } catch { return 'Link'; }
    // "ece.gatech.edu" -> "ECE", "biosciences.gatech.edu" -> "Biosciences"
    const NAMES = { math: 'Math', cc: 'CoC', cos: 'CoS', computationalmedia: 'CM' };
    const dept = () => { const s = h.replace(/\.gatech\.edu$/, '').split('.').pop(); return NAMES[s] || (s.length <= 4 ? s.toUpperCase() : s[0].toUpperCase() + s.slice(1)); };
    if (h === 'catalog.gatech.edu') return p.endsWith('.pdf') ? 'Catalog PDF' : 'Catalog';
    if (h.endsWith('gatech.edu')) return dept() + (p.endsWith('.pdf') ? ' PDF' : ' site');
    return h;
  }
  const extLink = (u, label) => `<a class="ext" href="${esc(u)}" target="_blank" rel="noopener">${esc(label || linkName(u))}</a>`;
  // escape text, turning any web address in it into a short link
  const rich = (s) => { const t = String(s ?? ''); let out = ''; let at = 0; for (const m of t.matchAll(URL_RE)) { out += esc(t.slice(at, m.index)) + extLink(m[0]); at = m.index + m[0].length; } return out + esc(t.slice(at)); };
  // plain text with the addresses removed, for tooltips
  const plain = (s) => String(s ?? '').replace(URL_RE, '').replace(/\s*(Details|See|Source):?\s*$/i, '').trim();
  // one link per kind of source (a program can cite several catalog pages; the first is its main page)
  const sourceRow = (urls) => { const seen = new Set(); const links = (urls || []).filter((u) => { if (!u) return false; const n = linkName(u); if (seen.has(n)) return false; seen.add(n); return true; }).map((u) => extLink(u)); return links.length ? `<p class="sources">Sources: ${links.join(' · ')}</p>` : ''; };
  const uid = () => Math.random().toString(36).slice(2, 10);
  const termLabel = (t) => t ? ({ '08': 'Fall', '02': 'Spring', '05': 'Summer' }[t.slice(4)] + ' ' + t.slice(0, 4)) : '';
  const level = (id) => parseInt((id.split(' ')[1] || ''), 10);

  function course(id) {
    const c = CAT.courses[id];
    const i = INFO[id];
    const u = plan.custom && plan.custom[id];
    return {
      id,
      known: !!c,
      title: (c && c.t) || (i && i.title) || (u && u.title) || (ID_RE.test(id) ? 'Not in recent schedules' : 'Placeholder'),
      credits: c ? (c.c || (i && i.credits) || 0) : ((i && i.credits) ?? (u && u.credits) ?? 3),
      prereq: c && c.p,
      coreqs: [...new Set([...((c && c.k) || []), ...((i && i.coreqs) || [])])],
      concurrentOk: (i && i.concurrentOk) || [],
      desc: c && c.d,
      o: c && c.o,
      last: c && c.l,
      flags: (c && c.f) || '',
      info: i,
    };
  }
  const entryCredits = (e) => (e.cr != null ? e.cr : course(e.c).credits);

  // ---- exam credit: Georgia Tech advanced standing exams, and AP / IB / A-level / CLEP tables
  const EXAMS = window.GT_EXAMS || { standing: [], departments: [], policy: null, external: null };
  const EXAM_FOR = new Map();
  for (const x of EXAMS.standing) for (const id of [x.course, ...(x.credit || [])]) if (id && !EXAM_FOR.has(id)) EXAM_FOR.set(id, x);
  const examFor = (id) => EXAM_FOR.get(id) || null;
  // early exams (before classes or in week 1) let a passed exam count as a prerequisite in the same term
  const examEarly = (x) => !!x && (x.sameTerm === true || ((x.sameTerm == null) && ['before-term', 'first-week'].includes(x.window)));
  const WINDOW_TEXT = { 'before-term': 'before classes start', 'first-week': 'week 1', early: 'weeks 2–4', mid: 'mid-semester', late: 'end of term', 'on-demand': 'by appointment', unknown: 'timing unknown' };
  const examWhen = (x) => x.windowText || WINDOW_TEXT[x.window] || 'timing unknown';
  const examShort = (x) => WINDOW_TEXT[x.window] || 'timing unknown'; // for warnings: the full dates live in the course details
  let EXAM_FIRST = new Map(); // course id -> exam record, when its earliest placement in the plan is an exam

  // ---- academic record: each course in the plan can carry a grade / status
  const GRADES = [['', 'Planned'], ['IP', 'IP'], ['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D'], ['F', 'F'], ['S', 'S'], ['U', 'U'], ['W', 'W'], ['T', 'T'], ['GT', 'Exam'], ['DONE', 'Done']];
  const GRADE_POINTS = { A: 4, B: 3, C: 2, D: 1, F: 0 };
  const NO_CREDIT = new Set(['F', 'W', 'U', 'I']);
  const gradeOptions = (g) => GRADES.map(([v, label]) => `<option value="${v}"${(g || '') === v ? ' selected' : ''}>${label}</option>`).join('');
  // earned = credit already on the record, progress = in progress or registered, failed = no credit, planned = everything else
  function statusOf(e, idx) {
    if (idx < 0) return 'earned';
    const g = e.g || '';
    if (NO_CREDIT.has(g)) return 'failed';
    if (g === 'IP') return 'progress';
    return g ? 'earned' : 'planned';
  }

  function offeringSummary(id) {
    const c = CAT.courses[id];
    if (!c) return 'Not scheduled in any of the last ' + CAT.terms.length + ' terms';
    const extra = (c.fs ? ` · first-year summer session ${c.fs}/${TC[2]}` : '') + (c.ol && c.ol.some(Boolean) ? ` · online F${c.ol[0]} S${c.ol[1]} Su${c.ol[2]}` : '');
    return `Fall ${c.o[0]}/${TC[0]} · Spring ${c.o[1]}/${TC[1]} · Summer ${c.o[2]}/${TC[2]}${extra} (terms offered, ${termLabel(CAT.terms[0])}–${termLabel(CAT.terms[CAT.terms.length - 1])})`;
  }

  // Short badge describing when a course runs: {text, cls} or null.
  function offeringTag(id) {
    const i = INFO[id];
    const c = CAT.courses[id];
    // a department-stated term list wins unless registration history clearly contradicts it
    const contradicted = c && i && i.offered && SEASONS.some((n, k) => !i.offered.includes(n) && c.o[k] >= 2);
    if (!contradicted && i && i.offered && i.offered.length && i.offered.length < 3 && !(i.offered.includes('Fall') && i.offered.includes('Spring'))) {
      return { text: i.offered.join(' & ') + ' only', cls: 'season' };
    }
    if (!c) return ID_RE.test(id) ? { text: 'Not scheduled recently', cls: 'unk' } : null;
    const [f, s, u] = c.o;
    if (f + s + u === 0) return c.ol ? { text: 'Online only', cls: 'season' } : { text: 'Off-campus only', cls: 'unk' };
    const recentCut = CAT.terms[Math.max(0, CAT.terms.length - 5)];
    if (c.l && c.l < recentCut) return { text: 'Last offered ' + termLabel(c.l), cls: 'rare' };
    if (f > 0 && s === 0) return { text: u > 0 ? 'Fall & Summer only' : 'Fall only', cls: 'season' };
    if (s > 0 && f === 0) return { text: u > 0 ? 'Spring & Summer only' : 'Spring only', cls: 'season' };
    if (f === 0 && s === 0) return { text: 'Summer only', cls: 'season' };
    if (f + s <= 2 && TC[0] + TC[1] >= 6) return { text: 'Rarely offered', cls: 'rare' };
    return null;
  }

  // Problem with scheduling course `id` in season index `s` (`online`: an online summer): {sev, msg} or null.
  function seasonIssue(id, s, online) {
    const i = INFO[id];
    const name = SEASONS[s];
    const c = CAT.courses[id];
    if (online) {
      if (!c) return ID_RE.test(id) ? { sev: 'info', msg: `Not in any of the last ${CAT.terms.length} term schedules — confirm it is still offered` } : null;
      const n = c.ol ? c.ol[s] : 0;
      if (!n) return { sev: 'warn', msg: `No online sections in any of the last ${TC[s]} ${name} terms` + (c.o[s] ? ' (in person only)' : '') };
      if (n === 1 && TC[s] >= 3) return { sev: 'info', msg: `Online in only 1 of the last ${TC[s]} ${name} terms` };
      return null;
    }
    // an online summer is its own term, so in person a summer course that only runs online is a warning
    const onlineOnly = (n) => (s === 2
      ? { sev: 'warn', msg: `Online only in summer (${n} of the last ${TC[2]}): add it to an online summer` }
      : { sev: 'info', msg: `${name}: online sections only (${n} of the last ${TC[s]})` });
    if (i && i.offered && i.offered.length && !i.offered.includes(name)) {
      if (c && c.o[s] >= 2) return { sev: 'info', msg: `Department schedule lists ${i.offered.join(' / ')} only, but it ran in ${c.o[s]} of the last ${TC[s]} ${name} terms — confirm before relying on it` };
      return { sev: 'warn', msg: `Offered ${i.offered.join(' / ')} only (department schedule)` };
    }
    if (!c) return ID_RE.test(id) ? { sev: 'info', msg: `Not in any of the last ${CAT.terms.length} term schedules — confirm it is still offered` } : null;
    const [f, sp, u] = c.o;
    if (f + sp + u === 0) {
      if (!c.ol) return { sev: 'info', msg: 'Only offered off the Atlanta campus recently' };
      if (c.ol[s]) return onlineOnly(c.ol[s]);
      return { sev: 'warn', msg: `Not offered in any of the last ${TC[s]} ${name} terms (online only: Fall ${c.ol[0]}, Spring ${c.ol[1]}, Summer ${c.ol[2]})` };
    }
    if (c.o[s] === 0) {
      // summer runs outside the regular Atlanta schedule: online sections, or sections only for summer-start first-years
      const ol = c.ol ? c.ol[s] : 0;
      if (ol) return onlineOnly(ol);
      if (s === 2 && c.fs) return { sev: 'warn', msg: `Summer: only in the first-year summer session (${c.fs} of the last ${TC[2]})` };
      return { sev: 'warn', msg: `Not offered in any of the last ${TC[s]} ${name} terms (Fall ${f}/${TC[0]}, Spring ${sp}/${TC[1]}, Summer ${u}/${TC[2]})` };
    }
    if (c.o[s] === 1 && TC[s] >= 3) return { sev: 'info', msg: `Offered in only 1 of the last ${TC[s]} ${name} terms` };
    return null;
  }

  function poolMatch(pool, id) {
    if (!pool) return false;
    if (pool.exclude && pool.exclude.includes(id)) return false;
    if (pool.any) return true;
    const sub = id.split(' ')[0];
    const lvl = level(id);
    if (pool.subjects && !pool.subjects.includes(sub)) return false;
    if (pool.minLevel && !(lvl >= pool.minLevel)) return false;
    if (pool.maxLevel && !(lvl <= pool.maxLevel)) return false;
    if (pool.flag) {
      const need = { humanities: 'H', 'social-science': 'S', ethics: 'E' }[pool.flag];
      if (!((CAT.courses[id] && CAT.courses[id].f) || '').includes(need)) return false;
    }
    return !!(pool.subjects || pool.minLevel || pool.maxLevel || pool.flag);
  }

  function searchCourses(q, limit, filter) {
    const raw = q.trim().toLowerCase();
    if (!raw) return [];
    const key = raw.replace(/\s+/g, '').toUpperCase();
    const words = raw.split(/\s+/);
    const a = []; const b = []; const c = [];
    for (const s of SEARCH) {
      if (filter && !filter(s.id)) continue;
      if (s.key.startsWith(key)) a.push(s.id);
      else if (s.key.includes(key)) b.push(s.id);
      else if (words.every((w) => s.title.includes(w) || s.key.toLowerCase().includes(w))) c.push(s.id);
      if (a.length >= limit) break;
    }
    return [...a, ...b, ...c].slice(0, limit);
  }

  // ------------------------------------------------------------------ state
  const STORE = 'gt-degree-planner.v1';
  const defaultStartYear = () => { const d = new Date(); return d.getMonth() >= 4 ? d.getFullYear() : d.getFullYear() - 1; };
  const newPlan = (name) => ({
    id: uid(), name: name || 'My plan', degreeId: '', conc: [], startYear: defaultStartYear(),
    years: 4, summers: [], sems: {}, transfer: [], custom: {},
  });

  let store = { current: null, plans: {} };
  let plan = null;
  function adopt(s) {
    store = s;
    if (!store.current || !store.plans[store.current]) {
      const first = Object.keys(store.plans)[0];
      if (first) store.current = first;
      else { const p = newPlan(); store.plans[p.id] = p; store.current = p.id; }
    }
    plan = store.plans[store.current];
  }
  // Plans live only in the save file; clear the copy that earlier versions also kept in the window's storage.
  try { localStorage.removeItem(STORE); } catch { /* nothing stored */ }
  adopt(store);
  const ui = { tab: 'req', groups: {}, expanded: {}, poolQ: {}, search: '', focusSem: null, issuesOpen: false, flash: null };
  const undoStack = [];
  let drag = null;
  let lastEval = null;
  let lastAnalysis = null;

  // ---- autosave: every change is written to Documents\GT Degree Planner\plans.json by the desktop shell.
  // The planner only runs inside the desktop app; desktop-tauri.js provides window.gtDesktop.
  const desktop = window.gtDesktop || null;
  const disk = !!desktop;
  let diskReady = false; // never write to the file before it has been read
  window.gtPlannerStore = () => (diskReady ? store : null); // lets the desktop shell save once more as the window closes
  let dirty = false;
  let inflight = false;
  let saveTimer = null;
  const saved = { status: 'idle', at: null, file: '' };
  function saveLabel() {
    const time = saved.at ? saved.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    if (saved.status === 'saving') return { cls: 'busy', icon: 'clock', text: 'Saving…', title: 'Writing your changes' };
    if (saved.status === 'error') {
      return disk
        ? { cls: 'bad', icon: 'alert', text: 'Not saved — retrying', title: 'Could not write to disk. Use Export to keep a copy.' }
        : { cls: 'bad', icon: 'alert', text: 'Not saved', title: 'Saving needs the desktop app.' };
    }
    return { cls: 'ok', icon: 'check', text: `Saved${time ? ' ' + time : ''}`, title: 'Every change is saved automatically to ' + (saved.file || 'Documents\\GT Degree Planner\\plans.json') };
  }
  const saveInner = (l) => icon(l.icon) + `<span>${esc(l.text)}</span>`;
  function setSaved(status) {
    saved.status = status;
    if (status === 'saved') saved.at = new Date();
    const el = $('#saveState');
    if (el) { const l = saveLabel(); el.className = 'save ' + l.cls; el.innerHTML = saveInner(l); el.title = l.title; }
  }
  async function flush(leaving) {
    if (!disk || !diskReady || !dirty || (inflight && !leaving)) return;
    inflight = true; dirty = false;
    try {
      if (leaving) desktop.saveSync(store); else await desktop.save(store);
      if (!dirty) setSaved('saved');
    } catch {
      dirty = true; setSaved('error');
      clearTimeout(saveTimer); saveTimer = setTimeout(flush, 5000);
    } finally {
      inflight = false;
      if (dirty && saved.status !== 'error') { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 300); }
    }
  }
  function save() {
    if (!disk) return setSaved('error');
    dirty = true;
    if (saved.status !== 'error') setSaved('saving');
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 300);
  }
  function mutate(fn) {
    undoStack.push(JSON.stringify(plan));
    if (undoStack.length > 60) undoStack.shift();
    fn();
    save(); render();
  }
  function undo() {
    const s = undoStack.pop();
    if (!s) return toast('Nothing to undo');
    store.plans[plan.id] = plan = JSON.parse(s);
    save(); render();
  }
  const degree = () => DEGREES.find((d) => d.id === plan.degreeId) || null;

  function semList() {
    const out = [];
    for (let y = 0; y < plan.years; y++) {
      out.push({ key: `${y}-0`, y, s: 0, idx: y * 3, label: `Fall ${plan.startYear + y}` });
      out.push({ key: `${y}-1`, y, s: 1, idx: y * 3 + 1, label: `Spring ${plan.startYear + y + 1}` });
      if (plan.summers[y]) out.push({ key: `${y}-2`, y, s: 2, idx: y * 3 + 2, label: `Summer ${plan.startYear + y + 1}` });
      if ((plan.osummers || [])[y]) out.push({ key: `${y}-3`, y, s: 2, on: true, idx: y * 3 + 2, label: `Online summer ${plan.startYear + y + 1}` });
    }
    return out;
  }
  const semEntries = (key) => (key === 'T' ? plan.transfer : (plan.sems[key] ||= []));

  function findEntry(u) {
    for (const key of ['T', ...semList().map((s) => s.key)]) {
      const list = semEntries(key);
      const i = list.findIndex((e) => e.u === u);
      if (i >= 0) return { key, list, i, e: list[i] };
    }
    return null;
  }

  // ------------------------------------------------------------------ analysis
  function placedEntries() {
    const out = plan.transfer.map((e) => ({ e, idx: -1, key: 'T', label: 'Already earned', season: -1, st: 'earned' }));
    for (const s of semList()) for (const e of semEntries(s.key)) out.push({ e, idx: s.idx, key: s.key, label: s.label, season: s.s, online: !!s.on, st: statusOf(e, s.idx) });
    return out;
  }

  // 2 = satisfied by an earlier term, 1 = only by the same term, 0 = not satisfied
  // Entry-level courses normally waived by admission/placement; never flagged as missing prerequisites.
  const PLACEMENT = new Set(['MATH 1111', 'MATH 1113', 'MATH 1499', 'MATH 0999', 'ENGL 0999', 'CHEM 1100']);
  function leafStatus(id, idx, first, okSame, absentOk) {
    if (PLACEMENT.has(id)) return 2;
    const p = first.get(id);
    if (p === undefined && absentOk) return 2;
    if (p === undefined || p > idx) return 0;
    if (p === idx) return okSame.includes(id) || examEarly(EXAM_FIRST.get(id)) ? 2 : 1;
    return 2;
  }
  // absentOk: courses that are not in the plan at all count as satisfied (used when suggesting a semester)
  function preStatus(node, idx, first, okSame, absentOk) {
    if (typeof node === 'string') return leafStatus(node, idx, first, okSame, absentOk);
    const vals = node.slice(1).map((n) => preStatus(n, idx, first, okSame, absentOk));
    return node[0] === 'and' ? Math.min(...vals) : Math.max(...vals);
  }
  function describeUnmet(node, idx, first, okSame, want) {
    // lists the parts of `node` whose status is below `want`
    if (typeof node === 'string') {
      const st = leafStatus(node, idx, first, okSame);
      if (st >= want) return null;
      const p = first.get(node);
      return node + (p !== undefined && p > idx ? ' (planned later)' : (st === 1 ? (EXAM_FIRST.has(node) ? ` (exam is ${examShort(EXAM_FIRST.get(node))})` : ' (same semester)') : ''));
    }
    if (preStatus(node, idx, first, okSame) >= want) return null;
    const kids = node.slice(1);
    if (node[0] === 'and') {
      const parts = kids.map((k) => describeUnmet(k, idx, first, okSame, want)).filter(Boolean);
      return parts.map((p) => (/^one of/.test(p) && parts.length > 1 ? `(${p})` : p)).join(' and ');
    }
    const short = (k) => (typeof k === 'string' ? k : '(' + flatLeaves(k).slice(0, 4).join(k[0] === 'and' ? ' + ' : ' / ') + ')');
    const names = kids.map(short);
    return 'one of ' + names.slice(0, 5).join(', ') + (names.length > 5 ? `, … (${names.length - 5} more)` : '');
  }
  const flatLeaves = (node) => (typeof node === 'string' ? [node] : node.slice(1).flatMap(flatLeaves));

  function analyze() {
    const placed = placedEntries();
    const first = new Map();
    const firstPlaced = new Map();
    let history = -1; // last term that already has grades or registered courses
    for (const p of placed) {
      if (p.st !== 'planned' && p.idx > history) history = p.idx;
      if (p.st === 'failed') continue; // a failed or withdrawn attempt satisfies nothing
      if (!first.has(p.e.c) || p.idx < first.get(p.e.c)) { first.set(p.e.c, p.idx); firstPlaced.set(p.e.c, p); }
    }
    EXAM_FIRST = new Map();
    for (const [id, p] of firstPlaced) if (p.e.x && p.idx >= 0) EXAM_FIRST.set(id, examFor(id) || { window: 'unknown' });
    const perEntry = new Map();
    const all = [];
    const loads = {};
    const examLoads = {}; // exam credit per term, shown beside the load but not part of it
    const open = {}; // terms that still contain planned courses
    for (const p of placed) {
      if (!p.e.x) loads[p.key] = (loads[p.key] || 0) + entryCredits(p.e); // an exam is not a class: no load
      else if (p.st !== 'failed') examLoads[p.key] = (examLoads[p.key] || 0) + entryCredits(p.e);
      if (p.st !== 'planned') continue; // the record is history: nothing to check
      open[p.key] = true;
      const c = course(p.e.c);
      const list = [];
      if (firstPlaced.get(c.id) !== p) list.push({ sev: 'info', msg: `Also planned in ${firstPlaced.get(c.id).label} — fine only if the course is repeatable` });
      if (p.e.x) {
        // planned by advanced standing exam: check the exam, not the class
        const x = examFor(c.id);
        if (!x) list.push({ sev: 'warn', msg: 'No advanced standing exam on record for this course' });
        else {
          if (x.terms && x.terms.length && p.season >= 0 && !x.terms.includes(SEASONS[p.season])) list.push({ sev: 'warn', msg: `Exam offered ${x.terms.join(' / ')} only` });
          const took = placed.find((q) => q !== p && q.e.c === c.id && !q.e.x && q.idx >= 0 && q.idx <= p.idx && (q.st !== 'planned' || q.idx === p.idx));
          if (took) list.push({ sev: 'warn', msg: `Not allowed: already ${took.idx === p.idx ? 'enrolled' : 'taken'} in ${took.label}` });
          const sameDept = placed.filter((q) => q.e.x && q.idx === p.idx && (examFor(q.e.c) || {}).department === x.department).length;
          if (x.maxPerTerm && sameDept > x.maxPerTerm) list.push({ sev: 'warn', msg: `Max ${x.maxPerTerm} ${x.department.replace(/^School of /, '')} exams per term` });
          list.push({ sev: 'info', msg: `Exam ${examShort(x)}; counts for prerequisites ${examEarly(x) ? 'this term' : 'from next term'}` });
        }
        if (list.length) perEntry.set(p.e.u, list);
        if (!p.e.ok) for (const it of list) all.push({ ...it, uid: p.e.u, where: p.label, course: c.id });
        continue;
      }
      if (c.prereq) {
        const st = preStatus(c.prereq, p.idx, first, c.concurrentOk);
        if (st === 0) list.push({ sev: 'err', msg: 'Prerequisite not met: needs ' + describeUnmet(c.prereq, p.idx, first, c.concurrentOk, 1) });
        else if (st === 1) list.push({ sev: 'warn', msg: 'Prerequisite planned in the same semester: ' + describeUnmet(c.prereq, p.idx, first, c.concurrentOk, 2) + ' — only OK if concurrent enrollment is allowed' });
      }
      for (const k of c.coreqs) {
        const fk = first.get(k);
        if (fk === undefined || fk > p.idx) list.push({ sev: 'warn', msg: `Corequisite ${k} must be taken in the same semester (or earlier)` });
      }
      const oi = seasonIssue(c.id, p.season, p.online);
      if (oi) list.push(oi);
      for (const n of (c.info && c.info.notes) || []) list.push({ sev: 'info', msg: n });
      if (list.length) perEntry.set(p.e.u, list);
      if (!p.e.ok) for (const it of list) all.push({ ...it, uid: p.e.u, where: p.label, course: c.id });
    }
    for (const s of semList()) {
      let l = loads[s.key] || 0;
      if (!open[s.key] && s.idx <= history) continue;
      if (s.s === 2) { if (s.on && plan.summers[s.y]) continue; l = (loads[`${s.y}-2`] || 0) + (loads[`${s.y}-3`] || 0); }
      if (s.s === 2 && l > 16) all.push({ sev: 'warn', msg: `${l} credit hours exceeds the usual summer maximum of 16`, where: s.label, sem: s.key });
      else if (s.s !== 2 && l > 21) all.push({ sev: 'err', msg: `${l} credit hours — more than 21 needs overload approval`, where: s.label, sem: s.key });
      else if (s.s !== 2 && l > 18) all.push({ sev: 'info', msg: `${l} credit hours is a heavy load`, where: s.label, sem: s.key });
      else if (s.s !== 2 && l > 0 && l < 12) all.push({ sev: 'info', msg: `${l} credit hours is below full-time (12)`, where: s.label, sem: s.key });
    }
    // Georgia Tech counts at most 9 advanced standing (exam) credits toward a degree
    const examCr = placed.filter((p) => p.e.x && p.idx >= 0 && p.st !== 'failed').reduce((t, p) => t + entryCredits(p.e), 0);
    const cap = (EXAMS.policy && EXAMS.policy.maxCredits) || 9;
    if (examCr > cap) all.push({ sev: 'warn', msg: `${examCr} exam credits planned; at most ${cap} count toward a degree`, where: 'Plan', sem: '' });
    const rank = { err: 0, warn: 1, info: 2 };
    all.sort((a, b) => rank[a.sev] - rank[b.sev]);
    return { placed, first, firstPlaced, perEntry, all, loads, examLoads, history };
  }

  // ------------------------------------------------------------------ requirements
  function activeScopes() {
    const deg = degree();
    if (!deg) return [];
    const scopes = [{ id: 'base', title: 'Degree requirements', groups: deg.groups || [] }];
    const conc = deg.concentrations;
    if (conc) {
      for (const cid of plan.conc) {
        const o = conc.options.find((x) => x.id === cid);
        if (o) scopes.push({ id: cid, title: `${conc.label}: ${o.name}`, groups: o.groups || [], opt: o });
      }
    }
    // each minor is its own scope; a chosen track's groups join the same scope so nothing counts twice inside one minor
    for (const m of plan.minors || []) {
      const mn = MINORS.find((x) => x.id === m.id);
      if (!mn) continue;
      const groups = [...(mn.groups || [])];
      const c = mn.concentrations;
      const tracks = [];
      if (c) {
        for (const tid of m.conc || []) {
          const o = c.options.find((x) => x.id === tid);
          if (!o) continue;
          tracks.push(o);
          for (const g of o.groups || []) groups.push({ ...g, id: `${tid}:${g.id}` });
        }
      }
      scopes.push({ id: 'minor:' + mn.id, title: mn.degree || 'Minor in ' + mn.name, groups, minor: mn, entry: m, tracks });
    }
    return scopes;
  }

  function evaluate(placed) {
    const deg = degree();
    if (!deg) return null;
    const cred = new Map();
    const order = [];
    const forced = {};
    for (const p of placed) {
      if (p.st === 'failed') continue;
      const id = p.e.c;
      if (!cred.has(id)) { cred.set(id, 0); order.push(id); }
      cred.set(id, cred.get(id) + entryCredits(p.e));
      if (p.e.req) (forced[p.e.req] ||= []).push(id);
    }
    const scopes = activeScopes();
    const items = [];
    const byKey = {};
    for (const sc of scopes) {
      for (const g of sc.groups) {
        (g.items || []).forEach((it, i) => {
          const rec = { key: `${sc.id}/${g.id}/${i}`, scope: sc.id, minor: !!sc.minor, title: sc.title, group: g, it, have: 0, need: 1, used: [], status: 'none' };
          items.push(rec); byKey[rec.key] = rec;
        });
      }
    }
    const claimed = {};
    const any = new Set(); // courses used by the degree (a minor may reuse them, and they still fill free electives)
    const all = new Set(); // courses used by the degree or by any minor
    for (const sc of scopes) claimed[sc.id] = new Set();
    // a shared (overlay) requirement is satisfied by a course without using it up
    const claim = (rec, id) => { if (!rec.it.shared) { claimed[rec.scope].add(id); if (!rec.minor) any.add(id); all.add(id); } if (!rec.used.includes(id)) rec.used.push(id); };
    const usable = (rec, id) => cred.has(id) && (rec.it.shared || !claimed[rec.scope].has(id));
    const forcedIds = new Set(Object.values(forced).flat());

    // pass 0: manual "count toward" overrides
    for (const rec of items) {
      for (const id of forced[rec.key] || []) {
        claim(rec, id);
        rec.have += rec.it.type === 'credits' || rec.it.type === 'fill' ? cred.get(id) : 1;
      }
    }
    // pass 1: specific courses
    for (const rec of items) {
      if (rec.it.type !== 'course') continue;
      if (cred.has(rec.it.course) && !forcedIds.has(rec.it.course)) { claim(rec, rec.it.course); rec.have = 1; }
    }
    // pass 2: choose N
    for (const rec of items) {
      if (rec.it.type !== 'choose') continue;
      rec.need = rec.it.count || 1;
      let partial = false;
      for (const opt of rec.it.options || []) {
        const ids = Array.isArray(opt) ? opt : [opt];
        const present = ids.filter((id) => usable(rec, id) && !forcedIds.has(id));
        if (present.length === ids.length && rec.have < rec.need) { ids.forEach((id) => claim(rec, id)); rec.have++; } else if (present.length && present.length < ids.length) partial = true;
      }
      rec.partial = partial;
    }
    // pass 3: credit pools (explicit lists first, then pools, concentrations before shared requirements)
    const width = (rec) => (rec.it.pool ? (rec.it.pool.any ? 3 : 2) : 1);
    const pools = items.filter((r) => r.it.type === 'credits' && !(r.it.pool && r.it.pool.any));
    pools.sort((a, b) => width(a) - width(b) || (a.scope === 'base') - (b.scope === 'base'));
    for (const rec of pools) {
      rec.need = rec.it.credits;
      for (const id of order) {
        if (rec.have >= rec.need) break;
        if (forcedIds.has(id) || !usable(rec, id)) continue;
        if ((rec.it.options || []).includes(id) || poolMatch(rec.it.pool, id)) { claim(rec, id); rec.have += cred.get(id); }
      }
    }
    // pass 4: free electives and "fill to total"
    const nominal = new Map();
    let other = 0;
    for (const rec of items) {
      const it = rec.it;
      if (it.shared || rec.minor) continue; // minors sit on top of the degree total
      if (it.type === 'course') nominal.set(it.course, course(it.course).credits);
      else if (it.type === 'choose') {
        const sizes = (it.options || []).map((o) => (Array.isArray(o) ? o : [o]).reduce((s, id) => s + course(id).credits, 0)).sort((a, b) => a - b);
        other += sizes.slice(0, it.count || 1).reduce((a, b) => a + b, 0);
      } else if (it.type === 'credits') other += it.credits;
    }
    for (const v of nominal.values()) other += v;
    for (const rec of items) {
      const it = rec.it;
      const isAny = it.type === 'credits' && it.pool && it.pool.any;
      if (!isAny && it.type !== 'fill') continue;
      rec.need = isAny ? it.credits : (rec.minor ? 0 : Math.max(0, deg.totalCredits - other));
      for (const id of order) {
        if (rec.have >= rec.need) break;
        if ((rec.minor ? claimed[rec.scope].has(id) : any.has(id)) || (it.pool && it.pool.exclude && it.pool.exclude.includes(id))) continue;
        claim(rec, id); rec.have += cred.get(id);
      }
    }
    for (const rec of items) rec.status = rec.have >= rec.need ? 'done' : (rec.have > 0 || rec.partial ? 'partial' : 'none');
    const total = [...cred.values()].reduce((a, b) => a + b, 0);
    const leftovers = order.filter((id) => !all.has(id));
    const mine = items.filter((r) => !r.minor); // the header counts the degree only; each minor reports its own progress
    return { deg, scopes, items, byKey, cred, total, leftovers, count: mine.length, done: mine.filter((r) => r.status === 'done').length };
  }

  // ------------------------------------------------------------------ plan edits
  function addCourse(id, key, index) {
    mutate(() => {
      const list = semEntries(key);
      const e = { u: uid(), c: id };
      if (index == null || index > list.length) list.push(e); else list.splice(index, 0, e);
      ui.flash = e.u;
    });
  }
  function moveEntry(u, key, index) {
    const f = findEntry(u);
    if (!f) return;
    mutate(() => {
      const g = findEntry(u);
      g.list.splice(g.i, 1);
      const list = semEntries(key);
      let at = index == null ? list.length : index;
      if (g.key === key && g.i < at) at--;
      list.splice(Math.max(0, Math.min(at, list.length)), 0, g.e);
    });
  }
  function removeEntry(u) {
    mutate(() => { const g = findEntry(u); if (g) g.list.splice(g.i, 1); });
  }

  // Earliest fall/spring term where the course fits. strict=true requires prerequisites to be met.
  function bestSem(id, strict, cap = 16) {
    const a = analyze();
    const c = course(id);
    let fallback = null;
    let relaxed = null;
    let lastOk = null;
    for (const s of semList()) {
      const load = a.loads[s.key] || 0;
      if (s.idx <= a.history) continue; // never suggest a term that is already on the record
      if (s.s === 2 && !(a.loads[s.key] > 0)) continue;
      if (load + c.credits > (s.s === 2 ? 9 : cap)) continue;
      const si = seasonIssue(id, s.s, s.on);
      if (si && si.sev === 'warn') continue;
      if (!fallback) fallback = s;
      lastOk = s;
      if (!relaxed && !(c.prereq && preStatus(c.prereq, s.idx, a.first, c.concurrentOk, true) < 2)) relaxed = s;
      if (c.prereq && preStatus(c.prereq, s.idx, a.first, c.concurrentOk) < 2) continue;
      if (c.coreqs.some((k) => a.first.has(k) && a.first.get(k) > s.idx)) continue;
      return s;
    }
    if (strict) return null;
    const all = semList().filter((s) => s.idx > a.history);
    // prerequisites are in the plan but too late for any term: the last workable term is the least wrong
    const blocked = c.prereq && preStatus(c.prereq, 99, a.first, c.concurrentOk, true) === 2;
    return relaxed || (blocked ? lastOk : fallback) || lastOk || all[all.length - 1] || semList().pop();
  }
  function smartAdd(id) {
    const s = bestSem(id, false);
    addCourse(id, s.key);
    toast(`${id} added to ${s.label}`);
  }

  function autoPlace() {
    if (!lastEval) return toast('Choose a degree first');
    const want = [];
    let picked = 0;
    for (const rec of lastEval.items) {
      if (rec.status === 'done') continue;
      if (rec.it.type === 'course') want.push(rec.it.course);
      else if (rec.it.type === 'choose' && rec.it.options.length <= 6) {
        // small either/or choice: default to the first listed option(s), preferring ones already started or known to be scheduled
        const opts = rec.it.options.map((o) => (Array.isArray(o) ? o : [o])).filter((ids) => !ids.every((id) => rec.used.includes(id)));
        const score = (ids) => (ids.some((id) => lastEval.cred.has(id) || want.includes(id)) ? 0 : (ids.every((id) => CAT.courses[id] && CAT.courses[id].o[0] + CAT.courses[id].o[1] > 0) ? 1 : 2));
        const ranked = opts.map((ids, i) => ({ ids, i, s: score(ids) })).sort((a, b) => a.s - b.s || a.i - b.i);
        for (const o of ranked.slice(0, Math.max(0, rec.need - rec.have))) { want.push(...o.ids); if (rec.it.options.length > rec.it.count) picked++; }
      }
    }
    let pending = [...new Set(want)].filter((id) => !lastEval.cred.has(id)).sort((a, b) => (level(a) || 0) - (level(b) || 0) || a.localeCompare(b));
    if (!pending.length) return toast('Required courses are already placed');
    const count = pending.length;
    undoStack.push(JSON.stringify(plan));
    const put = (id, s) => semEntries(s.key).push({ u: uid(), c: id });
    let guard = 0;
    while (pending.length && guard++ < 500) {
      let progressed = false;
      for (const id of [...pending]) {
        const c = course(id);
        const waiting = [...(c.prereq ? flatLeaves(c.prereq) : []), ...c.coreqs].some((x) => x !== id && pending.includes(x));
        if (waiting) continue;
        const s = bestSem(id, true) || bestSem(id, true, 18);
        if (s) { put(id, s); pending = pending.filter((x) => x !== id); progressed = true; }
      }
      if (!progressed) {
        // nothing fits strictly: place one whose prerequisites are not themselves waiting to be placed
        const blockers = (x) => { const c = course(x); return [...(c.prereq ? flatLeaves(c.prereq) : []), ...c.coreqs].filter((l) => l !== x && pending.includes(l)).length; };
        const id = pending.slice().sort((x, y) => blockers(x) - blockers(y))[0];
        put(id, bestSem(id, false));
        pending = pending.filter((x) => x !== id);
      }
    }
    save(); render();
    toast(`Placed ${count} required courses${picked ? ` (${picked} either/or choices used the first option)` : ''}.`);
  }

  // ------------------------------------------------------------------ rendering
  function chip(id, opts = {}) {
    const c = course(id);
    const planned = lastAnalysis && lastAnalysis.firstPlaced.get(id);
    const tag = offeringTag(id);
    const title = `${c.title}\n${offeringSummary(id)}${planned ? '\nPlanned: ' + planned.label : ''}`;
    return `<span class="chip${opts.wide ? ' wide' : ''}${planned ? ' planned' : ''}" draggable="true" data-course="${esc(id)}" title="${esc(title)}">` +
      (planned ? icon('check', 'ok') : '') +
      `<b>${esc(id)}</b><span class="t">${esc(c.title)}</span><span class="cr">${c.credits}</span>` +
      (tag ? `<span class="tag ${tag.cls}">${esc(tag.text)}</span>` : '') +
      (planned ? '' : `<button class="add" data-add="${esc(id)}" title="Add to the earliest semester that works" aria-label="Add ${esc(id)} to the plan">${icon('plus')}</button>`) +
      '</span>';
  }

  function renderTopbar() {
    const deg = degree();
    const byCollege = {};
    // group under the plain college name ("College of Sciences (School of Physics)" and joint programs included)
    for (const d of DEGREES) (byCollege[(d.college || 'Other').replace(/\s*\(.*$/, '').split(' / ')[0].trim()] ||= []).push(d);
    for (const list of Object.values(byCollege)) list.sort((a, b) => a.name.localeCompare(b.name));
    const degOpts = Object.entries(byCollege).sort((a, b) => a[0].localeCompare(b[0])).map(([col, list]) =>
      `<optgroup label="${esc(col)}">${list.map((d) => `<option value="${esc(d.id)}"${d.id === plan.degreeId ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</optgroup>`).join('');
    const planOpts = Object.values(store.plans).map((p) => `<option value="${p.id}"${p.id === plan.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
    // one primary action; everything occasional lives in the More menu
    $('#topbar').innerHTML =
      '<h1 class="brand"><img src="assets/icon.png" width="26" height="26" alt=""><span class="brand-text">GT Degree Planner</span></h1>' +
      `<label class="tb-field"><span class="tb-label">Plan</span><select id="planSel">${planOpts}</select></label>` +
      `<label class="tb-field"><span class="tb-label">Degree</span><select id="degSel"><option value="">Choose a degree…</option>${degOpts}</select></label>` +
      `<label class="tb-field"><span class="tb-label">First fall</span><input id="startYear" type="number" min="2015" max="2040" value="${plan.startYear}"></label>` +
      '<span class="tb-spacer"></span>' +
      `<button class="tb-icon" data-act="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${icon('undo')}</button>` +
      `<button class="tb-primary" data-act="auto" title="Place required courses in the earliest term that works"${deg ? '' : ' disabled'}>Auto-place<span class="tb-long"> required</span></button>` +
      `<details class="menu"><summary title="More actions" aria-label="More actions">${icon('more')}</summary><div class="menu-list" role="menu">` +
      '<button data-act="audit">Import a degree audit…</button><hr>' +
      '<button data-act="new">New plan…</button><button data-act="rename">Rename this plan…</button><button data-act="dup">Duplicate this plan…</button><hr>' +
      '<button data-act="export">Export plan to a file</button><button data-act="import">Import plan from a file…</button><button data-act="print">Print</button>' +
      (desktop && desktop.openFolder ? '<button data-act="folder">Open save folder</button>' : '') + '<hr>' +
      `<button data-act="side">${layout().side ? 'Hide' : 'Show'} side bar<span class="kbd">Ctrl+B</span></button>` +
      `<button data-act="bottom">${layout().bottom ? 'Hide' : 'Show'} Problems panel<span class="kbd">Ctrl+J</span></button>` +
      '<button data-act="zoomin">Zoom in<span class="kbd">Ctrl+=</span></button><button data-act="zoomout">Zoom out<span class="kbd">Ctrl+-</span></button>' +
      '<button data-act="zoomreset">Reset zoom and layout<span class="kbd">Ctrl+0</span></button><hr>' +
      '<button class="danger" data-act="del">Delete this plan…</button></div></details>';
  }

  // ---- workbench layout: activity bar, resizable side bar, Problems panel, status bar (kept in plans.json as store.ui)
  const VIEWS = [
    { id: 'req', label: 'Requirements', icon: 'reqs', key: 'Ctrl+Shift+E' },
    { id: 'record', label: 'My record', icon: 'person', key: 'Ctrl+Shift+D' },
    { id: 'search', label: 'Course search', icon: 'search', key: 'Ctrl+Shift+F' },
  ];
  const ZOOMS = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  const LAYOUT_DEFAULT = { side: true, sideW: 380, bottom: false, bottomH: 200, zoom: 1 };
  const layout = () => {
    const u = (store.ui ||= {});
    for (const [k, v] of Object.entries(LAYOUT_DEFAULT)) if (u[k] == null) u[k] = v;
    return u;
  };
  const sideMax = () => Math.max(240, Math.min(720, innerWidth - 420));
  const bottomMax = () => Math.max(100, ($('#work') ? $('#work').clientHeight : innerHeight) - 140);
  function applyLayout() {
    const L = layout();
    const root = document.documentElement.style;
    root.setProperty('--side-w', Math.round(Math.min(Math.max(L.sideW, 240), sideMax())) + 'px');
    root.setProperty('--bottom-h', Math.round(Math.min(Math.max(L.bottomH, 100), bottomMax())) + 'px');
    document.body.classList.toggle('side-off', !L.side);
    document.body.classList.toggle('bottom-off', !L.bottom);
  }
  function setLayout(changes, quiet) {
    Object.assign(layout(), changes);
    applyLayout();
    if (!quiet) { save(); renderTabs(); renderStatus(); renderTopbar(); }
  }
  function setZoom(z) {
    z = Math.min(2, Math.max(0.67, Math.round(z * 100) / 100));
    layout().zoom = z;
    if (desktop && desktop.setZoom) desktop.setZoom(z).catch(() => {});
    save(); renderStatus();
  }
  const stepZoom = (dir) => {
    const z = layout().zoom;
    const next = dir > 0 ? ZOOMS.find((x) => x > z + 0.001) : [...ZOOMS].reverse().find((x) => x < z - 0.001);
    if (next) setZoom(next);
  };
  function showView(id) {
    // like VS Code: picking the open view again hides the side bar
    if (layout().side && ui.tab === id) return setLayout({ side: false });
    ui.tab = id;
    setLayout({ side: true }, true); save();
    renderTabs(); renderPanel(); renderStatus();
    if (id === 'search') { const b = $('#searchBox'); if (b) b.focus(); }
  }

  function renderTabs() {
    const n = lastEval ? lastEval.count : 0;
    const v = VIEWS.find((x) => x.id === ui.tab) || VIEWS[0];
    const on = layout().side;
    $('#activity').innerHTML = VIEWS.map((x) => `<button data-view="${x.id}" aria-pressed="${on && ui.tab === x.id}" title="${esc(x.label)} (${x.key})" aria-label="${esc(x.label)}">${icon(x.icon)}</button>`).join('') +
      `<span class="act-spacer"></span><button data-act="bottom" aria-pressed="false" title="${layout().bottom ? 'Hide' : 'Show'} Problems panel (Ctrl+J)" aria-label="Toggle the Problems panel">${icon('panel')}</button>`;
    $('#tabs').innerHTML = `<h2>${esc(v.label)}${v.id === 'req' && n ? `<span>${lastEval.done}/${n} met</span>` : ''}</h2>` +
      `<button class="icon-btn" data-act="side" title="Hide side bar (Ctrl+B)" aria-label="Hide side bar">${icon('sidebar')}</button>`;
  }

  function renderStatus() {
    const a = lastAnalysis;
    const n = { err: 0, warn: 0, info: 0 };
    for (const i of a.all) n[i.sev]++;
    const l = saveLabel();
    const z = Math.round(layout().zoom * 100);
    const total = lastEval ? `${lastEval.total} of ${lastEval.deg.totalCredits} credits` : `${a.placed.reduce((t, p) => t + (p.st === 'failed' ? 0 : entryCredits(p.e)), 0)} credits`;
    $('#statusbar').innerHTML =
      `<button data-act="bottom" title="${layout().bottom ? 'Hide' : 'Show'} the Problems panel (Ctrl+J)">` +
      `<span class="sev err">${icon('alert')}</span>${n.err}<span class="sev warn" style="margin-left:6px">${icon('alert')}</span>${n.warn}<span class="sev info" style="margin-left:6px">${icon('info')}</span>${n.info}</button>` +
      `<span id="saveState" class="sb-item save ${l.cls}" title="${esc(l.title)}">${saveInner(l)}</span>` +
      '<span class="sb-spacer"></span>' +
      `<span class="sb-item" title="Credits in this plan">${esc(total)}</span>` +
      (z !== 100 ? `<button data-act="zoomreset" title="Reset zoom (Ctrl+0)">${z}%</button>` : '') +
      `<button data-act="side" title="${layout().side ? 'Hide' : 'Show'} side bar (Ctrl+B)" aria-label="Toggle side bar">${icon('sidebar')}</button>`;
  }

  function itemHtml(rec) {
    const it = rec.it;
    const pill = (txt) => `<span class="pill ${rec.status === 'none' ? '' : rec.status}">${txt}</span>`;
    const note = it.note ? `<div class="item-desc">${rich(it.note)}</div>` : '';
    const extras = rec.used.filter((id) => (it.type === 'course' ? id !== it.course : !(it.options || []).flat().includes(id)));
    const extraHtml = extras.length ? `<div class="chips" style="margin-top:5px">${extras.map((id) => chip(id)).join('')}</div>` : '';
    if (it.type === 'course') {
      return `<div class="item">${chip(it.course, { wide: true })}${it.minGrade ? `<div class="item-desc" style="margin:3px 0 0">Min grade ${esc(it.minGrade)}</div>` : ''}${note}${extras.length ? `<div class="item-desc" style="margin:3px 0 0">Substituted by:</div>${extraHtml}` : ''}</div>`;
    }
    if (it.type === 'choose') {
      const opts = it.options || [];
      const open = ui.expanded[rec.key] || opts.length <= 10;
      const shown = open ? opts : opts.filter((o) => (Array.isArray(o) ? o : [o]).some((id) => rec.used.includes(id))).concat(opts.slice(0, 6)).filter((o, i, a) => a.indexOf(o) === i);
      const html = shown.map((o) => (Array.isArray(o) ? `<span class="bundle">${o.map((id) => chip(id)).join('<span class="plus">+</span>')}</span>` : chip(o))).join('');
      return `<div class="item"><div class="item-head"><span class="lbl">${esc(it.label || 'Choose')} — choose ${it.count} of ${opts.length}</span>${pill(`${Math.min(rec.have, rec.need)}/${rec.need}`)}</div>${note}` +
        `<div class="chips">${html}</div>` +
        (opts.length > 10 ? `<button class="more" data-expand="${esc(rec.key)}">${open ? 'Show fewer' : `Show all ${opts.length} options`}</button>` : '') + extraHtml + '</div>';
    }
    if (it.type === 'credits') {
      const opts = it.options || [];
      const open = ui.expanded[rec.key] || opts.length <= 8;
      const shown = open ? opts : [...new Set([...opts.filter((id) => rec.used.includes(id)), ...opts.slice(0, 5)])];
      const q = ui.poolQ[rec.key] || '';
      return `<div class="item"><div class="item-head"><span class="lbl">${esc(it.label)}</span>${pill(`${Math.min(rec.have, rec.need)}/${rec.need} cr`)}</div>` +
        (it.description ? `<div class="item-desc">${rich(it.description)}</div>` : '') + note +
        (shown.length ? `<div class="chips">${shown.map((id) => chip(id)).join('')}</div>` : '') +
        (opts.length > 8 ? `<button class="more" data-expand="${esc(rec.key)}">${open ? 'Show fewer' : `Show all ${opts.length} courses`}</button>` : '') + extraHtml +
        (it.pool ? `<input class="pool-search" data-pool="${esc(rec.key)}" placeholder="Search eligible courses…" value="${esc(q)}"><div class="results" data-pool-results="${esc(rec.key)}" style="margin-top:5px">${poolResults(rec, q)}</div>` : '') +
        '</div>';
    }
    // fill
    return `<div class="item"><div class="item-head"><span class="lbl">${esc(it.label || 'Free electives')}</span>${pill(`${Math.min(rec.have, rec.need)}/${rec.need} cr`)}</div>` +
      (it.description ? `<div class="item-desc">${rich(it.description)}</div>` : '') + note +
      (lastEval && lastEval.deg.concentrations && lastEval.deg.concentrations.required && plan.conc.length < lastEval.deg.concentrations.pick ? `<div class="item-desc">Shrinks once you choose your ${esc(lastEval.deg.concentrations.label.toLowerCase())}${lastEval.deg.concentrations.pick > 1 ? 's' : ''}.</div>` : '') +
      (rec.used.length ? `<div class="chips">${rec.used.map((id) => chip(id)).join('')}</div>` : '') + '</div>';
  }
  function poolResults(rec, q) {
    if (!q.trim()) return '';
    const ids = searchCourses(q, 25, (id) => poolMatch(rec.it.pool, id));
    return ids.length ? ids.map((id) => chip(id, { wide: true })).join('') : '<div class="hint">No matching course counts here.</div>';
  }

  function renderPanel() {
    const panel = $('#panel');
    const top = panel.scrollTop;
    // course search with filters and the Recommended feed are drawn by discover.js
    if (window.GT_DISCOVER && window.GT_DISCOVER.owns(ui.tab)) return window.GT_DISCOVER.render(ui.tab, panel);
    if (ui.tab === 'search') {
      panel.innerHTML = `<input class="search-box" id="searchBox" placeholder="Search courses" value="${esc(ui.search)}">` +
        `<div class="results" id="searchResults">${searchResultsHtml()}</div>`;
      return;
    }
    if (ui.tab === 'record') { panel.innerHTML = recordHtml(); panel.scrollTop = top; return; }
    const ev = lastEval;
    if (!ev) {
      panel.innerHTML = DEGREES.length
        ? '<header class="deg"><h2>Choose a degree</h2><p class="sub">Pick one in the top bar.</p></header>'
        : '<header class="deg"><h2>No degree data</h2><p class="sub">Run <code>npm run build:data</code>.</p></header>';
      return;
    }
    const d = ev.deg;
    const pct = Math.min(100, Math.round((ev.total / d.totalCredits) * 100));
    const conc = d.concentrations;
    const scopeNotes = ev.scopes.filter((s) => s.opt && s.opt.notes && s.opt.notes.length);
    let html = `<header class="deg"><h2>${esc(d.degree || d.name)}</h2><p class="sub">${esc(d.college || '')} · ${(d.sources || [])[0] ? extLink(d.sources[0], (d.catalogYear || '') + ' catalog') : esc((d.catalogYear || '') + ' catalog')}</p>` +
      `<div class="bar${pct >= 100 ? ' done' : ''}"><i style="width:${pct}%"></i></div>` +
      `<p class="sub"><b>${ev.total}</b> of ${d.totalCredits} credits planned · <b>${ev.done}</b> of ${ev.count} requirements met</p>` +
      `<details class="notes"><summary>Notes and sources</summary><ul>${(d.notes || []).map((n) => `<li>${rich(n)}</li>`).join('')}` +
      scopeNotes.map((s) => s.opt.notes.map((n) => `<li><b>${esc(s.opt.name)}:</b> ${rich(n)}</li>`).join('')).join('') +
      `</ul>${sourceRow([...(d.sources || []), ...scopeNotes.flatMap((s) => s.opt.sources || [])])}</details></header>`;
    if (conc) {
      // threads / concentrations are chosen here, next to the requirements they add
      const short = plan.conc.length < (conc.required ? conc.pick : 0);
      const word = esc(conc.label.toLowerCase()) + (conc.pick > 1 ? 's' : '');
      html += `<section class="pick${short ? ' need' : ''}"><h3>${esc(conc.label)}${conc.pick > 1 ? 's' : ''} <span>· ${conc.required ? `choose ${conc.pick}` : 'optional'}</span></h3><div class="conc">` +
        conc.options.map((o) => `<button data-conc="${esc(o.id)}" aria-pressed="${plan.conc.includes(o.id)}">${esc(o.name)}</button>`).join('') + '</div>' +
        (short ? `<p class="hint">Choose to see their requirements.</p>` : '') + '</section>';
    }
    const groupHtml = (sc, g) => {
      const recs = ev.items.filter((r) => r.scope === sc.id && r.group === g);
      const done = recs.filter((r) => r.status === 'done').length;
      const st = done === recs.length ? 'done' : (recs.some((r) => r.status !== 'none') ? 'partial' : '');
      const gk = `${sc.id}/${g.id}`;
      const open = ui.groups[gk] != null ? ui.groups[gk] : st !== 'done';
      return `<details class="group" data-group="${esc(gk)}"${open ? ' open' : ''}><summary><span class="gname">${esc(g.name)}</span><span class="pill ${st}">${done}/${recs.length}</span></summary>` +
        `<div class="gbody">${g.notes ? `<div class="gnote">${rich(g.notes)}</div>` : ''}${recs.map(itemHtml).join('')}</div></details>`;
    };
    for (const sc of ev.scopes.filter((s) => !s.minor)) {
      html += `<h3 class="scope">${esc(sc.title)}</h3>` + sc.groups.map((g) => groupHtml(sc, g)).join('');
    }
    // ---- minors: each one lists its own requirements and progress
    if (MINORS.length) {
      const have = new Set((plan.minors || []).map((m) => m.id));
      for (const sc of ev.scopes.filter((s) => s.minor)) {
        const mn = sc.minor;
        const c = mn.concentrations;
        // credits that count toward the minor: every course it uses, except prerequisites it only looks at
        const used = new Set(ev.items.filter((r) => r.scope === sc.id && !r.it.shared).flatMap((r) => r.used));
        const cr = [...used].reduce((t, id) => t + (ev.cred.get(id) || 0), 0);
        const recs = ev.items.filter((r) => r.scope === sc.id);
        const allDone = recs.length > 0 && recs.every((r) => r.status === 'done');
        const short = c && (sc.entry.conc || []).length < (c.required ? c.pick : 0);
        const notes = [...(mn.notes || []), ...sc.tracks.flatMap((o) => (o.notes || []).map((n) => `${o.name}: ${n}`))];
        html += `<section class="minor"><header class="minor-head"><h3 class="scope">${esc(sc.title)}</h3>` +
          `<span class="pill ${allDone ? 'done' : cr ? 'partial' : ''}">${Math.min(cr, mn.totalCredits)}/${mn.totalCredits} cr</span>` +
          `<button class="linkbtn" data-rmminor="${esc(mn.id)}" title="Remove minor (courses stay)">Remove</button></header>` +
          `<p class="sub">${esc(mn.school || mn.college || '')}</p>` +
          (notes.length || (mn.sources || []).length ? `<details class="notes"><summary>Notes and sources</summary><ul>${notes.map((n) => `<li>${rich(n)}</li>`).join('')}</ul>${sourceRow(mn.sources)}</details>` : '') +
          (c ? `<section class="pick${short ? ' need' : ''}"><h3>${esc(c.label)} <span>· ${c.required ? `choose ${c.pick}` : 'optional'}</span></h3><div class="conc">` +
            c.options.map((o) => `<button data-mconc="${esc(mn.id)}|${esc(o.id)}" aria-pressed="${(sc.entry.conc || []).includes(o.id)}">${esc(o.name)}</button>`).join('') + '</div>' +
            (short ? '<p class="hint">Choose to see its requirements.</p>' : '') + '</section>' : '') +
          sc.groups.map((g) => groupHtml(sc, g)).join('') + '</section>';
      }
      html += `<h3 class="scope">${have.size ? 'Add another minor' : 'Minors'}</h3>` +
        `<select id="minorAdd" class="minor-add" aria-label="Add a minor"><option value="">Add a minor…</option>${MINORS.filter((m) => !have.has(m.id)).map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${m.totalCredits} cr)</option>`).join('')}</select>` +
        (MINOR_RULES && (MINOR_RULES.rules || []).length ? `<details class="notes"><summary>Rules for all minors</summary><ul>${MINOR_RULE_SUMMARY.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>${sourceRow([MINOR_RULES.source])}</details>` : '');
    }
    if (ev.leftovers.length) {
      html += '<h3 class="scope">Not counted toward a requirement</h3>' +
        `<div class="chips" style="margin-top:8px">${ev.leftovers.map((id) => chip(id)).join('')}</div>` +
        '<p class="hint" style="margin-top:8px">Open a course to assign it.</p>';
    }
    panel.innerHTML = html;
    panel.scrollTop = top;
  }
  function searchResultsHtml() {
    const q = ui.search.trim();
    if (!q) return '<div class="hint">Drag a result into a term, or press +.</div>';
    const ids = searchCourses(q, 40);
    let html = ids.map((id) => chip(id, { wide: true })).join('');
    const up = q.toUpperCase().replace(/^([A-Z]{2,4})\s*(\d{4}[A-Z]?)$/, '$1 $2');
    if (!ids.includes(up)) html += `<button class="more" data-custom="${esc(ID_RE.test(up) ? up : q)}">+ Add “${esc(ID_RE.test(up) ? up : q)}” as a placeholder / unlisted course</button>`;
    return html || '<div class="hint">No matches.</div>';
  }

  function renderIssues() {
    const a = lastAnalysis;
    const n = { err: 0, warn: 0, info: 0 };
    for (const i of a.all) n[i.sev]++;
    const total = a.all.length;
    $('#bottom-head').innerHTML = `<h2>Problems</h2>${total ? `<span class="count">${total}</span>` : ''}<span class="spacer"></span>` +
      `<button class="icon-btn" data-act="bottom" title="Hide panel (Ctrl+J)" aria-label="Hide the Problems panel">${icon('x')}</button>`;
    $('#issues').innerHTML = total
      ? `<ul class="issuelist">${a.all.map((i) => `<li data-goto="${esc(i.uid || '')}" data-gosem="${esc(i.sem || '')}"><span class="sev ${i.sev}" title="${i.sev === 'err' ? 'Problem' : i.sev === 'warn' ? 'Warning' : 'Note'}">${icon(i.sev === 'info' ? 'info' : 'alert')}</span><span class="where">${esc(i.where)}${i.course ? ' · ' + esc(i.course) : ''}</span><span>${rich(i.msg)}</span></li>`).join('')}</ul>`
      : `<p class="issue-ok">${icon('check', 'ok')}<span>No scheduling problems</span></p>`;
  }

  function cardHtml(e, inTransfer) {
    const c = course(e.c);
    const iss = (!inTransfer && lastAnalysis.perEntry.get(e.u)) || [];
    const worst = iss.some((i) => i.sev === 'err') ? 'err' : (iss.some((i) => i.sev === 'warn') ? 'warn' : '');
    const st = statusOf(e, inTransfer ? -1 : 0);
    const mark = inTransfer ? '' : e.x ? 'Exam' : (e.g === 'DONE' ? 'Done' : e.g);
    const badge = mark ? `<span class="grade ${st}" title="${st === 'earned' ? 'Credit earned' : st === 'progress' ? 'In progress or registered' : 'No credit'}">${esc(mark)}</span>` : '';
    // problems only colour the card and add a small flag; the wording is in the tooltip and the Problems panel
    const problems = iss.filter((i) => i.sev !== 'info');
    const notes = iss.filter((i) => i.sev === 'info');
    const lines = [...problems, ...notes].map((i) => `${i.sev === 'err' ? 'Problem' : i.sev === 'warn' ? 'Warning' : 'Note'}: ${plain(i.msg)}`);
    const tip = `${c.title}${e.src ? '\n' + e.src : ''}${lines.length ? '\n\n' + lines.join('\n') : ''}\n\nClick for details · right-click for actions`;
    const flag = problems.length ? `<span class="c-flag ${worst}" aria-label="${problems.length} ${worst === 'err' ? 'problem' : 'warning'}${problems.length > 1 ? 's' : ''}">${icon('alert')}</span>`
      : notes.length ? `<span class="c-note">${icon('info')}</span>` : '';
    return `<div class="card ${e.ok ? 'muted' : worst} st-${st}${e.x ? ' exam' : ''}${ui.flash === e.u ? ' flash' : ''}" draggable="true" tabindex="0" data-uid="${e.u}" data-course="${esc(c.id)}" title="${esc(tip)}">` +
      `<div class="c-top"><span class="cid">${esc(c.id)}</span>${badge}${flag}` +
      `${e.x && !inTransfer ? `<span class="ccr exam-cr" title="Exam credit: not part of this term's load">+${entryCredits(e)} cr</span>` : `<span class="ccr">${entryCredits(e)} cr</span>`}</div><div class="ctitle">${esc(c.title)}</div></div>`;
  }
  function semHtml(s) {
    const list = semEntries(s.key);
    const load = lastAnalysis.loads[s.key] || 0;
    const cls = s.s === 2 ? (load > 16 ? 'warn' : '') : (load > 21 ? 'err' : (load > 18 ? 'warn' : ''));
    return `<section class="sem${s.s === 2 ? ' summer' : ''}${s.on ? ' online' : ''}" data-sem="${s.key}"><header class="sem-head"><h4>${esc(s.label)}</h4><span class="load ${cls}">${load} cr</span>` +
      (lastAnalysis.examLoads[s.key] ? `<span class="exam-load" title="Exam credit: not part of this term's load">+${lastAnalysis.examLoads[s.key]} exam</span>` : '') +
      (s.s === 2 && !list.length ? `<button class="linkbtn" data-${s.on ? 'osummer' : 'summer'}="${s.y}">Remove</button>` : '') + '</header>' +
      `<div class="sem-body">${list.length ? termBody(list) : '<div class="empty">Drop courses here</div>'}</div>` +
      `<div class="sem-add"><input data-addto="${s.key}" placeholder="Add a course…" aria-label="Add a course to ${esc(s.label)}" autocomplete="off"></div></section>`;
  }
  function renderPlan() {
    const sems = semList();
    // credit already on the record folds away: it is context, not the thing being planned
    const tcr = plan.transfer.reduce((t, e) => t + entryCredits(e), 0);
    const eopen = ui.groups.earned != null ? ui.groups.earned : plan.transfer.length === 0;
    let html = `<details class="earned sem" data-sem="T" data-group="earned"${eopen ? ' open' : ''}><summary><h3>Already earned</h3><span class="hint">` +
      (plan.transfer.length ? `${plan.transfer.length} course${plan.transfer.length > 1 ? 's' : ''} · ${tcr} cr` : 'AP, transfer and exam credit') + '</span></summary>' +
      `<div class="sem-body">${plan.transfer.length ? plan.transfer.map((e) => cardHtml(e, true)).join('') : '<div class="empty">Drop courses you already have credit for here</div>'}</div>` +
      '<div class="sem-add"><input data-addto="T" placeholder="Add a course…" aria-label="Add credit you already have" autocomplete="off"></div></details>';
    for (let y = 0; y < plan.years; y++) {
      const ys = sems.filter((s) => s.y === y);
      const yearLoad = ys.reduce((t, s) => t + (lastAnalysis.loads[s.key] || 0), 0);
      const lastEmpty = y === plan.years - 1 && plan.years > 1 && ys.every((s) => !semEntries(s.key).length);
      html += `<section class="year"><header class="year-head"><h3>Year ${y + 1} <span>· ${plan.startYear + y}–${String(plan.startYear + y + 1).slice(2)}</span></h3><span class="hint">${yearLoad} cr</span>` +
        (plan.summers[y] ? '' : `<button data-summer="${y}">Add summer</button>`) +
        ((plan.osummers || [])[y] ? '' : `<button data-osummer="${y}">Add online summer</button>`) +
        (lastEmpty ? '<button data-act="rmyear">Remove year</button>' : '') + '</header>' +
        `<div class="sems">${ys.map(semHtml).join('')}</div></section>`;
    }
    html += `<button class="btn" data-act="addyear">${icon('plus')}Add a year</button>`;
    const main = $('#main');
    const top = main.scrollTop;
    hoverCourse = null;
    $('#plan').innerHTML = html;
    main.scrollTop = top;
    if (ui.focusSem) { const inp = $(`input[data-addto="${ui.focusSem}"]`); if (inp) inp.focus({ preventScroll: true }); ui.focusSem = null; }
    ui.flash = null;
  }

  function render() {
    plan = store.plans[store.current];
    const deg = degree();
    if (deg && deg.concentrations) plan.conc = plan.conc.filter((c) => deg.concentrations.options.some((o) => o.id === c));
    plan.minors = (plan.minors || []).filter((m) => m && MINORS.some((x) => x.id === m.id) || !MINORS.length);
    lastAnalysis = analyze();
    lastEval = evaluate(lastAnalysis.placed);
    applyLayout();
    renderTopbar(); renderTabs(); renderPanel(); renderIssues(); renderPlan(); renderStatus();
  }

  // ------------------------------------------------------------------ course details dialog
  // quiet: this alternative is not needed because a sibling already satisfies the group
  function preHtml(node, idx, first, okSame, quiet) {
    if (typeof node === 'string') {
      const st = idx == null ? -1 : leafStatus(node, idx, first, okSame);
      const cls = st === 2 ? 'met' : (quiet ? '' : (st === 1 ? 'same' : (st === 0 ? 'unmet' : '')));
      const t = CAT.courses[node] ? ' — ' + esc(CAT.courses[node].t) : '';
      return `<span class="${cls}" title="${st === 2 ? 'Done earlier' : st === 1 ? 'Same term' : st === 0 ? 'Not done by this term' : ''}">${esc(node)}</span>${t}`;
    }
    const kids = node.slice(1);
    const q = quiet || (node[0] === 'or' && idx != null && preStatus(node, idx, first, okSame) === 2);
    if (node[0] === 'or' && kids.every((k) => typeof k === 'string') && kids.length > 3) {
      return 'One of: ' + kids.map((k) => preHtml(k, idx, first, okSame, q).replace(/ — .*$/, '')).join(', ');
    }
    return `${node[0] === 'and' ? 'All of:' : 'One of:'}<ul>${kids.map((k) => `<li>${preHtml(k, idx, first, okSame, q)}</li>`).join('')}</ul>`;
  }

  function openCourse(id, u) {
    const c = course(id);
    const a = lastAnalysis;
    const f = u ? findEntry(u) : null;
    const sems = semList();
    const cur = f ? (f.key === 'T' ? { idx: -1, label: 'Already earned' } : sems.find((s) => s.key === f.key)) : null;
    const idx = cur && cur.idx >= 0 ? cur.idx : null;
    const o = c.o;
    const bar = (n, d) => `<div class="bar"><i style="width:${d ? Math.round((n / d) * 100) : 0}%"></i></div>`;
    const iss = (u && a.perEntry.get(u)) || [];
    const usedBy = lastEval ? lastEval.items.filter((r) => r.used.includes(id)) : [];
    const canCount = lastEval ? lastEval.items.filter((r) => r.it.type !== 'course' || r.it.course !== id) : [];
    const tag = offeringTag(id);
    const semOpts = (sel) => `<option value="T"${sel === 'T' ? ' selected' : ''}>Already earned (AP / transfer)</option>` + sems.map((s) => {
      const si = seasonIssue(id, s.s, s.on);
      return `<option value="${s.key}"${sel === s.key ? ' selected' : ''}>${esc(s.label)}${si && si.sev === 'warn' ? ' — not usually offered' : ''}</option>`;
    }).join('');
    const reqLabel = (r) => `${r.minor ? r.title + ' — ' : ''}${r.group.name}: ${r.it.label || r.it.course || 'Free electives'}`;
    const m = $('#modal');
    m.innerHTML =
      `<div class="m-head"><h2>${esc(id)} <span class="cr" style="font-weight:400;color:var(--ink-2)">· ${f ? entryCredits(f.e) : c.credits} credit${c.credits === 1 ? '' : 's'}</span><small>${esc(c.title)}</small></h2><button data-close aria-label="Close">${icon('x')}</button></div>` +
      '<div class="m-body">' +
      (c.desc ? `<p>${esc(c.desc)}</p>` : '') +
      (iss.length ? `<div class="kv"><h3>Checks for ${esc(cur.label)}</h3>${iss.map((i) => `<div><span class="iss ${i.sev}">${rich(i.msg)}</span></div>`).join('')}</div>` : '') +
      (f && f.e.src ? `<div><h3>Credit from</h3><p>${esc(f.e.src)}</p></div>` : '') +
      examHtml(id) +
      '<div><h3>When it is offered</h3>' +
      (o ? `<div class="offer"><span>Fall</span>${bar(o[0], TC[0])}<span>${o[0]} of last ${TC[0]}</span><span>Spring</span>${bar(o[1], TC[1])}<span>${o[1]} of last ${TC[1]}</span><span>Summer</span>${bar(o[2], TC[2])}<span>${o[2]} of last ${TC[2]}</span></div>` +
        `<p class="hint" style="margin-top:6px">${tag ? `<span class="tag ${tag.cls}">${esc(tag.text)}</span> ` : ''}${esc(termLabel(CAT.terms[0]))} – ${esc(termLabel(CAT.terms[CAT.terms.length - 1]))}${c.last ? ` · last ${esc(termLabel(c.last))}` : ''}</p>`
        : `<p class="hint">${ID_RE.test(id) ? 'Not offered in the last ' + CAT.terms.length + ' terms.' : 'Placeholder, no offering data.'}</p>`) +
      (c.info && c.info.offered ? `<p style="margin-top:6px"><b>Department:</b> ${esc(c.info.offered.join(' / '))}${c.info.offeredNote ? ' · ' + rich(c.info.offeredNote) : ''}${c.info.offeredSource && !String(c.info.offeredNote || '').includes(c.info.offeredSource) ? ' · ' + extLink(c.info.offeredSource) : ''}</p>` : '') +
      '</div>' +
      `<div class="pre"><h3>Prerequisites</h3>${c.prereq ? preHtml(c.prereq, idx, a.first, c.concurrentOk) : '<span class="hint">None</span>'}` +
      (c.concurrentOk.length ? `<p class="hint">Concurrent OK: ${esc(c.concurrentOk.join(', '))}</p>` : '') + '</div>' +
      (c.coreqs.length ? `<div class="pre"><h3>Corequisites</h3>${c.coreqs.map((k) => `<span class="${idx == null ? '' : (a.first.has(k) && a.first.get(k) <= idx ? 'met' : 'unmet')}">${esc(k)}</span>`).join(', ')}</div>` : '') +
      (c.info && c.info.notes ? `<div><h3>Notes</h3>${c.info.notes.map((n) => `<p>${rich(n)}</p>`).join('')}</div>` : '') +
      (lastEval ? `<div><h3>Counts toward</h3><p>${usedBy.length ? usedBy.map((r) => esc(reqLabel(r))).join('<br>') : '<span class="hint">Nothing yet</span>'}</p></div>` : '') +
      '</div><div class="m-actions">' +
      (f
        ? `<label>Semester <select id="mMove">${semOpts(f.key)}</select></label>` +
          `<label>Credits <input id="mCredits" type="number" min="0" max="21" step="1" value="${entryCredits(f.e)}"></label>` +
          (f.key === 'T' ? '' : `<label title="IP: in progress · T: transfer · Done: no grade entered">Grade <select id="mGrade">${gradeOptions(f.e.g)}</select></label>`) +
          (lastEval ? `<label>Count toward <select id="mReq" style="max-width:220px"><option value="">Automatic</option>${canCount.map((r) => `<option value="${esc(r.key)}"${f.e.req === r.key ? ' selected' : ''}>${esc(reqLabel(r))}</option>`).join('')}</select></label>` : '') +
          (f.key !== 'T' && (examFor(id) || f.e.x) ? `<label><input id="mExam" type="checkbox"${f.e.x ? ' checked' : ''}> By exam</label>` : '') +
          `<label><input id="mOk" type="checkbox"${f.e.ok ? ' checked' : ''}> Ignore warnings (I have an override)</label>` +
          '<span style="flex:1"></span><button class="btn danger" id="mRemove">Remove</button>'
        : `<label>Add to <select id="mAddTo">${semOpts((bestSem(id, false) || {}).key)}</select></label><button class="btn primary" id="mAdd">Add to plan</button>`) +
      '</div>';
    if (!m.open) m.showModal();
    const on = (sel, ev, fn) => { const el = $(sel, m); if (el) el.addEventListener(ev, fn); };
    on('[data-close]', 'click', () => m.close());
    on('#mAdd', 'click', () => { addCourse(id, $('#mAddTo', m).value); m.close(); });
    on('#mRemove', 'click', () => { removeEntry(u); m.close(); });
    on('#mMove', 'change', (e) => { moveEntry(u, e.target.value); openCourse(id, u); });
    on('#mGrade', 'change', (e) => { setGrade(u, e.target.value); openCourse(id, u); });
    on('#mCredits', 'change', (e) => { const v = Math.max(0, Math.min(21, Number(e.target.value) || 0)); mutate(() => { const g = findEntry(u); if (v === course(id).credits) delete g.e.cr; else g.e.cr = v; }); openCourse(id, u); });
    on('#mReq', 'change', (e) => { mutate(() => { const g = findEntry(u); if (e.target.value) g.e.req = e.target.value; else delete g.e.req; }); openCourse(id, u); });
    on('#mExam', 'change', (e) => { setExam(u, e.target.checked); openCourse(id, u); });
    on('#mOk', 'change', (e) => { mutate(() => { const g = findEntry(u); if (e.target.checked) g.e.ok = true; else delete g.e.ok; }); });
  }

  // ------------------------------------------------------------------ my record (current standing)
  function standing(a) {
    const s = { earned: 0, transfer: 0, progress: 0, planned: 0, pts: 0, gpaHrs: 0, upper: 0, resident: 0 };
    for (const p of a.placed) {
      const cr = entryCredits(p.e);
      const g = p.e.g || '';
      if (p.idx >= 0 && g in GRADE_POINTS) { s.pts += GRADE_POINTS[g] * cr; s.gpaHrs += cr; }
      if (p.st === 'failed') continue;
      const tr = (p.idx < 0 || g === 'T') && !/Georgia Tech exam/i.test(p.e.src || ''); // credit by GT exam counts as taken in residence
      if (p.st === 'earned') { s.earned += cr; if (p.idx < 0 || g === 'T') s.transfer += cr; } else if (p.st === 'progress') s.progress += cr; else s.planned += cr;
      if (!tr) s.resident += cr;
      if (level(p.e.c) >= 3000) s.upper += cr;
    }
    s.gpa = s.gpaHrs ? s.pts / s.gpaHrs : null;
    s.cls = s.earned >= 90 ? 'Senior' : s.earned >= 60 ? 'Junior' : s.earned >= 30 ? 'Sophomore' : 'Freshman';
    return s;
  }
  // ---- the list of advanced standing exams that matter for this plan
  function examListHtml() {
    if (!EXAMS.standing.length) return '';
    const want = new Set();
    if (lastEval) for (const r of lastEval.items) { const it = r.it; if (it.course) want.add(it.course); for (const o of it.options || []) for (const id of [].concat(o)) want.add(id); }
    for (const p of lastAnalysis.placed) want.add(p.e.c);
    const seen = new Set();
    const rows = EXAMS.standing.filter((x) => { const k = x.course; if (seen.has(k) || !(want.has(k) || (x.credit || []).some((c) => want.has(c)))) return false; seen.add(k); return true; });
    if (!rows.length) return '';
    const done = (id) => { const p = lastAnalysis.firstPlaced.get(id); return p && p.st === 'earned'; };
    const open = ui.groups.exams != null ? ui.groups.exams : true;
    return `<details class="group" data-group="exams"${open ? ' open' : ''}><summary><span class="gname">Advanced standing exams</span><span class="pill">${rows.length}</span></summary><div class="gbody exam-list">` +
      rows.map((x) => {
        const p = lastAnalysis.firstPlaced.get(x.course);
        const state = done(x.course) ? 'Earned' : p && p.e.x ? 'Planned' : '';
        return `<div class="exam-row"><b data-open-course="${esc(x.course)}">${esc(x.course)}</b>` +
          `<span class="t">${esc(WINDOW_TEXT[x.window] || 'timing unknown')}${x.terms && x.terms.length ? ' · ' + esc(x.terms.map((t) => t.slice(0, 2)).join('/')) : ''}${examEarly(x) ? ' · <span class="tag ok">same term</span>' : ''}</span>` +
          (state ? `<span class="hint">${state}</span>` : `<button class="btn small" data-plan-exam="${esc(x.course)}">Plan</button>`) + '</div>';
      }).join('') +
      '<p class="hint">Same term: a pass counts toward prerequisites that term.</p></div></details>';
  }
  // put a course into the plan as an exam, in the first open term the exam is offered
  function planExam(id) {
    const x = examFor(id);
    const a = lastAnalysis;
    const existing = a.placed.find((p) => p.e.c === id && p.idx >= 0 && p.st === 'planned');
    if (existing) return setExam(existing.e.u, true);
    const term = semList().find((s) => s.idx > a.history && s.s !== 2 && (!x || !x.terms || !x.terms.length || x.terms.includes(SEASONS[s.s]))) || semList().find((s) => s.idx > a.history);
    if (!term) return toast('No open term');
    mutate(() => { semEntries(term.key).push({ u: uid(), c: id, x: 1 }); });
    toast(`${id} exam planned for ${term.label}`);
  }

  // ---- AP / IB / A-level / CLEP credit
  const EXT_TYPES = [['ap', 'AP'], ['ib', 'IB'], ['alevel', 'A-level'], ['clep', 'CLEP']];
  // IB language exams list credit as bare course numbers ("2001", "3XXX") in the exam's language
  const LANG_CODE = { Arabic: 'ARBC', Chinese: 'CHIN', French: 'FREN', German: 'GRMN', Japanese: 'JAPN', Korean: 'KOR', Russian: 'RUSS', Spanish: 'SPAN', Persian: 'PERS', Portuguese: 'PORT', Hindi: 'HIND', Hebrew: 'HEBR' };
  const examLanguages = (name) => { const m = /\(([^)]+)\)\s*$/.exec(name || ''); return m ? m[1].split(/,\s*/).filter((l) => LANG_CODE[l]) : []; };
  const bare = (c) => /^[0-9][0-9X]{3}$/.test(c);
  function openExternal() {
    const X = EXAMS.external;
    if (!X) return;
    const types = EXT_TYPES.filter(([k]) => (X[k] || []).length);
    const m = $('#modal');
    let type = types[0][0];
    const names = () => [...new Set(X[type].map((r) => r.exam))].sort((a, b) => a.localeCompare(b));
    const scores = (name) => { const rs = X[type].filter((r) => r.exam === name); const lo = type === 'ib' ? 1 : type === 'alevel' ? 0 : 1; const hi = type === 'ib' ? 7 : type === 'clep' ? 80 : 5; return { rs, lo, hi }; };
    const draw = () => {
      const list = names();
      m.innerHTML = '<div class="m-head"><h2>Add exam credit</h2><button data-close aria-label="Close">' + icon('x') + '</button></div>' +
        '<div class="m-body"><div class="ext-form">' +
        `<label>Type <select id="xType">${types.map(([k, l]) => `<option value="${k}"${k === type ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` +
        `<label>Exam <select id="xExam">${list.map((n) => `<option>${esc(n)}</option>`).join('')}</select></label>` +
        (examLanguages(list[0]).length ? '<label id="xLangWrap">Language <select id="xLang"></select></label>' : '<label id="xLangWrap" hidden>Language <select id="xLang"></select></label>') +
        (type === 'alevel' ? '<label>Grade <select id="xScore">' + ['A*', 'A', 'B', 'C', 'D', 'E'].map((g) => `<option>${g}</option>`).join('') + '</select></label>' : '<label>Score <input id="xScore" type="number" min="1" max="' + (type === 'ib' ? 7 : type === 'clep' ? 80 : 5) + '" value="' + (type === 'clep' ? 50 : type === 'ib' ? 6 : 5) + '"></label>') +
        '</div><div id="xResult"></div>' + (X.sources && X.sources[0] ? `<p class="sources">Source: ${extLink(X.sources[0], 'Credit table')}</p>` : '') + '</div>' +
        '<div class="m-actions"><span style="flex:1"></span><button class="btn primary" id="xAdd" disabled>Add credit</button></div>';
      if (!m.open) m.showModal();
      $('[data-close]', m).addEventListener('click', () => m.close());
      $('#xType', m).addEventListener('change', (e) => { type = e.target.value; draw(); });
      $('#xExam', m).addEventListener('change', result);
      $('#xLang', m).addEventListener('change', result);
      $('#xScore', m).addEventListener('input', result);
      $('#xScore', m).addEventListener('change', result);
      $('#xAdd', m).addEventListener('click', add);
      result();
    };
    const gradeRank = (g) => ['E', 'D', 'C', 'B', 'A', 'A*'].indexOf(String(g).toUpperCase());
    let pick = null;
    function result() {
      const name = $('#xExam', m).value;
      const langs = examLanguages(name);
      const ls = $('#xLang', m);
      $('#xLangWrap', m).hidden = !langs.length;
      if (langs.length && ls.dataset.exam !== name) { ls.innerHTML = langs.map((l) => `<option>${l}</option>`).join(''); ls.dataset.exam = name; }
      const v = $('#xScore', m).value;
      const rs = X[type].filter((r) => r.exam === name);
      const meets = (r) => (type === 'alevel' ? gradeRank(v) >= gradeRank(r.minScore ?? r.minGrade) : Number(v) >= Number(r.minScore));
      pick = rs.filter(meets).sort((a, b) => (b.credit || []).length - (a.credit || []).length || (b.hours || 0) - (a.hours || 0))[0] || null;
      const out = $('#xResult', m);
      if (!pick) { out.innerHTML = `<p class="hint">No credit at this score${rs.length ? ' (needs ' + esc(rs.map((r) => r.minScore ?? r.minGrade).sort()[0]) + '+)' : ''}.</p>`; $('#xAdd', m).disabled = true; return; }
      const cr = credits();
      out.innerHTML = cr.length ? `<p>${cr.map((c) => `<b>${esc(c)}</b>`).join(', ')}${pick.hours ? ` · ${pick.hours} cr` : ''}</p>${pick.note ? `<p class="hint">${rich(pick.note)}</p>` : ''}` : `<p class="hint">No course credit${pick.note ? ': ' + rich(pick.note) : '.'}</p>`;
      $('#xAdd', m).disabled = !cr.length;
    }
    // the row's credit with language prefixes filled in, duplicates ("3XXX" twice) kept apart
    function credits() {
      if (!pick) return [];
      const ls = $('#xLang', m);
      const code = ls && !$('#xLangWrap', m).hidden ? LANG_CODE[ls.value] : '';
      const seen = {};
      return (pick.credit || []).map((c) => { const id = bare(c) && code ? `${code} ${c}` : c; seen[id] = (seen[id] || 0) + 1; return seen[id] > 1 ? `${id} (${seen[id]})` : id; });
    }
    function add() {
      if (!pick) return;
      const name = $('#xExam', m).value;
      const lang = !$('#xLangWrap', m).hidden ? $('#xLang', m).value : '';
      const label = `${EXT_TYPES.find(([k]) => k === type)[1]} ${lang ? name.replace(/\s*\([^)]*\)\s*$/, '') + ', ' + lang : name} (${$('#xScore', m).value})`;
      const have = new Set(lastAnalysis.placed.map((p) => p.e.c));
      const cr = credits().filter((c) => !have.has(c));
      const known = cr.filter((c) => CAT.courses[c]).reduce((t, c) => t + CAT.courses[c].c, 0);
      const generic = cr.filter((c) => !CAT.courses[c]);
      mutate(() => {
        for (const c of cr) {
          if (!CAT.courses[c]) { plan.custom ||= {}; plan.custom[c] ||= { title: name, credits: Math.max(1, Math.round(((pick.hours || 3) - known) / Math.max(1, generic.length))) }; }
          plan.transfer.push({ u: uid(), c, g: 'T', src: label });
        }
      });
      m.close();
      toast(cr.length ? `Added ${cr.join(', ')}` : 'Already in your plan');
    }
    draw();
  }

  // plan a course by advanced standing exam instead of as a class (or back)
  function setExam(u, on) {
    mutate(() => {
      const f = findEntry(u);
      if (!f) return;
      if (on) { f.e.x = 1; if (f.e.g && !['GT', 'IP'].includes(f.e.g)) delete f.e.g; } else { delete f.e.x; if (f.e.g === 'GT') delete f.e.g; }
    });
  }
  // the advanced standing exam block in a course's details
  function examHtml(id) {
    const x = examFor(id);
    if (!x) return '';
    const same = x.sameTerm === true ? 'Pass it and take the next course the same term' : x.sameTerm === false ? 'Results come too late to register for the next course that term' : examEarly(x) ? 'Week 1, so a pass should let you take the next course that term' : '';
    const facts = [x.exam && !/(ASE|advanced standing exam)/i.test(x.exam) ? x.exam : '', examWhen(x)[0].toUpperCase() + examWhen(x).slice(1), x.terms && x.terms.length ? x.terms.join(' / ') : '', x.credit && x.credit.length && (x.credit.length > 1 || x.credit[0] !== id) ? 'Credits ' + x.credit.join(', ') : ''].filter(Boolean).join(' · ');
    const link = (x.register || (x.sources || [])[0]);
    return `<div><h3>Advanced standing exam</h3><p>${esc(facts)}${link ? ' · ' + extLink(link) : ''}</p>` +
      (same ? `<p class="hint">${esc(same)}.</p>` : '') +
      ((x.eligibility || []).length ? `<p class="hint">${x.eligibility.map(esc).join(' · ')}</p>` : '') +
      (x.confidence && x.confidence !== 'confirmed' ? `<p class="hint">${x.confidence === 'likely' ? 'Official page is vague; check before relying on it.' : 'Unofficial source; check with the department.'}</p>` : '') + '</div>';
  }
  function setGrade(u, v) {
    mutate(() => { const f = findEntry(u); if (!f) return; if (v) f.e.g = v; else delete f.e.g; });
  }
  function setSemGrade(key, v) {
    if (!v) return;
    mutate(() => {
      for (const e of semEntries(key)) {
        if (v === 'PLAN') delete e.g;
        else if (v === 'IP') e.g = 'IP';
        else if (!e.g || e.g === 'IP') e.g = 'DONE';
      }
    });
  }
  function recordHtml() {
    const a = lastAnalysis;
    const s = standing(a);
    const d = degree();
    const total = s.earned + s.progress + s.planned;
    const stat = (v, label, title) => `<div title="${esc(title || '')}"><dt>${esc(label)}</dt><dd>${esc(v)}</dd></div>`;
    let html = '<section class="standing"><h2>Current standing</h2><dl class="stats">' +
      stat(s.cls, 'Classification', 'By credits earned: 30 sophomore, 60 junior, 90 senior') +
      stat(s.gpa == null ? '—' : s.gpa.toFixed(2), `GPA · ${s.gpaHrs} graded hrs`, 'From grades entered below') +
      stat(s.earned, `Credits earned${s.transfer ? ` (${s.transfer} transfer / AP)` : ''}`) +
      stat(s.progress, 'In progress or registered') +
      stat(s.planned, 'Planned, not yet taken') +
      (d ? stat(Math.max(0, d.totalCredits - total), `Left to plan (of ${d.totalCredits})`, 'Degree total minus all courses in the plan') : '') +
      stat(`${s.upper} / 39`, '3000-level+ hours', '39 required') +
      stat(`${s.resident} / 45`, 'Hours at GT', '45 required') +
      '</dl>' +
            '<div class="btn-row"><button class="btn primary" data-act="audit">Import a degree audit…</button>' +
      (EXAMS.external ? '<button class="btn" data-act="apcredit">Add AP / IB credit…</button>' : '') + '</div></section>' +
      examListHtml();
    const au = plan.audit;
    if (au) {
      html += `<details class="group"${ui.groups.audit ? ' open' : ''} data-group="audit"><summary><span class="gname">From your audit${au.date ? ' of ' + esc(au.date) : ''}</span><span class="pill">${(au.needed || []).length} still needed</span></summary><div class="gbody">` +
        `<div class="gnote">${[au.degree, au.classification, au.gpa ? 'GPA ' + au.gpa : '', au.applied != null ? `${au.applied} of ${au.required} credits applied` : '', au.catalog ? au.catalog + ' catalog' : ''].filter(Boolean).map(esc).join(' · ')}</div>` +
        ((au.needed || []).length ? `<ul class="needed">${au.needed.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '') +
        '<div class="gnote">Snapshot; import a newer audit to refresh.</div></div></details>';
    }
    const row = (p) => {
      const c = course(p.e.c);
      return `<div class="rec-row st-${p.st}" draggable="true" data-uid="${p.e.u}" data-course="${esc(c.id)}"><b data-open="${p.e.u}" title="Open details">${esc(c.id)}</b>` +
        `<span class="t" title="${esc(c.title + (p.e.src ? ' — ' + p.e.src : ''))}">${esc(c.title)}${p.e.src ? `<i>${esc(p.e.src)}</i>` : ''}</span>` +
        `<span class="cr">${entryCredits(p.e)}</span>` +
        (p.idx < 0 ? '<span class="grade earned">T</span>' : `<select data-grade="${p.e.u}" title="Grade or status">${gradeOptions(p.e.g)}</select>`) +
        `<button data-rm="${p.e.u}" title="Remove from the plan" aria-label="Remove ${esc(c.id)} from the plan">${icon('x')}</button></div>`;
    };
    const section = (key, label, idx) => {
      const rows = a.placed.filter((p) => p.key === key);
      const cr = rows.reduce((t, p) => t + entryCredits(p.e), 0);
      const sts = new Set(rows.map((p) => p.st));
      const tag = !rows.length ? '' : idx < 0 || (sts.size === 1 && sts.has('earned')) ? '<span class="pill done">on record</span>' : sts.has('progress') ? '<span class="pill partial">in progress</span>' : sts.has('planned') ? '<span class="pill">planned</span>' : '';
      return `<div class="rec-head"><span>${esc(label)}</span><span class="hint">${cr} cr</span>${tag}<span style="flex:1"></span>` +
        (idx >= 0 && rows.length ? `<select data-semgrade="${key}" title="Change every course in this term"><option value="">Set all…</option><option value="DONE">Completed</option><option value="IP">In progress</option><option value="PLAN">Planned</option></select>` : '') + '</div>' +
        rows.map(row).join('') +
        `<div class="sem-add"><input data-addto="${key}" placeholder="Add a course…" aria-label="Add a course to ${esc(label)}" autocomplete="off"></div>`;
    };
    html += section('T', 'Already earned', -1);
    for (const sm of semList()) html += section(sm.key, sm.label, sm.idx);
    return html;
  }

  // ------------------------------------------------------------------ degree audit import
  const SEASON_I = { Fall: 0, Spring: 1, Summer: 2 };
  function matchDegree(name) {
    const norm = (x) => String(x || '').toLowerCase().replace(/\bb\.?s\.?(?=\s|$)|bachelor of science|\bin\b|\band\b|&/g, ' ').replace(/[^a-z]+/g, ' ').trim();
    const n = norm(name);
    const d = n && (DEGREES.find((x) => norm(x.degree) === n) || DEGREES.find((x) => norm(x.name) === n));
    return d ? d.id : '';
  }
  function applyAudit(A, asNew) {
    undoStack.push(JSON.stringify(plan));
    const degreeId = matchDegree(A.degree);
    if (asNew) {
      const p = newPlan((A.degree || 'My plan') + (A.date ? ` (audit ${A.date})` : ''));
      p.degreeId = degreeId || plan.degreeId;
      const starts = A.courses.filter((c) => !c.transfer).map((c) => (c.season === 'Fall' ? c.year : c.year - 1));
      if (starts.length) p.startYear = Math.min(...starts);
      store.plans[p.id] = p; store.current = p.id; plan = p; undoStack.length = 0;
    } else if (!plan.degreeId && degreeId) plan.degreeId = degreeId;
    const sectionOf = new Map();
    for (const c of A.courses) {
      if (!CAT.courses[c.id] && !INFO[c.id]) { plan.custom ||= {}; plan.custom[c.id] = { title: c.title, credits: c.credits }; }
      let key = 'T';
      if (!c.transfer) {
        const y = (c.season === 'Fall' ? c.year : c.year - 1) - plan.startYear;
        if (y >= 0) {
          if (plan.years <= y) plan.years = y + 1;
          if (c.season === 'Summer') plan.summers[y] = true;
          key = `${y}-${SEASON_I[c.season]}`;
        }
      }
      let e = null; // keep the entry if the course is already somewhere in the plan
      for (const k of ['T', ...semList().map((s) => s.key)]) {
        const list = semEntries(k);
        const i = list.findIndex((x) => x.c === c.id);
        if (i >= 0) { e = list.splice(i, 1)[0]; break; }
      }
      e ||= { u: uid(), c: c.id };
      const g = key === 'T' ? 'T' : (/^(IP|[ABCDFSUW])$/.test(c.grade) ? c.grade : 'DONE');
      e.g = g;
      if (c.src) e.src = c.src;
      if (c.credits !== course(c.id).credits) e.cr = c.credits; else delete e.cr;
      delete e.req;
      if (!ID_RE.test(c.id) && c.sec) sectionOf.set(e, c.sec);
      semEntries(key).push(e);
    }
    // generic transfer credit (HTS 1XXX and the like) cannot be matched by course number,
    // so count it where the audit filed it
    const d = degree();
    const squash = (x) => x.toLowerCase().replace(/\band\b/g, '').replace(/[^a-z]/g, '');
    if (d) {
      for (const [e, sec] of sectionOf) {
        const g = (d.groups || []).find((x) => squash(x.name).includes(squash(sec)));
        const i = g ? g.items.findIndex((it) => it.type === 'credits') : -1;
        if (i >= 0) e.req = `base/${g.id}/${i}`;
      }
    }
    plan.audit = { date: A.date, degree: A.degree, classification: A.classification, gpa: A.gpa, required: A.required, applied: A.applied, catalog: A.catalog, needed: A.needed };
    ui.tab = 'record'; layout().side = true;
    save(); render();
  }
  function openAudit() {
    const m = $('#modal');
    let parsed = null;
    let fromPdf = null; // { text, audit } read from the PDF's layout, used while the text box still shows that PDF
    m.innerHTML =
      '<div class="m-head"><h2>Import a degree audit<small>Fills in your earned, in-progress and registered courses from DegreeWorks</small></h2><button data-close aria-label="Close">' + icon('x') + '</button></div>' +
      '<div class="m-body">' +
      '<p>In DegreeWorks use <b>Save as PDF</b> and choose the file, or paste the audit text.</p>' +
      '<div><input type="file" id="auditFile" accept=".pdf,.txt,application/pdf,text/plain"></div>' +
      '<textarea id="auditText" rows="6" placeholder="Paste audit text" spellcheck="false"></textarea>' +
      '<div id="auditPreview" class="hint">Read locally. Name and ID are not saved.</div>' +
      '</div><div class="m-actions"><button class="btn" id="auditRead">Read pasted text</button><span style="flex:1"></span>' +
      '<button class="btn" id="auditMerge" disabled title="Add to the open plan">Add to this plan</button>' +
      '<button class="btn primary" id="auditNew" disabled>Create a new plan</button></div>';
    if (!m.open) m.showModal();
    const read = () => {
      const text = $('#auditText', m).value;
      parsed = fromPdf && fromPdf.text === text ? fromPdf.audit : text.trim() ? window.GTAudit.parseAudit(text) : null;
      const ok = !!(parsed && parsed.courses.length);
      $('#auditNew', m).disabled = !ok; $('#auditMerge', m).disabled = !ok;
      if (!ok) { $('#auditPreview', m).innerHTML = text.trim() ? '<span class="iss err">No courses found in that text. Make sure it is a DegreeWorks audit, or paste the audit text instead.</span>' : ''; return; }
      const tr = parsed.courses.filter((c) => c.transfer);
      const terms = {};
      for (const c of parsed.courses) if (!c.transfer) (terms[`${c.season} ${c.year}`] ||= []).push(c);
      const did = matchDegree(parsed.degree);
      $('#auditPreview', m).innerHTML =
        `<p><b>${esc(parsed.degree || 'Degree not recognised')}</b>${parsed.date ? ' · audit of ' + esc(parsed.date) : ''}${parsed.classification ? ' · ' + esc(parsed.classification) : ''}${parsed.applied != null ? ` · ${parsed.applied} of ${parsed.required} credits applied` : ''}</p>` +
        (did ? '' : '<p><span class="iss warn">Degree not recognized; pick it afterwards.</span></p>') +
        (parsed.format === 'pdf' ? `<p>Requirements: ${parsed.counts.complete} done, ${parsed.counts.inProgress} in progress, ${parsed.counts.incomplete + parsed.counts.nearlyComplete} needed</p>` : '') +
        (parsed.warnings || []).map((w) => `<p><span class="iss warn">${esc(w)}</span></p>`).join('') +
        `<p>${tr.length} transfer/AP courses (${tr.reduce((t, c) => t + c.credits, 0)} cr)` +
        Object.entries(terms).map(([t, list]) => `<br>${esc(t)}: ${list.map((c) => `${esc(c.id)}${c.grade ? ' (' + esc(c.grade) + ')' : ''}`).join(', ')}`).join('') + '</p>';
    };
    $('[data-close]', m).addEventListener('click', () => m.close());
    $('#auditRead', m).addEventListener('click', read);
    $('#auditFile', m).addEventListener('change', async (ev) => {
      const file = ev.target.files[0];
      if (!file) return;
      try {
        const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
        fromPdf = isPdf ? await window.GTAudit.readPdf(await file.arrayBuffer()) : null;
        const text = fromPdf ? fromPdf.text : await file.text();
        if (!text.trim()) throw new Error('no text');
        $('#auditText', m).value = text;
        read();
      } catch {
        $('#auditPreview', m).innerHTML = '<span class="iss err">That PDF could not be read. Open the audit, press Ctrl+A then Ctrl+C, and paste it into the box above.</span>';
      }
    });
    $('#auditNew', m).addEventListener('click', () => { m.close(); applyAudit(parsed, true); toast('Plan created'); });
    $('#auditMerge', m).addEventListener('click', () => { m.close(); applyAudit(parsed, false); toast('Added to plan'); });
  }

  function askText(title, value) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.innerHTML = `<form method="dialog"><div class="m-head"><h2>${esc(title)}</h2></div><div class="m-body"><input class="search-box" id="askInput" value="${esc(value || '')}" style="margin:0"></div>` +
        '<div class="m-actions"><span style="flex:1"></span><button class="btn" type="button" id="askCancel">Cancel</button><button class="btn primary" value="ok">OK</button></div></form>';
      document.body.appendChild(d);
      $('#askCancel', d).addEventListener('click', () => d.close('cancel'));
      d.addEventListener('close', () => { const v = d.returnValue === 'ok' ? $('#askInput', d).value.trim() : ''; d.remove(); resolve(v || null); });
      d.showModal();
      const inp = $('#askInput', d); inp.focus(); inp.select();
    });
  }

  // ------------------------------------------------------------------ prerequisite threads (hover)
  // Hovering a course lights up its prerequisites in the plan and draws a thread from each to it.
  let hoverCourse = null;
  let hoverTimer = null;
  function clearThreads() {
    document.querySelectorAll('.hl-pre, .hl-co, .hl-self').forEach((e) => e.classList.remove('hl-pre', 'hl-co', 'hl-self'));
    document.querySelectorAll('[data-hl]').forEach((e) => e.removeAttribute('data-hl'));
    const p = $('#plan');
    if (p) p.classList.remove('hl-on');
    const s = $('#threads');
    if (s) s.remove();
  }
  function drawThreads(id, fromEl) {
    clearThreads();
    if (!id || drag) return;
    const c = course(id);
    const pre = new Set(c.prereq ? flatLeaves(c.prereq) : []);
    const co = new Set(c.coreqs);
    if (!pre.size && !co.size) return;
    const board = $('#plan');
    const targets = [];
    const folded = [];
    for (const card of board.querySelectorAll('.card[data-course]')) {
      const k = card.dataset.course;
      const kind = k === id ? null : pre.has(k) ? 'pre' : co.has(k) ? 'co' : null;
      if (!kind) continue;
      card.classList.add(kind === 'pre' ? 'hl-pre' : 'hl-co');
      const shut = card.closest('details:not([open])'); // folded "Already earned": point at its heading instead
      if (!shut) targets.push({ el: card, kind });
      else { const sum = shut.querySelector('summary'); folded.push(k); if (!targets.some((t) => t.el === sum)) targets.push({ el: sum, kind }); }
    }
    if (!targets.length) return;
    if (folded.length) board.querySelector('.earned > summary').dataset.hl = folded.join(', ');
    board.classList.add('hl-on');
    board.querySelectorAll(`.card[data-course="${CSS.escape(id)}"]`).forEach((el) => el.classList.add('hl-self'));
    const self = fromEl && fromEl.closest('#plan .card');
    if (!self) return; // hovering the sidebar: highlight only
    const o = board.getBoundingClientRect();
    const b = self.getBoundingClientRect();
    let marks = '';
    for (const t of targets) {
      const a = t.el.getBoundingClientRect();
      let x1; let y1; let x2; let y2; let d;
      if (a.bottom <= b.top + 2 || a.top >= b.bottom - 2) { // a different row: run top to bottom
        const up = a.bottom <= b.top + 2;
        x1 = Math.min(a.left + a.width / 2, a.left + 120); y1 = up ? a.bottom : a.top;
        x2 = b.left + b.width / 2; y2 = up ? b.top : b.bottom;
        const m = (y2 - y1) / 2;
        d = `M${x1 - o.left},${y1 - o.top} C${x1 - o.left},${y1 + m - o.top} ${x2 - o.left},${y2 - m - o.top} ${x2 - o.left},${y2 - o.top}`;
      } else { // same row: run side to side
        const left = a.left < b.left;
        x1 = left ? a.right : a.left; y1 = a.top + a.height / 2;
        x2 = left ? b.left : b.right; y2 = b.top + b.height / 2;
        const m = (x2 - x1) / 2;
        d = `M${x1 - o.left},${y1 - o.top} C${x1 + m - o.left},${y1 - o.top} ${x2 - m - o.left},${y2 - o.top} ${x2 - o.left},${y2 - o.top}`;
      }
      marks += `<path class="${t.kind}" pathLength="1" d="${d}"/><circle class="${t.kind}" r="3" cx="${x1 - o.left}" cy="${y1 - o.top}"/><circle class="${t.kind}" r="3" cx="${x2 - o.left}" cy="${y2 - o.top}"/>`;
    }
    board.insertAdjacentHTML('beforeend', `<svg id="threads" width="${board.scrollWidth}" height="${board.scrollHeight}" aria-hidden="true">${marks}</svg>`);
  }
  function hoverTo(el) {
    const id = el ? el.dataset.course : null;
    if (id === hoverCourse) return;
    hoverCourse = id;
    clearTimeout(hoverTimer);
    if (!id) return clearThreads();
    hoverTimer = setTimeout(() => drawThreads(id, el), 90); // brief pause so sweeping across the grid stays calm
  }
  document.addEventListener('mouseover', (ev) => {
    if (drag || $('#ctx')) return;
    hoverTo(ev.target.closest ? ev.target.closest('.card[data-course], .chip[data-course], .rec-row[data-course]') : null);
  });
  document.documentElement.addEventListener('mouseleave', () => hoverTo(null));
  document.addEventListener('focusin', (ev) => { const c = ev.target.closest && ev.target.closest('.card[data-course]'); if (c) hoverTo(c); });
  document.addEventListener('focusout', (ev) => { if (ev.target.closest && ev.target.closest('.card[data-course]')) hoverTo(null); });

  // ------------------------------------------------------------------ right-click menu
  function closeCtx() { const m = $('#ctx'); if (m) m.remove(); }
  function openCtx(x, y, items) {
    closeCtx(); hoverTo(null);
    const m = document.createElement('div');
    m.id = 'ctx'; m.className = 'menu-list'; m.setAttribute('role', 'menu');
    m.innerHTML = items.map((it, i) => (it === '-' ? '<hr>' : `<button role="menuitem" data-ctx="${i}"${it.danger ? ' class="danger"' : ''}${it.disabled ? ' disabled' : ''}>${it.icon ? icon(it.icon) : '<span class="ic"></span>'}<span>${esc(it.label)}</span></button>`)).join('');
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + 'px';
    m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + 'px';
    m.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ctx]');
      if (!b || b.disabled) return;
      ev.stopPropagation();
      const it = items[Number(b.dataset.ctx)];
      closeCtx(); it.run();
    });
    m.addEventListener('keydown', (ev) => {
      const btns = [...m.querySelectorAll('button:not(:disabled)')];
      const i = btns.indexOf(document.activeElement);
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); btns[(i + (ev.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length].focus(); }
    });
    const first = m.querySelector('button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }
  function entryMenu(f) {
    const sems = semList();
    const i = sems.findIndex((s) => s.key === f.key);
    const st = statusOf(f.e, f.key === 'T' ? -1 : 0);
    const items = [{ label: 'Open details', icon: 'info', run: () => openCourse(f.e.c, f.e.u) }, '-'];
    if (f.key === 'T') items.push({ label: `Move to ${sems[0].label}`, icon: 'arrow', run: () => moveEntry(f.e.u, sems[0].key) });
    else {
      items.push(
        { label: 'Mark as completed', icon: 'check', disabled: st === 'earned', run: () => setGrade(f.e.u, 'DONE') },
        { label: 'Mark as in progress', icon: 'clock', disabled: st === 'progress', run: () => setGrade(f.e.u, 'IP') },
        { label: 'Mark as planned', disabled: st === 'planned', run: () => setGrade(f.e.u, '') },
        '-',
        { label: i > 0 ? `Move to ${sems[i - 1].label}` : 'Move earlier', disabled: i <= 0, run: () => moveEntry(f.e.u, sems[i - 1].key) },
        { label: i < sems.length - 1 ? `Move to ${sems[i + 1].label}` : 'Move later', disabled: i >= sems.length - 1, run: () => moveEntry(f.e.u, sems[i + 1].key) },
        { label: 'Move to Already earned', run: () => moveEntry(f.e.u, 'T') },
      );
      if (examFor(f.e.c) || f.e.x) items.push('-', { label: f.e.x ? 'Take as a class instead' : 'Take by advanced standing exam', run: () => setExam(f.e.u, !f.e.x) });
    }
    items.push('-', { label: `Remove ${f.e.c} from plan`, icon: 'trash', danger: true, run: () => removeEntry(f.e.u) });
    return items;
  }
  document.addEventListener('contextmenu', (ev) => {
    const row = ev.target.closest('.card[data-uid], .rec-row[data-uid]');
    const ch = row ? null : ev.target.closest('.chip[data-course]');
    if (!row && !ch) return closeCtx();
    ev.preventDefault();
    const at = ev.clientX || ev.clientY ? [ev.clientX, ev.clientY] : (() => { const r = (row || ch).getBoundingClientRect(); return [r.left + 12, r.bottom - 4]; })();
    if (row) {
      const f = findEntry(row.dataset.uid);
      if (f) openCtx(at[0], at[1], entryMenu(f));
      return;
    }
    const id = ch.dataset.course;
    const p = lastAnalysis.firstPlaced.get(id);
    openCtx(at[0], at[1], [
      { label: 'Open details', icon: 'info', run: () => openCourse(id, p ? p.e.u : null) },
      '-',
      p
        ? { label: `Show in ${p.label}`, icon: 'arrow', run: () => { const el = $(`.card[data-uid="${p.e.u}"]`); if (el) { const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); } } }
        : { label: 'Add to the earliest term that works', icon: 'plus', run: () => smartAdd(id) },
      ...(p ? ['-', { label: `Remove ${id} from plan`, icon: 'trash', danger: true, run: () => removeEntry(p.e.u) }] : []),
    ]);
  });
  window.addEventListener('blur', closeCtx);
  window.addEventListener('resize', () => { closeCtx(); hoverTo(null); });
  document.addEventListener('scroll', closeCtx, true);

  // ------------------------------------------------------------------ misc UI
  let toastTimer = null;
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.style.display = 'none'; }, 3500);
  }
  function addCustom(text, key) {
    const up = text.toUpperCase();
    const id = ID_RE.test(up) ? up : text;
    if (!CAT.courses[id] && !INFO[id]) { plan.custom ||= {}; plan.custom[id] ||= { title: ID_RE.test(id) ? 'Unlisted course' : 'Placeholder', credits: 3 }; }
    if (key) addCourse(id, key); else smartAdd(id);
  }

  function showAc(input) {
    const box = input.parentElement;
    let ac = $('.ac', box);
    const q = input.value.trim();
    if (!q) { if (ac) ac.remove(); return; }
    const ids = searchCourses(q, 10);
    if (!ac) { ac = document.createElement('div'); ac.className = 'ac'; box.appendChild(ac); }
    ac.innerHTML = ids.map((id, i) => {
      const tag = offeringTag(id);
      return `<div data-pick="${esc(id)}" class="${i === 0 ? 'sel' : ''}"><b>${esc(id)}</b><span>${esc(CAT.courses[id].t)}</span>${tag ? `<span class="tag ${tag.cls}">${esc(tag.text)}</span>` : ''}</div>`;
    }).join('') + `<div data-pick-custom="${esc(q)}"${ids.length ? '' : ' class="sel"'}><span>+ Add “${esc(q)}” as a placeholder (3 cr)</span></div>`;
  }
  function pickAc(input, el) {
    const key = input.dataset.addto;
    ui.focusSem = key;
    if (el.dataset.pick) addCourse(el.dataset.pick, key); else addCustom(el.dataset.pickCustom, key);
  }

  // ------------------------------------------------------------------ events
  document.addEventListener('click', (ev) => {
    const t = ev.target;
    if (!t.closest('#ctx')) closeCtx();
    document.querySelectorAll('details.menu[open]').forEach((d) => { if (!d.querySelector('summary').contains(t)) d.open = false; });
    const pick = t.closest('.ac [data-pick], .ac [data-pick-custom]');
    if (pick) return pickAc($('input', pick.closest('.sem-add')), pick);
    const add = t.closest('[data-add]');
    if (add) { ev.stopPropagation(); return smartAdd(add.dataset.add); }
    const custom = t.closest('[data-custom]');
    if (custom) return addCustom(custom.dataset.custom);
    const expand = t.closest('[data-expand]');
    if (expand) { ui.expanded[expand.dataset.expand] = !ui.expanded[expand.dataset.expand]; return renderPanel(); }
    const view = t.closest('[data-view]');
    if (view) return showView(view.dataset.view);
    const concBtn = t.closest('[data-conc]');
    if (concBtn) {
      const id = concBtn.dataset.conc; const c = degree().concentrations;
      return mutate(() => {
        if (plan.conc.includes(id)) plan.conc = plan.conc.filter((x) => x !== id);
        else { plan.conc.push(id); while (plan.conc.length > c.pick) plan.conc.shift(); }
      });
    }
    const rmMinor = t.closest('[data-rmminor]');
    if (rmMinor) return mutate(() => { plan.minors = (plan.minors || []).filter((m) => m.id !== rmMinor.dataset.rmminor); });
    const track = t.closest('[data-mconc]');
    if (track) {
      const [mid, tid] = track.dataset.mconc.split('|');
      const mn = MINORS.find((x) => x.id === mid);
      return mutate(() => {
        const m = (plan.minors || []).find((x) => x.id === mid);
        if (!m || !mn || !mn.concentrations) return;
        m.conc ||= [];
        if (m.conc.includes(tid)) m.conc = m.conc.filter((x) => x !== tid);
        else { m.conc.push(tid); while (m.conc.length > mn.concentrations.pick) m.conc.shift(); }
      });
    }
    const summer = t.closest('[data-summer]');
    if (summer) { const y = Number(summer.dataset.summer); return mutate(() => { plan.summers[y] = !plan.summers[y]; }); }
    const osummer = t.closest('[data-osummer]');
    if (osummer) { const y = Number(osummer.dataset.osummer); return mutate(() => { (plan.osummers ||= [])[y] = !plan.osummers[y]; }); }
    const act = t.closest('[data-act]');
    if (act) return action(act.dataset.act);
    const go = t.closest('[data-goto]');
    if (go) {
      const el = go.dataset.goto ? $(`.card[data-uid="${go.dataset.goto}"]`) : $(`.sem[data-sem="${go.dataset.gosem}"]`);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      return;
    }
    const pe = t.closest('[data-plan-exam]');
    if (pe) return planExam(pe.dataset.planExam);
    const oc = t.closest('[data-open-course]');
    if (oc) { const p = lastAnalysis.firstPlaced.get(oc.dataset.openCourse); return openCourse(oc.dataset.openCourse, p ? p.e.u : null); }
    const rm = t.closest('[data-rm]');
    if (rm) return removeEntry(rm.dataset.rm);
    const op = t.closest('[data-open]');
    if (op) { const f = findEntry(op.dataset.open); if (f) openCourse(f.e.c, f.e.u); return; }
    const card = t.closest('.card[data-uid]');
    if (card) { const f = findEntry(card.dataset.uid); if (f) openCourse(f.e.c, f.e.u); return; }
    const ch = t.closest('.chip[data-course]');
    if (ch) { const id = ch.dataset.course; const p = lastAnalysis.firstPlaced.get(id); return openCourse(id, p ? p.e.u : null); }
    if (t.id === 'modal') t.close();
    document.querySelectorAll('.ac').forEach((a) => { if (!a.parentElement.contains(t)) a.remove(); });
  });

  document.addEventListener('toggle', (ev) => {
    const g = ev.target.closest && ev.target.closest('details[data-group]');
    if (g && g === ev.target) ui.groups[g.dataset.group] = g.open;
  }, true);

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'searchBox') { ui.search = t.value; $('#searchResults').innerHTML = searchResultsHtml(); } else if (t.dataset.pool) {
      ui.poolQ[t.dataset.pool] = t.value;
      $(`[data-pool-results="${CSS.escape(t.dataset.pool)}"]`).innerHTML = poolResults(lastEval.byKey[t.dataset.pool], t.value);
    } else if (t.dataset.addto) showAc(t);
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.dataset && t.dataset.grade) return setGrade(t.dataset.grade, t.value);
    if (t.dataset && t.dataset.semgrade) return setSemGrade(t.dataset.semgrade, t.value);
    if (t.id === 'minorAdd') { if (t.value) mutate(() => { (plan.minors ||= []).push({ id: t.value, conc: [] }); }); return; }
    if (t.id === 'degSel') mutate(() => { plan.degreeId = t.value; plan.conc = []; ui.groups = {}; });
    else if (t.id === 'planSel') { store.current = t.value; undoStack.length = 0; save(); render(); } else if (t.id === 'startYear') {
      const v = Number(t.value);
      if (v >= 2015 && v <= 2040) mutate(() => { plan.startYear = v; });
    } else if (t.id === 'importFile' && t.files[0]) {
      t.files[0].text().then((txt) => {
        const p = JSON.parse(txt);
        if (!p || typeof p.sems !== 'object' || !Array.isArray(p.transfer)) throw new Error('not a planner export');
        p.id = uid(); p.name = (p.name || 'Imported plan') + ' (imported)';
        store.plans[p.id] = p; store.current = p.id; save(); render(); toast('Plan imported');
      }).catch(() => toast('Not a planner export')).finally(() => { t.value = ''; });
    }
  });

  document.addEventListener('keydown', (ev) => {
    const t = ev.target;
    if (ev.key === 'Escape') { closeCtx(); document.querySelectorAll('details.menu[open]').forEach((d) => { d.open = false; }); }
    // workbench shortcuts, as in VS Code
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
      const k = ev.key.toLowerCase();
      const hit = (fn) => { ev.preventDefault(); fn(); };
      if (!ev.shiftKey && k === 'b') return hit(() => setLayout({ side: !layout().side }));
      if (!ev.shiftKey && k === 'j') return hit(() => setLayout({ bottom: !layout().bottom }));
      if (k === '=' || k === '+') return hit(() => stepZoom(1));
      if (k === '-' || k === '_') return hit(() => stepZoom(-1));
      if (!ev.shiftKey && k === '0') return hit(() => setZoom(1));
      if (ev.shiftKey && k === 'e') return hit(() => { ui.tab = ''; showView('req'); });
      if (ev.shiftKey && k === 'd') return hit(() => { ui.tab = ''; showView('record'); });
      if (ev.shiftKey && k === 'f') return hit(() => { ui.tab = ''; showView('search'); });
    }
    if (t.classList && t.classList.contains('card') && t.dataset.uid) {
      // cards are keyboard reachable: Enter opens, Delete removes, the menu key opens the same menu as right-click
      if (ev.key === 'Enter') { ev.preventDefault(); const f = findEntry(t.dataset.uid); if (f) openCourse(f.e.c, f.e.u); return; }
      if (ev.key === 'Delete') { ev.preventDefault(); return removeEntry(t.dataset.uid); }
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) { ev.preventDefault(); return undo(); }
    if (!t.dataset || !t.dataset.addto) return;
    const ac = $('.ac', t.parentElement);
    if (ev.key === 'Escape') { if (ac) ac.remove(); t.value = ''; return; }
    if (!ac) return;
    const rows = [...ac.children];
    const i = rows.findIndex((r) => r.classList.contains('sel'));
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      const n = (i + (ev.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      rows.forEach((r, k) => r.classList.toggle('sel', k === n));
      rows[n].scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'Enter' && i >= 0) { ev.preventDefault(); pickAc(t, rows[i]); }
  });

  function action(name) {
    if (name === 'auto') return autoPlace();
    if (name === 'undo') return undo();
    if (name === 'print') return window.print();
    if (name === 'addyear') return mutate(() => { plan.years++; });
    if (name === 'rmyear') return mutate(() => { plan.years--; plan.summers.length = Math.min(plan.summers.length, plan.years); if (plan.osummers) plan.osummers.length = Math.min(plan.osummers.length, plan.years); });
    if (name === 'audit') return openAudit();
    if (name === 'apcredit') return openExternal();
    if (name === 'new' || name === 'dup') {
      return askText('Name for the new plan', name === 'dup' ? plan.name + ' copy' : 'New plan').then((nm) => {
        if (!nm) return;
        const p = name === 'dup' ? { ...JSON.parse(JSON.stringify(plan)), id: uid(), name: nm } : { ...newPlan(nm), degreeId: plan.degreeId, conc: [...plan.conc], startYear: plan.startYear };
        store.plans[p.id] = p; store.current = p.id; undoStack.length = 0; save(); render();
      });
    }
    if (name === 'rename') return askText('Plan name', plan.name).then((nm) => { if (nm) mutate(() => { plan.name = nm; }); });
    if (name === 'del') {
      if (!confirm(`Delete the plan “${plan.name}”? This cannot be undone.`)) return;
      delete store.plans[plan.id];
      if (!Object.keys(store.plans).length) { const p = newPlan(); store.plans[p.id] = p; }
      store.current = Object.keys(store.plans)[0]; undoStack.length = 0; save(); return render();
    }
    if (name === 'side') return setLayout({ side: !layout().side });
    if (name === 'bottom') return setLayout({ bottom: !layout().bottom });
    if (name === 'zoomin') return stepZoom(1);
    if (name === 'zoomout') return stepZoom(-1);
    if (name === 'zoomreset') { setLayout({ ...LAYOUT_DEFAULT, side: true, bottom: layout().bottom }); return setZoom(1); }
    if (name === 'folder') return desktop.openFolder().catch(() => toast('Could not open the save folder'));
    if (name === 'export' && desktop && desktop.exportPlan) {
      return desktop.exportPlan(plan.name.replace(/[^\w-]+/g, '_') + '.gtplan.json', JSON.stringify(plan, null, 2))
        .then((where) => toast('Exported to ' + where))
        .catch(() => toast('Could not export the plan'));
    }
    if (name === 'export') {
      const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = plan.name.replace(/[^\w-]+/g, '_') + '.gtplan.json';
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    }
    if (name === 'import') return $('#importFile').click();
  }

  // ------------------------------------------------------------------ drag & drop
  // Any course can be dragged from anywhere (plan cards, search results, requirement lists, My record) and
  // dropped anywhere over the plan: onto a term, between cards, or beside a term (the nearest term wins).
  // Nothing is refused; problems such as a term the course is not usually offered in are shown, not enforced.
  // Only the red Remove target at the bottom of the window removes a course.
  const DRAGGABLE = '.card[data-uid], .rec-row[data-uid], .chip[data-course]';
  let dropAt = null; // { sem, key, index } under the pointer
  let scrollTimer = null;
  document.addEventListener('dragstart', (ev) => {
    const el = ev.target.closest && ev.target.closest(DRAGGABLE);
    clearThreads(); closeCtx(); hoverTo(null);
    if (!el) return;
    if (el.dataset.uid) {
      const f = findEntry(el.dataset.uid);
      if (!f) return;
      drag = { uid: f.e.u, course: f.e.c, exam: !!f.e.x };
      document.querySelectorAll(`.card[data-uid="${f.e.u}"]`).forEach((c) => c.classList.add('dragging'));
      document.body.classList.add('dragging-card');
    } else drag = { course: el.dataset.course };
    ev.dataTransfer.effectAllowed = 'copyMove';
    ev.dataTransfer.setData('text/plain', drag.course);
  });
  // the term under the pointer, or the nearest one when the pointer is over the plan but between terms
  function termAt(x, y, target) {
    const direct = target && target.closest && target.closest('.sem[data-sem]');
    if (direct) return direct;
    if (!(target && target.closest && target.closest('#main'))) return null;
    let best = null; let bestD = Infinity;
    for (const s of document.querySelectorAll('#plan .sem[data-sem]')) {
      const r = s.getBoundingClientRect();
      if (!r.width) continue;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }
  // Exams sit in blocks by when they are given: before classes / week 1 / weeks 2-4 at the top of the
  // term, mid-semester and finals week at the bottom, classes in between. Exams cannot leave their block.
  const EXAM_SLOTS = [
    { id: 'before-term', label: 'Before classes', top: true },
    { id: 'first-week', label: 'Week 1', top: true },
    { id: 'early', label: 'Weeks 2–4', top: true },
    { id: 'mid', label: 'Mid-semester', top: false },
    { id: 'late', label: 'Finals week', top: false },
    { id: 'other', label: 'Exam, date varies', top: false },
  ];
  const examSlot = (e) => { const x = examFor(e.c); const w = x && x.window; return EXAM_SLOTS.find((s) => s.id === w) || EXAM_SLOTS[EXAM_SLOTS.length - 1]; };
  function termBody(list) {
    const block = (slot) => {
      const es = list.filter((e) => e.x && examSlot(e) === slot);
      return es.length ? `<div class="exam-block ${slot.top ? 'top' : 'bottom'}" data-slot="${slot.id}"><div class="exam-block-head">${icon('clock')}<span>${esc(slot.label)}</span><span class="hint">exam${es.length > 1 ? 's' : ''}</span></div>${es.map((e) => cardHtml(e)).join('')}</div>` : '';
    };
    return EXAM_SLOTS.filter((s) => s.top).map(block).join('') +
      list.filter((e) => !e.x).map((e) => cardHtml(e)).join('') +
      EXAM_SLOTS.filter((s) => !s.top).map(block).join('');
  }
  // a drop position among the term's classes, as an index into its stored list (exams keep their blocks)
  function listIndex(key, classAt, dragUid) {
    const list = semEntries(key);
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].x || list[i].u === dragUid) continue;
      if (n === classAt) return i;
      n++;
    }
    return list.length;
  }
  function insertIndex(sem, y) {
    if (sem.dataset.sem === 'T') return null;
    const cards = [...sem.querySelectorAll('.card:not(.exam)')].filter((c) => !c.classList.contains('dragging'));
    const i = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return { cards, at: i < 0 ? cards.length : i };
  }
  const clearOver = () => {
    document.querySelectorAll('.over, .over-warn, .ins-before, .ins-end').forEach((e) => e.classList.remove('over', 'over-warn', 'ins-before', 'ins-end'));
    document.querySelectorAll('.drop-note').forEach((e) => e.remove());
  };
  // a soft note for the term being hovered: not offered then, or prerequisites not done by then
  function dropNote(id, sem) {
    const s = semList().find((x) => x.key === sem.dataset.sem);
    if (!s) return '';
    const si = seasonIssue(id, s.s, s.on);
    if (si && si.sev === 'warn') return `Not usually offered ${s.on ? 'online ' : ''}in ${SEASONS[s.s]} (you can still drop it)`;
    const c = course(id);
    if (c.prereq && lastAnalysis && preStatus(c.prereq, s.idx, lastAnalysis.first, c.concurrentOk) === 0) return 'Prerequisites not done by then (you can still drop it)';
    return '';
  }
  // scroll the plan while dragging near its top or bottom edge
  function autoScroll(y) {
    clearInterval(scrollTimer);
    if (!Number.isFinite(y)) return;
    const m = $('#main').getBoundingClientRect();
    const edge = 56;
    const v = y < m.top + edge ? -1 : y > m.bottom - edge ? 1 : 0;
    if (v) scrollTimer = setInterval(() => { $('#main').scrollTop += v * 14; }, 16);
  }
  // claim the drag on entry too, not only while moving: an element that does not accept dragenter can make
  // the browser forget the target between the last move and the drop
  document.addEventListener('dragenter', (ev) => {
    if (!drag) return;
    const over = (sel) => ev.target.closest && ev.target.closest(sel);
    if ((drag.uid && over('#trash')) || over('#main')) { ev.preventDefault(); ev.dataTransfer.dropEffect = drag.uid ? 'move' : 'copy'; }
  });
  document.addEventListener('dragover', (ev) => {
    if (!drag) return;
    const over = (sel) => ev.target.closest && ev.target.closest(sel);
    const trash = drag.uid && over('#trash');
    const sem = trash ? null : termAt(ev.clientX, ev.clientY, ev.target);
    autoScroll(over('#main') ? ev.clientY : NaN);
    if (!sem && !trash) { dropAt = null; clearOver(); return; }
    ev.preventDefault();
    ev.dataTransfer.dropEffect = drag.uid ? 'move' : 'copy';
    if (trash) { dropAt = null; if (!$('#trash').classList.contains('over')) { clearOver(); $('#trash').classList.add('over'); } return; }
    const ins = drag.exam ? null : insertIndex(sem, ev.clientY); // an exam snaps into its timing block
    const index = ins ? ins.at : null;
    if (dropAt && dropAt.sem === sem && dropAt.index === index) return;
    clearOver();
    dropAt = { sem, key: sem.dataset.sem, index };
    sem.classList.add('over');
    if (ins) { if (ins.at < ins.cards.length) ins.cards[ins.at].classList.add('ins-before'); else sem.classList.add('ins-end'); }
    const note = sem.dataset.sem === 'T' ? '' : dropNote(drag.course, sem);
    if (note) {
      sem.classList.add('over-warn');
      const n = document.createElement('div');
      n.className = 'drop-note';
      n.textContent = note;
      sem.appendChild(n); // floats over the term, so nothing moves under the pointer
    }
  });
  document.addEventListener('drop', (ev) => {
    if (!drag) return;
    const d = drag;
    const trash = d.uid && ev.target.closest && ev.target.closest('#trash');
    let at = dropAt;
    if (!at) {
      const sem = termAt(ev.clientX, ev.clientY, ev.target);
      if (sem) { const ins = d.exam ? null : insertIndex(sem, ev.clientY); at = { key: sem.dataset.sem, index: ins ? ins.at : null }; }
    }
    if (!trash && !at) return;
    ev.preventDefault();
    endDrag();
    if (trash) return removeEntry(d.uid);
    const idx = at.index == null ? null : listIndex(at.key, at.index, d.uid);
    if (d.uid) moveEntry(d.uid, at.key, idx); else addCourse(d.course, at.key, idx);
  });
  function endDrag() {
    drag = null; dropAt = null; clearOver(); clearInterval(scrollTimer);
    document.body.classList.remove('dragging-card');
    document.querySelectorAll('.dragging').forEach((e) => e.classList.remove('dragging'));
  }
  document.addEventListener('dragend', endDrag);

  // ------------------------------------------------------------------ resizing (sashes) and zoom
  function sash(el, axis) {
    el.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      el.setPointerCapture(ev.pointerId);
      el.classList.add('active');
      document.body.classList.add('resizing');
      document.documentElement.style.setProperty('--resize-cursor', axis === 'x' ? 'ew-resize' : 'ns-resize');
      clearThreads();
      const move = (e) => {
        if (axis === 'x') {
          const w = e.clientX - $('#sidebar').getBoundingClientRect().left;
          // dragging well past the minimum snaps the side bar shut, like VS Code
          if (w < 150) { if (layout().side) setLayout({ side: false }, true); return; }
          setLayout({ side: true, sideW: Math.min(Math.max(w, 240), sideMax()) }, true);
        } else {
          const h = $('#work').getBoundingClientRect().bottom - e.clientY;
          if (h < 60) { if (layout().bottom) setLayout({ bottom: false }, true); return; }
          setLayout({ bottom: true, bottomH: Math.min(Math.max(h, 100), bottomMax()) }, true);
        }
      };
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.classList.remove('active');
        document.body.classList.remove('resizing');
        setLayout({}); // save once, when the drag ends
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
    el.addEventListener('dblclick', () => setLayout(axis === 'x' ? { sideW: LAYOUT_DEFAULT.sideW } : { bottomH: LAYOUT_DEFAULT.bottomH }));
    el.addEventListener('keydown', (ev) => {
      const step = ev.shiftKey ? 64 : 16;
      const L = layout();
      if (axis === 'x' && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { ev.preventDefault(); setLayout({ sideW: Math.min(Math.max(L.sideW + (ev.key === 'ArrowRight' ? step : -step), 240), sideMax()) }); }
      if (axis === 'y' && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) { ev.preventDefault(); setLayout({ bottomH: Math.min(Math.max(L.bottomH + (ev.key === 'ArrowUp' ? step : -step), 100), bottomMax()) }); }
    });
  }
  sash($('#sash-side'), 'x');
  sash($('#sash-bottom'), 'y');
  window.addEventListener('resize', applyLayout);
  // Ctrl + mouse wheel zooms, as in VS Code
  window.addEventListener('wheel', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey)) return;
    ev.preventDefault();
    clearTimeout(window.__zoomWheel);
    window.__zoomWheel = setTimeout(() => stepZoom(ev.deltaY < 0 ? 1 : -1), 40);
  }, { passive: false });

  async function start() {
    if (disk) {
      try {
        const j = await desktop.load();
        saved.file = j.file || '';
        if (j.store && j.store.plans && Object.keys(j.store.plans).length) { adopt(j.store); saved.status = 'saved'; } else dirty = true; // first launch: create the file
        diskReady = true;
        window.addEventListener('beforeunload', () => { flush(true); });
        document.addEventListener('visibilitychange', () => { if (document.hidden) flush(true); });
      } catch { saved.status = 'error'; }
    } else saved.status = 'error';
    if (desktop && desktop.setZoom && layout().zoom !== 1) desktop.setZoom(layout().zoom).catch(() => {});
    render();
    if (disk && dirty) flush();
  }
  // discover.js (course search filters, recommendations) works from the planner's own helpers and live state
  if (window.GT_DISCOVER) {
    window.GT_DISCOVER.init({
      CAT, DEGREES, MINORS, INFO, ICONS, VIEWS, SEASONS, TC, ID_RE,
      esc, icon, level, termLabel, course, chip, offeringTag, offeringSummary, seasonIssue, poolMatch, preStatus, describeUnmet, flatLeaves,
      semList, entryCredits, degree, layout, addCourse, smartAdd, mutate, toast, openCourse, showView, renderPanel,
      get plan() { return plan; },
      get ui() { return ui; },
      get ev() { return lastEval; },
      get an() { return lastAnalysis; },
    });
  }
  start();
})();
