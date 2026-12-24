/* Margin of Error — ingest: course files → text, dates, weights and topics. Everything runs in this browser; nothing is sent.
   Reads: zip (a course export, "download all files"), pdf, pptx, docx, html, epub, txt, md, ics, json.
   Every file gets a verdict. A file that cannot be read is listed with the reason; it is never dropped in silence. */
(function (G) {
  'use strict';
  const M = G.MOE, I = (M.ingest = {});
  const MAX_ENTRY = 160e6, MAX_TOTAL = 600e6, MAX_FILES = 4000;
  const dec = new TextDecoder('utf-8');
  const ext = (n) => (/\.([a-z0-9]+)$/i.exec(n) || [, ''])[1].toLowerCase();
  const base = (n) => String(n).split(/[\\/]/).pop();

  // A stable id for a file's content (cyrb53). The same slides imported twice are one document.
  I.hash = function (u8) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < u8.length; i++) { a = Math.imul(a ^ u8[i], 2654435761); b = Math.imul(b ^ u8[i], 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return 'd' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };

  // ---------- zip, read from the central directory (sizes in local headers can be missing) ----------
  I.unzip = function (u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22; const stop = Math.max(0, u8.length - 65558);
    while (e >= stop && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < stop || e < 0) throw new Error('This zip is damaged or incomplete. Download it again.');
    const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = []; let total = 0;
    if (n === 0xffff || p === 0xffffffff) throw new Error('This zip is too large for the game (zip64). Import it in parts.');
    if (n > MAX_FILES) throw new Error('This zip holds ' + n + ' files. Import it in parts.');
    for (let i = 0; i < n; i++) {
      if (p + 46 > u8.length || v.getUint32(p, true) !== 0x02014b50) throw new Error('This zip is damaged or incomplete. Download it again.');
      const flag = v.getUint16(p + 8, true), how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl; total += full;
      if (/\/$/.test(name) || /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)/.test(name)) continue;
      out.push({ name, size: full, read: async () => {
        if (flag & 1) throw new Error('It is locked with a password.'); if (full > MAX_ENTRY) throw new Error('It is larger than 160 MB.');
        if (at + 30 > u8.length || v.getUint32(at, true) !== 0x04034b50) throw new Error('This entry of the zip is damaged.'); const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u8.subarray(s, s + size);
        if (how === 0) return raw; if (how !== 8) throw new Error('It uses a compression that browsers cannot read.');
        const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let got = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; if (got > MAX_ENTRY) { rd.cancel(); throw new Error('It is larger than 160 MB.'); } parts.push(value); }
        const o = new Uint8Array(got); let q = 0; parts.forEach((x) => { o.set(x, q); q += x.length; }); return o;
      } });
    }
    if (total > Math.max(MAX_TOTAL, u8.length * 1.3)) throw new Error('This zip unpacks to more than 600 MB. Import it in parts.'); // a guard against a small file that blows up. Three courses from Canvas are simply large, and packed as they are
    return out;
  };

  // ---------- markup → text ----------
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', times: '×', deg: '°', minus: '−', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', theta: 'θ', alpha: 'α', beta: 'β', omega: 'ω', mu: 'μ', rho: 'ρ', pi: 'π', Delta: 'Δ', Sigma: 'Σ', middot: '·', bull: '•', frac12: '½', sup2: '²', sup3: '³', radic: '√', le: '≤', ge: '≥', ne: '≠', asymp: '≈' };
  const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => { if (e[0] === '#') { const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; } return Object.prototype.hasOwnProperty.call(ENT, e) ? ENT[e] : m; });
  const tidy = (s) => s.replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  I.htmlText = function (h) {
    return tidy(unent(String(h || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|head|svg)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/([\w)\]])<sup\b[^>]*>\s*([-−+]?[\w.]{1,6})\s*<\/sup>/gi, '$1^$2') // m/s<sup>2</sup> must not become "m/s 2"
      .replace(/<img\b[^>]*\b(?:data-equation-content|alt)="([^"]*)"[^>]*>/gi, ' $1 ') // Canvas draws equations as pictures with the formula in the tag
      .replace(/<\/t[dh]>\s*<t[dh]\b[^>]*>/gi, ' | ').replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/section|\/dt|\/dd)\b[^>]*>/gi, '\n').replace(/<li\b[^>]*>/gi, '• ').replace(/<[^>]+>/g, ' ')));
  };
  // Raised text and fractions of Word and PowerPoint. What cannot be written in one line gets the mark \u0002: "do not ask about this line".
  const RAISED = [[/(<a:rPr\b[^>]*\bbaseline="[1-9]\d*"(?:[^>]*\/>|[^>]*>[\s\S]*?<\/a:rPr>)\s*<a:t>)/g, '$1^'], [/(<w:vertAlign w:val="superscript"\/>[\s\S]*?<w:t\b[^>]*>)/g, '$1^'], [/<m:sup\b[^>]*>/g, '<m:t>^(</m:t>'], [/<\/m:sup>/g, '<m:t>)</m:t>'], [/<m:num\b[^>]*>/g, '<m:t>(</m:t>'], [/<\/m:num>/g, '<m:t>)/</m:t>'], [/<m:den\b[^>]*>/g, '<m:t>(</m:t>'], [/<\/m:den>/g, '<m:t>)</m:t>'], [/<m:(?:rad|nary|m|eqArr|acc|bar|limLow|limUpp)\b[^>]*>/g, '<m:t>\u0002</m:t>']];
  const inline = (x) => RAISED.reduce((s, [a, b]) => s.replace(a, b), x), simple = (s) => s.replace(/\(([\w.]{1,6})\)(?=\/|\b|$|[\s,;.)])/g, (m, t, i, all) => (/[\w]$/.test(all.slice(0, i)) ? m : t)).replace(/\^\(([-−]?[\w.]{1,4})\)/g, '^$1');
  const xmlText = (x, para) => simple(tidy(unent(inline(x).replace(/<(?:w|a):(?:br|cr)\b[^>]*\/>/g, '\n').replace(/<w:tab\b[^>]*\/>/g, ' ').replace(new RegExp('</' + para + '>', 'g'), '\n').replace(/<\/a:tc>|<\/w:tc>/g, ' | ')
    .replace(/<(?!\/?(?:w|a|m):t[ >])[^>]*>/g, '').replace(/<\/?(?:w|a|m):t\b[^>]*>/g, ''))));
  const num = (s) => +(/(\d+)\.\w+$/.exec(s) || [, 0])[1];
  async function pptx(z) {
    const by = Object.fromEntries(z.map((f) => [f.name, f])), slides = z.filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f.name)).sort((a, b) => num(a.name) - num(b.name)), pages = []; let pics = 0;
    for (const s of slides) {
      const x = dec.decode(await s.read()); let t = xmlText(x, 'a:p'); if (/<p:pic\b/.test(x)) pics++;
      const rel = by[s.name.replace('slides/', 'slides/_rels/') + '.rels']; const m = rel && /Target="\.\.\/(notesSlides\/notesSlide\d+\.xml)"/.exec(dec.decode(await rel.read()));
      if (m && by['ppt/' + m[1]]) { const nt = xmlText(dec.decode(await by['ppt/' + m[1]].read()), 'a:p').replace(/^\d+$/gm, '').trim(); if (nt.length > 20) t += '\n[Speaker notes] ' + nt; }
      pages.push(t);
    }
    return { pages, pics };
  }
  const chunk = (t, n) => { const out = []; let cur = ''; t.split('\n').forEach((l) => { if (cur.length + l.length > (n || 3000) && cur) { out.push(cur); cur = ''; } cur += l + '\n'; }); if (cur.trim()) out.push(cur); return out.map((x) => x.trim()); };
  I.readPdf = null; // set by the browser (vendor/pdfjs), null in tests without it

  // "Lecture 3: Fluid statics" at the top of the first page names the topic better than the file does.
  const titleOf = (p) => { for (const l of String(p || '').split('\n').slice(0, 7)) { const m = /^\W*(?:lecture|lec|week|wk|l|chapter|ch|module|unit|topic|class|part)\.? *\d+(?:, *(?:lecture|lec|part) *\w+)?\s*[:.–—-]+\s*(\S.{3,70})$/i.exec(l.trim()); if (m && /[a-z]{3}/i.test(m[1])) return m[1].replace(/\s+(?:spring|fall|summer|winter)\b.*$/i, '').replace(/\s*[-–—|]\s*(?:prof|dr|instructor)\b.*$/i, '').slice(0, 60).trim(); } return ''; };

  // One file → { name, id, kind, pages, status: ok | thin | skip | fail, note }
  I.readFile = async function (name, u8) {
    const k = ext(name), d = { name: base(name), path: name, id: I.hash(u8), kind: k, pages: [], status: 'ok', note: '', size: u8.length };
    const fail = (s, n) => Object.assign(d, { status: s, note: n });
    try {
      if (!u8.length) return fail('fail', 'The file is empty.');
      if (/^(html?|xhtml)$/.test(k)) d.pages = chunk(I.htmlText(dec.decode(u8)));
      else if (/^(txt|md|tex|csv)$/.test(k)) d.pages = chunk(tidy(dec.decode(u8)));
      else if (k === 'docx') { const f = I.unzip(u8).find((x) => x.name === 'word/document.xml'); if (!f) return fail('fail', 'This is not a Word file.'); d.pages = chunk(xmlText(dec.decode(await f.read()), 'w:p')); }
      else if (k === 'pptx') { const r = await pptx(I.unzip(u8)); d.pages = r.pages; d.pics = r.pics; }
      else if (k === 'pdf') { if (dec.decode(u8.subarray(0, 1024)).indexOf('%PDF') < 0) return fail('fail', 'This is not a PDF. It may be a login page saved under that name. Download it again while signed in.'); if (!I.readPdf) return fail('fail', 'The PDF reader did not load.'); d.pages = await I.readPdf(u8.slice()); }
      else if (/^(ppt|doc|key|pages|odp|odt|rtf)$/.test(k)) return fail('fail', 'Old format. Open it, save it as PDF, and drop the PDF here.');
      else if (/^(png|jpe?g|gif|webp|heic|svg|bmp)$/.test(k)) return fail('skip', 'A picture. The game cannot read it.');
      else if (/^(mp4|mov|m4a|mp3|wav|webm|avi)$/.test(k)) return fail('skip', 'Video or sound.');
      else return fail('skip', 'Not a text document.');
      d.title = titleOf(d.pages[0]);
      const chars = d.pages.reduce((s, p) => s + p.length, 0); d.chars = chars;
      const blank = d.pages.filter((p) => p.length < (k === 'pptx' ? 10 : 40)).length;
      if (!chars) fail('thin', 'No text inside. It is probably a scan or handwriting. Give the original to the AI beside the brief.');
      else if (d.pages.length === 1 && chars < 80) fail('thin', 'Almost no text inside.'); else if (d.pages.length > 1 && blank / d.pages.length > 0.5) fail('thin', blank + ' of ' + d.pages.length + ' pages have almost no text. Scans, handwriting and pictures are missing.');
      else if (blank) d.note = blank + ' of ' + d.pages.length + ' pages have almost no text.';
    } catch (e) { return fail('fail', /password/i.test(e.message) ? 'It is locked with a password.' : String(e.message || e).slice(0, 160)); }
    return d;
  };

  // ---------- names, kinds, dates ----------
  // "E MCH 212, Section 001: Dynamics" → { id: emch212, code: E MCH 212, title: Dynamics }
  // Real names carry the semester and the words of the school's system: "Section Merge: FA30 CHEM110 - Section 1,2", "PHYS 101 Fa 2030".
  const TERM = '(?:fall|autumn|spring|summer|winter|fa|sp|su|wi)\\.?', YEAR = "(?:'?\\d\\d|20\\d\\d)", TERMS = new RegExp('[\\s,:–-]*\\(?\\b(?:' + TERM + ' ?' + YEAR + '|20\\d\\d ' + TERM + ')\\b\\)?', 'gi');
  I.courseName = function (s) {
    s = String(s || '').replace(/\s+/g, ' ').replace(/^\s*(?:section merge|merged?|cross-?listed)\s*:\s*/i, '').trim(); const m = [...s.matchAll(/\b([A-Z]{1,5}(?: [A-Z]{2,5})?)[ -]?(\d{2,4}[A-Z]{0,2})\b/g)].find((x) => !new RegExp('^' + TERM + '$', 'i').test(x[1]) || !/^(\d\d|20\d\d)$/.test(x[2])); if (!m) return { id: slug(s, 'c') || 'course', code: s.slice(0, 20), title: s };
    let t = s.slice(m.index + m[0].length).replace(/\([^)]*--[^)]*\)/g, '').replace(/^[\s,:-]*((sec(tion|\.)?|lec(ture)?)\s*)?[\d]{3}[A-Z]?\b/i, '').replace(/\((?:0*\d{1,3}|SP|FA|SU|Spring|Fall|Summer)[^)]*\)/gi, '').replace(TERMS, ' ').replace(/[\s,:–-]*\bsec(?:tion)?s? ?\d[\d, &-]*$/i, '').replace(/\s+/g, ' ').replace(/^[\s,:.–-]+|[\s,:–-]+$/g, '');
    return { id: (m[1].replace(/ /g, '') + m[2]).toLowerCase(), code: m[1] + ' ' + m[2], title: t || m[1] + ' ' + m[2] };
  };
  const slug = (s, pre) => { let t = String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24).replace(/_+$/, ''); if (t && !/^[a-z]/.test(t)) t = (pre || 'u') + t; return t; };
  I.slug = slug;
  // Which course does a loose file belong to? Its name says it ("CE360_L03.pdf"), or the top of its first pages does.
  const CODE = /(?<![A-Za-z0-9.])([A-Z]{1,5}(?: [A-Z]{2,5})?)[ _-]?(\d{3,4}[A-Z]{0,2})(?![A-Za-z0-9%]|[.,-]\d)/g, NOCODE = /^(HW|LABS?|EXAM|QUIZ|TEST|PAGE|PG|PP|FIG|EQN?|CH|CHAP|LEC|WEEK|WK|ROOM|RM|SEC|ISO|ASTM|ANSI|IEEE|ACI|AISC|ASHRAE|NFPA|ASCE|ASME|SAE|DIN|EN|BS|TEL|PHONE|FAX|FALL|AUTUMN|SPRING|SUMMER|WINTER|TERM|JAN|FEB|MAR|MARCH|APR|APRIL|MAY|JUNE?|JULY?|AUG|SEPT?|OCT|NOV|DEC|UNIT|PART|TABLE|STEP|NOTES?|ID|PO|BOX|VOL|NO|AND|THE|FOR|OF|IN|PDF|USA|RE|PH|PSI|KPA|MPA|BLDG|HALL|FORUM|RFC|PROB|EX|SLIDE|TOPIC|CLASS|GRADE|TYPE|YEAR|SINCE|COVID|WIN|HTTP|UTF|SHA|MP|IMG|DSC|SCAN|DOC|COPY|FINAL|ROUTE|GRADE|STEEL|W|A|L|C|HSS)$/;
  I.courseIn = function (name, pages, known) {
    const tops = [base(name).replace(/\.\w+$/, '').replace(/_/g, ' ')].concat((pages || []).slice(0, 2).join('\n').slice(0, /syllabus/i.test(name) ? 900 : 500).split('\n')), hits = [];
    tops.forEach((l, i) => { for (const m of l.matchAll(CODE)) { const dep = m[1].replace(/ /g, ''); if (dep.length < 2 || NOCODE.test(dep) || NOCODE.test(m[1].split(' ')[0]) || (m[2].length === 4 && /^(19|20)\d\d$/.test(m[2]) && i === 0)) continue; const n = I.courseName(l.slice(m.index)); n.title = i === 0 || n.title === n.code ? n.code : n.title.replace(/\s*[-–—|:,(]?\s*\b(spring|summer|fall|autumn|winter)\b.*$/i, '').replace(/\s*[-–—|:,(]*\s*\b(lecture|lec|week|module|chapter|homework|exam|notes|slides|syllabus|section|instructor|prof(essor)?|dr)\b.*$/i, '').slice(0, 60).trim() || n.code; hits.push(n); } });
    const h = hits.find((n) => known && known[n.id]) || hits[0]; if (!h) return null; const t = hits.find((n) => n.id === h.id && n.title !== n.code && /[a-z]{3}/.test(n.title)); return known && known[h.id] ? { id: h.id, code: known[h.id].code, title: known[h.id].title } : Object.assign({}, h, { title: t ? t.title : h.code });
  };
  // Many schools give a term no dates, only a name: "203031FA", "Spring 2031". The name says enough to refuse a date from another term.
  I.termSpan = function (name) {
    const s = String(name || ''), a = /(20\d\d)(\d\d)(FA|SP|SU)\b/.exec(s), b = /\b(fall|autumn|spring|summer|winter)\b[^\d]{0,3}(20\d\d)/i.exec(s) || ((m) => m && [0, m[2], m[1]])(/\b(20\d\d)[^\w]{0,3}(fall|autumn|spring|summer|winter)\b/i.exec(s)); if (!a && !b) return null;
    const k = (a ? a[3] : b[1]).slice(0, 2).toUpperCase(), y = a ? (k === 'FA' ? +a[1] : Math.floor(+a[1] / 100) * 100 + +a[2]) : +b[2], m = { FA: [7, 11, 31], AU: [7, 11, 31], SP: [0, 4, 20], SU: [4, 7, 31], WI: [0, 2, 31] }[k]; return m ? { from: new Date(y, m[0], 1).getTime(), to: new Date(y, m[1], m[2], 23, 59).getTime() } : null;
  };
  I.termName = (name) => { const m = /\b\d{6}(FA|SP|SU)\b/.exec(name || ''), t = m && I.termSpan(name); return t ? { FA: 'Fall ', SP: 'Spring ', SU: 'Summer ' }[m[1]] + new Date(t.from).getFullYear() : String(name || ''); }; // "203031FA" → "Fall 2030"
  const NOT_REAL = /\b(reviews?|practice|samples?|study guide|corrections?|wrappers?|reflections?|solutions?|prep|survey|answer key|formulas?|sign[- ]?up|mock|past|old|retake policy|examples?|extra credit|corrections|proctorio|attendance|replacements?)\b/i;
  I.kindOf = function (title, group) {
    const t = String(title || ''), g = String(group || '');
    if (/\b(mid-?terms?|exams?|examination|final)\b/i.test(t) || (/\b(exams?|mid-?terms?|tests?)\b/i.test(g) && !/home|quiz/i.test(g))) { if (NOT_REAL.test(t) || /\b(project|paper|report|presentation|draft|portfolio|essay|poster|submissions?|practicum|deliverables?)\b/i.test(t)) return NOT_REAL.test(t) ? 'other' : 'project'; return 'exam'; }
    if (/\btest\b/i.test(t) && !NOT_REAL.test(t)) return 'exam';
    if (/quiz/i.test(t + ' ' + g)) return NOT_REAL.test(t) ? 'other' : 'quiz'; if (/home ?work|\bhw\b|problem set|assignment/i.test(t + ' ' + g)) return 'homework'; if (/\blab\b/i.test(t + ' ' + g)) return 'lab'; if (/project|report/i.test(t + ' ' + g)) return 'project'; return 'other';
  };
  // ---------- calendar feed ----------
  I.parseICS = function (txt) {
    const L = String(txt).replace(/\r?\n[ \t]/g, '').split(/\r?\n/), out = []; let e = null;
    const un = (s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
    L.forEach((l) => {
      if (l === 'BEGIN:VEVENT') e = {}; else if (l === 'END:VEVENT') { if (e && e.title && e.at) out.push(e); e = null; } else if (e) {
        const m = /^([A-Z-]+)((?:;[^:;=]+=(?:"[^"]*"|[^;:]*))*):(.*)$/.exec(l); if (!m) return;
        if (m[1] === 'SUMMARY') { const s = un(m[3]).trim(), c = /\s*\[([^\]]+)\]\s*$/.exec(s); e.title = c ? s.slice(0, c.index) : s; e.course = c ? c[1] : ''; }
        if (m[1] === 'UID') e.uid = m[3].trim(); if (m[1] === 'LOCATION') e.place = un(m[3]).trim();
        if (m[1] === 'DTSTART') { const d = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(m[3]); if (d) { e.dateOnly = !d[4]; const a = [+d[1], +d[2] - 1, +d[3], +(d[4] || 8), +(d[5] || 0)]; e.at = d[7] ? Date.UTC(...a) : new Date(...a).getTime(); } }
      }
    });
    return out;
  };
  // ---------- syllabus: weights and exam dates, as suggestions with their own line as proof ----------
  const MON = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec', DATE = new RegExp('\\b(' + MON + ')[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (20\\d\\d))?|\\b(\\d{1,2})/(\\d{1,2})(?:/(20)?(\\d\\d))?\\b', 'i'), TIME = /\b(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/i;
  I.parseDate = function (s, now) {
    const m = DATE.exec(s); if (!m) return null; const t = TIME.exec(s), mo = m[1] ? MON.split('|').indexOf(m[1].toLowerCase()) : +m[4] - 1, d = +(m[2] || m[5]); if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;
    let y = m[3] ? +m[3] : m[7] ? 2000 + +m[7] : null; const h = t ? (+t[1] % 12) + (/p/i.test(t[3]) ? 12 : 0) : 8, mi = t ? +(t[2] || 0) : 0;
    if (y == null) { y = new Date(now).getFullYear(); const span = (yy) => new Date(yy, mo, d, h, mi).getTime() - now; if (span(y) < -90 * 864e5) y++; else if (span(y) > 300 * 864e5) y--; }
    const r = new Date(y, mo, d, h, mi); return r.getMonth() === mo ? { at: r.getTime(), dateOnly: !t } : null;
  };
  I.parseSyllabus = function (text, now) {
    const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean), W = [], X = [];
    lines.forEach((l) => {
      const p = /^(.{3,80}?)[\s:|(–-]*\b(\d{1,3}(?:\.\d+)?)\s*%/.exec(l);
      if (p && +p[2] <= 100 && !/\b(late|penalt|deduct|minimum|at least|above|below|or higher|lose|per day|attendance of)\b/i.test(l) && !/^[A-F][+-]?\b/.test(l)) W.push({ name: p[1].replace(/^[•*\d.)\s]+/, '').replace(/[\s:|(–-]+$/, ''), weight: +p[2], line: l.slice(0, 140) });
      const ex = l.replace(/\bfinal (?:\w+ )?(?:submissions?|projects?|reports?|papers?|drafts?|presentations?|designs?|deliverables?|essays?|portfolios?|posters?|versions?|grades?)\b/gi, ' '); // "Final submission due Nov. 3" is a project
      if (/\b(mid-?term|exam|final)\b/i.test(ex) && !NOT_REAL.test(l)) { const d = I.parseDate(l, now); if (d) { const o = /\b(first|second|third|fourth) (mid-?term|exam)\b/i.exec(ex), n = /\b((?:mid-?term|final|exam)(?: exam)?\s*(?:#?\s*\d+(?![\d/]|:\d)|[IVX]+\b)?)/i.exec(ex); X.push(Object.assign({ title: o ? 'Exam ' + ({ f: o[1][1] === 'i' ? 1 : 4, s: 2, t: 3 })[o[1][0].toLowerCase()] : (n ? n[1] : 'Exam').replace(/\s+/g, ' ').trim(), line: l.slice(0, 140) }, d)); } }
    });
    let best = null; for (let i = 0; i < W.length && !best; i++) { let s = 0; for (let j = i; j < W.length && j < i + 14; j++) { s += W[j].weight; if (Math.abs(s - 100) < 0.6 && j > i) { best = W.slice(i, j + 1); break; } if (s > 101) break; } }
    return { weights: best || [], exams: X };
  };

  // ---------- one course record, whatever it came from ----------
  const blank = (n) => ({ id: n.id, code: n.code, title: n.title, groups: [], assess: [], modules: [], docs: [], notes: [], score: null, term: null });
  function addExam(r, x) { const id = 's' + M.hashStr(x.title.toLowerCase() + x.at).toString(36); if (!r.assess.some((a) => a.id === id)) r.assess.push({ id, title: x.title, at: x.at, dateOnly: x.dateOnly, kind: 'exam', weight: 0, points: 0, from: 'syllabus', line: x.line }); }
  function addSyllabus(r, text, now) {
    const s = I.parseSyllabus(text, now);
    s.exams.forEach((x) => addExam(r, x));
    if (s.weights.length && !r.groups.some((g) => g.weight > 0 && !r.byPoints)) { r.groups = s.weights.map((w, i) => ({ id: 'w' + i, name: w.name, weight: w.weight })); r.weightsFrom = 'syllabus'; r.byPoints = false; }
  }
  I.addSyllabus = addSyllabus;

  // ---------- exams: one list, doubts attached ----------
  const same = (t) => { const s = String(t).toLowerCase().replace(/mid-?term/g, 'exam'), n = /(\d+|\b[ivx]+\b)/.exec(s); return (/\bfinal\b/.test(s) ? 'final' : 'exam') + (n && !/\bfinal\b/.test(s) ? { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 }[n[1]] || n[1] : ''); };
  I.exams = function (r, now) {
    const l = r.assess.filter((a) => a.kind === 'exam' && !a.gone), by = {}, rank = { mine: 0, canvas: 1, calendar: 2, feed: 3, syllabus: 4 };
    l.forEach((a) => { const k = same(a.title); (by[k] = by[k] || []).push(a); });
    const dated = r.assess.filter((a) => a.at && a.kind !== 'exam').map((a) => a.at).sort((a, b) => a - b), mid = dated.length >= 4 ? dated[dated.length >> 1] : null;
    // "The exam is on Feb 26" in a text, while numbered exams are known: a second mention, not another exam.
    if (by.exam && by.exam.every((a) => a.from === 'syllabus' && !a.mine) && Object.keys(by).some((k) => /^exam\d/.test(k))) delete by.exam;
    const told = {}; if (r.weightsFrom === 'syllabus') r.groups.forEach((g) => { if (I.kindOf(g.name, '') === 'exam') told[same(g.name)] = g.weight; });
    const day = (t) => new Date(t).toDateString();
    return Object.values(by).map((g) => {
      // One exam number can still be two exams ("Exam" twice without a number): keep apart if the course lists both.
      const real = g.filter((a) => /^(canvas|feed)$/.test(a.from)); return real.length > 1 && /^exam$/.test(same(real[0].title)) && new Set(real.map((a) => day(a.at))).size === real.length ? real.map((a) => [a]) : [g];
    }).flat().map((g) => {
      g = g.slice().sort((a, b) => rank[a.from] - rank[b.from]); const withDate = g.filter((a) => a.at), top = g.find((a) => a.mine) || withDate[0] || g[0], doubts = [];
      const at = top.mine || top.at; const other = withDate.find((a) => a !== top && day(a.at) !== day(top.at));
      if (!top.mine) {
        if (!at) doubts.push('No date yet.');
        else {
          if (other) doubts.push((SRC[top.from] || top.from) + ' says ' + short(top.at) + '. ' + (SRC[other.from] || other.from) + ' says ' + short(other.at) + '.');
          const from = r.term && r.term.from, to = r.term && r.term.to;
          if ((to && at > to + 21 * 864e5) || (from && at < from - 7 * 864e5) || (mid && Math.abs(at - mid) > 150 * 864e5)) doubts.push('This date is outside the term. It may be left over from an earlier semester.');
          if (top.from === 'canvas' && new Date(at).getHours() === 23 && new Date(at).getMinutes() === 59) doubts.push('The time is Canvas’s default (11:59 pm), not the real start.'); else if (top.dateOnly) doubts.push('The time is unknown.');
        }
      }
      const stale = doubts.some((d) => /outside the term/.test(d)), k0 = same(top.title), w = told[k0] != null ? told[k0] : Math.max(0, ...g.map((a) => a.weight || 0));
      return { id: top.id, name: top.title.slice(0, 60), at, weight: w / 100, place: g.map((a) => a.place).find(Boolean) || '', from: top.mine ? 'mine' : top.from, line: top.line, doubts, use: !!at && !stale, units: top.units || null, done: top.done };
    }).sort((a, b) => (a.at || 9e15) - (b.at || 9e15));
  };
  const SRC = { canvas: 'The assignment list', calendar: 'The Canvas calendar', feed: 'The calendar feed', syllabus: 'The syllabus text', mine: 'You' };
  const short = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  // ---------- merge: importing twice changes only what changed ----------
  // Returns the new record and a list of changes in words. Your own corrections (mine, units) always survive.
  I.merge = function (old, inc, now) {
    if (!old) return { rec: Object.assign(inc, { synced: now }), changes: [] };
    const ch = [], r = Object.assign({}, old), full = inc.canvas != null; // only a full read of a course may say that something is gone. Files never do
    ['title', 'code', 'term', 'canvas', 'syllabus', 'byPoints', 'weightsFrom'].forEach((k) => { if (inc[k] != null && inc[k] !== '' && !(old.canvas && !full)) r[k] = inc[k]; });
    if (inc.score != null) { if (old.score != null && Math.abs(old.score - inc.score) >= 0.1) ch.push('Course grade ' + old.score + ' % → ' + inc.score + ' %'); r.score = inc.score; }
    if (inc.groups.length && (full || !old.groups.length)) { inc.groups.forEach((g) => { const o = old.groups.find((x) => x.name === g.name); if (o && Math.abs(o.weight - g.weight) >= 0.5) ch.push(g.name + ' now counts ' + Math.round(g.weight) + ' % (was ' + Math.round(o.weight) + ' %)'); }); r.groups = inc.groups; }
    if (inc.modules.length) { inc.modules.forEach((m) => { if (!old.modules.some((x) => x.id === m.id)) ch.push('New module: ' + m.name); }); r.modules = full ? inc.modules : old.modules.concat(inc.modules.filter((m) => !old.modules.some((x) => x.id === m.id))); }
    if (full) r.missing = inc.missing;
    const by = new Map(old.assess.map((a) => [a.id, a])), list = [];
    inc.assess.forEach((a) => { const o = by.get(a.id); by.delete(a.id); const x = Object.assign({}, o || {}, a, o ? { mine: o.mine, units: o.units } : {}); delete x.gone; list.push(x); if (!o) { if (a.kind === 'exam' || a.kind === 'quiz') ch.push('New: ' + a.title + (a.at ? ', ' + short(a.at) : '')); } else if ((o.at || 0) !== (a.at || 0) && (a.kind === 'exam' || a.kind === 'quiz')) ch.push(a.title + ' moved: ' + (o.at ? short(o.at) : 'no date') + ' → ' + (a.at ? short(a.at) : 'no date')); });
    by.forEach((o) => { const sameSource = full ? /^(canvas|calendar|syllabus)$/.test(o.from) : inc.feed && o.from === 'feed'; if (sameSource && !o.mine) { if (!o.gone && o.kind === 'exam') ch.push('No longer listed: ' + o.title); list.push(Object.assign({}, o, { gone: true })); } else list.push(o); });
    r.assess = list; r.docs = mergeDocs(old.docs, inc.docs, ch); r.synced = now; return { rec: r, changes: ch };
  };
  // Same content: nothing happens. Same name with other content: a new version replaces the old one.
  function mergeDocs(old, inc, ch) {
    const out = old.slice();
    inc.forEach((d) => { if (out.some((x) => x.id === d.id)) { const x = out.find((y) => y.id === d.id); if (!x.module && d.module) x.module = d.module; if (x.status === 'fail' && d.status !== 'fail') Object.assign(x, d); return; } const i = out.findIndex((x) => x.name === d.name && (x.module || '') === (d.module || x.module || '')); if (i >= 0) { ch.push('Updated file: ' + d.name); out[i] = Object.assign({}, d, { module: d.module || out[i].module, was: out[i].id }); } else { ch.push('New file: ' + d.name); out.push(d); } });
    return out;
  }
  I.mergeDocs = mergeDocs;

  // ---------- a pile of files → course records ----------
  // files = [{ name, bytes: Uint8Array | () => Promise }]. o.into: the course to use for files that name none.
  I.take = async function (files, o) {
    o = o || {}; const now = o.now || Date.now(), recs = {}, loose = [], report = [], step = o.progress || (() => {}); let done = 0;
    const bytes = async (f) => (typeof f.bytes === 'function' ? f.bytes() : f.bytes);
    const recOf = (n) => (recs[n.id] = recs[n.id] || blank(n));
    async function readAll(list, tag) { for (const f of list) { step(++done, base(f.name)); let u; try { u = await f.read(); } catch (e) { loose.push(tag({ name: base(f.name), path: f.name, id: 'x' + M.hashStr(f.name), kind: ext(f.name), pages: [], status: 'fail', note: e.message })); continue; } loose.push(tag(await I.readFile(f.name, u))); } }
    for (const f of files) {
      const k = ext(f.name); step(++done, base(f.name));
      try {
        const u = await bytes(f);
        if (k === 'ics') { // a calendar feed holds every course; only exams and quizzes matter here
          const ev = I.parseICS(dec.decode(u)); if (!ev.length) throw new Error('There are no events in this calendar.');
          ev.forEach((e) => { const kind = I.kindOf(e.title, ''), n = e.course && I.courseName(e.course); if (!n || !/\d/.test(n.id)) return; const r = recOf(n); r.feed = true; if (kind === 'exam' || kind === 'quiz') r.assess.push({ id: 'f' + (/(\d+)\s*$/.exec(e.uid || '') || [, M.hashStr(e.title)])[1], title: e.title.slice(0, 120), at: e.at, dateOnly: e.dateOnly, place: (e.place || '').slice(0, 60), kind, weight: 0, points: 0, from: 'feed' }); });
          report.push({ name: base(f.name), ok: true, note: ev.length + ' calendar entries' }); continue;
        }
        if (/^(zip|imscc|epub)$/.test(k)) {
          const z = I.unzip(u), rest = z.filter((x) => !/(^|\/)(imsmanifest\.xml|mimetype|META-INF\/|.*\.(css|js|opf|ncx|xml|qti|json|ttf|woff2?))/i.test(x.name));
          if (rest.length) { const n = I.courseName(base(f.name).replace(/_/g, ' ').replace(/\.\w+$/, '')), named = /\d/.test(n.id) && /^[a-z]+\d+[a-z]*$/.test(n.id) ? n : null; await readAll(rest, (d) => { d.course = named ? recOf(named).id : ''; const dir = d.path.split('/').slice(0, -1).pop(); d.folder = dir && !/^(files?|content|web_resources|viewer|EPUB|OEBPS|course files)$/i.test(dir) ? dir : ''; return d; }); }
          report.push({ name: base(f.name), ok: true, note: z.length + ' files inside' }); continue;
        }
        const d = await I.readFile(f.name, u); if (f.folder) d.folder = f.folder; loose.push(d);
      } catch (e) { report.push({ name: base(f.name), ok: false, note: String(e.message || e) }); }
    }
    // A loose file goes to the course it names. One that names none follows the others of the same drop, if they agree.
    const says = {}; if (!o.into && !Object.keys(recs).length) loose.forEach((d) => { const g = !d.course && I.courseIn(d.name, d.pages, o.known); if (g) { d.course = g.id; d.guess = true; if (!says[g.id] || (says[g.id].title === says[g.id].code && g.title !== g.code)) says[g.id] = g; } });
    const agreed = Object.keys(says).length === 1 ? Object.keys(says)[0] : ''; Object.values(says).forEach((n) => { recs[n.id] = blank(n); recs[n.id].guessed = true; });
    loose.forEach((d) => { const id = d.course || o.into || agreed || (Object.keys(recs).length === 1 ? Object.keys(recs)[0] : ''); delete d.course; if (!id) { d.orphan = true; return; } const r = recs[id] || (recs[id] = blank(o.known && o.known[id] ? o.known[id] : { id, code: id.toUpperCase(), title: id })); if (!r.docs.some((x) => x.id === d.id)) r.docs.push(d); if (/syllabus/i.test(d.name) && d.pages.length) addSyllabus(r, d.pages.join('\n'), (r.term && r.term.from) || now); });
    const orphans = loose.filter((d) => d.orphan); return { recs, orphans, report };
  };

  // ---------- topics: what to draft next ----------
  // Modules first. Without modules: folders, then "Week 3" / "Lecture 07" / "Ch 12" in the file name, then one file each.
  I.topics = function (r) {
    const use = r.docs.filter((d) => (d.status === 'ok' || d.status === 'thin') && !/syllabus|schedule|roster|calendar/i.test(d.name)), out = [], left = new Set(use);
    r.modules.forEach((m) => { const ds = use.filter((d) => d.module === m.id); if (ds.length) { out.push({ id: m.id, name: m.name, order: m.order, docs: ds.map((d) => d.id) }); ds.forEach((d) => left.delete(d)); } });
    // A file outside the modules goes to the module that already holds its chapter. What is left without a number is one topic, not twenty.
    const part = (n) => { const w = /\b(chapter|ch|lecture|lec|unit|section|sec)[ _.-]*0*(\d{1,2})\b/i.exec(String(n).replace(/_/g, ' ')); return w ? { l: 'l', c: 'c', u: 'u', s: 's' }[w[1][0].toLowerCase()] + +w[2] : ''; };
    if (out.length > 2) { const vote = {}; out.forEach((t) => t.docs.forEach((id) => { const k = part((use.find((d) => d.id === id) || {}).name); if (k) { vote[k] = vote[k] || {}; vote[k][t.id] = (vote[k][t.id] || 0) + 1; } })); left.forEach((d) => { const v = !d.folder && vote[part(d.name)]; if (!v) return; const best = Object.keys(v).sort((a, b) => v[b] - v[a])[0]; out.find((t) => t.id === best).docs.push(d.id); left.delete(d); }); }
    const alone = [...left].filter((d) => !d.folder && !/\b(week|wk|lecture|lec|l|chapter|ch|module|mod|unit|topic|section|sec)[ _.-]*0*(\d{1,2})\b/i.test(d.name.replace(/_/g, ' '))); if (alone.length > 3 && use.length > 12) { alone.forEach((d) => left.delete(d)); out.push({ id: 'other_files', name: 'Other files', order: 200, docs: alone.map((d) => d.id) }); }
    const g = new Map(); left.forEach((d) => { const w = /\b(week|wk|lecture|lec|l|chapter|ch|module|mod|unit|topic|section|sec)[ _.-]*0*(\d{1,2})\b/i.exec(d.name.replace(/_/g, ' ')), word = w && ({ wk: 'Week', lec: 'Lecture', l: 'Lecture', ch: 'Chapter', mod: 'Module', sec: 'Section' }[w[1].toLowerCase()] || w[1][0].toUpperCase() + w[1].slice(1).toLowerCase()); const key = d.folder || (w ? word + ' ' + +w[2] : d.name.replace(/\.\w+$/, '')); if (!g.has(key)) g.set(key, { name: key.slice(0, 60), title: !d.folder && d.title ? d.title : '', order: 100 + (w ? +w[2] : 50), docs: [] }); g.get(key).docs.push(d.id); });
    const ids = new Set(out.map((x) => x.id)); g.forEach((x) => { let id = slug(x.name, 'u') || 'u'; const b = id; for (let i = 2; ids.has(id); i++) id = b + '_' + i; ids.add(id); x.name = x.title || x.name.replace(/_+/g, ' ').replace(/^[A-Z]{2,5} ?\d{3,4}[A-Z]? +(?=\S{3})/, '').replace(/^[a-z]/, (c) => c.toUpperCase()); delete x.title; out.push(Object.assign({ id }, x)); });
    return out.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, undefined, { numeric: true }));
  };
})(typeof window !== 'undefined' ? window : globalThis);
