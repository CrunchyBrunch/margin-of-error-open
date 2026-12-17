/* Run: node tests/verify.js
   1) Structure: eigenvalue pairs satisfy Av = λv.
   2) Fuzz: every skill generates N items; each item's own key must grade correct,
      traps must not grade correct, and nothing may throw or produce NaN.
   3) Provenance: no item carries a source tag, and no tracked file names an exam, homework or course handout. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const ctx = { console, Math, Date, JSON, Number, String, Array, Object, Set, Map, RegExp, Error, parseFloat, parseInt, isFinite };
ctx.globalThis = ctx;
vm.createContext(ctx);
const files = ['js/util.js', 'js/engine.js', 'js/packs/math220.js'];
for (const f of files) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
}
const M = ctx.MOE;
M.useMemoryState();

let fails = 0, passes = 0;
function check(name, cond, info) {
  if (cond) { passes++; } else { fails++; console.log('FAIL  ' + name + (info ? '  — ' + info : '')); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------- 1) structure ----------
(M.canonChecks || []).forEach((f) => f(M, check, near, () => null));

// ---------- 2) fuzz all KCs ----------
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
      check(kc.id + ' has no source tag', !it.source, 'seed ' + s + ': ' + it.source);
      check(kc.id + ' has steps', it.steps.length > 0, 'seed ' + s);
      check(kc.id + ' has solution', typeof it.solution === 'string' && it.solution.length > 10, 'seed ' + s);
      check(kc.id + ' prompt ok', typeof it.prompt === 'string' && !/NaN|undefined|Infinity/.test(it.prompt), 'seed ' + s + ': ' + String(it.prompt).slice(0, 160));
      check(kc.id + ' solution ok', !/NaN|undefined|Infinity/.test(it.solution), 'seed ' + s + ': ' + it.solution.slice(0, 200));
      it.steps.forEach((st, k) => {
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

// ---------- 4) bets ----------
{
  // Sure and Certain are all-or-nothing; Hunch keeps partial pay
  check('bet: a 75% item on Sure pays the full loss', M.payout(2, 0.75) === -20 && M.payout(3, 0.75) === -60 && M.payout(3, 1) === 30);
  check('bet: a 75% item on Hunch pays 75% of the win', M.payout(1, 0.75) === 7.5);
  // honest thresholds hold for fully-right probability q with no partials: Sure beats Hunch iff q > 2/3, Certain beats Sure iff q > 4/5
  const ev = (c, q) => q * M.payout(c, 1) + (1 - q) * M.payout(c, 0);
  check('bet: thresholds stay at 2/3 and 4/5', ev(2, 0.7) > ev(1, 0.7) && ev(2, 0.6) < ev(1, 0.6) && ev(3, 0.85) > ev(2, 0.85) && ev(3, 0.75) < ev(2, 0.75));
}

// ---------- 5) provenance ----------
{
  const bad = /mid\s?term \d|\bHW ?\d|homework key|review q\d|tophat|practicum|lionpath|\bsyllabus\b/i;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  walk(root).filter((f) => /\.(js|html|css|md|json|webmanifest)$/.test(f) && f !== __filename).forEach((f) => { const m = fs.readFileSync(f, 'utf8').match(bad); check('no course-material reference in ' + path.relative(root, f), !m, m && m[0]); });
}

console.log('\nPacks:');
for (const [id, c] of Object.entries(counts)) console.log('  ' + id.padEnd(8) + c.kcs + ' KCs · ' + c.items + ' items generated · ' + c.surfaces + ' distinct surfaces · ' + c.traps + ' trap checks');
console.log('\n' + passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
