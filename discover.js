// Course search with filters, and a scrollable feed of recommended courses.
// Loaded before app.js. app.js hands over its helpers and live state with GT_DISCOVER.init(api) and sends
// the "search" and "foryou" side-bar views here. Everything is worked out locally from the bundled data.
(() => {
  'use strict';

  let A = null; // the planner's helpers and live state (see the init call at the end of app.js)
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => A.esc(s);
  const ic = (n, c) => A.icon(n, c);
  const subOf = (id) => id.split(' ')[0];
  const lvlOf = (id) => Math.floor((A.level(id) || 0) / 1000);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // Subject codes the catalog uses, so "aerospace" finds AE courses and filters read as words.
  const SUBJECTS = {
    ACCT: 'Accounting', AE: 'Aerospace Engineering', AECT: 'Arts, Entertainment & Creative Technologies', APPH: 'Applied Physiology',
    ARBC: 'Arabic', ARCH: 'Architecture', AS: 'Air Force Aerospace Studies', ASE: 'Applied Systems Engineering', BC: 'Building Construction',
    BIOL: 'Biology', BIOS: 'Biological Sciences', BMED: 'Biomedical Engineering', CEE: 'Civil & Environmental Engineering',
    CETL: 'Teaching & Learning', CHBE: 'Chemical & Biomolecular Engineering', CHEM: 'Chemistry', CHIN: 'Chinese', COA: 'College of Design',
    COE: 'College of Engineering', COOP: 'Co-op', COS: 'College of Sciences', CP: 'City & Regional Planning', CS: 'Computer Science',
    CSE: 'Computational Science & Engineering', CX: 'Computational Modeling, Simulation & Data', EAS: 'Earth & Atmospheric Sciences',
    ECE: 'Electrical & Computer Engineering', ECON: 'Economics', ENGL: 'English', FREN: 'French', FS: 'Foreign Studies',
    GMC: 'Global Media & Cultures', GRMN: 'German', GT: 'Georgia Tech', GTL: 'Georgia Tech-Europe', HIST: 'History', HS: 'Health Systems',
    HTS: 'History, Technology & Society', IAC: 'Ivan Allen College', ID: 'Industrial Design', IL: 'International Logistics',
    IMBA: 'International MBA', INTA: 'International Affairs', INTN: 'Internship', ISYE: 'Industrial & Systems Engineering', JAPN: 'Japanese',
    KOR: 'Korean', LING: 'Linguistics', LMC: 'Literature, Media & Communication', LS: 'Learning Support', MATH: 'Mathematics',
    ME: 'Mechanical Engineering', MGT: 'Management', ML: 'Modern Languages', MLDR: 'Manufacturing Leadership', MOT: 'Management of Technology',
    MP: 'Medical Physics', MSE: 'Materials Science & Engineering', MSL: 'Military Science & Leadership', MUSI: 'Music', NEUR: 'Neuroscience',
    NRE: 'Nuclear & Radiological Engineering', NS: 'Naval Science', OIE: 'International Education', PERS: 'Persian', PHIL: 'Philosophy',
    PHYS: 'Physics', POL: 'Political Science', PSYC: 'Psychology', PTFE: 'Polymer, Textile & Fiber Engineering', PUBP: 'Public Policy',
    RUSS: 'Russian', SLS: 'Serve-Learn-Sustain', SOC: 'Sociology', SPAN: 'Spanish', SWAH: 'Swahili', UCGA: 'Cross-Enrollment',
    VIP: 'Vertically Integrated Projects', WOLO: 'Wolof',
  };
  const ATTRS = { H: 'Humanities', S: 'Social science', E: 'Ethics' };
  // course shells (topics, research, internships) that make poor suggestions unless a requirement names them
  const GENERIC = /special topics?|special problems?|multiple topics|undergraduate research|research (assistant|project)|independent study|directed study|internship|co-?op\b|work assignment|thesis|cross enroll|foreign studies|recitation|^seminar|teaching assistant|study abroad/i;

  // ---------------------------------------------------------------- course text index (built on first use)
  const STOP = new Set(('a an and are as at be been both by can cannot course courses credit for from has have how in include includes ' +
    'including into is it its may more not of on or other over receive same so such than that the their them these this those through to ' +
    'topic topics toward under use used uses using via well what when which while will with within student students study studies ' +
    'introduction introductory intro emphasis fundamental fundamentals principle principles basic concept concepts method methods ' +
    'application applications selected special various also each focus focuses provide provides overview survey ii iii').split(' '));
  const stem = (w) => {
    if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 6 && w.endsWith('ing')) return w.slice(0, -3);
    if (w.length > 4 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
    return w;
  };
  const tokens = (s) => (String(s || '').toLowerCase().match(/[a-z][a-z0-9+#]*/g) || []).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
  const itemIds = (it) => (it.type === 'course' ? [it.course] : (it.options || []).flat());
  const groupIds = (groups) => (groups || []).flatMap((g) => (g.items || []).flatMap(itemIds));
  const programIds = (d) => [...groupIds(d.groups), ...((d.concentrations && d.concentrations.options) || []).flatMap((o) => groupIds(o.groups))];

  let IX = null;
  function index() {
    if (IX) return IX;
    const C = A.CAT.courses;
    const ids = Object.keys(C);
    const N = ids.length;
    const df = new Map();
    const tf = {};
    for (const id of ids) {
      const m = new Map();
      for (const w of tokens(C[id].t)) m.set(w, (m.get(w) || 0) + 2);
      for (const w of tokens(C[id].d)) m.set(w, (m.get(w) || 0) + 1);
      tf[id] = m;
      for (const w of m.keys()) df.set(w, (df.get(w) || 0) + 1);
    }
    // TF-IDF vectors, unit length: one-off words and words in most descriptions say nothing about a course
    const vec = {};
    for (const id of ids) {
      const v = new Map();
      let n = 0;
      for (const [w, f] of tf[id]) {
        const d = df.get(w);
        if (d < 2 || d > N * 0.12) continue;
        const x = (1 + Math.log(f)) * Math.log(N / d);
        v.set(w, x); n += x * x;
      }
      n = Math.sqrt(n) || 1;
      for (const [w, x] of v) v.set(w, x / n);
      vec[id] = v;
    }
    // reverse prerequisite graph: course -> courses that list it as a prerequisite
    const unlocks = {};
    for (const id of ids) if (C[id].p) for (const leaf of new Set(A.flatLeaves(C[id].p))) if (leaf !== id) (unlocks[leaf] ||= []).push(id);
    // pairs that cannot both earn credit ("Credit not allowed for both X and Y", "...not awarded for both...",
    // "cannot receive credit for both..."), and cross-listings (same title and description)
    const excl = {};
    const link = (a, b) => { if (a !== b && C[a] && C[b]) { (excl[a] ||= new Set()).add(b); (excl[b] ||= new Set()).add(a); } };
    const idsIn = (txt) => [...new Set(txt.toUpperCase()
      .replace(/\b([A-Z]{2,4}) (\d{4}[A-Z]?)((?:\/\d{4}[A-Z]?)+)/g, (all, s, n, rest) => [n, ...rest.split('/').filter(Boolean)].map((k) => s + ' ' + k).join(' ')) // "CS 4641/7641"
      .match(/\b[A-Z]{2,4} \d{4}[A-Z]?\b/g) || [])];
    const byText = new Map();
    for (const id of ids) {
      const c = C[id];
      for (const m of (c.d || '').matchAll(/credit[^.]*?\bboth\b([^.]*)/gi)) {
        // "both A and B or C and D" lists pairs; anything else lists courses that each exclude this one
        const parts = m[1].split(/\s+or\s+/i).map(idsIn);
        const pairs = parts.length > 1 && parts.every((p) => p.length === 2) ? parts : [idsIn(m[1])];
        for (const found of pairs) {
          if (found.includes(id)) found.forEach((x) => link(id, x));
          else if (pairs.length === 1 && found.length === 1) link(id, found[0]);
        }
      }
      if (!GENERIC.test(c.t) && (c.d || '').length > 80) {
        const k = c.t.toLowerCase() + '|' + c.d.slice(0, 200).toLowerCase();
        if (byText.has(k)) byText.get(k).push(id); else byText.set(k, [id]);
      }
    }
    const twins = {};
    for (const g of byText.values()) {
      if (g.length < 2) continue;
      for (const id of g) { twins[id] = g.filter((x) => x !== id); twins[id].forEach((x) => link(id, x)); }
    }
    // how many degrees and minors name each course: a rough sense of how widely it is taken
    const listed = {};
    for (const d of [...A.DEGREES, ...A.MINORS]) for (const id of new Set(programIds(d))) listed[id] = (listed[id] || 0) + 1;
    IX = { ids, vec, unlocks, excl, twins, listed };
    return IX;
  }

  const MATCH = new WeakMap(); // requirement item -> Set of course ids that can count toward it
  function matchSet(it) {
    let s = MATCH.get(it);
    if (s) return s;
    s = new Set(itemIds(it));
    if (it.pool && !it.pool.any) for (const id of index().ids) if (A.poolMatch(it.pool, id)) s.add(id);
    MATCH.set(it, s);
    return s;
  }
  const MINOR_IDS = new Map();
  function minorIds(mn) {
    let s = MINOR_IDS.get(mn.id);
    if (!s) {
      // prerequisites a minor only looks at do not count toward its hours
      const groups = [...(mn.groups || []).filter((g) => g.id !== 'prerequisites'), ...((mn.concentrations && mn.concentrations.options) || []).flatMap((o) => o.groups || [])];
      s = new Set(groups.flatMap((g) => (g.items || []).filter((it) => !it.shared).flatMap(itemIds)));
      MINOR_IDS.set(mn.id, s);
    }
    return s;
  }
  const isFree = (it) => it.type === 'fill' || (it.type === 'credits' && it.pool && it.pool.any);
  const warns = (si) => !!(si && si.sev === 'warn');
  const ran = (c) => c.an || c.o; // terms with Atlanta or online sections
  const offeredIn = (id, k) => ran(A.CAT.courses[id])[k] > 0 && !warns(A.seasonIssue(id, k));
  const regularity = (id) => {
    const o = A.CAT.courses[id].o;
    const TC = A.TC;
    return ((TC[0] ? o[0] / TC[0] : 0) + (TC[1] ? o[1] / TC[1] : 0)) / 2;
  };
  const recentCut = () => A.CAT.terms[Math.max(0, A.CAT.terms.length - 5)];

  // ---------------------------------------------------------------- the student's situation, rebuilt after each plan change
  const F = { seg: 'top', target: '', order: null, key: '', sig: '', ids: [], shown: 0, toTop: false };
  let X = null;
  function ctx() {
    const an = A.an;
    const ev = A.ev;
    const plan = A.plan;
    const hid = plan.recHidden || [];
    if (X && X.an === an && X.ev === ev && X.pick === F.target && X.hidN === hid.length) return X;
    const ix = index();
    const C = A.CAT.courses;
    const first = an.first; // course -> first term index it is in (failed attempts excluded)
    const inPlan = new Set(first.keys());
    const firstDone = new Map(); // the same, for courses already earned or in progress
    for (const p of an.placed) {
      if ((p.st === 'earned' || p.st === 'progress') && !(firstDone.get(p.e.c) <= p.idx)) firstDone.set(p.e.c, p.idx);
    }
    const hidden = new Set(hid);
    const blocked = new Map(); // course -> the planned course that already gives its credit
    for (const id of inPlan) for (const x of ix.excl[id] || []) if (!inPlan.has(x) && !blocked.has(x)) blocked.set(x, id);
    // courses the plan has moved past: prerequisites of planned courses and their alternatives (precalculus once
    // calculus is planned, CS 1371 once CS 1331 is)
    const below = new Set();
    const walk = (id, depth) => {
      const p = C[id] && C[id].p;
      if (!p || depth > 3) return;
      for (const l of A.flatLeaves(p)) if (!below.has(l)) { below.add(l); walk(l, depth + 1); }
    };
    for (const id of inPlan) walk(id, 0);

    // the term the picks are for: unless one is chosen, the first open fall or spring that has not started yet
    const open = A.semList().filter((s) => s.idx > an.history);
    const now = new Date();
    const starts = (s) => new Date(parseInt(s.label.slice(-4), 10), [7, 0, 4][s.s], [15, 8, 15][s.s]);
    const tgt = F.target === 'any' ? null : (open.find((s) => s.key === F.target) || open.find((s) => s.s !== 2 && starts(s) > now) ||
      open.find((s) => s.s !== 2) || open[0] || null);
    const T = tgt ? tgt.idx : 99;
    let cr = 0;
    for (const p of an.placed) if (p.st !== 'failed' && (tgt ? p.idx < T : p.idx <= an.history)) cr += A.entryCredits(p.e);
    const year = Math.max(0, Math.min(3, Math.floor(cr / 30))); // 0 = first year ... 3 = senior

    // taste profile: what the plan's courses are about. Courses the degree names outright and credit
    // brought in say less about interests than electives the student picked.
    const fixed = new Set();
    if (ev) for (const r of ev.items) if (r.it.type === 'course' && r.used.includes(r.it.course)) fixed.add(r.it.course);
    const weights = new Map();
    for (const [id, idx] of first) weights.set(id, idx < 0 ? 0.3 : fixed.has(id) ? 0.35 : 1);
    const profile = new Map();
    const mine = new Map();
    let wsum = 0;
    const addVec = (id, w) => { for (const [t, x] of ix.vec[id] || []) profile.set(t, (profile.get(t) || 0) + w * x); };
    for (const [id, w] of weights) { addVec(id, w); mine.set(subOf(id), (mine.get(subOf(id)) || 0) + w); wsum += w; }
    for (const id of hidden) addVec(id, -0.6); // "not interested" pushes similar courses down
    let pn = 0;
    for (const x of profile.values()) pn += x * x;
    pn = Math.sqrt(pn) || 1;

    // what the degree, threads and minors still need
    const items = [];
    const required = new Set();
    const relevant = new Set(); // anything that counts toward an open requirement, broad pools included
    const needed = new Set(); // courses an open requirement names outright
    const alts = new Set(); // the other options of a choice already made: substitutes, not suggestions
    const degSubs = new Map();
    let free = null;
    if (ev) {
      for (const r of ev.items) {
        const it = r.it;
        for (const id of itemIds(it)) degSubs.set(subOf(id), (degSubs.get(subOf(id)) || 0) + 1);
        for (const s of (it.pool && it.pool.subjects) || []) degSubs.set(s, (degSubs.get(s) || 0) + 3);
        if (r.status === 'done') {
          if (it.type === 'choose') for (const id of itemIds(it)) if (!r.used.includes(id)) alts.add(id);
          continue;
        }
        for (const id of itemIds(it)) needed.add(id);
        if (isFree(it)) { if (!free || (free.r.minor && !r.minor)) free = { r }; continue; }
        const ids = matchSet(it);
        const left = Math.max(0, r.need - r.have);
        // the fewer ways there are to finish a requirement, the more each one is worth
        let fit;
        if (it.type === 'course') fit = 1;
        else if (it.type === 'choose') fit = 0.5 + 0.5 * Math.min(1, (2 * left) / Math.max(1, (it.options || []).length));
        else fit = 0.45 + 0.45 * Math.min(1, (2 * Math.ceil(left / 3)) / Math.max(1, ids.size));
        items.push({ r, ids, fit, left, kind: it.type === 'course' ? 'required' : 'choice' });
        if (it.type === 'course') required.add(it.course);
        for (const id of ids) relevant.add(id);
      }
    }
    // planned courses whose prerequisites are missing from the plan altogether (not merely planned too late):
    // the courses that would fill the missing parts
    const prereqFor = new Map();
    const missingLeaves = (node, ok) => {
      if (A.preStatus(node, 99, first, ok) === 2) return [];
      return typeof node === 'string' ? [node] : node.slice(1).flatMap((k) => missingLeaves(k, ok));
    };
    for (const p of an.placed) {
      if (p.st !== 'planned') continue;
      const c = A.course(p.e.c);
      if (!c.prereq || A.preStatus(c.prereq, p.idx, first, c.concurrentOk) > 0) continue;
      const leaves = [...new Set(missingLeaves(c.prereq, c.concurrentOk))].filter((l) => C[l]);
      for (const l of leaves) {
        const e = prereqFor.get(l) || { list: [], strong: false };
        e.list.push(p);
        if (leaves.length <= 3) e.strong = true;
        prereqFor.set(l, e);
      }
    }
    // minors the plan is already partway into
    const deg = A.degree();
    const minors = [];
    const haveMinor = new Set((plan.minors || []).map((m) => m.id));
    for (const mn of A.MINORS) {
      if (haveMinor.has(mn.id) || (deg && mn.name === deg.name)) continue;
      const ids = minorIds(mn);
      let n = 0;
      let hrs = 0;
      for (const id of inPlan) if (ids.has(id)) { n++; hrs += A.course(id).credits; }
      if (n >= 2) minors.push({ mn, ids, n, close: Math.min(1, hrs / (mn.totalCredits || 15)) });
    }
    minors.sort((a, b) => b.close - a.close || b.n - a.n);
    minors.length = Math.min(minors.length, 3);

    // candidates and how close each one is to the profile
    const cut = recentCut();
    const cands = [];
    const sim = new Map();
    let maxSim = 0;
    for (const id of ix.ids) {
      if (inPlan.has(id) || hidden.has(id) || blocked.has(id)) continue;
      const c = C[id];
      if (!required.has(id)) {
        if (lvlOf(id) >= 5 && !relevant.has(id)) continue; // graduate courses only when a requirement lists them
        if (lvlOf(id) === 0) continue; // learning-support courses below 1000
        if (!c.c) continue; // recitations and other zero-credit sections
        if (ran(c)[0] + ran(c)[1] + ran(c)[2] === 0) continue; // only taught off campus
        if (c.l && c.l < cut) continue; // not scheduled in the last two years
      }
      cands.push(id);
      let d = 0;
      for (const [t, x] of ix.vec[id]) { const p = profile.get(t); if (p) d += p * x; }
      d /= pn;
      if (d > 0) { sim.set(id, d); if (d > maxSim) maxSim = d; }
    }
    // the student's home subjects: what the plan leans on, plus the degree's main subjects
    const mySubs = new Set([...mine].filter(([, w]) => w >= 0.12 * wsum).map(([s]) => s));
    [...degSubs].sort((a, b) => b[1] - a[1]).slice(0, 2).forEach(([s]) => mySubs.add(s));

    X = {
      an, ev, pick: F.target, hidN: hid.length, ix, first, firstDone, inPlan, hidden, blocked, below, open, tgt, T, year,
      weights, profile, pn, mine, wsum, items, required, relevant, needed, alts, free, degSubs, prereqFor, minors, cands, sim, maxSim, mySubs, cache: new Map(),
    };
    return X;
  }

  // ---------------------------------------------------------------- scoring one course
  function readiness(id, x) {
    const c = A.course(id);
    if (!c.prereq) return { v: 1, none: true };
    const st = A.preStatus(c.prereq, x.T, x.first, c.concurrentOk);
    if (st === 2) return { v: 1, ok: true };
    if (st === 1) return { v: 0.7, text: 'Prerequisite in the same term' };
    if (A.preStatus(c.prereq, 99, x.first, c.concurrentOk) === 2) return { v: 0.55, text: 'Prerequisites come later in your plan' };
    return { v: 0.25, text: 'Needs ' + A.describeUnmet(c.prereq, 99, x.first, c.concurrentOk, 2) + ' first' };
  }

  function score(id) {
    const x = ctx();
    const hit = x.cache.get(id);
    if (hit) return hit;
    const c = A.course(id);
    const sub = subOf(id);
    // requirement fit: the best open requirement it counts toward, more if it counts in several places
    const hits = x.items.filter((m) => m.ids.has(id));
    let best = null;
    for (const m of hits) if (!best || m.fit > best.fit) best = m;
    const scopes = new Set(hits.map((m) => m.r.scope));
    let fit = best ? Math.min(1.3, best.fit + 0.15 * (scopes.size - 1) + (hits.some((m) => m.r.it.shared) && hits.length > 1 ? 0.08 : 0)) : (x.free ? 0.12 : 0);
    const pf = x.prereqFor.get(id);
    if (pf) fit = Math.max(fit, pf.strong ? 0.85 : 0.55);
    const kind = best ? best.kind : (pf ? 'prereq' : (x.free ? 'free' : 'none'));
    const ready = readiness(id, x);
    const unlocks = (x.ix.unlocks[id] || []).filter((u) => x.needed.has(u) && !x.inPlan.has(u));
    const si = x.tgt ? A.seasonIssue(id, x.tgt.s, x.tgt.on) : null;
    const L = lvlOf(id) || 1;
    const levelFit = L >= 5 ? 0.15 : Math.max(0, 1 - Math.abs(L - (1 + x.year)) * 0.35);
    const subj = Math.min(1, ((x.mine.get(sub) || 0) / (x.wsum || 1)) * 2.5) * 0.7 + (x.degSubs.has(sub) ? 0.3 : 0);
    let minor = null;
    for (const m of x.minors) if (m.ids.has(id) && (!minor || m.close > minor.close)) minor = m;
    const minorS = minor ? 0.35 + 0.65 * minor.close : 0;
    const pop = Math.min(1, Math.log2(1 + (x.ix.listed[id] || 0)) / 4);
    const simN = x.maxSim ? (x.sim.get(id) || 0) / x.maxSim : 0;
    const reg = regularity(id);
    const generic = kind !== 'required' && GENERIC.test(c.title);
    const alt = (kind === 'free' || kind === 'none') && (x.alts.has(id) || x.below.has(id));
    // a description this close to one course already planned (cosine 0.4 and up) means it mostly repeats it:
    // honors or non-major versions, older numbers. Next courses in a sequence list it as a prerequisite and are fine.
    const near = nearest(id, x);
    const redundant = near && near.cos >= 0.4 && kind !== 'required' && kind !== 'prereq' && !(c.prereq && A.flatLeaves(c.prereq).includes(near.id));
    const mult = (warns(si) ? 0.6 : 1) * (generic ? 0.45 : 1) * (alt ? 0.3 : 1) * (redundant ? (kind === 'choice' ? 0.6 : 0.35) : 1) * (ready.v < 0.3 ? 0.85 : 1);
    const total = (3 * fit + 1.8 * simN + 0.7 * ready.v + 0.6 * Math.min(1, Math.log2(1 + unlocks.length) / 3) +
      0.45 * reg + 0.45 * levelFit + 0.5 * subj + 0.9 * minorS + 0.25 * pop) * mult;
    const s = { id, sub, kind, fit, best, hits, scopes, pf, ready, unlocks, si, levelFit, subj, minor, minorS, pop, simN, reg, near, redundant, mult, total, reqKey: best ? best.r.key : '' };
    x.cache.set(id, s);
    return s;
  }

  const reqName = (r) => (r.scope === 'base' ? '' : r.title + ' · ') + (r.it.type === 'course' ? r.group.name : (r.it.label || r.group.name));
  function leftText(m) {
    const it = m.r.it;
    if (it.type === 'choose') return `${m.left} left to choose`;
    if (it.type === 'credits') return `${m.left} cr left`;
    return '';
  }
  // the planned course this one most resembles: { id, cos, w } (w favours electives the student picked)
  function nearest(id, x) {
    const v = x.ix.vec[id];
    if (!v) return null;
    let best = null;
    for (const [pid, w] of x.weights) {
      const pv = x.ix.vec[pid];
      if (!pv) continue;
      let d = 0;
      for (const [t, a] of v) { const b = pv.get(t); if (b) d += a * b; }
      if (!best || d * (0.6 + 0.4 * w) > best.w) best = { id: pid, cos: d, w: d * (0.6 + 0.4 * w) };
    }
    return best;
  }

  function reasons(s, x) {
    const out = [];
    if (s.pf) {
      const p = s.pf.list[0];
      out.push({ cls: 'need', icon: 'arrow', text: `${s.pf.strong ? 'Prerequisite' : 'Can meet the prerequisite'} for ${p.e.c} (${p.label})${s.pf.list.length > 1 ? ` +${s.pf.list.length - 1}` : ''}` });
    }
    if (s.best) {
      const m = s.best;
      out.push({ cls: 'need', icon: 'reqs', text: m.kind === 'required' ? `Required · ${reqName(m.r)}` : `${reqName(m.r)} · ${leftText(m)}` });
      const others = [...s.scopes].filter((sc) => sc !== m.r.scope).map((sc) => (sc === 'base' ? 'a core degree requirement' : s.hits.find((h) => h.r.scope === sc).r.title));
      if (others.length) out.push({ cls: 'need', icon: 'plus', text: 'Also counts toward ' + others.join(', ') });
    }
    if (s.minor) out.push({ cls: 'need', icon: 'reqs', text: `${s.minor.mn.degree || 'Minor in ' + s.minor.mn.name}: ${s.minor.n} of your courses count` });
    if (s.redundant) out.push({ cls: 'warn', icon: 'alert', text: `Overlaps ${s.near.id} in your plan` });
    else if (s.simN >= 0.25 && s.near && s.near.w >= 0.12) out.push({ cls: '', icon: 'spark', text: `Similar to ${s.near.id} ${A.course(s.near.id).title}` });
    if (s.unlocks.length) {
      const n = s.unlocks.length;
      out.push({ cls: '', icon: 'arrow', text: `Prerequisite for ${n} needed: ${s.unlocks.slice(0, 2).join(', ')}${n > 2 ? '…' : ''}` });
    }
    if (s.ready.text) out.push({ cls: 'warn', icon: 'alert', text: s.ready.text });
    else if (s.ready.ok) out.push({ cls: 'ok', icon: 'check', text: 'Prerequisites met' + (x.tgt ? ' by ' + x.tgt.label : '') });
    else if (s.ready.none && out.length < 3) out.push({ cls: 'ok', icon: 'check', text: 'No prerequisites' });
    if (warns(s.si)) out.push({ cls: 'warn', icon: 'alert', text: `Not usually offered in ${A.SEASONS[x.tgt.s]}` });
    if (!out.some((r) => r.cls === 'need') && s.kind === 'free') out.unshift({ cls: '', icon: 'reqs', text: 'Free elective' });
    // warnings always show; the rest fill what room is left, most important first
    const warn = out.filter((r) => r.cls === 'warn');
    const rest = out.filter((r) => r.cls !== 'warn').slice(0, Math.max(2, 4 - warn.length));
    return out.filter((r) => warn.includes(r) || rest.includes(r));
  }

  // ---------------------------------------------------------------- ranking the feed
  const SEGS = [
    { id: 'top', label: 'For you', decay: 0.85, keep: (s) => s.kind !== 'required', val: (s) => s.total },
    { id: 'reqs', label: 'Requirements', decay: 0.97, keep: (s) => s.kind === 'required' || s.kind === 'choice' || s.kind === 'prereq', val: (s) => s.total + (s.kind === 'required' ? 0.6 : 0) },
    { id: 'like', label: 'Similar', decay: 0.9, keep: (s) => s.kind !== 'required' && s.simN >= 0.12, val: (s) => (2.6 * s.simN + 0.6 * s.subj + 0.5 * s.ready.v + 0.8 * Math.min(1, s.fit) + 0.3 * s.reg + 0.2 * s.levelFit) * s.mult },
    { id: 'explore', label: 'Explore', decay: 0.7, keep: (s, x) => s.kind !== 'required' && !x.mySubs.has(s.sub), val: (s) => (1.4 * s.simN + 1.1 * s.minorS + 0.6 * s.pop + 0.5 * s.ready.v + 0.4 * s.levelFit + 0.4 * s.reg + 0.6 * Math.min(1, s.fit)) * s.mult },
  ];
  // Greedy re-rank so the feed does not run one subject or one requirement for twenty cards in a row,
  // and only one of a set of courses that cannot both earn credit (cross-listings, honors versions) appears.
  function diversify(list, decay, n, home) {
    const pool = list.slice(0, 500);
    const homeDecay = Math.max(decay, 0.95); // the student's own subjects may repeat more often
    const out = [];
    const bySub = new Map();
    const byReq = new Map();
    const seen = new Set();
    while (out.length < n && pool.length) {
      let bi = 0;
      let bv = -Infinity;
      for (let i = 0; i < pool.length; i++) {
        const s = pool[i];
        if (s.v < bv) break; // sorted, and the penalties only lower a score: nothing later can win
        const v = s.v * Math.pow(home.has(s.sub) ? homeDecay : decay, bySub.get(s.sub) || 0) * (s.req ? Math.pow(0.8, byReq.get(s.req) || 0) : 1);
        if (v > bv) { bv = v; bi = i; }
      }
      const s = pool.splice(bi, 1)[0];
      if (s.twins && [...s.twins].some((t) => seen.has(t))) continue;
      seen.add(s.id);
      out.push(s.id);
      bySub.set(s.sub, (bySub.get(s.sub) || 0) + 1);
      if (s.req) byReq.set(s.req, (byReq.get(s.req) || 0) + 1);
    }
    return out;
  }
  function rank(seg) {
    const x = ctx();
    const list = [];
    for (const id of x.cands) {
      const s = score(id);
      if (seg.keep(s, x)) list.push({ id, v: seg.val(s), sub: s.sub, req: s.reqKey, twins: x.ix.excl[id] });
    }
    list.sort((a, b) => b.v - a.v);
    return diversify(list, seg.decay, 240, x.mySubs);
  }

  // ---------------------------------------------------------------- the feed view
  const PAGE = 12;
  const planSig = () => [...A.an.first.keys()].sort().join(',');
  const feedKey = () => {
    const p = A.plan;
    return [p.id, p.degreeId, p.conc.join('+'), (p.minors || []).map((m) => m.id + ':' + (m.conc || []).join('+')).join(','), F.seg, F.target].join('|');
  };

  function cardHtml(id) {
    const x = ctx();
    const s = score(id);
    const c = A.course(id);
    const why = reasons(s, x);
    return `<article class="ds-card" data-ds-open="${esc(id)}">${A.chip(id, { wide: true })}` +
      (why.length ? `<ul class="ds-why">${why.map((r) => `<li class="${r.cls}">${ic(r.icon)}<span>${esc(r.text)}</span></li>`).join('')}</ul>` : '') +
      (c.desc ? `<p class="ds-desc">${esc(c.desc)}</p>` : '') +
      '<div class="ds-acts">' +
      (x.tgt ? `<button class="btn" data-ds-addto="${esc(id)}">${ic('plus')}Add to ${esc(x.tgt.label)}</button>` : '') +
      `<button class="linkbtn" data-ds-hide="${esc(id)}" title="Hide it and show fewer like it">Not interested</button></div></article>`;
  }

  function renderFeed(panel) {
    const x = ctx();
    const plan = A.plan;
    const deg = A.degree();
    const seg = SEGS.find((g) => g.id === F.seg) || SEGS[0];
    const key = feedKey();
    const sig = planSig();
    // the order holds still while the student works through it; a changed plan offers a refresh instead
    if (!F.order || F.key !== key) { F.order = rank(seg); F.key = key; F.sig = sig; F.shown = PAGE; }
    F.ids = F.order.filter((id) => !x.inPlan.has(id) && !x.hidden.has(id) && !x.blocked.has(id));
    F.shown = Math.max(PAGE, Math.min(F.shown, F.ids.length));

    const conc = deg && deg.concentrations;
    let html = '<div class="ds-tools">' +
      `<div class="ds-seg" role="tablist" aria-label="Kind of recommendation">${SEGS.map((g) => `<button role="tab" data-ds-seg="${g.id}" aria-selected="${g.id === seg.id}">${esc(g.label)}</button>`).join('')}</div>` +
      (x.open.length ? `<label class="ds-for">For <select id="dsTarget" class="ds-sel">${x.open.map((s) => `<option value="${s.key}"${x.tgt && x.tgt.key === s.key ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}<option value="any"${x.tgt ? '' : ' selected'}>Any term</option></select></label>` : '') +
      '</div>';
    if (!deg && !x.inPlan.size) {
      panel.innerHTML = html + '<p class="ds-empty">Choose a degree or add courses to get suggestions.</p>';
      return;
    }
    if (conc && conc.required && plan.conc.length < conc.pick) {
      html += `<div class="ds-banner">${ic('info')}<span>Choose your ${esc(conc.label.toLowerCase())}${conc.pick > 1 ? 's' : ''} under Requirements.</span></div>`;
    }
    const missing = x.items.filter((m) => m.kind === 'required').length;
    if (seg.id === 'top' && missing) {
      html += `<div class="ds-banner">${ic('info')}<span>${plural(missing, 'required course')} not planned yet.</span><button class="btn" data-act="auto">Auto-place</button></div>`;
    }
    if (F.sig !== sig) html += `<div class="ds-stale"><button data-ds-refresh>${ic('refresh')}Refresh picks</button></div>`;
    if (!F.ids.length) {
      const why = {
        reqs: deg ? 'Every requirement is planned.' : 'Choose a degree first.',
        like: 'Add courses you like first.',
        explore: 'Nothing yet.',
        top: 'Nothing yet.',
      }[seg.id];
      html += `<p class="ds-empty">${esc(why)}</p>`;
    } else {
      html += `<div class="ds-feed">${F.ids.slice(0, F.shown).map(cardHtml).join('')}</div>` +
        (F.shown < F.ids.length ? '<div class="ds-sentinel hint">Loading more…</div>' : '<p class="ds-end hint">End of list</p>');
    }
    if (x.hidden.size) html += `<p class="ds-end hint">${x.hidden.size} hidden · <button class="linkbtn" data-ds-unhide>Show</button></p>`;
    panel.innerHTML = html;
    requestAnimationFrame(fill);
  }

  // infinite scroll: add the next page whenever the end of the feed comes within reach
  function nearEnd() {
    const panel = $('#panel');
    const s = panel && $('.ds-sentinel', panel);
    return !!s && s.getBoundingClientRect().top < panel.getBoundingClientRect().bottom + 600;
  }
  function fill() { if (nearEnd()) { more(); requestAnimationFrame(fill); } }
  function more() {
    const panel = $('#panel');
    const feed = $('.ds-feed', panel);
    const s = $('.ds-sentinel', panel);
    if (!feed || !s) return;
    const from = F.shown;
    F.shown = Math.min(F.ids.length, F.shown + PAGE);
    feed.insertAdjacentHTML('beforeend', F.ids.slice(from, F.shown).map(cardHtml).join(''));
    if (F.shown >= F.ids.length) s.outerHTML = '<p class="ds-end hint">End of list</p>';
  }
  document.addEventListener('scroll', (ev) => { if (A && ev.target.id === 'panel' && A.ui.tab === 'foryou') fill(); }, true);

  // ---------------------------------------------------------------- the search view
  const DEFAULTS = { q: '', drawer: false, sort: 'match', subjects: [], levels: [], credits: [], seasons: [], regular: false, attrs: [], req: '', prereq: 'any', hidePlanned: false, recent: false };
  const S = { ...JSON.parse(JSON.stringify(DEFAULTS)), limit: 50 };
  const LEVELS = [['1', '1000'], ['2', '2000'], ['3', '3000'], ['4', '4000'], ['G', 'Graduate']];
  const CREDITS = [['1', 'Under 2'], ['2', '2'], ['3', '3'], ['4', '4+']];
  const SEASON_PILLS = [['0', 'Fall'], ['1', 'Spring'], ['2', 'Summer']];
  const PREREQ = [['any', 'Any'], ['plan', 'Met by my plan'], ['now', 'Met by courses taken'], ['none', 'None']];
  const SORTS = [['match', 'Best match'], ['fit', 'Best fit for my plan'], ['number', 'Course number'], ['offered', 'Most often offered']];
  const levelKey = (id) => { const L = lvlOf(id); return L >= 5 ? 'G' : String(Math.max(1, L)); };
  const creditKey = (cr) => (cr >= 4 ? '4' : cr >= 3 ? '3' : cr >= 2 ? '2' : '1');

  function parseQuery(q) {
    const raw = q.trim();
    const up = raw.toUpperCase().replace(/\s+/g, ' ');
    const P = { raw, key: up.replace(/ /g, ''), phrase: raw.toLowerCase(), re: null, words: [] };
    const m = up.match(/^([A-Z]{2,4}) ?(\d[\dX]{0,3}[A-Z]?)$/);
    if (m && m[2].includes('X')) P.re = new RegExp('^' + m[1] + ' ' + m[2].replace(/X/g, '\\d') + (m[2].length === 4 ? '[A-Z]?$' : ''));
    const lv = up.match(/^(\d)XXX$/);
    if (lv) P.re = new RegExp(' ' + lv[1] + '\\d{3}');
    P.words = raw.toLowerCase().split(/\s+/).filter(Boolean).map((w) => ({ w, alt: w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : null }));
    return P;
  }
  const atWord = (s, i) => i === 0 || /[^a-z0-9]/.test(s[i - 1]);
  function matchScore(id, P) {
    if (P.re) return P.re.test(id) ? { s: 100, snip: -1 } : null;
    const key = id.replace(' ', '');
    if (P.key.length >= 2 && key.startsWith(P.key)) return { s: 100 - key.length * 0.1, snip: -1 };
    if (P.key.length >= 3 && /\d/.test(P.key) && key.includes(P.key)) return { s: 80, snip: -1 };
    const c = A.CAT.courses[id];
    const t = c.t.toLowerCase();
    const d = (c.d || '').toLowerCase();
    const sub = subOf(id);
    const sn = (SUBJECTS[sub] || '').toLowerCase();
    let s = 0;
    let snip = -1;
    for (const { w, alt } of P.words) {
      const find = (str) => { const i = str.indexOf(w); return i >= 0 || !alt ? i : str.indexOf(alt); };
      const ti = find(t);
      if (ti >= 0) { s += atWord(t, ti) ? 6 : 3; continue; }
      if (w.toUpperCase() === sub) { s += 4; continue; }
      if (sn && w.length > 2 && find(sn) >= 0) { s += 3; continue; }
      const di = find(d);
      if (di < 0) return null; // every word has to match somewhere
      s += atWord(d, di) ? 1.6 : 0.8;
      if (snip < 0) snip = di;
    }
    if (P.words.length > 1) { if (t.includes(P.phrase)) s += 6; else if (d.includes(P.phrase)) s += 2.5; }
    if (lvlOf(id) >= 5) s -= 2; // on a topic search, undergraduate courses come before graduate ones
    return { s, snip };
  }
  function highlight(text, words) {
    const list = words.map((x) => x.w).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!list.length) return esc(text);
    const re = new RegExp(list.join('|'), 'gi');
    let out = '';
    let at = 0;
    for (const m of text.matchAll(re)) { out += esc(text.slice(at, m.index)) + '<mark>' + esc(m[0]) + '</mark>'; at = m.index + m[0].length; }
    return out + esc(text.slice(at));
  }
  function snippet(id, pos, words) {
    const d = A.CAT.courses[id].d || '';
    let a = Math.max(0, pos - 60);
    let b = Math.min(d.length, pos + 100);
    if (a > 0) { const sp = d.indexOf(' ', a); if (sp > 0 && sp < pos) a = sp + 1; }
    if (b < d.length) { const sp = d.lastIndexOf(' ', b); if (sp > pos) b = sp; }
    return (a > 0 ? '…' : '') + highlight(d.slice(a, b), words) + (b < d.length ? '…' : '');
  }

  function reqSetFor(x) {
    if (!x.ev || !S.req) return null;
    if (S.req === 'open') return x.relevant;
    const r = x.ev.byKey[S.req];
    return r ? matchSet(r.it) : null;
  }
  function passes(x) {
    const C = A.CAT.courses;
    const subs = new Set(S.subjects);
    const levels = new Set(S.levels);
    const creds = new Set(S.credits);
    const seas = S.seasons.map(Number);
    const reqSet = reqSetFor(x);
    const cut = recentCut();
    return (id) => {
      const c = C[id];
      if (subs.size && !subs.has(subOf(id))) return false;
      if (levels.size && !levels.has(levelKey(id))) return false;
      if (creds.size && !creds.has(creditKey(c.c))) return false;
      if (seas.length && !seas.some((k) => offeredIn(id, k))) return false;
      if (S.regular && !(seas.length ? seas : [0, 1]).some((k) => A.TC[k] && c.o[k] / A.TC[k] >= 0.5)) return false;
      if (S.recent && (ran(c)[0] + ran(c)[1] + ran(c)[2] === 0 || (c.l && c.l < cut))) return false;
      if (S.attrs.length && !S.attrs.some((a) => (c.f || '').includes(a))) return false;
      if (reqSet && !reqSet.has(id)) return false;
      if (S.hidePlanned && x.inPlan.has(id)) return false;
      if (S.prereq !== 'any') {
        const cc = A.course(id);
        if (S.prereq === 'none') { if (cc.prereq) return false; } else if (cc.prereq && A.preStatus(cc.prereq, 99, S.prereq === 'now' ? x.firstDone : x.first, cc.concurrentOk) < 2) return false;
      }
      return true;
    };
  }
  function runSearch() {
    const x = ctx();
    const q = S.q.trim();
    const P = q ? parseQuery(q) : null;
    const ok = passes(x);
    const hits = [];
    for (const id of index().ids) {
      if (!ok(id)) continue;
      if (!P) { hits.push({ id, s: 0, snip: -1 }); continue; }
      const m = matchScore(id, P);
      if (m) hits.push({ id, s: m.s, snip: m.snip });
    }
    const sort = S.sort === 'match' && !P ? 'number' : S.sort;
    const byNum = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    if (sort === 'match') hits.sort((a, b) => b.s - a.s || regularity(b.id) - regularity(a.id) || byNum(a, b));
    else if (sort === 'offered') hits.sort((a, b) => regularity(b.id) - regularity(a.id) || byNum(a, b));
    else if (sort === 'fit') {
      for (const h of hits) h.f = x.inPlan.has(h.id) ? -1 : score(h.id).total;
      hits.sort((a, b) => b.f - a.f || byNum(a, b));
    } else hits.sort(byNum);
    return { hits, P };
  }

  function seasonsHtml(id) {
    const c = A.CAT.courses[id];
    const o = ran(c);
    const lbl = ['F', 'Sp', 'Su'];
    return `<span class="ds-sea" title="${esc(A.offeringSummary(id))}">${lbl.map((l, k) => {
      const r = A.TC[k] ? o[k] / A.TC[k] : 0;
      return `<i class="${r >= 0.5 ? 'on' : r > 0 ? 'some' : 'off'}">${l}</i>`;
    }).join('')}${c.ol ? '<i class="ol">Online</i>' : ''}</span>`;
  }
  function hitHtml(h, x, P) {
    const id = h.id;
    const c = A.CAT.courses[id];
    const cc = A.course(id);
    const meta = [seasonsHtml(id)];
    const fits = x.items.filter((m) => m.ids.has(id));
    if (fits.length) meta.push(`<span class="fit" title="${esc(fits.map((m) => reqName(m.r)).join('\n'))}">${ic('reqs')}${esc(reqName(fits[0].r))}${fits.length > 1 ? ` +${fits.length - 1}` : ''}</span>`);
    if (cc.prereq && !x.inPlan.has(id)) {
      const st = A.preStatus(cc.prereq, 99, x.first, cc.concurrentOk);
      meta.push(st === 2 ? '<span class="ok">Prereqs in plan</span>'
        : `<span class="warn" title="${esc('Needs ' + A.describeUnmet(cc.prereq, 99, x.first, cc.concurrentOk, 2))}">Needs prereqs</span>`);
    }
    if (x.blocked.has(id)) meta.push(`<span class="bad">No credit with ${esc(x.blocked.get(id))}</span>`);
    for (const a of c.f || '') if (ATTRS[a]) meta.push(`<span>${esc(ATTRS[a])}</span>`);
    return `<div class="ds-hit" data-ds-open="${esc(id)}">${A.chip(id, { wide: true })}<div class="ds-meta">${meta.join('')}</div>` +
      (h.snip >= 0 && P ? `<div class="ds-snip">${snippet(id, h.snip, P.words)}</div>` : '') + '</div>';
  }

  // filters in effect, as removable chips: [label, what to clear]
  function activeList(x) {
    const out = [];
    const r = x.ev && S.req && (S.req === 'open' ? { label: 'Open requirement' } : x.ev.byKey[S.req]);
    if (r) out.push([S.req === 'open' ? r.label : reqName(r), 'req']);
    for (const s of S.subjects) out.push([s, 'subjects|' + s]);
    for (const l of S.levels) out.push([(LEVELS.find((y) => y[0] === l) || [])[1] + (l === 'G' ? '' : '-level'), 'levels|' + l]);
    for (const c of S.credits) out.push([(CREDITS.find((y) => y[0] === c) || [])[1] + ' cr', 'credits|' + c]);
    for (const k of S.seasons) out.push(['Offered ' + A.SEASONS[k], 'seasons|' + k]);
    if (S.regular) out.push(['Offered most terms', 'regular']);
    for (const a of S.attrs) out.push([ATTRS[a], 'attrs|' + a]);
    if (S.prereq !== 'any') out.push(['Prerequisites: ' + (PREREQ.find((y) => y[0] === S.prereq) || [])[1].toLowerCase(), 'prereq']);
    if (S.hidePlanned) out.push(['Not in my plan', 'hidePlanned']);
    if (S.recent) out.push(['Recently offered', 'recent']);
    return out;
  }
  const pills = (field, list) => `<div class="ds-pills">${list.map(([v, l]) => `<button data-ds-tog="${field}|${esc(v)}" aria-pressed="${S[field].includes(v)}">${esc(l)}</button>`).join('')}</div>`;
  const check = (field, label) => `<label class="ds-check"><input type="checkbox" data-ds-chk="${field}"${S[field] ? ' checked' : ''}>${esc(label)}</label>`;

  function filtersHtml(x) {
    let req = '';
    if (x.ev) {
      const groups = new Map();
      for (const r of x.ev.items) {
        if (isFree(r.it)) continue;
        if (!groups.has(r.title)) groups.set(r.title, []);
        groups.get(r.title).push(r);
      }
      req = '<div class="ds-f"><span class="ds-fl">Counts toward</span>' +
        `<select class="ds-sel" data-ds-f="req"><option value="">Anything</option><option value="open"${S.req === 'open' ? ' selected' : ''}>Any open requirement</option>` +
        [...groups].map(([title, list]) => `<optgroup label="${esc(title)}">${list.map((r) => `<option value="${esc(r.key)}"${S.req === r.key ? ' selected' : ''}>${esc((r.it.type === 'course' ? r.group.name + ': ' + r.it.course : r.group.name + ': ' + (r.it.label || 'Choose')) + (r.status === 'done' ? ' (met)' : ''))}</option>`).join('')}</optgroup>`).join('') +
        '</select></div>';
    }
    // subjects: the degree's own subjects first, then anything chosen, then a picker for the rest
    const top = [...x.degSubs].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([s]) => s);
    const shown = [...new Set([...top, ...S.subjects])];
    const all = [...new Set(index().ids.map(subOf))].sort();
    return '<div class="ds-filters">' + req +
      `<div class="ds-f"><span class="ds-fl">Subject</span>${shown.length ? pills('subjects', shown.map((s) => [s, s])) : ''}` +
      `<select class="ds-sel" data-ds-f="addsub" aria-label="Add a subject"><option value="">${shown.length ? 'Another subject…' : 'Any subject…'}</option>${all.filter((s) => !shown.includes(s)).map((s) => `<option value="${s}">${esc(s + (SUBJECTS[s] ? ' · ' + SUBJECTS[s] : ''))}</option>`).join('')}</select></div>` +
      `<div class="ds-f"><span class="ds-fl">Level</span>${pills('levels', LEVELS)}</div>` +
      `<div class="ds-f"><span class="ds-fl">Credit hours</span>${pills('credits', CREDITS)}</div>` +
      `<div class="ds-f"><span class="ds-fl">Offered in</span>${pills('seasons', SEASON_PILLS)}${check('regular', 'Most terms')}</div>` +
      `<div class="ds-f"><span class="ds-fl">Core area</span>${pills('attrs', Object.entries(ATTRS))}</div>` +
      `<div class="ds-f"><span class="ds-fl">Prerequisites</span><select class="ds-sel" data-ds-f="prereq">${PREREQ.map(([v, l]) => `<option value="${v}"${S.prereq === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>` +
      `<div class="ds-f"><span class="ds-fl">Show</span>${check('hidePlanned', 'Not in my plan')}${check('recent', 'Offered in the last 2 years')}</div>` +
      '<button class="linkbtn" data-ds-reset>Clear filters</button></div>';
  }

  function renderSearch(panel) {
    const x = ctx();
    const act = activeList(x);
    panel.innerHTML =
      `<div class="ds-q">${ic('search')}<input id="dsQuery" type="search" placeholder="Number, title or topic" value="${esc(S.q)}" autocomplete="off" spellcheck="false" aria-label="Search courses"></div>` +
      '<div class="ds-bar">' +
      `<button class="ds-tbtn" data-ds-drawer aria-expanded="${S.drawer}">${ic('filter')}Filters${act.length ? `<span class="n">${act.length}</span>` : ''}</button>` +
      `<select class="ds-sel" data-ds-f="sort" aria-label="Sort results">${SORTS.map(([v, l]) => `<option value="${v}"${S.sort === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>` +
      '<span class="count" id="dsCount"></span></div>' +
      (S.drawer ? filtersHtml(x) : '') +
      (!S.drawer && act.length ? `<div class="ds-active">${act.map(([l, k]) => `<button data-ds-clear="${esc(k)}" title="Remove">${esc(l)}${ic('x')}</button>`).join('')}</div>` : '') +
      '<div class="results" id="dsResults"></div>';
    refreshResults();
  }
  function refreshResults() {
    const box = $('#dsResults');
    if (!box) return;
    const x = ctx();
    const q = S.q.trim();
    const anyFilter = activeList(x).length > 0;
    const count = $('#dsCount');
    if (!q && !anyFilter) {
      if (count) count.textContent = '';
      box.innerHTML = '<div class="hint">Search, or open Filters to browse.</div>';
      return;
    }
    const { hits, P } = runSearch();
    if (count) count.textContent = hits.length ? plural(hits.length, 'course').replace(/^(\d{4,})/, (n) => Number(n).toLocaleString()) : '';
    let html = hits.slice(0, S.limit).map((h) => hitHtml(h, x, P)).join('');
    if (hits.length > S.limit) html += `<button class="more" data-ds-more>Show ${Math.min(50, hits.length - S.limit)} more</button>`;
    if (!hits.length) html += '<div class="hint">No matches.</div>';
    if (q) {
      const up = q.toUpperCase().replace(/^([A-Z]{2,4})\s*(\d{4}[A-Z]?)$/, '$1 $2');
      const id = A.ID_RE.test(up) ? up : q;
      if (!hits.some((h) => h.id === id) && !A.CAT.courses[id]) html += `<button class="more" data-custom="${esc(id)}">+ Add “${esc(id)}” as a placeholder</button>`;
    }
    box.innerHTML = html;
  }
  const focusQuery = () => { const q = $('#dsQuery'); if (q) q.focus(); };

  // ---------------------------------------------------------------- rendering entry point and events
  let lastView = '';
  function owns(view) {
    const o = !!A && (view === 'search' || view === 'foryou');
    if (!o) lastView = '';
    return o;
  }
  function render(view, panel) {
    const top = view === lastView && !F.toTop ? panel.scrollTop : 0;
    const a = document.activeElement;
    const caret = a && a.id === 'dsQuery' ? [a.selectionStart, a.selectionEnd] : null;
    F.toTop = false;
    if (view === 'search') renderSearch(panel); else renderFeed(panel);
    panel.scrollTop = top;
    if (caret) { const q = $('#dsQuery'); if (q) { q.focus({ preventScroll: true }); try { q.setSelectionRange(caret[0], caret[1]); } catch { /* type=search */ } } }
    lastView = view;
  }
  const rerender = () => A.renderPanel();

  document.addEventListener('click', (ev) => {
    const t = ev.target;
    if (!A || !t.closest) return;
    const b = t.closest('[data-ds-tog],[data-ds-clear],[data-ds-drawer],[data-ds-reset],[data-ds-more],[data-ds-seg],[data-ds-addto],[data-ds-hide],[data-ds-unhide],[data-ds-refresh]');
    if (b) {
      const d = b.dataset;
      if (d.dsTog) {
        const [f, v] = d.dsTog.split('|');
        S[f] = S[f].includes(v) ? S[f].filter((y) => y !== v) : [...S[f], v];
        S.limit = 50; return rerender();
      }
      if (d.dsClear) {
        const [f, v] = d.dsClear.split('|');
        S[f] = Array.isArray(S[f]) ? S[f].filter((y) => y !== v) : JSON.parse(JSON.stringify(DEFAULTS[f]));
        S.limit = 50; return rerender();
      }
      if (b.hasAttribute('data-ds-drawer')) { S.drawer = !S.drawer; return rerender(); }
      if (b.hasAttribute('data-ds-reset')) { Object.assign(S, JSON.parse(JSON.stringify({ ...DEFAULTS, q: S.q, drawer: S.drawer, sort: S.sort })), { limit: 50 }); return rerender(); }
      if (b.hasAttribute('data-ds-more')) { S.limit += 50; return refreshResults(); }
      if (d.dsSeg) { F.seg = d.dsSeg; F.order = null; F.toTop = true; return rerender(); }
      if (b.hasAttribute('data-ds-refresh')) { F.order = null; F.toTop = true; return rerender(); }
      if (d.dsAddto) {
        const x = ctx();
        if (!x.tgt) return;
        A.addCourse(d.dsAddto, x.tgt.key);
        return A.toast(`${d.dsAddto} added to ${x.tgt.label}`);
      }
      if (d.dsHide) {
        const id = d.dsHide;
        A.mutate(() => { A.plan.recHidden = [...new Set([...(A.plan.recHidden || []), id])]; });
        return A.toast(`${id} hidden (Ctrl+Z to undo)`);
      }
      if (b.hasAttribute('data-ds-unhide')) return A.mutate(() => { delete A.plan.recHidden; });
      return;
    }
    const view = t.closest('[data-view="search"]');
    if (view) { setTimeout(focusQuery, 0); return; }
    // the rest of a result or card opens the course, like its chip does
    const open = t.closest('[data-ds-open]');
    if (open && !t.closest('.chip, button, a, input, select, label')) {
      const p = A.an.firstPlaced.get(open.dataset.dsOpen);
      A.openCourse(open.dataset.dsOpen, p ? p.e.u : null);
    }
  });
  document.addEventListener('input', (ev) => {
    if (!A || ev.target.id !== 'dsQuery') return;
    S.q = ev.target.value; S.limit = 50;
    refreshResults();
  });
  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!A || !t.dataset) return;
    if (t.dataset.dsF) {
      const f = t.dataset.dsF;
      if (f === 'addsub') { if (t.value && !S.subjects.includes(t.value)) S.subjects.push(t.value); } else S[f] = t.value;
      S.limit = 50; return rerender();
    }
    if (t.dataset.dsChk) { S[t.dataset.dsChk] = t.checked; S.limit = 50; return rerender(); }
    if (t.id === 'dsTarget') { F.target = t.value; F.order = null; return rerender(); }
  });
  document.addEventListener('keydown', (ev) => {
    if (!A || !(ev.ctrlKey || ev.metaKey) || !ev.shiftKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === 'x') { ev.preventDefault(); A.ui.tab = ''; A.showView('foryou'); }
    if (k === 'f') setTimeout(focusQuery, 0); // app.js opens the view; the box gets focus once it exists
  });

  window.GT_DISCOVER = {
    init(api) {
      A = api;
      Object.assign(A.ICONS, {
        spark: '<path d="M8 2.2l1.5 4.3 4.3 1.5-4.3 1.5L8 13.8 6.5 9.5 2.2 8l4.3-1.5z"/>',
        filter: '<path d="M2.5 3.5h11L9.2 8.6v4.2l-2.4-1.1V8.6z"/>',
        refresh: '<path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.8"/><path d="M13.2 2.8v2.9h-2.9"/>',
      });
      if (!A.VIEWS.some((v) => v.id === 'foryou')) A.VIEWS.push({ id: 'foryou', label: 'Recommended', icon: 'spark', key: 'Ctrl+Shift+X' });
    },
    owns,
    render,
  };
})();
