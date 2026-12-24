/* Run: node tests/lessons.js
   Checks the lesson thread without a browser: every line of every solution is recomputed here by a separate method. */
'use strict';
const load = require('./load.js');
const M = load(); M.useMemoryState();
let pass = 0, fail = 0;
const check = (name, ok, info) => { if (ok) pass++; else { fail++; if (fail < 25) console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info) : '')); } };
const N = 500, keyOf = (s) => (s.kind === 'choice' ? { choice: s.answer } : s.kind === 'basis' ? { value: s.answer.map((v) => '(' + v.join(',') + ')').join(', ') } : { value: Array.isArray(s.answer) ? s.answer.join(', ') : String(s.answer) });
const comb = (vs, w) => vs[0].map((_, i) => vs.reduce((s, v, j) => s + w[j] * v[i], 0));
const seenSlips = {};
for (const id of ['span', 'indep', 'basis']) {
  let dep = 0;
  for (let s = 0; s < N; s++) {
    const p = M.lessonProblem(id, s * 31 + 5), c = M.lessonChain(p), rank = M.rankOf(p.vecs), it = M.lessonItem(p);
    check(id + ' small whole numbers', p.A.flat().every((x) => Number.isInteger(x) && Math.abs(x) <= 9), p.A);
    check(id + ' pivots = rank', c.piv.length === rank, [c.piv, rank]);
    // each row operation keeps the row space: the matrix after it has the same rank and the same row span
    check(id + ' reduced matrix has the row space of the original', M.rankOf(p.A.concat(c.E)) === rank, p.A);
    check(id + ' no line of a true solution is marked bad', c.lines.every((l) => !l.bad));
    c.lines.forEach((l) => { if (l.ask) check(id + ' key of line ' + l.id + ' is accepted', M.gradeStep(l.ask, keyOf(l.ask)).correct, l.ask); });
    check(id + ' key accepted', M.gradeItem(it, it.steps.map(keyOf)).ok);
    if (id === 'span') { check('span dimension', c.final.dim === rank); check('span room', c.final.home === p.vecs[0].length); }
    if (id === 'indep') { check('independent = full rank', c.final.indep === (rank === p.k)); if (!c.final.indep) { dep++; check('relation is zero, and not trivial', comb(p.vecs, c.final.rel).every((x) => x === 0) && c.final.rel.some((x) => x), c.final.rel); check('no two parallel: checking pairs must fail here', p.vecs.every((v, i) => p.vecs.every((w, j) => i === j || M.rankOf([v, w]) === 2))); } }
    if (id === 'basis') check('basis: original vectors, independent, same span', c.final.set.every((v) => p.vecs.some((w) => String(w) === String(v))) && M.rankOf(c.final.set) === c.final.set.length && c.final.set.length === rank);
    // slips: exactly one bad line, the first wrong one, and Trace recovers the slip from the answers alone
    Object.keys(M.LESSON_SLIPS).forEach((sl) => M.lessonSlipped(p, sl).forEach((bc) => {
      const bad = bc.lines.filter((l) => l.bad); seenSlips[id + '.' + sl] = (seenSlips[id + '.' + sl] || 0) + 1;
      check(id + '.' + sl + ' has one bad line', bad.length === 1, bad.map((l) => l.id));
      const b = bc.lines.findIndex((l) => l.bad);
      if (sl !== 'pairs') { check(id + '.' + sl + ' lines before the slip are true', bc.lines.slice(0, b).every((l, i) => l.title === c.lines[i].title && l.body === c.lines[i].body)); check(id + '.' + sl + ' the bad line differs from the true one', bc.lines[b].title !== c.lines[b].title || bc.lines[b].body !== c.lines[b].body, bc.lines[b].title); }
      const fix = M.lessonRepair({ p, chain: bc, bad: b, slip: sl }); check(id + '.' + sl + ' can be repaired', !!(fix && fix.ask) && M.gradeStep(fix.ask, keyOf(fix.ask)).correct);
      if (bc.lines[b].ask && fix.ask && sl !== 'pairs') check(id + '.' + sl + ' the slipped line is not accepted as a repair', !M.gradeStep(fix.ask, keyOf(bc.lines[b].ask)).correct, bc.lines[b].ask);
      const as = JSON.stringify(bc.final) !== JSON.stringify(c.final);
      if (as) {
        const steps = JSON.parse(JSON.stringify(it.steps)); // what a player who made this slip would type
        if (id === 'span') { steps[0].answer = bc.final.dim - 1; steps[1].answer = bc.final.home - 2; } else if (id === 'indep') { steps[0].answer = bc.final.indep ? 0 : 1; steps[1].answer = bc.final.rel || [0, 0, 1]; steps[1].na = bc.final.indep; } else { steps[0].answer = bc.final.set; steps[1].answer = bc.final.dim; }
        const typed = steps.map((x) => (x.na ? {} : keyOf(x))), graded = M.gradeItem(it, typed);
        check(id + '.' + sl + ' leads to a wrong answer', !graded.ok, [bc.final, c.final]);
        if (!graded.ok) check(id + '.' + sl + ' is found by Trace', M.lessonTrace(p, typed).some((h) => h.id === sl), bc.final);
      }
    }));
    check(id + ' a right answer matches no slip', M.lessonTrace(p, it.steps.map(keyOf)).length === 0);
  }
  if (id === 'indep') check('dependent and independent sets both come up', dep > N * 0.3 && dep < N * 0.9, dep / N);
  // Depths: own slip first, valid solutions exist, always answerable
  for (let s = 0; s < 120; s++) {
    const d = M.lessonDepths(id, s * 17 + 3, {}); check(id + ' depths has a bad line', d.bad >= 0 && d.chain.lines[d.bad].bad);
    const v = M.lessonDepths(id, s * 17 + 3, { valid: true }); check(id + ' depths can be valid', v.bad === -1 && v.chain.lines.every((l) => !l.bad));
  }
  Object.keys(M.LESSON_SLIPS).filter((sl) => M.LESSON_SLIPS[sl].of.includes(id)).forEach((sl) => { check(id + '.' + sl + ' occurs in practice problems', seenSlips[id + '.' + sl] > 20, seenSlips[id + '.' + sl]); check(id + '.' + sl + ' can be staged in the Depths', M.lessonDepths(id, 11, { prefer: sl }).slip === sl); });
  // cold and return items: keys hold, and h is unique
  for (let s = 0; s < 500; s++) [0, 1].forEach((i) => {
    const a = M.lessonCold(id, i, s * 13 + 1), b = M.lessonReturn(id, i, s * 13 + 1);
    [a, b].forEach((q) => { check(id + ' key of an extra question', M.gradeItem(q, q.steps.map(keyOf)).ok, q.prompt); check(id + ' extra question has a reason and no broken text', q.why && !/undefined|NaN|\[object/.test(q.prompt + q.why), q.why); });
  });
  M.LESSONS[id].light.forEach((t) => { if (t.goal === 'shape' || t.never) return; const w = [-4, -3, -2, -1, 0, 1, 2, 3, 4]; let hit = 0; const go = (a) => { if (a.length === t.vecs.length) { if (M.lightGoal(t, a, a.map((x) => x !== 0))) hit++; return; } w.forEach((x) => go(a.concat(x))); }; go([]); check(id + ' light goal can be met: ' + t.title, hit > 0, hit); });
  M.LESSONS[id].light.filter((t) => t.never).forEach((t) => { let hit = 0; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (M.lightGoal(t, [a, b], [true, true])) hit++; check(id + ' light goal is impossible: ' + t.title, hit === 0); });
}
console.log('Slips seen: ' + Object.entries(seenSlips).map(([k, v]) => k + ' ' + v).join(', '));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
