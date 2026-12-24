/* Margin of Error — the shelf: your imported courses, kept in this browser (IndexedDB), and a folder it can watch.
   A record (js/ingest.js) holds dates, weights, topics, files and units. The text of the files lives beside it.
   Units become playable here: record → M.forge.pack → M.registerPack. */
(function (G) {
  'use strict';
  const M = G.MOE, I = M.ingest, F = M.forge, X = (M.shelf = {});
  const recs = {}, mem = { text: {}, kv: {} }; let db = null;
  X.recs = recs; X.blocked = false;
  const HUES = [14, 205, 130, 285, 48, 330, 172, 245, 90];

  // ---------- storage ----------
  const wait = (rq) => new Promise((ok, no) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => no(rq.error); });
  function open() {
    return new Promise((ok, no) => {
      const rq = indexedDB.open('margin-of-error', 1); const t = setTimeout(() => no(new Error('timeout')), 3000);
      rq.onupgradeneeded = () => { ['courses', 'text', 'kv'].forEach((s) => rq.result.createObjectStore(s)); };
      rq.onsuccess = () => { clearTimeout(t); rq.result.onversionchange = () => rq.result.close(); ok(rq.result); }; rq.onerror = () => { clearTimeout(t); no(rq.error); };
    });
  }
  const put = async (store, key, val) => { if (!db) { if (store !== 'courses') mem[store][key] = val; return; } const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(val, key); await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error || new Error('The browser refused to store it. Its storage may be full.')); }); };
  const get = async (store, key) => (db ? wait(db.transaction(store).objectStore(store).get(key)) : mem[store] && mem[store][key]);
  const del = async (store, key) => { if (db) await wait(db.transaction(store, 'readwrite').objectStore(store).delete(key)); else if (mem[store]) delete mem[store][key]; };

  X.kv = { get: (k) => get('kv', k), put: (k, v) => put('kv', k, v), del: (k) => del('kv', k), real: () => !!db };

  // Called before the save is read: the courses must exist first. Never blocks the game for long.
  X.load = async function () {
    try {
      db = await open();
      const s = db.transaction('courses').objectStore('courses'), all = await wait(s.getAll());
      all.forEach((r) => { recs[r.id] = r; });
      if (navigator.storage && navigator.storage.persist && all.length) navigator.storage.persist().catch(() => {});
    } catch (e) { X.blocked = true; db = null; }
    Object.keys(recs).forEach((id) => { try { X.build(id); } catch (e) { console.error('Course ' + id + ' did not load', e); } });
  };
  X.save = (r) => put('courses', r.id, r);
  X.text = (id) => get('text', id);
  X.keepText = async (id, pages) => { if (pages && pages.length) await put('text', id, pages); };
  async function textFor(u) { const o = {}; for (const s of u.sources || []) { const p = await X.text(s.id); if (p) o[s.id] = p; } return o; }

  // ---------- record → playable course ----------
  const isStarter = (id) => M.starter && M.starter.course.id === id;
  X.rec = (id) => recs[id] || (isStarter(id) ? Object.assign({ groups: [], assess: [], modules: [], docs: [], units: [] }, M.starter.course) : null);
  X.live = (e) => new Set(Object.keys(e.state || {}).filter((k) => e.state[k] === 'live'));
  X.examsOf = (r) => I.exams(r, Date.now());
  X.build = function (id) {
    const r = X.rec(id); if (!r) return null;
    const units = (isStarter(id) && !r.noStarter ? M.starter.units.map((u) => ({ unit: u, live: null })) : []).concat((r.units || []).map((e) => ({ unit: e.unit, live: X.live(e) })));
    const p = F.pack({ id, code: r.code, title: r.title, hue: r.hue, format: r.format, units, exams: X.examsOf(r).filter((e) => e.use).map((e) => ({ name: e.name, at: e.at, weight: e.weight, units: e.units, place: e.place })) });
    p.score = r.score == null ? null : r.score; const e = p.exams[p.exams.length - 1]; p.stakes = p.exams.reduce((s, x) => Math.max(s, x.weight || 0), 0) || (e ? 0.2 : 0.1);
    p.until = r.term && r.term.to && !(e && /\bfinal\b/i.test(e.name)) ? r.term.to : X.examsOf(r).some((x) => !x.at) ? Infinity : 0; // between two exams, when the next one has no date yet, the course is not over
    if (p.kcs.length) M.registerPack(p); else if (M.packs[id]) M.dropPack(id);
    return p;
  };
  X.playable = (id) => !!M.packs[id];
  // Some courses are built into the game, with problems made by hand. Files for the same course must not replace them: they become a
  // course of their own beside it, "Linear algebra, your files", and stay in it from then on.
  X.ownId = (id) => (M.packs[id] && !M.packs[id].made && !isStarter(id) && !recs[id] ? id + '_files' : id);

  // ---------- importing ----------
  // files = [{ name, bytes }]. Returns [{ id, code, isNew, changes, docs }], plus files without a course and files that failed.
  X.take = async function (files, o) {
    o = o || {}; const known = Object.assign({}, recs); if (M.starter && !recs[M.starter.course.id]) known[M.starter.course.id] = M.starter.course;
    const got = await I.take(files, { into: o.into, known, progress: o.progress, now: o.now }), out = [];
    for (const id0 of Object.keys(got.recs)) {
      const id = X.ownId(id0), inc = got.recs[id0], texts = {}; if (id !== id0) inc.title = (/[·(]/.test(M.packs[id0].title) && inc.title !== inc.code ? inc.title : M.packs[id0].title) + ', your files'; inc.docs = inc.docs.map((d) => { texts[d.id] = d.pages; const m = Object.assign({}, d, { n: d.pages.length }); delete m.pages; return m; });
      if (inc.feed && !recs[id] && !inc.docs.length && o.onlyKnown) continue;
      const guessed = inc.guessed; delete inc.guessed; const isNew = !recs[id], old = recs[id] || (isStarter(id) ? X.rec(id) : null), m = I.merge(old && (old.assess.length || old.docs.length || !isNew) ? old : null, inc, o.now || Date.now()), r = m.rec;
      r.id = id; r.units = (old && old.units) || []; if (r.hue == null) r.hue = (old && old.hue) != null ? old.hue : HUES.find((h) => !Object.values(M.packs).some((p) => Math.abs(p.hue - h) < 14)) || HUES[M.hashStr(id) % HUES.length];
      r.log = ((old && old.log) || []).concat(m.changes.map((t) => ({ t: o.now || Date.now(), m: t }))).slice(-60);
      for (const d of r.docs) if (texts[d.id] && texts[d.id].length) await put('text', d.id, texts[d.id]);
      if (guessed && isNew && isStarter(id)) { r.code = M.starter.course.code; r.title = M.starter.course.title; }
      recs[id] = r; await X.save(r); X.build(id); out.push(await arrived({ id, code: r.code, isNew, guessed, changes: m.changes, docs: inc.docs }));
    }
    return { courses: out, orphans: got.orphans, report: got.report };
  };
  // What came in becomes playable at once: questions cut from the notes, and which topics they lie in.
  async function arrived(c) {
    const r = recs[c.id], ids = new Set(c.docs.map((d) => d.id)), ts = I.topics(r).filter((t) => t.docs.some((d) => ids.has(d))); c.made = 0;
    try { c.made = await X.makeCards(c.id, ts.map((t) => t.id)); } catch (e) { console.error(e); } // without them the course still opens
    c.topics = ts.map((t) => t.id); return c;
  }
  // Files that named no course, now that you said which one it is.
  X.adopt = async function (n, docs) {
    { const id = X.ownId(n.id); if (id !== n.id) n = { id, code: n.code, title: M.packs[n.id].title + ', your files' }; }
    if (!recs[n.id]) recs[n.id] = isStarter(n.id) ? X.rec(n.id) : Object.assign({ groups: [], assess: [], modules: [], docs: [], units: [] }, n); const r = recs[n.id], isNew = !r.synced, ch = [], ms = [];
    for (const d of docs) { const m = Object.assign({}, d, { n: d.pages.length }); delete m.pages; delete m.orphan; await X.keepText(d.id, d.pages); ms.push(m); r.docs = I.mergeDocs(r.docs, [m], ch); if (/syllabus/i.test(d.name) && d.pages.length) I.addSyllabus(r, d.pages.join('\n'), Date.now()); }
    if (r.hue == null) r.hue = HUES.find((h) => !Object.values(M.packs).some((p) => Math.abs(p.hue - h) < 14)) || 205; r.synced = Date.now(); await X.save(r); X.build(n.id); return arrived({ id: n.id, code: r.code, isNew, changes: isNew ? [] : ch, docs: ms });
  };
  // The other way: these files were put into the wrong course. A course that holds nothing else goes with them.
  X.takeBack = async function (id, docs) {
    const r = recs[id], ids = new Set(docs.map((d) => d.id)), out = []; for (const d of r.docs.filter((x) => ids.has(x.id))) out.push(Object.assign({}, d, { pages: (await X.text(d.id)) || [], orphan: true }));
    const gone = I.topics(r).filter((t) => t.docs.every((d) => ids.has(d))).map((t) => t.id); r.docs = r.docs.filter((d) => !ids.has(d.id)); r.units = r.units.filter((e) => !(e.unit.by === 'cards' && gone.includes(e.unit.unit.id)));
    if (!r.docs.length && !r.units.length && !r.canvas && !r.assess.some((a) => a.from !== 'syllabus')) await X.remove(id); else { await X.save(r); X.build(id); } return out;
  };
  // Questions cut from the notes (js/notes.js), for one topic or for all. They are lines of your own files, so they go live at once.
  // Returns how many are new. What you threw out stays out.
  X.makeCards = async function (id, topicId) {
    const r = recs[id], had0 = r.units.filter((e) => e.unit.by === 'cards').reduce((s, e) => s + Object.values(e.state).filter((x) => x === 'live').length, 0); let n = 0;
    const all = I.topics(r), found = {}; for (const d of r.docs) if (d.status === 'ok') { const x = { id: d.id, name: d.name, kind: d.kind, pages: (await X.text(d.id)) || [] }, used = new Set(); M.notes.examples(x, used); found[d.id] = { terms: M.notes.find(x), laws: M.notes.laws(x, used) }; }
    // The same slide often comes three times: as the lesson, as the lecture and in the review. It is asked in the first topic that has it.
    const asked = new Set(); all.forEach((t) => { if (topicId && !topicId.includes(t.id)) r.units.forEach((e) => { if (e.unit.by === 'cards' && e.unit.unit.id === t.id) e.unit.skills.forEach((s) => s.problems.forEach((p) => p.cite && asked.add(M.notes.print(p)))); }); });
    for (const t of all) {
      if (topicId && !topicId.includes(t.id)) continue; const docs = []; for (const d of t.docs) { const m = r.docs.find((x) => x.id === d); if (m && m.status === 'ok') docs.push({ id: d, name: m.name, kind: m.kind, pages: (await X.text(d)) || [] }); }
      const rest = Object.keys(found).filter((d) => !t.docs.includes(d)).map((d) => found[d]), u = M.notes.unit(r, t, docs, (r.thrown || []).concat([...asked]), { terms: rest.flatMap((x) => x.terms), laws: rest.flatMap((x) => x.laws) }); if (!u) { r.units = r.units.filter((e) => !(e.unit.by === 'cards' && e.unit.unit.id === t.id)); continue; } u.skills.forEach((s) => s.problems.forEach((p) => asked.add(M.notes.print(p))));
      const e = await X.addUnit(id, u, { quiet: true }); if (e.rejected) continue; Object.keys(e.res.problems).forEach((k) => { if (!e.res.problems[k].errors.length && e.state[k] !== 'off') e.state[k] = 'live'; });
    }
    r.units.forEach((e) => { if (e.unit.by === 'cards') n += Object.values(e.state).filter((x) => x === 'live').length; }); await X.save(r); X.build(id); return Math.max(0, n - had0);
  };
  // A unit from an AI or from a file. Same unit again: the new one replaces it, and approvals survive for unchanged problems.
  X.addUnit = async function (id, unit, o) {
    const r = recs[id] || (isStarter(id) ? (recs[id] = X.rec(id)) : null); if (!r) throw new Error('Import the course first.');
    unit = F.mend(unit); if (!unit || !unit.unit || !unit.course) throw new Error('This is not a unit file.'); unit.course = { id: r.id, code: r.code, title: r.title };
    const cards = unit.by === 'cards', at = r.units.findIndex((e) => e.unit.unit.id === unit.unit.id && (e.unit.by === 'cards') === cards), old = at >= 0 ? r.units[at] : null;
    const taken = new Set(); r.units.forEach((e, i) => { if (i !== at) e.unit.skills.forEach((s) => taken.add(s.id)); }); if (isStarter(id) && !r.noStarter) M.starter.units.forEach((u) => u.skills.forEach((s) => taken.add(s.id)));
    const res = F.check(unit, { text: await textFor(unit), taken, blind: o && o.blind });
    const e = { unit, res, state: {}, blind: (o && o.blind) || null, second: (o && o.second) || null, t: Date.now() };
    if (old) { const same = (k) => { const f = (x) => { const s = x.unit.skills.find((q) => q.id === k.split('/')[0]); return s && JSON.stringify(s.problems.find((p) => p.id === k.split('/')[1])); }; return f(old) && f(old) === f(e); }; Object.keys(old.state).forEach((k) => { if (res.problems[k] && !res.problems[k].errors.length && same(k)) e.state[k] = old.state[k]; }); }
    if (res.errors.length && !(o && o.force)) { e.rejected = true; if (old) { return e; } }
    if (!e.rejected) { if (at >= 0) r.units[at] = e; else r.units.push(e); if (!(o && o.quiet)) { await X.save(r); X.build(id); } }
    return e;
  };
  X.setState = async function (id, unitId, keys, state, cards) { const r = recs[id], e = r.units.find((x) => x.unit.unit.id === unitId && (x.unit.by === 'cards') === !!cards); if (!e) return;
    if (cards) e.unit.skills.forEach((s) => s.problems.forEach((p) => { if (!keys.includes(F.key(s, p)) || !p.cite) return; const h = M.notes.print(p); r.thrown = (r.thrown || []).filter((x) => x !== h).concat(state === 'off' ? [h] : []).slice(-2000); })); // the next import cuts the same line again
    keys.forEach((k) => { if (state === 'live' && (!e.res.problems[k] || e.res.problems[k].errors.length)) return; if (state) e.state[k] = state; else delete e.state[k]; }); await X.save(r); X.build(id); };
  // The second solver's answers. A disagreement takes the problem out of play until it is settled.
  X.second = async function (id, unitId, reply) {
    const r = recs[id], e = r.units.find((x) => x.unit.unit.id === unitId && x.unit.by !== 'cards'); if (!e) throw new Error('There is no unit for this topic yet.'); const c = F.blindCompare(e.unit, reply); if (!c.agree.length && !Object.keys(c.clash).length) throw new Error('That reply answers none of the questions.');
    e.second = { t: Date.now(), agree: c.agree, clash: c.clash, missing: c.missing }; e.blind = c.clash; e.res = F.check(e.unit, { text: await textFor(e.unit), blind: c.clash });
    Object.keys(c.clash).forEach((k) => { delete e.state[k]; }); await X.save(r); X.build(id); return c;
  };
  X.settle = async function (id, unitId, key) { const r = recs[id], e = r.units.find((x) => x.unit.unit.id === unitId && x.unit.by !== 'cards'); if (e.blind) delete e.blind[key]; if (e.second && e.second.clash) delete e.second.clash[key]; e.res = F.check(e.unit, { text: await textFor(e.unit), blind: e.blind }); await X.save(r); X.build(id); };
  X.dropUnit = async function (id, unitId, cards) { const r = recs[id]; r.units = r.units.filter((e) => !(e.unit.unit.id === unitId && (e.unit.by === 'cards') === !!cards)); await X.save(r); X.build(id); };
  // The brief for one topic, ready to paste.
  X.brief = async function (id, topicId) {
    const r = recs[id], t = I.topics(r).find((x) => x.id === topicId), docs = []; for (const d of t.docs) { const m = r.docs.find((x) => x.id === d); docs.push({ id: d, name: m.name, thin: m.status === 'thin', pages: (await X.text(d)) || [] }); }
    const taken = r.units.filter((e) => !(e.unit.unit.id === t.id && e.unit.by !== 'cards')).flatMap((e) => e.unit.skills.map((s) => s.id)).concat(isStarter(id) && !r.noStarter ? M.starter.units.flatMap((u) => u.skills.map((s) => s.id)) : []);
    return Object.assign(F.brief(r, { id: t.id, name: t.name, order: t.order }, docs, { taken }), { topic: t, thin: docs.filter((d) => d.thin).map((d) => d.name) });
  };
  X.setExam = async function (id, examId, f) { const r = recs[id], a = r.assess.find((x) => x.id === examId); if (!a) return; Object.assign(a, f); await X.save(r); X.build(id); };
  X.addExam = async function (id, name, at) { if (!recs[id] && isStarter(id)) recs[id] = X.rec(id); const r = recs[id]; r.assess.push({ id: 'm' + Date.now().toString(36), title: name, at, mine: at, kind: 'exam', weight: 0, points: 0, from: 'mine' }); await X.save(r); X.build(id); };

  // ---------- leaving ----------
  // Nemeses of a course that is not here would crash every screen that names them. They wait aside until it comes back.
  X.park = function () { const S = M.state(); if (!S) return; S.parked = S.parked || {}; Object.entries(S.nemeses).forEach(([k, n]) => { if (!M.packs[n.course]) { S.parked[k] = n; delete S.nemeses[k]; } }); Object.entries(S.parked).forEach(([k, n]) => { if (M.packs[n.course]) { if (!S.nemeses[k]) S.nemeses[k] = n; delete S.parked[k]; } }); if (S.settings.course && !M.packs[S.settings.course]) delete S.settings.course; };
  X.remove = async function (id) { const r = recs[id]; if (!r) return; delete recs[id]; await del('courses', id); for (const d of r.docs) if (!Object.values(recs).some((q) => q.docs.some((x) => x.id === d.id))) await del('text', d.id); if (isStarter(id)) X.build(id); else M.dropPack(id); const S = M.state(); ['away', 'reopened', 'waiting'].forEach((k) => { delete S[k][id]; }); X.park(); M.save(); };
  // A course from a file may come from anyone. Only known fields pass, each with the type the screens expect.
  const T = (s, n) => String(s == null ? '' : s).slice(0, n || 160), N = (x) => (x == null || x === '' || !Number.isFinite(+x) ? null : +x), L = (a, f) => (Array.isArray(a) ? a : []).filter((x) => x && typeof x === 'object').slice(0, 3000).map(f);
  X.clean = (r) => ({ id: r.id, code: T(r.code, 24), title: T(r.title, 80), hue: N(r.hue), score: N(r.score), synced: N(r.synced), canvas: r.canvas == null ? null : T(r.canvas, 24), byPoints: !!r.byPoints, weightsFrom: r.weightsFrom === 'syllabus' ? 'syllabus' : undefined, noStarter: !!r.noStarter, syllabus: T(r.syllabus, 60000), thrown: Array.isArray(r.thrown) ? r.thrown.slice(-2000).map((x) => T(x, 20)) : undefined, term: r.term && typeof r.term === 'object' ? { name: T(r.term.name, 60), from: N(r.term.from), to: N(r.term.to) } : null,
    groups: L(r.groups, (g) => ({ id: T(g.id, 40), name: T(g.name, 80), weight: N(g.weight) || 0 })), modules: L(r.modules, (m) => ({ id: I.slug(m.id, 'm') || 'm', name: T(m.name, 80), order: N(m.order) || 0, items: L(m.items, (x) => ({ title: T(x.title), type: T(x.type, 20), file: T(x.file, 20), page: T(x.page) })) })),
    assess: L(r.assess, (a) => ({ id: T(a.id, 40), title: T(a.title, 120), at: N(a.at), mine: N(a.mine) || undefined, kind: T(a.kind, 20), group: T(a.group, 40), points: N(a.points) || 0, weight: N(a.weight) || 0, from: T(a.from, 20), dateOnly: !!a.dateOnly, place: T(a.place, 60), line: T(a.line), gone: a.gone ? true : undefined, units: Array.isArray(a.units) ? a.units.map((u) => T(u, 40)) : undefined, done: N(a.done) })),
    docs: L(r.docs, (d) => ({ id: T(d.id, 40), name: T(d.name), title: T(d.title, 80) || undefined, kind: T(d.kind, 10), status: /^(ok|thin|skip|fail)$/.test(d.status) ? d.status : 'fail', note: T(d.note, 200), module: T(d.module, 40), folder: T(d.folder, 80), n: N(d.n) || 0, chars: N(d.chars) || 0 })), missing: L(r.missing, (m) => ({ name: T(m.name), why: T(m.why, 200), url: /^https:\/\//.test(m.url || '') ? T(m.url, 400) : '' })), log: L(r.log, (x) => ({ t: N(x.t) || 0, m: T(x.m, 200) })),
    units: L(r.units, (e) => ({ unit: F.mend(e.unit), state: Object.fromEntries(Object.entries(e.state && typeof e.state === 'object' ? e.state : {}).filter(([, v]) => v === 'live' || v === 'off')), blind: e.blind && typeof e.blind === 'object' ? Object.fromEntries(Object.entries(e.blind).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.map((x) => T(x, 200))])) : null, t: N(e.t) || 0 })) });
  X.snapshot = () => JSON.parse(JSON.stringify(Object.values(recs)));
  // Returns the names of units that no longer pass, so that nothing is lost in silence.
  X.restore = function (list) { const lost = []; (Array.isArray(list) ? list : []).forEach((r) => { if (!r || !/^[a-z][a-z0-9_]{0,39}$/.test(r.id || '') || !Array.isArray(r.units) || !Array.isArray(r.assess) || !Array.isArray(r.docs)) return; r = X.clean(r); r.units = r.units.filter((e) => { try { e.res = F.check(e.unit, { blind: e.blind }); e.state = e.state || {}; Object.keys(e.state).forEach((k) => { if (!e.res.problems[k] || e.res.problems[k].errors.length) delete e.state[k]; }); if (!e.res.errors.length) return true; } catch (x) { /* counted below */ } lost.push(((e.unit || {}).unit || {}).name || 'a unit'); return false; });
    const have = recs[r.id]; if (have) { r.units.forEach((e) => { if (!have.units.some((x) => x.unit.unit.id === e.unit.unit.id && x.unit.by === e.unit.by)) have.units.push(e); }); r = have; } // a course you already have only gains what it lacks
    recs[r.id] = r; X.save(r).catch(() => {}); X.build(r.id); }); X.lost = lost; return lost; };

  // ---------- a folder that keeps itself up to date (Chrome and Edge) ----------
  // Drop course files into it, one sub-folder per course. The game reads what is new each time you open it.
  // It writes only into its own sub-folder "_moe": briefs and text for an AI helper on this computer. It reads units back from there.
  X.canFolder = () => typeof G.showDirectoryPicker === 'function';
  X.folder = null;
  X.pickFolder = async function (h) { X.folder = h || (await G.showDirectoryPicker({ id: 'moe-courses', mode: 'readwrite' })); await put('kv', 'folder', X.folder).catch(() => {}); return X.sync(); };
  X.folderState = async function () { if (!X.folder) X.folder = (await get('kv', 'folder').catch(() => null)) || null; if (!X.folder) return 'none'; return X.folder.queryPermission ? X.folder.queryPermission({ mode: 'readwrite' }) : 'granted'; };
  X.askFolder = async () => (X.folder.requestPermission ? X.folder.requestPermission({ mode: 'readwrite' }) : 'granted');
  X.dropFolder = async () => { X.folder = null; await del('kv', 'folder'); await del('kv', 'seen'); };
  async function walk(dir, path, out) { for await (const [name, h] of dir.entries()) { if (/^[._~]/.test(name)) continue; if (h.kind === 'directory') { if (path.length < 6) await walk(h, path.concat(name), out); } else out.push({ name, path, h }); } return out; }
  // Every sub-folder is a course: by its number (emch 212 → emch212), by the title of a course you have, or else by its own name.
  const folderCourse = (name) => { if (!name) return ''; const n = I.courseName(name.toUpperCase().replace(/_/g, ' ')); if (/^[a-z]+\d/.test(n.id)) return n.id; const hit = Object.values(recs).find((r) => r.title.toLowerCase() === name.toLowerCase()); return hit ? hit.id : I.slug(name, 'c'); };
  X.sync = async function (o) {
    o = o || {}; const seen = (await get('kv', 'seen').catch(() => null)) || {}, list = await walk(X.folder, [], []), by = {}, now = {}; const sum = { files: 0, courses: [], orphans: [], report: [], units: [] };
    for (const f of list) { const file = await f.h.getFile(), k = f.path.concat(f.name).join('/'), mark = file.size + ':' + file.lastModified; now[k] = mark; if (seen[k] === mark) continue; const id = folderCourse(f.path[0]), n = id && I.courseName(f.path[0].replace(/_/g, ' ')); if (id && !recs[id] && !isStarter(id)) by['new:' + id] = Object.assign({}, n, { id }); (by[id] = by[id] || []).push({ name: f.name, folder: f.path[1] || '', bytes: async () => new Uint8Array(await file.arrayBuffer()) }); sum.files++; }
    for (const id of Object.keys(by)) { if (/^new:/.test(id)) { const n = by[id]; recs[n.id] = { id: n.id, code: n.code, title: n.title, groups: [], assess: [], modules: [], docs: [], units: [] }; } }
    for (const id of Object.keys(by)) { if (/^new:/.test(id)) continue; const r = await X.take(by[id], { into: id || undefined, progress: o.progress }); sum.courses = sum.courses.concat(r.courses); sum.orphans = sum.orphans.concat(r.orphans); sum.report = sum.report.concat(r.report); }
    sum.report.forEach((x) => { if (!x.ok) Object.keys(now).forEach((k) => { if (k.split('/').pop() === x.name) delete now[k]; }); }); // a file that failed is tried again next time
    sum.units = await X.readUnits(seen, now); await put('kv', 'seen', now).catch(() => {}); return sum;
  };
  const sub = async (names, make) => { let d = X.folder; for (const n of names) d = await d.getDirectoryHandle(n, { create: !!make }); return d; };
  const write = async (d, name, txt) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(txt); await w.close(); };
  X.writeFile = async (dirs, name, txt) => write(await sub(dirs, true), name, txt);
  // Brief + page texts for a helper that works on files, such as a coding agent. tools/unit.js checks its work.
  X.writeBrief = async function (id, topicId) { const b = await X.brief(id, topicId), d = await sub(['_moe', id], true); await write(d, topicId + '.brief.md', b.text + '\n\nSave the JSON as ' + topicId + '.unit.json beside this file.\n'); const t = {}; for (const x of b.topic.docs) t[x] = (await X.text(x)) || []; await write(d, topicId + '.text.json', JSON.stringify(t)); return '_moe/' + id + '/' + topicId + '.brief.md'; };
  X.readUnits = async function (seen, now) {
    const out = []; let root; try { root = await sub(['_moe']); } catch (e) { return out; }
    for await (const [id, d] of root.entries()) { if (d.kind !== 'directory' || !recs[id]) continue; for await (const [name, h] of d.entries()) { const m = /^(.+)\.(unit|second)\.json$/.exec(name); if (!m) continue; const f = await h.getFile(), k = '_moe/' + id + '/' + name, mark = f.size + ':' + f.lastModified; now[k] = mark; if (seen[k] === mark) continue; try { const txt = await f.text(); if (m[2] === 'unit') { const e = await X.addUnit(id, F.readJSON(txt)); out.push({ id, unit: e.unit.unit.id, name: e.unit.unit.name, pass: e.res.pass, total: e.res.total, bad: e.res.errors }); } else { const c = await X.second(id, m[1], txt); out.push({ id, unit: m[1], name: m[1], second: true, clash: Object.keys(c.clash).length, agree: c.agree.length }); } } catch (e) { delete now[k]; out.push({ id, name, bad: [e.message] }); } } }
    return out;
  };

  // ---------- PDF ----------
  // Works from a double-clicked file too: two plain scripts, and a worker made from the text of the second (tools/pdfjs.js).
  let pdfLib = null;
  const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('The PDF reader is missing: ' + src)); }; document.head.appendChild(s); });
  const loadPdf = () => (pdfLib = pdfLib || (async () => { await script('vendor/pdfjs/pdf.js'); await script('vendor/pdfjs/pdf.worker.js'); const lib = G.pdfjsLib, url = URL.createObjectURL(new Blob(['(' + G.pdfjsWorkerCode + ')()'], { type: 'text/javascript' })); lib.GlobalWorkerOptions.workerPort = new Worker(url); return lib; })().catch((e) => { pdfLib = null; throw e; }));
  if (G.document) I.readPdf = async function (u8) {
    const lib = await loadPdf(), task = lib.getDocument({ data: u8, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false, verbosity: 0 }), pages = [];
    try {
      const doc = await task.promise;
      for (let i = 1; i <= Math.min(doc.numPages, 600); i++) {
        const pg = await doc.getPage(i), c = await pg.getTextContent(); let s = '', px = null, py = null, ph = 10, by = 0, bh = 10; // by, bh: the line that the words stand on
        c.items.forEach((t) => { // words on one line stay together; a jump to the side is a gap, a jump down is a new line
          if (t.str === undefined) return; const x = t.transform[4], y = t.transform[5], h = t.height || Math.hypot(t.transform[2], t.transform[3]) || ph;
          if (py != null && t.str) { if (Math.abs(y - py) > 0.6 * Math.max(h, ph)) { if (!/\n$/.test(s)) s += '\n'; by = y; bh = h; } else {
            // A small raised piece right behind a word is an exponent: 10⁻³ must not become "10-3". Raised after nothing is the top
            // of a fraction, and a wide gap is a table or a stacked formula: \u0002 says "do not ask about this line".
            const up = (y - by) / Math.max(bh, 1), small = h < 0.86 * bh, near = x - px < 0.22 * bh, back = x - px < -0.25 * bh; if (h > bh) { bh = h; by = y; }
            if (back && t.str.trim()) s += '\u0002 '; else if (small && up > 0.14 && near && /[\w)\]°]$/.test(s) && /^[-−–+]?[\w.*]{1,5}$/.test(t.str.trim())) s += '^'; else if (Math.abs(up) > 0.14 && t.str.trim() && !(small && up < 0 && near)) s += '\u0002'; else if (x - px > 1.6 * bh && t.str.trim()) s += '\u0002 ';
            if (x - px > 0.18 * h && !/[\s^]$/.test(s) && !/^\s/.test(t.str)) s += ' ';
          } } else if (py == null) { by = y; bh = h; }
          s += t.str; if (t.str) { px = x + t.width; py = y; ph = h; } if (t.hasEOL) { s += '\n'; py = null; }
        });
        pages.push(s.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim()); pg.cleanup();
      }
    } catch (e) { throw new Error(e.name === 'PasswordException' ? 'It is locked with a password.' : 'The PDF is damaged: ' + e.message); } finally { await task.destroy().catch(() => {}); } // wait for it: the next file uses the same worker, and one that is still closing refuses it
    return pages;
  };
})(typeof window !== 'undefined' ? window : globalThis);
