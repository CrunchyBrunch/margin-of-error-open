/* Run: node tests/trace.js
   Step graphs and Trace. Three questions:
   1. Does every graph give exactly the answer key? (it must: method credit and hints use it)
   2. If one known slip is put in, does Trace find it? How often is it the first guess?
   3. How often does Trace "explain" a random wrong number? That is its false-alarm rate. */
'use strict';
const load = require('./load.js');
const M = load(); M.useMemoryState();
let pass = 0, fail = 0;
const check = (name, ok, info) => { if (ok) pass++; else { fail++; if (fail < 25) console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info) : '')); } };
const near = (a, b, tol) => (Array.isArray(a) ? a.length === b.length && a.every((x, i) => near(x, b[i], tol)) : Math.abs(a - b) <= tol * Math.max(1e-9, Math.abs(b)) + 1e-12);
const SEEDS = 200, rng = M.makeRng(20261222);
const typed = (s, v) => (s.kind === 'num' ? { value: s.db ? String(Math.round(v)) : String(+v.toPrecision(4)), unit: s.units && s.units.correct } : s.kind === 'expr' ? { value: String(v) } : s.kind === 'vec' ? { value: v.join(', ') } : { value: v.map((r) => r.join(' ')).join('\n') });
const right = (s) => (s.kind === 'choice' ? { choice: s.answer } : s.kind === 'expr' ? { value: String(s.answer) } : typed(s, s.answer));
const kcs = []; M.packOrder.forEach((c) => M.packs[c].kcs.forEach((k) => { for (let i = 0; i < 40; i++) if (M.makeItem(k.id, i).graph) { kcs.push(k.id); return; } }));

const inj = { n: 0, top: 0, three: 0, trap: 0 }, rnd = { n: 0, any: 0, sure: 0 }; let credited = 0;
kcs.forEach((kc) => {
  for (let s = 0; s < SEEDS; s++) {
    const it = M.makeItem(kc, s * 101 + 9), g = it.graph; if (!g) continue;
    const env = M.runGraph(g); check(kc + ' one graph line per step', g.ans.length === it.steps.length, [g.ans.length, it.steps.length]);
    g.ans.forEach((id, i) => { if (!id || it.steps[i].na) return; const st = it.steps[i], a = st.kind === 'expr' && typeof st.answer === 'string' ? M.evalExpr(st.answer) : st.answer; if (st.parallel) check(kc + ' graph gives the key: ' + id, M.parallel(env[id], a, 1e-6), [env[id], a]); else check(kc + ' graph gives the key: ' + id, near(env[id], a, st.kind === 'num' ? 1e-6 : 1e-6) || (st.tol && st.tol.abs && Math.abs(env[id] - a) <= st.tol.abs), [env[id], a, it.surface]); });
    M.graphLines(g).forEach((l) => { if (!l.echo) check(kc + ' a hint for this line does not print its result', l.work.replace(/[()\s]/g, '') !== l.shown.replace(/[()\s]/g, ''), l); check(kc + ' line text is clean', !/undefined|NaN|\[object/.test(l.work + l.shown + l.label), l); });
    check(kc + ' the right answers earn full marks and no trace', M.gradeItem(it, it.steps.map(right)).ok);
    if (s >= 60) continue;
    // 2. one slip, typed as a player would type it
    const targets = g.ans.map((id, i) => [id, i]).filter(([id, i]) => id && !it.steps[i].na), [id, i] = rng.pick(targets), st = it.steps[i];
    const pool = M.slipValues(g, id, {}).slips.filter((x) => x.cost < 2.3 && near(x.value, x.value, 1)); if (!pool.length) continue;
    const sl = rng.pick(pool), inputs = it.steps.map(right); inputs[i] = typed(st, sl.value);
    const r = M.gradeItem(it, inputs); if (r.results[i].correct || r.results[i].ecf || r.results[i].rounded || r.results[i].parseError) continue;
    if (r.results[i].trap) { inj.trap++; continue; } // a named trap already explains it
    const t = M.trace(it, inputs, r.results); if (!t || t.step !== i) continue;
    inj.n++; const same = (h) => h.say === sl.say; if (t.hyps[0] && same(t.hyps[0])) inj.top++; if (t.hyps.some(same)) inj.three++;
    // Method credit: every later line redone from the wrong one
    const later = targets.find(([, k]) => k > i);
    if (later && it.steps[later[1]].kind === 'num') { const alt = M.runGraph(g, { [id]: st.db ? Math.round(sl.value) : +(+sl.value).toPrecision(4) })[later[0]], j = later[1]; if (Number.isFinite(alt) && Math.abs(alt) < 1e9) { const inp2 = it.steps.map(right); inp2[i] = inputs[i]; inp2[j] = typed(it.steps[j], alt); const q = M.gradeStep(it.steps[j], inp2[j], { steps: it.steps, inputs: inp2 }); if (!q.correct && !q.trap) { check(kc + ' method credit for ' + later[0], q.ecf, [it.surface, id, alt, inp2[j].value]); credited++; } } }
    // 3. a wrong number with no cause
    if (st.kind === 'num') { const v = st.answer * Math.exp((rng.next() - 0.5) * 3), inp3 = it.steps.map(right); inp3[i] = typed(st, v); const q = M.gradeItem(it, inp3); if (!q.results[i].correct && !q.results[i].trap && !q.results[i].ecf) { const u = M.trace(it, inp3, q.results); rnd.n++; if (u && u.hyps.length) { rnd.any++; if (u.p >= M.TRACE_SURE) rnd.sure++; } } }
  }
});
const pct = (a, b) => (100 * a / b).toFixed(1) + '%';
console.log(kcs.length + ' skills have a step graph: ' + kcs.join(', '));
console.log('One slip put in, ' + inj.n + ' times: found first ' + pct(inj.top, inj.n) + ', in the top three ' + pct(inj.three, inj.n) + '. (' + inj.trap + ' more were already named traps.)');
console.log('Random wrong numbers, ' + rnd.n + ': ' + pct(rnd.any, rnd.n) + ' get some guess, ' + pct(rnd.sure, rnd.n) + ' get one shown as likely.');
console.log('Method credit checked on ' + credited + ' later steps.');
check('Trace finds a known slip in its top three at least 75% of the time', inj.three / inj.n >= 0.75, inj);
check('Trace calls a random number likely less than 10% of the time', rnd.sure / rnd.n < 0.1, rnd);
// Relight the line: each line of a solution as a choice. One right version, the wrong ones really wrong, and your own slip among them.
{ let lines = 0, none = 0, three = 0, mine = 0, asked = 0, bad = 0;
  M.packOrder.forEach((id) => M.packs[id].kcs.forEach((k) => { for (let s = 1; s <= 25; s++) { const it = M.makeItem(k.id, s * 53); if (!it.graph) return; M.graphLines(it.graph).filter((l) => !l.echo).forEach((l) => { lines++; const o = M.lineChoices(it.graph, l.id, null, s); if (!o) { none++; return; }
    if (o.length === 3) three++; const ok = o.filter((x) => x.ok); if (ok.length !== 1 || ok[0].work !== l.work || ok[0].shown !== l.shown || new Set(o.map((x) => x.shown)).size !== o.length || new Set(o.map((x) => x.work)).size !== o.length || o.some((x) => /NaN|undefined|<mark>/.test(x.work + x.shown) || (!x.ok && !x.say))) bad++;
    const sl = M.slipValues(it.graph, l.id).slips.find((x) => x.line === l.id && x.tree); if (sl) { asked++; const q = M.lineChoices(it.graph, l.id, sl.say, s); if (q && q.some((x) => x.say === sl.say)) mine++; } }); } }));
  console.log('Lines as a choice: ' + lines + '. Without a fair wrong version: ' + none + '. With two of them: ' + pct(three, lines) + '. Your own slip is among them ' + pct(mine, asked) + ' of the time.');
  check('every choice has one right version, and no two versions give the same number', bad === 0, bad); check('at least 98% of the lines can be asked', none / lines < 0.02, none); check('the slip that was found is one of the choices', mine / asked > 0.95, mine / asked); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
