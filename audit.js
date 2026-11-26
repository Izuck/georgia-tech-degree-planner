// Reads a DegreeWorks degree audit: the PDF from "Save as PDF", or text copied from the audit page.
// Nothing here stores or sends anything, and the student name and ID are dropped while reading.
//
// The PDF is read as a layout, not as loose text. DegreeWorks draws every audit from one template:
// each requirement is a row with a coloured status icon, a label, and a table of the classes applied
// to it, and sub-requirements are indented under their parent. Reading positions, fonts and icon
// colours gives the real requirement tree and the real status of every line, for any major.
// Pasted text carries none of that, so it goes through a simpler line-by-line reader.
//
//   GTAudit.readPdf(arrayBuffer)   -> Promise<{ text, audit }>
//   GTAudit.extractPdf(arrayBuffer) -> Promise<layout>          { items[], marks[], pages }
//   GTAudit.extractPdfText(arrayBuffer) -> Promise<string>
//   GTAudit.parseAudit(textOrLayout) -> audit
//   GTAudit.parseRule(text) -> rule | null
//
// audit = {
//   format: 'pdf' | 'text',
//   degree, date, classification, gpa, catalog, required, applied,   summary of the header and degree block
//   info: { level, classification, major, program, college, ... },   every labelled value in the header
//   blocks: [{ title, kind, status, catalog, gpa, creditsRequired, creditsApplied, remarks[], includes[],
//              requirements: [node] }],
//     node = { label, depth, status, courses[], applied[], needed, rule, notes[], children: [node] }
//     status = 'complete' | 'in-progress' | 'incomplete' | 'nearly-complete' | 'unknown'
//   sections: [{ title, kind, creditsApplied, classesApplied, courses[], rows[], text[] }],
//     kind = 'fallthrough' | 'in-progress' | 'insufficient' | 'not-counted' | 'exceptions' | 'notes' | 'other'
//   courses: [{ id, title, credits, season, year, grade, transfer, inProgress, repeated, src, sec, label, block }],
//   needed: [string],                                                 one readable line per unmet requirement
//   neededList: [{ block, path[], label, text, kind, rule, options[] }],   kind = 'rule' | 'text' | 'see' | 'notice' | 'status'
//   counts: { complete, inProgress, incomplete, nearlyComplete },
//   flags: { noConcentration }, warnings: [string]
// }
// rule = { type: 'courses', count, unit: 'classes' | 'credits', courses[], op: 'or' | 'and', except[], title, attribute, qualifier }
//      | { type: 'choose', count } | { type: 'see', block } | { type: 'credits', count }
(function (root) {
  'use strict';

  // ================================================================== PDF layout
  // Widths of the standard Helvetica faces for characters 32 to 126, in thousandths of the font size.
  // DegreeWorks sets the whole audit in these two faces, so pieces of a line can be put back together
  // knowing exactly where each one ends.
  const W_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const W_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  function textWidth(text, font) {
    const table = font && font.helv ? (font.bold ? W_BOLD : W_REG) : null;
    let w = 0;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i) - 32; w += table ? (table[c] ?? 556) : (font && font.bold ? 560 : 520); }
    return w / 1000;
  }

  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new TextDecoder('windows-1252').decode(await new Response(stream).arrayBuffer());
  }

  const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  // Walks one page's drawing instructions. Records every piece of text with its position, size,
  // weight and colour, and every painted curved shape (the status icons) with its position and colour.
  function readContent(src, page, height, fonts, out) {
    let g = { ctm: [1, 0, 0, 1, 0, 0], fill: [0, 0, 0], stroke: [0, 0, 0], font: '', size: 0, lead: 0 };
    let tm = [1, 0, 0, 1, 0, 0]; let tlm = tm;
    const stack = [];
    let ops = []; let arr = null;
    let path = null;
    const nums = (k) => ops.filter((o) => typeof o === 'number').slice(-k);
    const rgb = (v) => (v.length === 1 ? [v[0], v[0], v[0]] : v.length === 4 ? [(1 - v[0]) * (1 - v[3]), (1 - v[1]) * (1 - v[3]), (1 - v[2]) * (1 - v[3])] : v.slice(0, 3));
    const emit = (text) => {
      const m = mul(tm, g.ctm);
      const font = fonts[g.font];
      const adv = textWidth(text, font) * g.size;
      if (text && text.trim()) {
        out.items.push({
          page, x: m[4], y: height - m[5], w: adv * Math.hypot(m[0], m[1]), text,
          size: Math.round(g.size * Math.hypot(m[2], m[3]) * 10) / 10, bold: !!(font && font.bold), color: g.fill,
        });
      }
      tm = mul([1, 0, 0, 1, adv, 0], tm);
    };
    const pt = (x, y) => { if (path) path.pts.push(apply(g.ctm, x, y)); };
    const paint = (fill, stroke) => {
      if (path && path.curves && path.pts.length) {
        let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
        for (const [x, y] of path.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const at = { page, x: (x0 + x1) / 2, y: height - (y0 + y1) / 2, w: x1 - x0 };
        if (fill) out.marks.push({ ...at, color: g.fill });
        if (stroke) out.marks.push({ ...at, color: g.stroke });
      }
      path = null;
    };
    const n = src.length;
    let i = 0;
    while (i < n) {
      const ch = src[i];
      if (ch <= ' ') { i++; continue; }
      if (ch === '(') {
        let depth = 1; let s = ''; i++;
        while (i < n && depth) {
          const c = src[i];
          if (c === '\\') {
            const d = src[i + 1];
            if (d >= '0' && d <= '7') { let o = ''; i++; while (o.length < 3 && src[i] >= '0' && src[i] <= '7') o += src[i++]; s += String.fromCharCode(parseInt(o, 8)); continue; }
            if (d === '\n' || d === '\r') { i += 2; continue; }
            s += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[d] ?? d; i += 2; continue;
          }
          if (c === '(') depth++; else if (c === ')') { depth--; if (!depth) { i++; break; } }
          s += c; i++;
        }
        (arr || ops).push({ s });
        continue;
      }
      if (ch === '[') { arr = []; i++; continue; }
      if (ch === ']') { ops.push({ a: arr || [] }); arr = null; i++; continue; }
      if (ch === '%') { while (i < n && src[i] !== '\n') i++; continue; }
      if (ch === '<' || ch === '>') {
        if (src[i + 1] === ch) { i += 2; continue; }
        if (ch === '>') { i++; continue; }
        const e = src.indexOf('>', i); const hex = src.slice(i + 1, e < 0 ? n : e).replace(/\s+/g, '');
        let s = ''; for (let k = 0; k + 1 < hex.length; k += 2) s += String.fromCharCode(parseInt(hex.slice(k, k + 2), 16));
        (arr || ops).push({ s }); i = e < 0 ? n : e + 1; continue;
      }
      let j = i + 1;
      while (j < n && !/[\s[\]()<>/%]/.test(src[j])) j++;
      const tok = src.slice(i, j); i = j;
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) { (arr || ops).push(Number(tok)); continue; }
      if (tok[0] === '/') { ops.push({ n: tok.slice(1) }); continue; }
      if (arr) continue;
      switch (tok) {
        case 'q': stack.push({ ...g }); break;
        case 'Q': g = stack.pop() || g; break;
        case 'cm': { const m = nums(6); if (m.length === 6) g.ctm = mul(m, g.ctm); break; }
        case 'g': case 'rg': case 'k': case 'sc': case 'scn': { const v = nums(tok === 'g' ? 1 : tok === 'rg' ? 3 : 4); if (v.length) g.fill = rgb(v); break; }
        case 'G': case 'RG': case 'K': case 'SC': case 'SCN': { const v = nums(tok === 'G' ? 1 : tok === 'RG' ? 3 : 4); if (v.length) g.stroke = rgb(v); break; }
        case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; break;
        case 'Tf': { const f = ops.find((o) => o && o.n != null); const v = nums(1); if (f) g.font = f.n; if (v.length) g.size = v[0]; break; }
        case 'TL': { const v = nums(1); if (v.length) g.lead = v[0]; break; }
        case 'Tm': { const m = nums(6); if (m.length === 6) tm = tlm = m; break; }
        case 'Td': case 'TD': { const m = nums(2); if (m.length === 2) { if (tok === 'TD') g.lead = -m[1]; tm = tlm = mul([1, 0, 0, 1, m[0], m[1]], tlm); } break; }
        case 'T*': tm = tlm = mul([1, 0, 0, 1, 0, -g.lead], tlm); break;
        case "'": case '"': tm = tlm = mul([1, 0, 0, 1, 0, -g.lead], tlm); // then show the text, as Tj does
        // falls through
        case 'Tj': { const s = ops.filter((o) => o && o.s != null).pop(); if (s) emit(s.s); break; }
        case 'TJ': { const a = ops.filter((o) => o && o.a).pop(); if (a) emit(a.a.map((p) => (typeof p === 'number' ? (p < -250 ? ' ' : '') : p.s)).join('')); break; }
        case 'm': { const v = nums(2); path ||= { pts: [], curves: 0 }; if (v.length === 2) pt(v[0], v[1]); break; }
        case 'l': { const v = nums(2); if (v.length === 2) pt(v[0], v[1]); break; }
        case 'c': case 'v': case 'y': { const v = nums(tok === 'c' ? 6 : 4); if (path) path.curves++; for (let k = 0; k + 1 < v.length; k += 2) pt(v[k], v[k + 1]); break; }
        case 're': { const v = nums(4); path ||= { pts: [], curves: 0 }; if (v.length === 4) { pt(v[0], v[1]); pt(v[0] + v[2], v[1] + v[3]); } break; }
        case 'f': case 'F': case 'f*': paint(true, false); break;
        case 'S': case 's': paint(false, true); break;
        case 'B': case 'B*': case 'b': case 'b*': paint(true, true); break;
        case 'n': path = null; break;
        case 'BI': { const e = src.indexOf('EI', i); i = e < 0 ? n : e + 2; break; } // inline image: skip its data
        default:
      }
      ops = [];
    }
  }

  // Reads the PDF into text items and status marks. Positions are measured from the top left of the page.
  async function extractPdf(buffer) {
    const bytes = new Uint8Array(buffer);
    const raw = new TextDecoder('latin1').decode(bytes); // one character per byte, so indexes line up
    if (!raw.startsWith('%PDF')) throw new Error('not a PDF file');
    const cache = new Map();
    const obj = (num) => {
      if (!cache.has(num)) { const m = new RegExp('(?:^|[\\r\\n])' + num + '\\s+0\\s+obj\\b([^]*?)(?:endobj|stream[\\r\\n])').exec(raw); cache.set(num, m ? m[1] : ''); }
      return cache.get(num);
    };
    // fonts: which resource names are bold, and which are Helvetica (so widths are known exactly)
    const fonts = {};
    for (const fd of raw.matchAll(/\/Font\s*<<([^>]*)>>/g)) {
      for (const f of fd[1].matchAll(/\/(\S+)\s+(\d+)\s+0\s+R/g)) {
        const base = (/\/BaseFont\s*\/(\S+)/.exec(obj(f[2])) || [])[1] || '';
        fonts[f[1]] = { bold: /Bold|Black|Heavy/i.test(base), helv: /Helvetica|Arial/i.test(base) };
      }
    }
    // pages in reading order, each with its content streams and height
    const pages = [];
    const walk = (num, depth) => {
      const o = obj(num);
      if (!o || depth > 8) return;
      const kids = /\/Kids\s*\[([^\]]*)\]/.exec(o);
      if (kids) { for (const k of kids[1].matchAll(/(\d+)\s+0\s+R/g)) walk(Number(k[1]), depth + 1); return; }
      const c = /\/Contents\s*(?:\[([^\]]*)\]|(\d+)\s+0\s+R)/.exec(o);
      const box = /\/MediaBox\s*\[\s*[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+([-\d.]+)/.exec(o);
      if (c) pages.push({ streams: [...(c[1] || c[2] + ' 0 R').matchAll(/(\d+)\s+0\s+R/g)].map((x) => Number(x[1])), height: box ? Number(box[1]) : 792 });
    };
    const top = /\/Type\s*\/Catalog\b[^]{0,400}?\/Pages\s+(\d+)\s+0\s+R|\/Pages\s+(\d+)\s+0\s+R[^]{0,400}?\/Type\s*\/Catalog\b/.exec(raw);
    if (top) walk(Number(top[1] || top[2]), 0);
    const pageOf = new Map();
    pages.forEach((p, idx) => p.streams.forEach((s) => pageOf.set(s, idx)));

    const out = { items: [], marks: [], pages: pages.length };
    let loose = 0; let pos = 0;
    for (;;) {
      const s = raw.indexOf('stream', pos);
      if (s < 0) break;
      if (raw.slice(s - 3, s) === 'end') { pos = s + 6; continue; }
      let start = s + 6;
      if (raw[start] === '\r') start++;
      if (raw[start] === '\n') start++;
      let end = raw.indexOf('endstream', start);
      if (end < 0) break;
      pos = end + 9;
      const dictAt = Math.max(0, raw.lastIndexOf('<<', s));
      const dict = raw.slice(dictAt, s);
      if (!/FlateDecode/.test(dict)) continue;
      const own = /(\d+)\s+0\s+obj\s*$/.exec(raw.slice(Math.max(0, dictAt - 24), dictAt));
      const lm = /\/Length\s+(\d+)(\s+\d+\s+R)?/.exec(dict);
      if (lm) {
        let len = Number(lm[1]);
        if (lm[2]) { const om = /^\s*(\d+)/.exec(obj(lm[1])); len = om ? Number(om[1]) : 0; }
        if (len > 0 && start + len <= raw.length) end = start + len;
      } else while (end > start && (raw[end - 1] === '\n' || raw[end - 1] === '\r')) end--;
      let txt;
      try { txt = await inflate(bytes.subarray(start, end)); } catch { continue; }
      if (!/\bBT\b/.test(txt)) continue;
      const known = own && pageOf.has(Number(own[1])) ? pageOf.get(Number(own[1])) : -1;
      readContent(txt, known >= 0 ? known + 1 : 1000 + (++loose), known >= 0 ? pages[known].height : 792, fonts, out);
    }
    if (!out.pages) out.pages = loose;
    return out;
  }

  // ================================================================== shared pieces
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const SUBJ = '[A-Z][A-Z&]{1,5}';
  const NUM = '\\d[\\dX]{3}[A-Z]{0,2}';
  const ID_RE = new RegExp(`^(${SUBJ})\\s+(${NUM})$`);
  const TERM_RE = /\b(Fall|Spring|Summer)\s+(\d{4})\b/;
  const STATUS_WORD = /^(COMPLETE|INCOMPLETE|IN[- ]PROGRESS|NEARLY COMPLETE|SEE ADVISOR)$/i;
  const STATUS_OF = (w) => (/^COMPLETE$/i.test(w) ? 'complete' : /^IN[- ]PROGRESS$/i.test(w) ? 'in-progress' : /^INCOMPLETE$/i.test(w) ? 'incomplete' : /NEARLY|ADVISOR/i.test(w) ? 'nearly-complete' : 'unknown');
  const isTransferGrade = (g) => /^(T[A-DS]?|GT|K)$/.test(g);

  function sourceLabel(text) {
    const parts = text.split(/\s+-\s+/).map((p) => p.replace(/^\*/, '').trim());
    const code = parts[0] || '';
    if (/Advanced Placement/i.test(text)) return `AP credit (${code})`;
    if (/International Bacc/i.test(text)) return `IB credit (${code})`;
    if (/Georgia Tech Exam/i.test(text)) return 'Georgia Tech exam';
    const school = parts.length > 1 ? parts[parts.length - 1] : '';
    return school ? `Transfer: ${school} (${code})` : `Transfer (${code})`;
  }

  function sectionKind(title) {
    if (/fall\s*-?\s*through/i.test(title)) return 'fallthrough';
    if (/in[- ]?progress|preregistered|registered/i.test(title)) return 'in-progress';
    if (/insufficient/i.test(title)) return 'insufficient';
    if (/not counted|over the limit/i.test(title)) return 'not-counted';
    if (/exception/i.test(title)) return 'exceptions';
    if (/\bnotes?\b/i.test(title)) return 'notes';
    return 'other';
  }
  function blockKind(title, first) {
    if (/\bminor\b/i.test(title)) return 'minor';
    if (/concentration|thread|\btrack\b|option/i.test(title)) return 'concentration';
    if (/wellness/i.test(title)) return 'wellness';
    if (/core|impacts|general education/i.test(title)) return 'core';
    if (/major/i.test(title)) return 'major';
    if (/field of study/i.test(title)) return 'field-of-study';
    if (/elective/i.test(title)) return 'electives';
    return first ? 'degree' : 'other';
  }

  // "ECE 2035 or 2036", "HTS 2@ or 3@", "@ @", "CS 3000:4999": a course list as DegreeWorks writes it,
  // where a number on its own keeps the subject before it.
  function parseCourseList(s) {
    const toks = s.replace(/([(),])/g, ' $1 ').split(/\s+/).filter(Boolean);
    const isNum = (t) => /^(\d[\dX@]{0,3}[A-Z]{0,2}|@|\d{4}:\d{4})$/.test(t);
    const isSubj = (t) => new RegExp(`^(${SUBJ}|@)$`).test(t);
    const out = []; let subj = ''; let ands = 0; let ors = 0; let i = 0; let good = 0;
    for (; i < toks.length; i++) {
      const t = toks[i];
      if (t === '(' || t === ')' || t === ',') continue;
      if (/^or$/i.test(t)) { ors++; continue; }
      if (/^and$/i.test(t)) { ands++; continue; }
      if (isSubj(t) && toks[i + 1] && isNum(toks[i + 1])) { subj = t; continue; }
      if (isNum(t) && subj) { out.push(`${subj} ${t}`); good = i + 1; continue; }
      break;
    }
    const rest = toks.slice(Math.max(good, Math.min(i, toks.length))).filter((t, k) => k || !/^(or|and|,|\(|\))$/i.test(t)).join(' ').replace(/\s+([,)])/g, '$1').replace(/\(\s+/g, '(');
    return { courses: out, op: ands && !ors ? 'and' : 'or', rest };
  }

  // Turns one line of "Still needed" advice into something a program can use. Returns null for prose.
  function parseRule(text) {
    const t = clean(text);
    let m;
    if ((m = /^Choose from (\d+) of the following:?$/i.exec(t))) return { type: 'choose', count: Number(m[1]) };
    if ((m = /^See (.+?) section\.?$/i.exec(t))) return { type: 'see', block: m[1] };
    if ((m = /^(\d+(?:\.\d+)?) (Class(?:es)?|Courses?|Credits?|Hours?) in (.+)$/i.exec(t))) {
      const list = parseCourseList(m[3]);
      if (!list.courses.length) return null;
      const r = { type: 'courses', count: Number(m[1]), unit: /^c(lass|ourse)/i.test(m[2]) ? 'classes' : 'credits', courses: list.courses, op: list.op };
      let rest = list.rest;
      const ex = /\bExcept\s+(.+)$/i.exec(rest);
      if (ex) { const e = parseCourseList(ex[1]); if (e.courses.length) { r.except = e.courses; rest = clean(rest.slice(0, ex.index) + ' ' + e.rest); } }
      const w = /^with\s+(title|attribute)\s*=\s*(.+)$/i.exec(rest);
      if (w) r[w[1].toLowerCase()] = w[2].trim(); else if (rest) r.qualifier = rest;
      return r;
    }
    if ((m = /^(\d+(?:\.\d+)?) Credits? needed\.?$/i.exec(t))) return { type: 'credits', count: Number(m[1]) };
    return null;
  }

  function blank(format) {
    return {
      format, degree: '', date: '', classification: '', gpa: '', catalog: '', required: null, applied: null,
      info: {}, blocks: [], sections: [], courses: [], needed: [], neededList: [],
      counts: { complete: 0, inProgress: 0, incomplete: 0, nearlyComplete: 0 }, flags: { noConcentration: false }, warnings: [],
    };
  }

  // Fills in the flat lists (courses, needed, counts, checks) from the blocks and sections.
  function finish(A) {
    const seen = new Map();
    const add = (c, extra) => {
      if (!c.season) return; // a course with no term cannot be placed in a plan
      const key = `${c.id}|${c.season} ${c.year}`;
      if (seen.has(key)) { const had = seen.get(key); if (!had.src && c.src) { had.src = c.src; had.transfer = true; } return; }
      const flat = {
        id: c.id, title: c.title, credits: c.credits, season: c.season, year: c.year, grade: c.grade,
        transfer: c.transfer, inProgress: c.inProgress, repeated: c.repeated, src: c.src || '', sec: '', label: '', block: '', ...extra,
      };
      seen.set(key, flat); A.courses.push(flat);
    };
    const kindOf = (text, rule) => (/\*\*\*IMPORTANT|IMPORTANT:/.test(text) ? 'notice' : rule && rule.type === 'see' ? 'see' : rule ? 'rule' : 'text');
    const visit = (node, block, path, top) => {
      const here = [...path, node.label].filter(Boolean);
      for (const c of node.courses) add(c, { sec: top || node.label, label: node.label, block: block.title });
      const leaf = !node.children.length;
      const choose = !!(node.rule && node.rule.type === 'choose');
      // a "choose from" group is one requirement however many options it lists
      const k = { complete: 'complete', 'in-progress': 'inProgress', incomplete: 'incomplete', 'nearly-complete': 'nearlyComplete' }[node.status];
      if (k && (leaf || choose)) A.counts[k]++;
      if (node.needed) {
        const entry = { block: block.title, path, label: node.label, text: node.needed, kind: kindOf(node.needed, node.rule), rule: node.rule, options: [] };
        if (choose) entry.options = node.children.filter((ch) => ch.needed).map((ch) => ({ label: ch.label, text: ch.needed, rule: ch.rule }));
        A.neededList.push(entry);
        if (/not yet selected your\s+concentration/i.test(node.needed)) A.flags.noConcentration = true;
      } else if (leaf && node.label && !node.courses.length && (node.status === 'incomplete' || node.status === 'nearly-complete')) {
        // marked not complete with no advice beside it, such as a minimum GPA
        A.neededList.push({ block: block.title, path, label: node.label, text: node.label, kind: 'status', rule: null, options: [] });
      }
      for (const ch of node.children) {
        if (choose) { for (const c of ch.courses) add(c, { sec: top || node.label, label: ch.label, block: block.title }); continue; }
        visit(ch, block, here, top || node.label);
      }
    };
    for (const b of A.blocks) for (const n of b.requirements) visit(n, b, [], '');
    for (const s of A.sections) for (const c of s.courses) add(c, { sec: s.title });

    for (const e of A.neededList) {
      if (e.kind === 'notice' || e.kind === 'see') continue;
      let t = e.label && e.label !== e.text && e.label.length < 45 ? `${e.label}: ${e.text}` : e.text;
      if (e.options.length) t += ' ' + e.options.map((o) => o.text).join('; ');
      if (t.length > 400) t = t.slice(0, 399) + '…';
      if (!A.needed.includes(t)) A.needed.push(t);
    }

    const deg = A.blocks.find((b) => b.creditsRequired != null) || A.blocks[0];
    if (deg) { A.required = deg.creditsRequired; A.applied = deg.creditsApplied; A.catalog = deg.catalog || A.catalog; }
    if (!A.catalog) A.catalog = (A.blocks.find((b) => b.catalog) || {}).catalog || '';

    // the audit states how many classes and credits each closing section holds, which checks the reading
    for (const s of A.sections) {
      if (s.classesApplied != null && s.classesApplied !== s.courses.length) A.warnings.push(`${s.title}: the audit lists ${s.classesApplied} classes but ${s.courses.length} were read.`);
      const cr = s.courses.reduce((t, c) => t + (c.credits || 0), 0);
      if (s.creditsApplied != null && s.courses.length && Math.abs(s.creditsApplied - cr) > 0.01) A.warnings.push(`${s.title}: the audit lists ${s.creditsApplied} credits but ${cr} were read.`);
    }
    if (A.flags.noConcentration) A.warnings.push('No concentration is selected in OSCAR, so this audit leaves out the concentration requirements.');
    return A;
  }

  function makeCourse(idText, title, grade, credits, term, repeated) {
    const m = ID_RE.exec(clean(idText));
    if (!m) return null;
    const tm = TERM_RE.exec(term || '');
    const cm = /(\()?\s*(\d+(?:\.\d+)?)\s*\)?/.exec(credits || '');
    const g = clean(grade);
    if (!tm && !cm && !g) return null;
    return {
      id: `${m[1]} ${m[2]}`, subject: m[1], number: m[2], title: clean(title), grade: g,
      credits: cm ? Number(cm[2]) : 0, inProgress: g === 'IP' || !!(cm && cm[1]),
      season: tm ? tm[1] : '', year: tm ? Number(tm[2]) : 0, repeated: /\(?R\)?/.test(repeated || ''),
      transfer: isTransferGrade(g), src: '', satisfiedBy: '',
    };
  }
  function satisfy(course, text) {
    const t = clean(text);
    if (!course || !t) return;
    course.satisfiedBy = t;
    if (!TERM_RE.test(t)) { course.src = sourceLabel(t); course.transfer = true; }
  }

  // ================================================================== layout reader
  const hue = (c) => {
    const [r, g, b] = c; const max = Math.max(r, g, b); const d = max - Math.min(r, g, b);
    if (d < 0.12) return -1;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const colorKey = (c) => c.map((v) => Math.round(v * 255)).join(',');
  const hueKind = (c) => { const h = hue(c); return h < 0 ? '' : h < 20 || h >= 330 ? 'incomplete' : h < 70 ? 'nearly-complete' : h < 170 ? 'complete' : h < 270 ? 'in-progress' : ''; };

  // Puts the pieces of one line back together: pieces that touch are joined as they are, and pieces
  // in separate cells get a space between them.
  function joinParts(parts) {
    const ps = [...parts].sort((a, b) => a.x - b.x);
    let s = ''; let end = null;
    for (const p of ps) {
      if (end != null && p.x - end > Math.max(1, p.size * 0.2) && !/\s$/.test(s) && !/^\s/.test(p.text)) s += ' ';
      s += p.text; end = p.x + p.w;
    }
    return clean(s);
  }
  function groupLines(items, tol) {
    const sorted = [...items].sort((a, b) => a.pos - b.pos || a.x - b.x);
    const lines = []; let cur = null;
    for (const it of sorted) {
      if (cur && Math.abs(cur.pos - it.pos) <= tol) cur.parts.push(it);
      else { cur = { pos: it.pos, parts: [it] }; lines.push(cur); }
    }
    for (const l of lines) l.parts.sort((a, b) => a.x - b.x);
    return lines;
  }

  // Drops the line FOP repeats at the top of every page (school name, student name and ID) and gives
  // every item one running position down the whole document.
  function prepare(L) {
    const where = new Map();
    for (const it of L.items) { const k = `${Math.round(it.x)}|${Math.round(it.y)}|${it.text}`; if (!where.has(k)) where.set(k, new Set()); where.get(k).add(it.page); }
    const pages = new Set(L.items.map((it) => it.page)).size;
    const items = L.items
      .filter((it) => !(pages > 1 && where.get(`${Math.round(it.x)}|${Math.round(it.y)}|${it.text}`).size === pages))
      .filter((it) => !(it.y < 30 && / - \d{6,}\s*$/.test(it.text)))
      .map((it) => ({ ...it, pos: it.page * 1e5 + it.y }))
      .sort((a, b) => a.pos - b.pos || a.x - b.x);
    const marks = L.marks.filter((m) => hue(m.color) >= 0).map((m) => ({ ...m, pos: m.page * 1e5 + m.y })).sort((a, b) => a.pos - b.pos || a.x - b.x);
    return { items, marks };
  }

  function layoutText(L) {
    const { items } = prepare(L);
    return groupLines(items, 2.5).map((l) => joinParts(l.parts)).filter((t) => t && !/^Student (name|ID)\b/i.test(t)).join('\n');
  }

  const HEADER_CELL = /^(Course|Title|Grade|Credits|Term|Repeated|Type|Description|Date|Who|Block|Enforced|Reason)$/i;
  // Finds the small bold row that names a table's columns.
  function findColumns(items) {
    for (const ln of groupLines(items.filter((it) => it.bold && HEADER_CELL.test(clean(it.text))), 1.5)) {
      if (ln.parts.length >= 3) return { pos: ln.pos, cols: ln.parts.map((p) => ({ name: clean(p.text), x: p.x })) };
    }
    return null;
  }
  const isHeaderLine = (ln) => ln.parts.length >= 3 && ln.parts.every((p) => p.bold && HEADER_CELL.test(clean(p.text)));
  // Sorts the pieces of a line into the table's columns by where each piece starts.
  function cellsOf(ln, cols) {
    const cells = {};
    for (const p of ln.parts) {
      let col = null;
      for (const c of cols) if (c.x <= p.x + 1.5) col = c;
      if (!col) col = cols[0];
      (cells[col.name] ||= []).push(p);
    }
    const out = {};
    for (const [k, v] of Object.entries(cells)) out[k] = joinParts(v);
    return out;
  }
  const courseFromCells = (c) => makeCourse(c.Course || '', c.Title, c.Grade, c.Credits, c.Term, c.Repeated);

  function parseLayout(L) {
    const A = blank('pdf');
    let { items, marks } = prepare(L);
    if (!items.length) return A;
    const left = Math.min(...items.map((it) => it.x));

    // the legend at the end names each icon, which settles what every colour means
    const kinds = new Map();
    const legend = items.find((it) => it.bold && it.size >= 9.5 && /^Legend$/i.test(clean(it.text)));
    const disclaimer = items.find((it) => it.bold && it.size >= 9.5 && /^Disclaimer$/i.test(clean(it.text)));
    const endPos = Math.min(legend ? legend.pos : Infinity, disclaimer ? disclaimer.pos : Infinity) - 2;
    if (legend) {
      for (const m of marks.filter((x) => x.pos > legend.pos)) {
        const near = items.filter((it) => Math.abs(it.pos - m.pos) < 6 && it.x > m.x && it.x - m.x < 45).sort((a, b) => a.x - b.x)[0];
        const t = near ? clean(near.text) : '';
        const kind = /^Complete\s*\(/i.test(t) ? 'in-progress' : /^Complete/i.test(t) ? 'complete' : /^Not complete/i.test(t) ? 'incomplete' : /^Nearly/i.test(t) ? 'nearly-complete' : /^Prereq/i.test(t) ? 'prerequisite' : '';
        if (kind && !kinds.has(colorKey(m.color))) kinds.set(colorKey(m.color), kind);
      }
    }
    const kindOfMark = (m) => kinds.get(colorKey(m.color)) || hueKind(m.color);
    items = items.filter((it) => it.pos < endPos);
    marks = marks.filter((m) => m.pos < endPos);

    // headings: the large bold lines at the left margin that open each block and closing section
    const heads = [];
    for (const it of items) {
      if (!(it.bold && it.size >= 12.5 && it.x < left + 6)) continue;
      const prev = heads[heads.length - 1];
      if (prev && it.pos - prev.end < it.size * 1.5 && !prev.hasOther(it.pos)) { prev.title += ' ' + clean(it.text); prev.end = it.pos; continue; }
      const h = { pos: it.pos, end: it.pos, title: clean(it.text), size: it.size };
      h.hasOther = (to) => items.some((o) => !(o.bold && o.size >= 12.5) && o.pos > h.end + 3 && o.pos < to - 3);
      heads.push(h);
    }
    const firstHead = heads.length ? heads[0].pos : Infinity;

    // ---- header: bold names with their values beside them
    const pre = items.filter((it) => it.pos < firstHead - 2);
    for (const ln of groupLines(pre, 1.5)) {
      let key = null;
      for (const p of ln.parts) {
        const t = clean(p.text);
        if (p.bold && p.size < 9.5) { key = t.replace(/:$/, '').toLowerCase(); if (!(key in A.info)) A.info[key] = ''; } else if (key && !p.bold && p.size < 9.5) A.info[key] = clean(A.info[key] + ' ' + t);
      }
    }
    for (const k of Object.keys(A.info)) if (/\b(name|id|email)\b/.test(k) || !A.info[k]) delete A.info[k];
    const gpaAt = pre.find((it) => /^Overall GPA$/i.test(clean(it.text)));
    const gpa = gpaAt && pre.filter((it) => it !== gpaAt && Math.abs(it.x - gpaAt.x) < 12 && it.pos > gpaAt.pos && it.pos - gpaAt.pos < 45 && /^\d(\.\d+)?$/.test(clean(it.text)))[0];
    A.gpa = gpa ? clean(gpa.text) : '';
    A.degree = A.info.degree || '';
    A.classification = A.info.classification || '';
    A.date = (/(\d{1,2}\/\d{1,2}\/\d{4})/.exec(A.info['audit date'] || '') || [])[1] || '';

    // where the right-hand side of a requirement row starts
    const anyCols = findColumns(items.filter((it) => it.x > left + 60));
    const anyNeed = items.find((it) => it.bold && /^Still needed:?$/i.test(clean(it.text)));
    const defaultContentX = (anyCols ? anyCols.cols[0].x : anyNeed ? anyNeed.x : left + 196) - 4;
    const levels = [...new Set(marks.filter((m) => m.x < defaultContentX).map((m) => Math.round(m.x * 2) / 2))].sort((a, b) => a - b)
      .filter((x, i, a) => !i || x - a[i - 1] > 2);
    const depthOf = (x) => { let d = 0; for (let i = 0; i < levels.length; i++) if (x >= levels[i] - 2) d = i; return d; };
    let lastCols = anyCols ? anyCols.cols : null;

    heads.forEach((h, hi) => {
      const to = hi + 1 < heads.length ? heads[hi + 1].pos - 2 : endPos;
      const region = items.filter((it) => it.pos >= h.pos - 2 && it.pos < to && !(it.bold && it.size >= 12.5 && it.pos <= h.end + 1));
      const titleLine = region.filter((it) => Math.abs(it.pos - h.pos) < 3 || (it.pos > h.pos && it.pos <= h.end + 3));
      const statusItem = titleLine.find((it) => STATUS_WORD.test(clean(it.text)));
      const used = new Set(titleLine);
      const meta = {};
      for (const it of region) {
        const m = /^(Credits required|Credits applied|Classes applied|Catalog year|GPA):\s*(\S.*)$/i.exec(clean(it.text));
        if (m && it.pos < h.end + 40) { meta[m[1].toLowerCase()] = m[2]; used.add(it); }
      }
      const num = (k) => (meta[k] != null && /^\d+(\.\d+)?$/.test(meta[k]) ? Number(meta[k]) : null);
      const body = region.filter((it) => !used.has(it));
      const regionMarks = marks.filter((m) => m.pos >= h.pos - 2 && m.pos < to);
      const hasStatusMarks = regionMarks.some((m) => m.x < defaultContentX && kindOfMark(m) && kindOfMark(m) !== 'prerequisite');

      if (statusItem || (hasStatusMarks && meta['classes applied'] == null)) {
        // -------- a requirement block
        const block = {
          title: h.title, kind: blockKind(h.title, !A.blocks.length), status: statusItem ? STATUS_OF(clean(statusItem.text)) : 'unknown',
          catalog: meta['catalog year'] || '', gpa: meta.gpa || '', creditsRequired: num('credits required'), creditsApplied: num('credits applied'),
          remarks: [], includes: [], requirements: [],
        };
        const found = findColumns(body.filter((it) => it.x > left + 60));
        const cols = found ? found.cols : lastCols;
        if (found) lastCols = found.cols;
        const need = body.find((it) => it.bold && /^(Still needed|Satisfied by):?$/i.test(clean(it.text)));
        const contentX = found ? found.cols[0].x - 4 : need ? Math.min(need.x - 4, defaultContentX + 6) : defaultContentX;
        const bm = [];
        for (const m of regionMarks) {
          const kind = kindOfMark(m);
          if (!(m.x < contentX) || !kind || kind === 'prerequisite') continue;
          const prev = bm[bm.length - 1];
          if (prev && Math.abs(prev.pos - m.pos) < 5 && Math.abs(prev.x - m.x) < 6) { if (m.w > prev.w) Object.assign(prev, m, { kind }); continue; } // an icon drawn in several strokes
          bm.push({ ...m, kind });
        }
        const firstMark = bm.length ? bm[0].pos - 5 : Infinity;
        for (const ln of groupLines(body.filter((it) => it.pos < firstMark), 1.5)) if (!isHeaderLine(ln)) block.remarks.push(joinParts(ln.parts));

        const stack = [];
        bm.forEach((m, mi) => {
          const lo = m.pos - 5; const hi = mi + 1 < bm.length ? bm[mi + 1].pos - 5 : Infinity;
          const its = body.filter((it) => it.pos >= lo && it.pos < hi);
          const node = { label: '', depth: depthOf(m.x), status: m.kind, courses: [], applied: [], needed: '', rule: null, notes: [], children: [] };

          // label: the lines beside and directly under the icon
          const ll = groupLines(its.filter((it) => it.x < contentX), 1.5);
          let k = 0; const lab = [];
          for (; k < ll.length; k++) {
            const p = ll[k].parts[0];
            if (k && (p.bold || ll[k].pos - ll[k - 1].pos > p.size * 1.7)) break;
            lab.push(joinParts(ll[k].parts));
          }
          node.label = clean(lab.join(' '));
          const after = ll.slice(k).map((ln) => joinParts(ln.parts));
          if (after.length && /^Blocks included/i.test(after[0])) block.includes.push(...after.slice(1)); else node.notes.push(...after);

          // the right-hand side: classes applied, what satisfied them, and what is still needed
          const needs = []; const loose = []; let mode = ''; let last = null;
          for (const ln of groupLines(its.filter((it) => it.x >= contentX), 1.5)) {
            if (isHeaderLine(ln)) continue;
            const first = ln.parts[0]; const ft = clean(first.text);
            if (first.bold && /^Still needed:?$/i.test(ft)) { needs.push(joinParts(ln.parts.slice(1))); mode = 'need'; continue; }
            if (first.bold && /^Satisfied by:?$/i.test(ft)) { satisfy(last, joinParts(ln.parts.slice(1))); mode = ''; continue; }
            const cells = cols ? cellsOf(ln, cols) : null;
            const c = cells && courseFromCells(cells);
            if (c) { node.courses.push(c); last = c; mode = ''; continue; }
            const t = joinParts(ln.parts);
            if (first.bold && /^[A-Z][A-Za-z -]{2,30}:$/.test(ft)) { node.notes.push(t); mode = 'note'; continue; }
            if (mode === 'need') { needs[needs.length - 1] = clean(needs[needs.length - 1] + ' ' + t); continue; }
            if (mode === 'note') { node.notes[node.notes.length - 1] += ' ' + t; continue; }
            if (cells && last && Object.keys(cells).length === 1 && cells.Title) { last.title = clean(last.title + ' ' + cells.Title); continue; } // a title wrapped onto a second line
            loose.push(ln);
          }
          if (loose.length && !needs.length && !node.courses.length && (m.kind === 'incomplete' || m.kind === 'nearly-complete')) {
            needs.push(clean(loose.map((ln) => joinParts(ln.parts)).join(' '))); // an option under "Choose from": advice with no "Still needed" in front
          } else {
            for (const ln of loose) {
              const ps = ln.parts; const lastPart = ps[ps.length - 1];
              if (ps.length > 1 && clean(lastPart.text).length <= 6) node.applied.push({ name: joinParts(ps.slice(0, -1)), value: clean(lastPart.text) });
              else node.applied.push({ name: joinParts(ps), value: '' });
            }
          }
          node.needed = needs.filter(Boolean).join('; ');
          node.rule = node.needed ? parseRule(node.needed) : null;

          while (stack.length && stack[stack.length - 1].depth >= node.depth) stack.pop();
          (stack.length ? stack[stack.length - 1].children : block.requirements).push(node);
          stack.push(node);
        });
        A.blocks.push(block);
      } else {
        // -------- a closing section: a plain table of classes, or of something else
        const sec = { title: h.title, kind: sectionKind(h.title), creditsApplied: num('credits applied'), classesApplied: num('classes applied'), courses: [], rows: [], text: [] };
        const found = findColumns(body);
        let last = null;
        for (const ln of groupLines(body, 1.5)) {
          if (isHeaderLine(ln)) continue;
          const first = ln.parts[0];
          if (first.bold && /^Satisfied by:?$/i.test(clean(first.text))) { satisfy(last, joinParts(ln.parts.slice(1))); continue; }
          if (!found) { sec.text.push(joinParts(ln.parts)); continue; }
          const cells = cellsOf(ln, found.cols);
          const c = courseFromCells(cells);
          if (c) { sec.courses.push(c); last = c; } else sec.rows.push(cells);
        }
        A.sections.push(sec);
      }
    });
    return finish(A);
  }

  // ================================================================== pasted text reader
  const COURSE = `\\b(${SUBJ}) (${NUM})\\s+((?:(?!${SUBJ} \\d[\\dX]{3})(?!Still needed).){2,70}?)\\s+([A-Z]{1,2}[+-]?)\\s+(\\(?)(\\d+(?:\\.\\d+)?)\\)?\\s+(Fall|Spring|Summer)\\s+(\\d{4})\\b`;
  const SECTION_LINE = /^(Fall[- ]?Through|In-progress and Preregistered|In-progress|Insufficient|Not Counted|Over The Limit|Exceptions|Notes)\b(.*)$/i;

  function parseText(text) {
    const A = blank('text');
    const flat = text.replace(/\s+/g, ' ');
    const pick = (re) => { const m = re.exec(flat); return m ? m[1].trim() : ''; };
    A.degree = pick(/\bDegree\s+((?:BS|B\.S\.|Bachelor|MS|M\.S\.|Master|PhD|Doctor)[A-Za-z .,&-]*?)(?=\s+(?:Audit date|Degree progress|Level|Overall|\d)|$)/);
    A.date = pick(/Audit date\s+(\d{1,2}\/\d{1,2}\/\d{4})/);
    A.classification = pick(/Classification\s+([A-Za-z]+)/);
    A.gpa = pick(/Overall GPA\D{0,80}?(\d\.\d\d)\b/);
    const head = /\bLevel\s+(.+?)\s+Classification\s+(\S+)\s+Majors?\s+(.+?)\s+Program\s+(.+?)\s+College\s+(.+?)(?=\s+(?:Concentrations?|Minors?|\S+ - |[A-Z]{3,} ))/.exec(flat);
    if (head) Object.assign(A.info, { level: head[1], classification: head[2], major: head[3], program: head[4], college: head[5] });
    if (A.degree) A.info.degree = A.degree;

    const toCourse = (m) => {
      const c = makeCourse(`${m[1]} ${m[2]}`, m[3], m[4], m[5] + m[6], `${m[7]} ${m[8]}`, '');
      return c;
    };
    let block = null; let sec = null; let group = ''; let node = null; let last = null; let choosing = null;
    const newNode = (label) => { node = { label, depth: 0, status: 'unknown', courses: [], applied: [], needed: '', rule: null, notes: [], children: [] }; if (block) block.requirements.push(node); return node; };
    for (const lineRaw of text.split(/\r?\n/)) {
      const line = clean(lineRaw);
      if (!line || /^Georgia Tech( .* - \d+)?$/.test(line) || /^Student (name|ID)\b/i.test(line)) continue;
      if (/^(Legend|Disclaimer)$/i.test(line)) break;
      const bh = /^(.{3,110}?)\s+(COMPLETE|INCOMPLETE|IN-PROGRESS)$/.exec(line);
      if (bh && !/Still needed|Satisfied by/.test(line)) {
        block = { title: bh[1], kind: blockKind(bh[1], !A.blocks.length), status: STATUS_OF(bh[2]), catalog: '', gpa: '', creditsRequired: null, creditsApplied: null, remarks: [], includes: [], requirements: [], flat: true };
        A.blocks.push(block); sec = null; group = ''; node = null; last = null; choosing = null;
        continue;
      }
      const sh = SECTION_LINE.exec(line);
      if (sh && !new RegExp(COURSE).test(line)) {
        const n = (re) => { const m = re.exec(sh[2]); return m ? Number(m[1]) : null; };
        sec = { title: sh[1], kind: sectionKind(sh[1]), creditsApplied: n(/Credits applied:\s*(\d+(?:\.\d+)?)/i), classesApplied: n(/Classes applied:\s*(\d+)/i), courses: [], rows: [], text: [] };
        A.sections.push(sec); block = null; node = null; last = null; choosing = null;
        continue;
      }
      if (block && !block.requirements.length && /Catalog year:|Credits required:/.test(line)) {
        const g = (re) => { const m = re.exec(line); return m ? m[1] : ''; };
        block.catalog = g(/Catalog year:\s*(\d{4}-\d{4})/); block.gpa = g(/GPA:\s*(\d\.\d+)/);
        if (g(/Credits required:\s*(\d+)/)) block.creditsRequired = Number(g(/Credits required:\s*(\d+)/));
        if (g(/Credits applied:\s*(\d+)/)) block.creditsApplied = Number(g(/Credits applied:\s*(\d+)/));
        continue;
      }
      if (/^Course Title Grade Credits Term/.test(line)) continue;
      const sat = /Satisfied by:\s*(.+)$/.exec(line);
      if (sat) { satisfy(last, sat[1]); continue; }
      const need = /^(.*?)\s*Still needed:\s*(.+)$/.exec(line);
      if (need) {
        const nn = need[1] || !node || node.needed ? newNode(need[1]) : node;
        nn.status = 'incomplete'; nn.needed = need[2]; nn.rule = parseRule(need[2]); nn.group = group;
        choosing = nn.rule && nn.rule.type === 'choose' ? nn : null;
        last = null;
        continue;
      }
      const found = [...line.matchAll(new RegExp(COURSE, 'g'))];
      if (found.length) {
        const label = line.slice(0, found[0].index).trim();
        if (sec) { for (const m of found) { last = toCourse(m); if (last) sec.courses.push(last); } continue; }
        if (label || !node) { newNode(label).group = group; }
        for (const m of found) {
          last = toCourse(m);
          if (!last) continue;
          node.courses.push(last);
          if (node.status !== 'incomplete') node.status = node.courses.some((c) => c.inProgress) ? 'in-progress' : 'complete';
        }
        choosing = null;
        continue;
      }
      const opt = choosing && /^(.*?)\s*(\d+(?:\.\d+)? (?:Class(?:es)?|Credits?) in .+)$/.exec(line);
      if (opt) { choosing.children.push({ label: opt[1], depth: 1, status: 'incomplete', courses: [], applied: [], needed: opt[2], rule: parseRule(opt[2]), notes: [], children: [] }); continue; }
      if (/^[A-Z][A-Z &.,/'-]{4,}$/.test(line)) { group = line; node = null; choosing = null; continue; }
    }
    // the flat list of requirements stands in for the tree: group headings become the "sec" of their courses
    for (const b of A.blocks) {
      for (const n of b.requirements) if (n.group) { n.path = [n.group]; }
    }
    finish(A);
    for (const c of A.courses) {
      for (const b of A.blocks) { const n = b.requirements.find((r) => r.courses.some((x) => x.id === c.id && x.season === c.season && x.year === c.year)); if (n) { if (n.group) c.sec = n.group; break; } }
    }
    for (const b of A.blocks) for (const n of b.requirements) delete n.path;

    // the same search ignoring line breaks, for text pasted with different wrapping
    const seen = new Set(A.courses.map((c) => `${c.id}|${c.season} ${c.year}`));
    for (const m of flat.matchAll(new RegExp(COURSE, 'g'))) {
      const c = toCourse(m);
      if (!c || seen.has(`${c.id}|${c.season} ${c.year}`)) continue;
      seen.add(`${c.id}|${c.season} ${c.year}`);
      A.courses.push({ id: c.id, title: c.title, credits: c.credits, season: c.season, year: c.year, grade: c.grade, transfer: c.transfer, inProgress: c.inProgress, repeated: false, src: '', sec: '', label: '', block: '' });
    }
    if (!A.required) {
      const cm = /Credits required:\s*(\d+)\s+Credits applied:\s*(\d+)/.exec(flat);
      if (cm) { A.required = Number(cm[1]); A.applied = Number(cm[2]); }
    }
    if (!A.catalog) A.catalog = pick(/Catalog year:?\s*(\d{4}-\d{4})/);
    return A;
  }

  // ================================================================== entry points
  function parseAudit(input) {
    if (typeof input === 'string') return parseText(input);
    if (!input || !Array.isArray(input.items)) return blank('text');
    const A = parseLayout(input);
    if (A.blocks.length || A.courses.length) return A;
    return parseText(layoutText(input)); // a PDF that was not laid out by DegreeWorks: fall back to its text
  }
  async function extractPdfText(buffer) { return layoutText(await extractPdf(buffer)); }
  async function readPdf(buffer) {
    const layout = await extractPdf(buffer);
    return { text: layoutText(layout), audit: parseAudit(layout) };
  }

  root.GTAudit = { readPdf, extractPdf, extractPdfText, layoutText, parseAudit, parseRule };
})(typeof window !== 'undefined' ? window : globalThis);
