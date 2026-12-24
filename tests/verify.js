/* Run: node tests/verify.js
   1) Fuzz: every skill generates N items. Each item's own key must grade correct, traps must not, and nothing may throw or produce NaN.
   2) Rules: how answers, bets, memory, nemeses and sealed estimates work, each as a test.
   3) Provenance: no file may point at course material. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
// The game runs on this clock, so that a term of practice takes a second.
class Clock extends Date { constructor(...a) { super(...(a.length ? a : [Clock.now()])); } }
const M = require('./load.js')({ Date: Clock });
M.useMemoryState();

let fails = 0, passes = 0;
function check(name, cond, info) {
  if (cond) { passes++; } else { fails++; console.log('FAIL  ' + name + (info ? '  — ' + info : '')); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------- 1) the packs' own checks ----------
const findItem = (kc, f) => { for (let s = 0; s < 4000; s++) { const it = M.makeItem(kc, s); if (f(it)) return it; } return null; };
(M.canonChecks || []).forEach((f) => f(M, check, near, findItem));

// ---------- 2) every skill, many times ----------
function keyInput(step) {
  switch (step.kind) {
    case 'num': return { value: step.db ? String(Math.round(step.answer)) : String(+step.answer.toPrecision(4)), unit: step.units ? step.units.correct : undefined };
    case 'expr': return { value: String(step.answer) };
    case 'eqn': return { value: String(step.answer) };
    case 'vec': return { value: '<' + step.answer.join(',') + '>' };
    case 'mat': return { value: step.answer.map((r) => r.join(' ')).join('\n') };
    case 'set': return { value: step.answer.join(',') || 'none' };
    case 'pts': return { value: step.answer.map((p) => '(' + p.join(',') + ')').join(',') || 'none' };
    case 'basis': return { value: step.answer.map((p) => '(' + p.join(',') + ')').join(',') || 'none' };
    case 'solves': return { value: '<' + step.particular.join(',') + '>' };
    case 'choice': return { choice: step.answer };
    case 'tf': return { choice: step.answer, reasonOk: true };
    case 'text': return { ticks: step.ideas.map(() => true) };
  }
}
function trapInput(step, t) {
  switch (step.kind) {
    case 'num': return { value: step.db ? String(Math.round(t.value)) : String(+(+t.value).toPrecision(5)), unit: step.units ? step.units.correct : undefined };
    case 'expr': return { value: String(t.value) };
    case 'eqn': return { value: String(t.value) };
    case 'vec': return { value: '<' + t.value.join(',') + '>' };
    case 'mat': return { value: t.value.map((r) => r.join(' ')).join('\n') };
    case 'set': return { value: t.value.join(',') || 'none' };
    case 'pts': return { value: t.value.map((p) => '(' + p.join(',') + ')').join(',') || 'none' };
    case 'basis': return { value: t.value.map((p) => '(' + p.join(',') + ')').join(',') || 'none' };
    case 'choice': case 'tf': return { choice: t.value, reasonOk: true };
  }
}
const N = +(process.argv[2] || 300);
const counts = {};
for (const id of M.packOrder) {
  const pack = M.packs[id];
  counts[id] = { kcs: pack.kcs.length, items: 0, traps: 0, surfaces: 0 };
  for (const kc of pack.kcs) {
    const surf = new Set();
    for (let s = 0; s < N; s++) {
      let it;
      try { it = M.makeItem(kc.id, s * 7919 + 13); } catch (e) { check(kc.id + ' gen seed ' + s, false, e.stack.split('\n').slice(0, 3).join(' | ')); break; }
      counts[id].items++;
      surf.add(it.surface);
      check(kc.id + ' has steps', it.steps.length > 0, 'seed ' + s);
      check(kc.id + ' has solution', typeof it.solution === 'string' && it.solution.length > 10, 'seed ' + s);
      check(kc.id + ' prompt ok', typeof it.prompt === 'string' && !/NaN|undefined|Infinity/.test(it.prompt), 'seed ' + s + ': ' + String(it.prompt).slice(0, 160));
      check(kc.id + ' solution ok', !/NaN|undefined|Infinity/.test(it.solution), 'seed ' + s + ': ' + it.solution.slice(0, 200));
      it.steps.forEach((st, k) => {
        if (st.na) return; // a part that does not apply on this draw has no key to grade
        if (st.kind === 'num') check(kc.id + ' finite answer', Number.isFinite(st.answer), 'seed ' + s + ' step ' + k);
        const r = M.gradeStep(st, keyInput(st));
        check(kc.id + ' key earns full credit', r.credit === 1, 'seed ' + s + ' step ' + k + ' credit=' + r.credit);
        check(kc.id + ' key grades correct', r.correct, 'seed ' + s + ' step ' + k + ' (' + (st.label || st.kind) + ') ans=' + JSON.stringify(st.answer) + ' note=' + r.note);
        (st.traps || []).forEach((t) => {
          if (t.value == null || (typeof t.value === 'number' && !Number.isFinite(t.value))) return;
          check(kc.id + ' trap id known', !!pack.misconceptions[t.id], t.id);
          const tr = M.gradeStep(st, trapInput(st, t));
          if (tr.correct) return; // trap coincides with the key for this draw; grader treats it as correct (fine)
          counts[id].traps++;
          check(kc.id + ' trap answer earns no credit', tr.credit === 0, 'seed ' + s + ' trap ' + t.id + ' credit=' + tr.credit);
          check(kc.id + ' trap detected', tr.trap && tr.trap.id === t.id || (tr.trap && pack.misconceptions[tr.trap.id]), 'seed ' + s + ' trap ' + t.id + ' val ' + JSON.stringify(t.value) + ' ans ' + JSON.stringify(st.answer));
        });
      });
    }
    counts[id].surfaces += surf.size;
  }
}

// ---------- 3) parser spot checks ----------
const P = (s, env) => M.evalExpr(s, env);
check('parse 6.31e-3', near(P('6.31e-3'), 0.00631, 1e-12));
check('parse 6.31*10^-3', near(P('6.31*10^-3'), 0.00631, 1e-12));
check('parse 2pi', near(P('2pi'), 2 * Math.PI, 1e-12));
check('parse sqrt(2)/2', near(P('sqrt(2)/2'), Math.SQRT1_2, 1e-12));
check('parse -2^2 = -4', P('-2^2') === -4);
check('parse 3x^2y at (2,1)', P('3x^2y', { x: 2, y: 1 }) === 12);
check('parse e^(2x)', near(P('e^(2x)', { x: 1 }), Math.exp(2), 1e-12));
check('parse ln(e)', near(P('ln(e)'), 1, 1e-12));
check('parse √3', near(P('√3'), Math.sqrt(3), 1e-12));
check('parse 1/2 x', near(P('1/2x', { x: 4 }), 2, 1e-12));
// how students write math by hand
check('parse sin 2x = sin(2x)', near(P('sin 2x', { x: 0.3 }), Math.sin(0.6), 1e-12));
check('parse cos xy = cos(xy)', near(P('cos xy', { x: 0.3, y: 2 }), Math.cos(0.6), 1e-12));
check('parse sin x cos y', near(P('sin x cos y', { x: 0.3, y: 2 }), Math.sin(0.3) * Math.cos(2), 1e-12));
check('parse -y^2 sin xy', near(P('-y^2 sin xy', { x: 0.5, y: 2 }), -4 * Math.sin(1), 1e-12));
check('parse sin^2(x)', near(P('sin^2(x)', { x: 0.3 }), Math.sin(0.3) ** 2, 1e-12));
check('parse sin^2 x + cos^2 x = 1', near(P('sin^2 x + cos^2 x', { x: 0.7 }), 1, 1e-12));
check('parse x⁻¹ and x²y³', near(P('x⁻¹', { x: 4 }), 0.25, 1e-12) && P('x²y³', { x: 2, y: 3 }) === 108);
check('parse √3 e^t = √3·e^t', near(P('√3 e^t', { t: 1 }), Math.sqrt(3) * Math.E, 1e-12));
check('parse √3(e^2 − 1)', near(P('√3(e^2 − 1)'), Math.sqrt(3) * (Math.E ** 2 - 1), 1e-12));
check('parse √2 x = √2·x', near(P('√2 x', { x: 3 }), 3 * Math.SQRT2, 1e-12));
check('parse √(4/13)', near(P('√(4/13)'), Math.sqrt(4 / 13), 1e-12));
check('parse |x-5|', P('|x-5|', { x: 2 }) === 3);
check('parse ln x + 1 stops at +', near(P('ln x + 1', { x: Math.E }), 2, 1e-12));
check('exprEquiv', M.exprEquiv('2xy + y^2', 'y*(2x+y)', ['x', 'y']).ok);
check('exprEquiv neg', !M.exprEquiv('2xy', 'xy', ['x', 'y']).ok);
check('vector parse', JSON.stringify(M.parseVector('<1, -2, 3/2>')) === '[1,-2,1.5]');
check('matrix parse', JSON.stringify(M.parseMatrix('1 2\n3 4')) === '[[1,2],[3,4]]');
check('points parse', JSON.stringify(M.parsePointList('(0,0), (1,-2)')) === '[[0,0],[1,-2]]');
check('sigfigs 0.00631', M.countSigFigs('0.00631').n === 3);
check('sigfigs 6.310e-3', M.countSigFigs('6.310e-3').n === 4);

// ---------- 4) how an answer is graded, on real problems ----------
{
  const item = (kc, surf) => { for (let s = 0; ; s++) { const it = M.makeItem(kc, s); if (!surf || it.surface === surf) return it; } };
  const key = (it) => it.steps.map((st) => (st.kind === 'choice' ? { choice: st.answer } : { value: String(st.answer), unit: st.units && st.units.correct }));
  const at = (it, id) => it.graph.ans.indexOf(id), surfOf = (kc, id) => { for (let s = 0; s < 400; s++) { const it = M.makeItem(kc, s); if (it.graph && at(it, id) >= 0) return it; } };
  // a car that brakes: the distance follows from the time
  const stop = surfOf('emch212.line_const', 't'), i = at(stop, 't'), inp = key(stop); inp[i].value = String(+(stop.steps[i].answer * 1.21).toPrecision(4));
  const alone = M.gradeItem(stop, inp); check('grade: one wrong step leaves the others their credit', alone.credit > 0.4 && alone.credit < 1, alone.credit);
  // a cylinder of steps: normal force wrong, acceleration right for that normal force
  const inc = surfOf('emch212.incline', 'N'), n = at(inc, 'N'), a = at(inc, 'a'), wrongN = +(inc.steps[n].answer * 1.31).toPrecision(4), follow = M.runGraph(inc.graph, { N: wrongN }).a, i2 = key(inc); i2[n].value = String(wrongN); i2[a].value = String(+follow.toPrecision(4));
  const g2 = M.gradeItem(inc, i2); check('grade: a later step that follows from your own wrong value earns method credit', g2.results[a].ecf && g2.results[a].credit === 0.8, JSON.stringify(g2.results[a]));
  const back = M.gradeItem(M.rehydrate(JSON.parse(JSON.stringify(inc))), i2); check('grade: and the same after a reload', back.credit === g2.credit, back.credit + ' ' + g2.credit);
  // a known error stays a known error
  const t = inc.steps[n].traps.find((x) => x.id === 'n_is_mg'), i3 = key(inc); i3[n].value = String(+t.value.toPrecision(5)); const g3 = M.gradeItem(inc, i3); check('grade: N = mg on a slope is The Flat Earther', g3.results[n].trap && M.getMisc('emch212', g3.results[n].trap.id).name === 'The Flat Earther', JSON.stringify(g3.results[n].trap));
  // units and digits
  const st = stop.steps[i], u = M.gradeStep(st, { value: String(st.answer), unit: st.units.options.find((x) => x !== st.units.correct) }); check('grade: the right number with a wrong unit earns three quarters', u.credit === 0.75 && !u.correct, u.credit);
  const long = (() => { for (let s = 0; ; s++) { const it = M.makeItem('emch212.line_vary', s), k = it.steps[0]; if (k.kind === 'num' && k.answer > 1 && Math.abs(+k.answer.toPrecision(2) - k.answer) > 0.012 * k.answer) return k; } })();
  const two = M.gradeStep(long, { value: String(+long.answer.toPrecision(2)), unit: long.units.correct }); check('grade: the key at two significant figures is right, with a note', two.correct && two.parts.some((p) => p.name === 'Sig figs' && !p.ok), JSON.stringify([long.answer, two.parts]));
  const one = M.gradeStep(long, { value: String(+(long.answer * 1.13).toPrecision(2)), unit: long.units.correct }); check('grade: another number is not', !one.correct);
}

// ---------- 5) bets ----------
{
  // Every bet pays in proportion to the credit earned: 10c, 40c − 20, 90c − 60
  check('bet: 75% of the credit pays +7.5 / +10 / +7.5', M.payout(1, 0.75) === 7.5 && M.payout(2, 0.75) === 10 && M.payout(3, 0.75) === 7.5);
  check('bet: full marks and no marks keep the old table', [1, 2, 3].map((c) => M.payout(c, 1) + '/' + M.payout(c, 0)).join() === '10/0,20/-20,30/-60');
  check('bet: a hint halves a gain and never softens a loss', M.payout(3, 1, true) === 15 && M.payout(3, 0, true) === -60);
  // Honest betting is optimal for ANY spread of credit, not only right/wrong: pay is linear in credit, so only the mean matters.
  {
    let bad = 0; const R = M.makeRng(5);
    for (let t = 0; t < 2000; t++) {
      const d = Array.from({ length: 5 }, () => R.next()), w = Array.from({ length: 5 }, () => R.next()), W = w.reduce((a, b) => a + b, 0), mean = d.reduce((s, x, i) => s + x * w[i], 0) / W;
      if (Math.abs(mean - 2 / 3) < 0.01 || Math.abs(mean - 0.8) < 0.01) continue;
      const pay = [1, 2, 3].map((c) => d.reduce((s, x, i) => s + M.payout(c, x) * w[i], 0) / W), best = pay.indexOf(Math.max(...pay)) + 1;
      if (best !== (mean > 0.8 ? 3 : mean > 2 / 3 ? 2 : 1)) bad++;
    }
    check('bet: the best bet is always the honest one, for 2,000 random credit spreads', bad === 0, bad);
  }
  // thresholds in the right/wrong case: Sure beats Hunch iff q > 2/3, Certain beats Sure iff q > 4/5
  const ev = (c, q) => q * M.payout(c, 1) + (1 - q) * M.payout(c, 0);
  check('bet: thresholds stay at 2/3 and 4/5', ev(2, 0.7) > ev(1, 0.7) && ev(2, 0.6) < ev(1, 0.6) && ev(3, 0.85) > ev(2, 0.85) && ev(3, 0.75) < ev(2, 0.75));
}

// ---------- 6) trust: faults that were found and fixed, each as a test ----------
{
  const all = M.packOrder.flatMap((id) => M.packs[id].kcs.filter((k) => !k.disabled));
  // answer cues: nothing on screen before you answer may depend on the verdict
  let cues = 0, seenIf = 0;
  ['math220.lincomb', 'math220.indep', 'math220.eigen'].forEach((id) => {
    const by = {};
    for (let s = 0; s < 1200; s++) {
      const it = M.makeItem(id, s), gi = it.steps.findIndex((x) => x.showIf); if (gi < 0) continue;
      seenIf++;
      const g = it.steps[gi].showIf, v = it.steps[g.step].answer === g.value, blank = it.steps.map(() => ({}));
      const shown = it.steps.map((x, i) => (M.stepOpen(it.steps, blank, i) ? x.kind : '')).join() + '|' + it.steps[g.step].options.join('/');
      const words = it.prompt.replace(/<table[\s\S]*?<\/table>/g, '').replace(/<[^>]+>/g, '').replace(/[−-]?[\d.]+/g, '#');
      if (it.steps[gi].na !== !v) cues++;
      (by[v] = by[v] || { shown: new Set(), words: new Set() }).shown.add(shown.replace(/[\d.]+/g, '#')); by[v].words.add(words);
    }
    ['shown', 'words'].forEach((k) => { by.true[k].forEach((x) => { if (!by.false[k].has(x)) cues++; }); by.false[k].forEach((x) => { if (!by.true[k].has(x)) cues++; }); });
  });
  check('cues: boxes, options and wording are the same for both verdicts', cues === 0 && seenIf > 2000, cues + ' of ' + seenIf);
  { // both outcomes of a branch grade fairly
    const find = (yes) => { for (let s = 0; ; s++) { const it = M.makeItem('math220.lincomb', s); if (it.steps[1].na !== yes) return it; } };
    const yes = find(true), no = find(false), w = { value: '(' + yes.steps[1].answer.join(',') + ')' };
    check('branch: right verdict and weights earn full credit', M.gradeItem(yes, [{ choice: 0 }, w]).credit === 1);
    check('branch: right verdict, wrong weights earn half', M.gradeItem(yes, [{ choice: 0 }, { value: '(99, 99)' }]).credit === 0.5);
    check('branch: a wrong No misses the second part too', M.gradeItem(yes, [{ choice: 1 }, {}]).credit === 0);
    check('branch: a right No needs nothing else', M.gradeItem(no, [{ choice: 1 }, {}]).credit === 1 && M.gradeItem(no, [{ choice: 1 }, {}]).ok);
    check('branch: a wrong Yes earns nothing, whatever weights follow', M.gradeItem(no, [{ choice: 0 }, { value: '(1,1)' }]).credit === 0);
  }
  { let yes = 0, n = 0; for (let s = 0; s < 2000; s++) { const it = M.makeItem('math220.rank', s); if (it.surface === 'lefteq') { n++; if (it.steps[1].answer === 0) yes++; } } check('cues: "Invertible?" is sometimes yes', yes / n > 0.2 && yes / n < 0.7, yes + '/' + n); }
  { const it = Array.from({ length: 200 }, (_, s) => M.makeItem('math220.subspace', s)).find((x) => /subspace.*\?/i.test(x.prompt) && x.steps[0].kind === 'tf'); check('labels: "Is … a subspace?" is answered Yes or No', it.steps[0].yn === true); const t = M.makeItem('math220.tf', 3); check('labels: "Is this always true?" is answered Yes or No', t.steps[0].yn === true); const j = Array.from({ length: 400 }, (_, s) => M.makeItem('emch212.proj_height', s)).find((x) => x.steps[0].kind === 'tf'); check('labels: a statement keeps True and False', j && j.steps[0].yn === false); }

  // method credit survives a reload, for every skill
  let lost = 0, ecfs = 0;
  all.forEach((kc) => { for (let s = 0; s < 40; s++) { const it = M.makeItem(kc.id, s), back = M.rehydrate(JSON.parse(JSON.stringify(it))); it.steps.forEach((st, i) => { if (st.ecf) { ecfs++; if (typeof back.steps[i].ecf !== 'function') lost++; } }); } });
  check('reload: every method-credit rule survives saving and resuming', lost === 0 && ecfs > 100, lost + ' of ' + ecfs);
  // ambushes
  let draws = 0, empty = 0;
  M.packOrder.forEach((c) => Object.keys(M.packs[c].misconceptions).forEach((id) => { const l = M.lairKcs({ course: c, id, kc: '' }); if (!l.length) return; for (let i = 0; i < 25; i++) { draws++; if (!M.itemTraps(M.freshItem(l[i % l.length], { armed: id })).has(id)) empty++; } }));
  check('ambush: an announced enemy can strike on its problem (was 24 % misses)', empty / draws < 0.002, empty + ' of ' + draws);
  console.log('Announced ambushes without their error: ' + empty + ' of ' + draws);


  // mocks: the blueprint is a share of points
  M.packOrder.forEach((c) => {
    const p = M.packs[c], w = M.mockCounts(p), items = [], R = M.makeRng(9);
    check(c + ' mock has the planned number of problems', Object.values(w).reduce((a, b) => a + b, 0) === (p.boss ? p.boss.n : 10), JSON.stringify(w));
    Object.entries(w).forEach(([cat, n]) => { const ks = p.kcs.filter((k) => (k.cat || 'S') === cat); for (let i = 0; i < n; i++) items.push(M.makeItem(R.pick(ks).id, i)); });
    items.forEach((it, i) => { let j = 0; const order = []; Object.entries(w).forEach(([cat, n]) => { for (let k = 0; k < n; k++) order.push(cat); }); it.cat = order[i]; });
    M.weighMock(p, items);
    const tot = items.reduce((s, it) => s + it.points, 0), ok = Object.keys(w).every((cat) => Math.abs(items.filter((it) => it.cat === cat).reduce((s, it) => s + it.points, 0) / tot - p.blueprint[cat]) < 1e-9);
    check(c + ' mock: points match the blueprint exactly, 100 in all', ok && Math.abs(tot - 100) < 1e-9, tot);
  });

  // ---- memory over a term, on a fake calendar ----
  const D = 24 * 3600e3, real = Clock.now; let now = Date.parse('2026-09-01T18:00:00');
  Clock.now = () => now;
  const win = (id, o) => { const surf = [...new Set(Array.from({ length: 60 }, (_, i) => M.makeItem(id, i * 31 + 7).surface))]; const k = M.kcState(id); return M.recordAttempt(id, Object.assign({ correct: true, credit: 1, surface: surf[k.n % surf.length], now }, o)); };
  M.useMemoryState(); const st = M.state();
  const ids = M.packs.math220.kcs.map((k) => k.id);
  win(ids[0]); check('memory: one win is not proof', M.tileState(ids[0]) === 'fragile', M.tileState(ids[0]));
  for (let i = 0; i < 8; i++) { now += 60e3; win(ids[0]); } check('memory: nine wins in ten minutes are not proof', M.tileState(ids[0]) === 'fragile', M.tileState(ids[0]));
  // a perfect student: each skill on days 0, 1, 4 and 11
  M.useMemoryState(); const t0 = now; [0, 1, 4, 11].forEach((d) => { now = t0 + d * D; ids.forEach((id) => win(id)); });
  const proven = () => ids.filter((id) => M.tileState(id) === 'proven').length;
  const at11 = proven(); now = t0 + 32 * D; const at32 = proven();
  check('memory: a perfect student proves all 32 linear algebra skills, one-kind skills included', at11 === ids.length, at11);
  check('memory: and keeps them over a three-week break (was 0)', at32 === ids.length, at32);
  now = t0 + 2000 * D; check('memory: nothing stays proven for ever without practice', proven() === 0, proven());
  { M.useMemoryState(); const every = all.map((k) => k.id), s0 = now; [0, 1, 4, 11].forEach((d) => { now = s0 + d * D; every.forEach((id) => win(id)); }); const stuck = every.filter((id) => M.tileState(id) !== 'proven'); check('memory: every one of the ' + every.length + ' skills can be proven (17 could not)', stuck.length === 0, stuck.join(' ')); }
  // reading the solution is not recall
  M.useMemoryState(); win(ids[1]); now += 5 * D; M.recordAttempt(ids[1], { correct: false, revealed: true, surface: 'x', now }); now += 5 * 60e3;
  const r1 = win(ids[1]); check('memory: a win minutes after reading the solution is not spaced recall', !r1.delayed && M.state().kc[ids[1]].sp === 0);
  now += D; const r2 = win(ids[1], { assisted: true }); check('memory: a win with a hint is not a win', !r2.win && M.state().kc[ids[1]].sp === 0 && !M.state().kc[ids[1]].lastCorrect);
  // readiness: unmeasured is not failed
  M.useMemoryState(); ids.slice(0, 8).forEach((id) => win(id)); const rd = M.courseReadiness('math220');
  check('readiness: 8 of 32 tried, all right, reads high on what is measured and gives no exam estimate', rd.known > 0.6 && !rd.enough && rd.left === 24, JSON.stringify(rd));

  // nemeses on a term calendar
  now = Date.parse('2026-10-01T18:00:00'); M.useMemoryState();
  const key = 'math220:span_dim'; M.spawnOrFeedNemesis('math220', 'span_dim', 'math220.span', 'R3k3');
  now += 4 * 3600e3; check('nemesis: first hit after 3 h', M.woundNemesis(key, 'R4k3').event === 'wound');
  now += 4 * 3600e3; check('nemesis: no kill the same evening (was possible in 6 h)', M.woundNemesis(key, 'R2k3').event === 'parry');
  now += 20 * 3600e3; check('nemesis: the kill comes after a night', M.woundNemesis(key, 'R2k3').event === 'defeat');
  { const k2 = 'math220:free_basic'; M.spawnOrFeedNemesis('math220', 'free_basic', 'math220.rank', 'nul'); now += 4 * 3600e3; M.woundNemesis(k2, 'nul'); now += 20 * 3600e3; const l0 = M.state().nemeses[k2].last;
    check('nemesis: the same disguise does not finish it, and does not restart its clock', M.woundNemesis(k2, 'nul').event === 'parry-surface' && M.state().nemeses[k2].last === l0 && M.woundNemesis(k2, 'row').event === 'defeat'); }
  now += 2 * D; check('nemesis: no seal before a week', M.sealNemesis(key) === null);
  now += 6 * D; { let quiet = null; for (let i = 0; i < 5 && !quiet; i++) { const n = M.pickNext('math220', { index: 3 }); if (n.quiet) quiet = n; } check('nemesis: a week later a run slips it in without naming it', quiet && quiet.quiet === key && !quiet.nemesis, JSON.stringify(quiet)); }
  check('nemesis: passing that seals the mask', M.sealNemesis(key).event === 'seal' && M.sealNemesis(key) === null);
  now = Date.parse('2026-12-15T18:00:00'); M.packs.math220.exam = '2026-12-16T10:10:00'; M.spawnOrFeedNemesis('math220', 'onto_11', 'math220.onto', '11'); now += 3.1 * 3600e3; M.woundNemesis('math220:onto_11', 'onto'); now += 3.1 * 3600e3;
  check('nemesis: in the last two days before an exam, 3 h is enough', M.woundNemesis('math220:onto_11', 'everyb').event === 'defeat'); delete M.packs.math220.exam;
  { const m = 'math220:proj_norm'; now = Date.parse('2026-10-01T18:00:00'); M.spawnOrFeedNemesis('math220', 'proj_norm', 'math220.proj', 'line'); now += D; M.woundNemesis(m, 'line'); now += D; check('nemesis: a disguise is demanded only where one exists', ['defeat', 'parry-surface'].includes(M.woundNemesis(m, 'line').event)); }

  { now = Date.parse('2026-10-01T18:00:00'); M.useMemoryState(); let bad = 0;
    [['math220', 'span_dim', 'math220.span'], ['math220', 'onto_11', 'math220.onto'], ['emch212', 'n_is_mg', 'emch212.incline']].forEach(([c, id, kc]) => { const k = c + ':' + id; M.spawnOrFeedNemesis(c, id, kc, 'same');
      for (let i = 0; i < 60 && M.state().nemeses[k].status !== 'defeated'; i++) { now += 3600e3; const due = M.dueNemeses(c, now).some((n) => n.key === k); if (!due) continue; const r = M.woundNemesis(k, i % 2 ? 'same' : 'other'); if (r.event === 'parry') bad++; } });
    check('nemesis: whenever one is due, a win is never "too soon"', bad === 0, bad); }

  // finished courses
  now = Date.parse('2026-12-16T12:00:00'); M.packs.math220.exam = '2026-12-16T10:10:00'; M.useMemoryState(); M.spawnOrFeedNemesis('math220', 'onto_11', 'math220.onto', '11');
  check('finished: an exam under way is live, not finished', M.courseStatus('math220') === 'live' && M.activeNemeses().length === 1);
  now += 4 * 3600e3; check('finished: its nemeses retire', M.courseStatus('math220') === 'finished' && M.activeNemeses().length === 0 && M.dueNemeses('math220', now + D).length === 0 && M.retiredNemeses().length === 1);
  check('finished: a repeat there does not spawn or feed', M.spawnOrFeedNemesis('math220', 'onto_11', 'math220.onto', '11').event === 'retired' && M.state().nemeses['math220:onto_11'].captures === 1);
  M.state().reopened.math220 = now; check('finished: reopening wakes them', M.courseStatus('math220') === 'open' && M.activeNemeses().length === 1);

  // sealed predictions
  now = Date.parse('2026-12-10T18:00:00'); M.useMemoryState(); ids.forEach((id) => win(id)); const before = M.courseReadiness('math220', M.examTime('math220'));
  now = Date.parse('2027-01-10T18:00:00'); ids.forEach((id) => M.recordAttempt(id, { correct: false, credit: 0, surface: 'x', now }));
  const pr = M.state().predictions.math220; check('prediction: January practice cannot change what was said in December', pr && pr.model === 2 && Math.abs(pr.lo - before.lo) < 1e-9 && Math.abs(pr.hi - before.hi) < 1e-9, JSON.stringify(pr));
  const was = JSON.stringify(pr); M.freezePredictions(now + D); check('prediction: sealed once', JSON.stringify(M.state().predictions.math220) === was);

  delete M.packs.math220.exam;
  { // your own exam date for a course without files
    now = Date.parse('2027-02-01T12:00:00'); M.useMemoryState(); check('exam date: none until you give one', M.examTime('math220') === Infinity && M.courseStatus('math220') === 'ahead');
    M.state().examDates.math220 = Date.parse('2027-02-20T09:00:00'); check('exam date: yours counts', M.examTime('math220') === Date.parse('2027-02-20T09:00:00') && M.nextExam().id === 'math220');
    const kept = M.exportJSON(); M.useMemoryState(); M.importJSON(kept); check('exam date: it travels with the save', M.examTime('math220') === Date.parse('2027-02-20T09:00:00'));
    now = Date.parse('2027-02-21T09:00:00'); check('exam date: when it is over the course puts itself away', M.away('math220')); M.state().examDates.math220 = 'soon'; check('exam date: nonsense in a save is no date', M.examTime('math220') === Infinity); }
  // session length from your own pace
  now = Date.parse('2026-10-01T18:00:00'); M.useMemoryState(); check('session: 15 problems until there is data', M.sessionPlan('emch212').n === 15);
  for (let i = 0; i < 12; i++) M.recordTime('emch212', 'emch212.incline', 'S', 4 * 60e3, 30e3); check('session: 4.5 min a problem makes a 25-minute run 6 problems', M.sessionPlan('emch212').n === 6, M.sessionPlan('emch212').n);
  // saves with holes in them
  M.useMemoryState(); win(ids[0]);
  const base = { v: 1, kc: { 'math220.det': { n: 3, ok: 2, strength: 0.5, half: 12, last: now - D, lastOk: now - D, delayedOk: true, hist: [1, 0, 1], surfaces: [], okSurfaces: [] }, 'math220.gone': { n: 1, ok: 1, last: now - D }, 'old101.x': { n: 1, ok: 1, last: now - D } }, bets: [{ t: now - D, course: 'old101', kc: 'old101.x', chips: 2, ok: 1 }] };
  let threw = []; [{}, { bets: null }, { nemeses: null, runs: null }, { bets: [{}] }, { nemeses: { 'old101:q': { key: 'old101:q', course: 'old101', id: 'q', kc: 'old101.x', status: 'lurking', hp: 2, maxHp: 2, wounds: [], last: 1, due: 1 } } }].forEach((x, i) => { try { M.importJSON(JSON.stringify(Object.assign({}, base, x))); M.packOrder.forEach((c) => { M.courseReadiness(c); M.dueNemeses(c); }); if (M.state().kc['math220.det'].n !== 3) threw.push(i); } catch (e) { threw.push(i + ': ' + e.message); } });
  check('save: old saves with missing or unknown parts still load', threw.length === 0, threw.join(' | '));
  { const b4 = M.state(); let e = null; try { M.importJSON('{"kc": {"a": null}}'); } catch (x) { e = x; } check('save: a broken file never replaces your progress', !e || M.state() === b4, String(e)); }
  Clock.now = real; M.useMemoryState();
}

// ---------- 7) provenance ----------
{
  const bad = /mid\s?term \d ?q|\bHW ?\d+ ?#|homework key|review q\d|moe-canvas|\bCRN\b/i;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (/^(\.git|\.claude|vendor)$/.test(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  walk(root).filter((f) => /\.(js|html|css|md|json|webmanifest)$/.test(f) && f !== __filename).forEach((f) => { const m = fs.readFileSync(f, 'utf8').match(bad); check('no course material in ' + path.relative(root, f), !m, m && m[0]); });
  const claims = M.packOrder.flatMap((id) => M.packs[id].kcs.flatMap((k) => Array.from({ length: 40 }, (_, s) => M.makeItem(k.id, s * 13).source).filter(Boolean)));
  check('no built-in problem claims a source', claims.length === 0, claims.slice(0, 3).join());
}

console.log('\nPacks:');
for (const [id, c] of Object.entries(counts)) console.log('  ' + id.padEnd(8) + c.kcs + ' KCs · ' + c.items + ' items generated · ' + c.surfaces + ' distinct surfaces · ' + c.traps + ' trap checks');
console.log('\n' + passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
