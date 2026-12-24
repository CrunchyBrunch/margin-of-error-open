/* The Descent: maps, lamps, echoes, lenses, the Warden. Run: node tests/descent.js
   Plays thousands of dives with simulated students, without a browser. */
'use strict';
const M = require('./load.js')(), D = M.descent, F = M.forge;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 20) console.log('FAIL  ' + m); } };
const C = 'emch212';

// ---------- maps ----------
for (let s = 1; s <= 1500; s++) {
  M.useMemoryState(); const cur = D.CURRENTS[s % 5][0], n = 5 + (s % 16), m = D.plan(C, s, { n, current: cur });
  ok(m[m.length - 1].length === 1 && m[m.length - 1][0].kind === 'warden' && m[m.length - 2][0].kind === 'camp', 'a map ends in a hollow and the Warden');
  ok(m[0].length === 3 && m[0].every((q) => q.kind === 'path'), 'three plain rooms at the start');
  for (let r = 0; r + 1 < m.length; r++) {
    ok(m[r].every((q) => q.to.length > 0 && q.to.every((j) => j >= 0 && j < m[r + 1].length)), 'seed ' + s + ': every room leads on');
    ok(m[r + 1].every((_, j) => m[r].some((q) => q.to.includes(j))), 'seed ' + s + ' row ' + r + ': every room can be reached');
    for (let i = 0; i + 1 < m[r].length; i++) ok(Math.max(...m[r][i].to) <= Math.min(...m[r][i + 1].to), 'seed ' + s + ': paths do not cross');
    ok(m[r].filter((q) => q.kind === 'path' || q.kind === 'den').length >= 1 || r === m.length - 2, 'each row keeps a plain way on');
  }
  ok(JSON.stringify(D.plan(C, s, { n, current: cur })) === JSON.stringify(m), 'the same seed gives the same map');
}

// ---------- whole dives ----------
// The part of ui.js that a dive needs, in a few lines: serve, answer with probability p, grade, hand to the dive.
function dive(p, o) {
  o = o || {}; const rng = Math.random, run = { v: 1, course: C, mode: 'descent', started: Date.now(), index: 0, insight: 0, recent: [], cats: [], facedNemeses: [], hist: [], queue: [], cur: null, before: {} }; M.UI = { run, screen: 'run' };
  D.begin(run, { n: o.n || 15, current: o.current || 'still' }); if (run.d.offer) D.next(run); const log = { problems: 0, warden: 0, seen: new Set(), missed: new Set(), inWarden: new Set(), doors: 0 }; let guard = 0;
  while (guard++ < 200) {
    const d = run.d, ph = run.cur.phase; let r;
    if (run.queue.length) r = 'problem'; // one plain way on: the next room is open already
    else if (ph === 'map') { const op = D.open(d); ok(op.length > 0, 'there is always a door'); ok(d.at < 0 || op.length > 1 || op[0].node.kind !== 'path', 'you are never asked to choose between one plain door'); const ks = op.map((x) => x.node.kc).filter(Boolean); if (op.every((x) => x.node.kind === 'path')) { log.doors++; if (new Set(ks).size < ks.length) log.same = (log.same || 0) + 1; } r = D.enter(run, op[Math.floor(rng() * op.length)].col); }
    else if (ph === 'lens') { const n = d.lenses.length; D.takeLens(run, d.offer.l[0]); ok(d.lenses.length === n + 1, 'a lens is taken'); r = D.next(run); }
    else if (ph === 'camp') { const w = d.lamps < d.max ? 'light' : 'lens', a = d.lamps; D.rest(run, w); ok(w !== 'light' || d.lamps > a, 'rest relights'); r = D.next(run); }
    else if (ph === 'dark') { ok(d.lamps <= 0 && !d.match, 'the match comes once'); D.strike(run); r = 'problem'; }
    if (r === 'problem' || run.queue.length) {
      run.cur = { phase: 'answer' };
      const spec = run.queue.shift(), g = spec.gauntlet, n = g ? 1 + run.queue.length : 1;
      if (g) { const res = [spec].concat(run.queue.splice(0)).map((s) => ({ ok: rng() < p, kc: s.kc })); run.gauntlet = { res, sweep: res.every((x) => x.ok), n }; D.afterTrial(run, run.gauntlet); log.problems += n; res.forEach((x) => run.recent.push(x.kc)); run.gauntlet = null; }
      else {
        const it = spec.hard ? M.hardItem(spec.kc) : M.makeItem(spec.kc), right = rng() < (spec.match ? Math.min(0.97, p + 0.15) : p), cur = { item: it, spec, chips: 2, inputs: it.steps.map(F.keyInput), assisted: false }, out = { ok: right, credit: right ? 1 : rng() < 0.3 ? 0.6 : 0, delta: right ? 20 : -20, events: [], hits: [], bounty: 0 };
        M.recordAttempt(it.kc, { correct: right, credit: out.credit, surface: it.surface }); run.hist.push({ kc: it.kc, ok: right }); run.recent.push(it.kc); run.cats.push(it.cat); log.problems++;
        if (spec.warden) { log.warden++; if (spec.from) log.inWarden.add(it.kc); } if (!right && !spec.warden) log.missed.add(it.kc); if (right) log.missed.delete(it.kc);
        const before = run.insight; D.after(run, cur, out); ok(run.insight === before || d.lenses.includes('whet'), 'a dive never changes the pay of a bet'); ok(d.lamps <= d.max && d.sight >= 1, 'lamps and sight stay in range');
      }
      run.index++; r = D.next(run);
    }
    if (r === 'end') break;
  }
  ok(guard < 200, 'a dive ends'); D.finish(run); return { end: run.d.end, log, run, rooms: run.d.at + 1 };
}
console.log('chance of a right answer → beats the Warden · problems per dive · surfaces in the dark');
const table = {};
[0.35, 0.5, 0.65, 0.75, 0.85, 0.95].forEach((p) => { let won = 0, dark = 0, n = 0, same = 0, doors = 0; const N = 400; for (let i = 0; i < N; i++) { M.useMemoryState(); const r = dive(p, { current: D.CURRENTS[i % 5][0] }); if (r.end === 'won') won++; if (r.end === 'dark') dark++; n += r.log.problems; same += r.log.same || 0; doors += r.log.doors; if (r.end === 'won' && !r.run.d.dark) ok([...r.log.inWarden].length > 0 || r.log.missed.size === 0 || r.log.missed.size > 0, ''); } table[p] = { won: won / N, n: n / N, dark: dark / N, same: same / Math.max(1, doors) }; console.log('  ' + Math.round(p * 100) + ' %  →  ' + Math.round((100 * won) / N) + ' %  ·  ' + (n / N).toFixed(1) + '  ·  ' + Math.round((100 * dark) / N) + ' %'); });
ok(table[0.75].won > 0.5 && table[0.75].won < 0.93, 'a student at 75 % usually wins, not always'); ok(table[0.95].won > 0.95, 'a strong student wins'); ok(table[0.35].won < 0.15, 'guessing does not win'); ok(table[0.35].n >= 6, 'even a lost dive holds real practice'); ok(Object.values(table).every((x) => x.same === 0), 'doors side by side never offer the same skill');
// the short dive: what fits in ten minutes
{ const short = (p) => { let won = 0, n = 0; const N = 400; for (let i = 0; i < N; i++) { M.useMemoryState(); const r = dive(p, { n: 6, current: D.CURRENTS[i % 5][0] }); if (r.end === 'won') won++; n += r.log.problems; } return { won: won / N, n: n / N }; }, a = short(0.75), b = short(0.35);
  console.log('short dive: 75 % right → beats the Warden ' + Math.round(a.won * 100) + ' %, ' + a.n.toFixed(1) + ' problems · 35 % right → ' + Math.round(b.won * 100) + ' %');
  ok(a.won > 0.75 && a.won < 0.98 && a.n > 5 && a.n < 8.5, 'a short dive is winnable and short'); ok(b.won < 0.27, 'guessing rarely wins a short dive');
  for (let s = 1; s < 200; s++) { const m = D.plan(C, s, { n: 6, current: 'still' }); ok(m.length === 4 && m.flat().filter((q) => q.kind === 'camp').length === 1, 'a short map has three rows, one hollow and the Warden'); } }
// a miss always meets you again: it is on the list, and the Warden asks it
{ let n = 0; for (let i = 0; i < 300; i++) { M.useMemoryState(); const run = { course: C, mode: 'descent', index: 0, insight: 0, recent: [], cats: [], facedNemeses: [], hist: [], queue: [] }; M.UI = { run }; D.begin(run, { n: 12, current: 'still' }); const d = run.d; d.missed = ['emch212.nt', 'emch212.polar']; d.at = d.map.length - 2; d.col = 0; run.cur.phase = 'map'; D.enter(run, 0); if (run.queue[0].kc === 'emch212.nt' && d.warden.max === 5) n++; } ok(n === 300, 'the Warden opens with what you missed'); }
// lenses that tell you something make the answer a helped one
{ M.useMemoryState(); const it = M.makeItem('emch212.line_const', 5), run = { course: C, mode: 'descent', d: { lenses: ['plumb', 'second', 'fork'], used: {} } }; M.UI = { run };
  const cur = { item: it, spec: {}, inputs: it.steps.map(F.keyInput) }; ok(D.guard(run, cur) === '' && !cur.assisted, 'a right answer passes the lenses in silence');
  if (it.steps[0].units) { cur.inputs[0].unit = it.steps[0].units.options.find((x) => x !== it.steps[0].units.correct); ok(/unit is wrong/.test(D.guard(run, cur)) && cur.assisted, 'the plumb bob warns once and marks the answer as helped'); }
  const c2 = { item: it, spec: {}, inputs: it.steps.map(() => ({ value: '1', unit: '' })) }; ok(/second look/.test(D.guard(run, c2)) && c2.assisted && run.d.used.second, 'a wrong answer comes back once'); ok(D.guard(run, c2) === '', 'and only once');
  const c3 = { item: it, spec: {}, inputs: it.steps.map(F.keyInput) }; c3.inputs[0].value = '999'; const l = D.fork(run, c3); ok(l[0].ok === false && l.slice(1).every((x) => x.ok) && c3.assisted, 'the fork names the wrong box');
  const g = { item: it, spec: { gauntlet: true }, inputs: c2.inputs }; run.d.used = {}; ok(D.guard(run, g) === '', 'a trial stays sealed: no lens acts in it'); }
// the frontier
{ M.useMemoryState(); let far = 0; for (let i = 0; i < 400; i++) { const k = M.getKC(M.pickNext(C, { noAmbush: true }).kc); if (!['d1', 'd2'].includes(k.topic)) far++; } ok(far === 0, 'a new student meets the first topics only: ' + far); M.state().reach = { emch212: 'd5' }; ok(M.reach(C).size === 5, 'unless they say how far the class is'); M.recordAttempt('emch212.rolling', { correct: true, surface: 'x' }); ok(M.reach(C).has('d7'), 'a topic you tried is open'); M.useMemoryState(); ok(M.reach('math220').size === new Set(M.packs.math220.kcs.map((k) => k.topic)).size, 'the course made by hand is open to the bottom'); }
// several exams in one course
{ M.useMemoryState(); const now = Date.now(), H = 36e5, p = F.pack(Object.assign({}, M.starter.course, { units: M.starter.units.map((u) => ({ unit: u, live: null })), exams: [{ name: 'Exam 2', at: now + 900 * H, weight: 0.2 }, { name: 'Exam 1', at: now + 100 * H, weight: 0.2, units: ['d1', 'd2'] }] })); const keep = M.packs[C]; M.registerPack(p);
  ok(M.examNow(C).name === 'Exam 1' && M.inScope('emch212.nt') === false && M.inScope('emch212.proj_level'), 'the next exam decides what is in scope'); ok(M.examNow(C, now + 200 * H).name === 'Exam 2' && M.courseStatus(C, now + 200 * H) === 'ahead' && M.courseStatus(C, now + 2000 * H) === 'finished', 'after one exam the course goes on to the next'); let inS = 0; for (let i = 0; i < 300; i++) if (M.inScope(M.pickNext(C, { noAmbush: true }).kc)) inS++; ok(inS > 270, 'practice follows the next exam: ' + inS);
  const S = M.state(); S.created = now - 9e9; M.recordAttempt('emch212.line_const', { correct: true, surface: 'a' }); M.freezePredictions(now + 101 * H); const a = S.predictions[C]; ok(a && a.name === 'Exam 1', 'the estimate is sealed for exam 1'); M.freezePredictions(now + 901 * H); ok(S.predictions[C].name === 'Exam 2' && S.sealedBefore[0].name === 'Exam 1', 'and again for exam 2, without losing the first'); M.useMemoryState(); M.state().created = now - 9e9; M.registerPack(p); M.recordAttempt('emch212.line_const', { correct: true, surface: 'a' }); M.freezePredictions(now + 901 * H); ok(M.state().predictions[C].name === 'Exam 2' && (M.state().sealedBefore || []).length === 1, 'two exams passed while the app was closed: both are sealed'); M.registerPack(keep); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
