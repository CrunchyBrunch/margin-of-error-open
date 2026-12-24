/* Margin of Error — the first lesson thread: span → independence → basis.
   Pure logic, no screen code, so tests/lessons.js can check every line of it. One problem is a chain of lines, and the
   same chain is the worked example (every line shown), the fading steps (the last lines are asked), the problem you solve
   alone (only the answers are asked) and the flawed solution in the Depths (one line slips, the rest follow from it).
   Four sets of problems never mix: cold (before teaching), practice, Depths, and return (kinds you never saw here). */
(function (G) {
  'use strict';
  const M = G.MOE;
  const sub = (n) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);
  const sg = (x) => String(x).replace('-', '−');
  const vH = (v) => '(' + v.map(sg).join(', ') + ')';
  const T = (A) => A[0].map((_, j) => A.map((r) => r[j]));
  const copy = (A) => A.map((r) => r.slice());
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const SPACE = ['a single point', 'a line', 'a plane', 'all of 3-D space'];
  // A matrix, with one row or some columns lit.
  const mat = (A, o) => '<table class="mat' + (o && o.cols ? ' mk-cols' : '') + '">' + A.map((r, i) => '<tr' + (o && o.row === i ? ' class="lit"' : '') + '>' + r.map((x, j) => '<td' + (o && o.cols && o.cols.includes(j) ? ' class="lit"' : '') + '>' + sg(x) + '</td>').join('') + '</tr>').join('') + '</table>';
  const combo = (c, name) => { // 2v₁ − v₂ + v₃
    let s = ''; c.forEach((x, i) => { if (!x) return; const a = Math.abs(x); s += (s ? (x < 0 ? ' − ' : ' + ') : x < 0 ? '−' : '') + (a === 1 ? '' : a) + name + sub(i + 1); }); return s || '0';
  };

  // ---------- A problem: k vectors with n entries, built backwards so that every number stays a small integer ----------
  function build(rng, n, k, piv) {
    for (let tries = 0; tries < 400; tries++) {
      const r = piv.length, U = Array.from({ length: n }, () => Array(k).fill(0)), rel = {};
      for (let j = 0; j < k; j++) {
        const at = piv.indexOf(j);
        if (at >= 0) { for (let i = 0; i < at; i++) U[i][j] = rng.int(-2, 2); U[at][j] = rng.pick([1, 1, 1, -1, 2]); }
        else { const c = piv.filter((p) => p < j).map(() => rng.nz(-2, 2)); c.forEach((x, q) => { for (let i = 0; i < n; i++) U[i][j] += x * U[i][piv[q]]; }); rel[j] = c; }
      }
      const A = copy(U); // each lower row gets nonzero multiples of the pivot rows, so every row operation is real
      for (let i = 1; i < n; i++) for (let q = 0; q < Math.min(i, r); q++) { const l = rng.nz(-2, 2); for (let j = 0; j < k; j++) A[i][j] += l * U[q][j]; }
      const vecs = T(A);
      if (A.some((row) => row.some((x) => Math.abs(x) > 9)) || vecs.some((v) => v.every((x) => !x))) continue;
      if (vecs.some((v, i) => vecs.some((w, j) => j > i && !(rel[j] && rel[j].length < 2) && M.rankOf([v, w]) < 2))) continue; // no accidental parallels: the pair check must be able to fail
      return { n, k, A, vecs, piv, rank: r, rel };
    }
    throw new Error('Lesson: no problem for ' + n + ',' + k + ',' + piv);
  }
  M.lessonProblem = function (id, seed, o) {
    const rng = M.makeRng((seed ^ M.hashStr('dive:' + id)) >>> 0);
    const shapes = id === 'span' ? [[3, 3, [0, 1]], [3, 3, [0, 1]], [3, 3, [0, 2]], [3, 2, [0, 1]], [3, 3, [0, 1, 2]], [4, 3, [0, 1]]]
      : id === 'indep' ? [[3, 3, [0, 1]], [3, 3, [0, 1]], [3, 3, [0, 1, 2]], [4, 3, [0, 1]]] : [[3, 3, [0, 1]], [3, 4, [0, 1]], [3, 4, [0, 2]], [4, 3, [0, 1]]];
    const s = (o && o.shape) || rng.pick(shapes);
    return Object.assign(build(rng, s[0], s[1], s[2]), { seed, lesson: id });
  };

  // ---------- The chain ----------
  function pivotsOf(E) { const out = []; let r = 0; for (let j = 0; j < E[0].length && r < E.length; j++) if (E[r][j]) { out.push(j); r++; } return out; }
  // Is every row's first nonzero entry to the right of the row above? A slip can break this; then the solution would not go on.
  function echelon(E) { let last = -1; for (const row of E) { const j = row.findIndex((x) => x); if (j < 0) { last = Infinity; continue; } if (j <= last) return false; last = j; } return true; }
  function relationOf(E, piv, free) { // set the free variable to 1 and read upward
    const k = E[0].length, x = Array(k).fill(0); x[free] = 1;
    for (let i = piv.length - 1; i >= 0; i--) { let s = 0; for (let j = piv[i] + 1; j < k; j++) s += E[i][j] * x[j]; x[piv[i]] = s ? -s / E[i][piv[i]] : 0; }
    return x;
  }
  // slip: null, or { id, at, entry }. The line where it happens carries bad: true; the lines after it follow from it.
  function chain(p, slip) {
    const id = p.lesson, L = [], sl = slip ? slip.id : '';
    const add = (o) => { L.push(o); return o; };
    if (sl === 'pairs') {
      add({ id: 'pairs', bad: true, title: 'No vector is a multiple of another one', body: '', why: '' });
      add({ id: 'free', title: 'So the set is independent', body: '', why: '', answer: { indep: true } });
      return { lines: L, final: { indep: true } };
    }
    add({ id: 'cols', title: 'Write the vectors as columns', body: mat(p.A), why: 'A combination x₁v₁ + x₂v₂ + … is this matrix times the weights. So the matrix holds the whole question.' });
    let E = copy(p.A), nOp = 0;
    p.piv.forEach((c, r) => {
      for (let i = r + 1; i < p.n; i++) {
        if (!E[i][c]) continue;
        const m = E[i][c] / E[r][c], row = E[i].map((x, j) => x - m * E[r][j] || 0), bad = sl === 'sign' && slip.at === nOp;
        if (bad) row[slip.entry] = E[i][slip.entry] + m * E[r][slip.entry] || 0;
        const src = E[r].slice(), old = E[i].slice(); E = copy(E); E[i] = row; nOp++;
        add({ id: 'op' + nOp, op: true, bad, title: 'R' + sub(i + 1) + ' ← R' + sub(i + 1) + (m < 0 ? ' + ' : ' − ') + (Math.abs(m) === 1 ? '' : Math.abs(m)) + 'R' + sub(r + 1), body: mat(E, { row: i }),
          why: 'This clears the entry under the pivot in column ' + (c + 1) + '.' + (nOp === 1 ? ' It does not change which weights give zero, so the question stays the same.' : ''),
          ask: { kind: 'vec', label: 'New row ' + (i + 1), answer: row.slice(), placeholder: 'e.g. 0, 1, -2' },
          fix: 'Take each entry of row ' + (i + 1) + ' and ' + (m < 0 ? 'add ' : 'subtract ') + Math.abs(m) + ' times the entry above it in row ' + (r + 1) + ': ' + old.map((x, j) => sg(x) + (m < 0 ? ' + ' : ' − ') + (Math.abs(m) === 1 ? '' : Math.abs(m) + '·') + (src[j] < 0 ? '(' + sg(src[j]) + ')' : src[j])).join(',  ') + '.' });
      }
    });
    if (sl === 'sign' && !echelon(E)) return null;
    let piv = pivotsOf(E);
    const badPiv = sl === 'diag' && piv.length > 1; if (badPiv) piv = piv.filter((c, i) => c === i);
    const free = Array.from({ length: p.k }, (_, j) => j).filter((j) => !piv.includes(j));
    add({ id: 'piv', bad: badPiv, title: piv.length === 1 ? 'One pivot: column ' + (piv[0] + 1) : piv.length + ' pivots: columns ' + list(piv.map((c) => c + 1)), body: mat(E, { cols: piv }), why: 'A pivot is the first nonzero entry of a row.' + (free.length ? ' Column ' + list(free.map((c) => c + 1)) + (free.length > 1 ? ' have' : ' has') + ' none.' : ' Every column has one.'),
      ask: { kind: 'set', label: 'Pivot columns (their numbers)', answer: piv.map((c) => c + 1), placeholder: 'e.g. 1, 3' }, fix: 'Go down row by row and find each row’s first nonzero entry. It can sit off the diagonal. Rows of zeros have none.' });
    const d = piv.length, final = {};
    if (id === 'span') {
      const dim = sl === 'count' ? p.k : sl === 'zero' ? d - 1 : d, home = sl === 'home' ? p.k : p.n;
      add({ id: 'dim', bad: sl === 'count' || sl === 'zero', title: sl === 'count' ? p.k + ' vectors, so the span is ' + SPACE[dim] : sl === 'zero' ? 'One row became zero, so take one away: the span is ' + SPACE[dim] : d + ' pivot' + (d > 1 ? 's' : '') + ', so the span is ' + SPACE[dim], body: '',
        why: 'Each pivot column points somewhere the earlier ones cannot reach. A column without a pivot adds nothing new.', ask: { kind: 'choice', label: 'The span is', options: SPACE.slice(1), answer: dim - 1 }, fix: 'Count the pivots. Not the vectors, and not the rows of zeros.' });
      add({ id: 'home', bad: sl === 'home', title: (sl === 'home' ? 'There are ' + p.k + ' vectors' : 'Each vector has ' + p.n + ' entries') + ', so it sits inside ℝ' + '⁰¹²³⁴'[home], body: '', why: 'The number of entries tells you which space you are in. The pivots tell you how much of it you fill.', ask: { kind: 'choice', label: 'It sits inside', options: ['ℝ²', 'ℝ³', 'ℝ⁴'], answer: home - 2 }, fix: 'Count the entries of one vector.' });
      Object.assign(final, { dim, home });
    } else if (id === 'indep') {
      const dep = sl === 'flip' ? !free.length : free.length > 0;
      const f = free[0], x = free.length ? relationOf(E, piv, f) : null;
      add({ id: 'free', bad: sl === 'flip', title: free.length ? 'Column ' + (f + 1) + ' has no pivot, so x' + sub(f + 1) + ' is free: ' + (dep ? 'dependent' : 'independent') : 'Every column has a pivot: ' + (dep ? 'dependent' : 'independent'), body: '',
        why: free.length ? 'You may choose x' + sub(f + 1) + ' = 1. Then the other weights follow, and a trip with real steps ends at zero.' : 'No weight is free. The only trip that ends at zero is standing still.', ask: { kind: 'choice', label: 'The set is', options: ['independent', 'dependent'], answer: dep ? 1 : 0 }, fix: 'A free variable means a nonzero solution of Ax = 0. That is what dependent says.' });
      if (dep && x) {
        if (x.some((v) => !Number.isInteger(v) || Math.abs(v) > 12)) return null;
        const y = x.slice(), bad = sl === 'relsign'; if (bad) piv.forEach((c) => { y[c] = -y[c]; });
        add({ id: 'rel', bad, title: 'Set x' + sub(f + 1) + ' = 1 and solve upward: ' + combo(y, 'v') + ' = 0', body: '', why: 'Each row now gives one weight, from the bottom row up.', ask: { kind: 'vec', label: 'Weights (' + y.map((_, i) => 'x' + sub(i + 1)).join(', ') + ')', answer: y, parallel: true, placeholder: 'e.g. 2, -1, 1' }, fix: 'Move the free term to the other side: its sign changes. Then check the sum: every entry must be 0.' });
        final.rel = y;
      }
      final.indep = !dep;
    } else {
      const cols = piv.map((c) => p.vecs[c]), ech = piv.map((c) => E.map((r) => r[c])), rows = E.slice(0, d);
      const set = sl === 'forger' ? ech : sl === 'rows' ? rows : sl === 'all' ? p.vecs : cols;
      add({ id: 'pick', bad: ['forger', 'rows', 'all'].includes(sl), title: sl === 'forger' ? 'Basis: the pivot columns of the reduced matrix, ' + set.map(vH).join(', ') : sl === 'rows' ? 'Basis: the nonzero rows, ' + set.map(vH).join(', ') : sl === 'all' ? 'Basis: all ' + p.k + ' vectors, because together they span it' : 'Basis: ' + list(piv.map((c) => 'v' + sub(c + 1))) + ', the original vectors in the pivot columns', body: '',
        why: 'The reduced matrix tells you which columns to keep. Row operations moved the columns themselves, so take the vectors from the original list.', ask: { kind: 'basis', label: 'A basis', answer: set, n: p.n, placeholder: '(1, 0, 2), (0, 1, -1)' }, fix: 'The pivots name the positions. Go back to the first matrix and copy those columns.' });
      add({ id: 'dim', title: set.length + ' vector' + (set.length > 1 ? 's' : '') + ' in the basis: dimension ' + set.length, body: '', why: 'Every basis of one space has the same number of vectors. That number is the dimension.', ask: { kind: 'expr', label: 'Dimension', answer: set.length, placeholder: 'a whole number' }, fix: 'Count the vectors in the basis.' });
      Object.assign(final, { set, dim: set.length });
    }
    return { lines: L, final, E, piv, free };
  }
  M.lessonChain = chain;

  // What the player answers when they work alone. final comes from the true chain, or from a slipped one (Trace).
  function finalSteps(p, f) {
    if (p.lesson === 'span') return [{ kind: 'choice', label: 'All the combinations fill', options: SPACE.slice(1), answer: f.dim - 1 }, { kind: 'choice', label: 'inside', options: ['ℝ²', 'ℝ³', 'ℝ⁴'], answer: f.home - 2 }];
    if (p.lesson === 'indep') return [{ kind: 'choice', label: 'The set is', options: ['independent', 'dependent'], answer: f.indep ? 0 : 1 }, { kind: 'vec', label: 'Weights, not all zero, that give 0', answer: f.rel || [0, 0, 1], parallel: true, na: f.indep, showIf: { step: 0, value: 1 }, placeholder: 'e.g. 2, -1, 1' }];
    return [{ kind: 'basis', label: 'A basis', answer: f.set, n: p.n, placeholder: '(1, 0, 2), (0, 1, -1)' }, { kind: 'expr', label: 'Dimension', answer: f.dim, placeholder: 'a whole number' }];
  }
  const ASK = { span: 'Take every combination of these vectors. What do they fill?', indep: 'Is this set independent? If it is dependent, prove it with weights.', basis: 'Find a basis for the space these vectors span, and its dimension.' };
  const names = (p) => p.vecs.map((v, i) => '<span class="dv-v dv-c' + i + '">v' + sub(i + 1) + ' = ' + vH(v) + '</span>').join(' ');
  M.lessonItem = function (p) { return { seed: p.seed, prompt: '<div class="dv-vecs">' + names(p) + '</div><p>' + ASK[p.lesson] + '</p>', steps: finalSteps(p, chain(p).final) }; };

  // ---------- Slips: the ways this thread goes wrong. Each has a face in the Depths ----------
  const SLIPS = {
    sign: { name: 'The Row Slip', of: ['span', 'indep', 'basis'], key: 'math220:row_slip', say: 'One entry of a row operation got the wrong sign.', tell: 'Adds where the row operation subtracts, in one entry only.', fix: 'Say the operation out loud for each entry. Two minus signs make a plus.' },
    count: { name: 'The Dimension Inflater', of: ['span'], key: 'math220:span_dim', say: 'You counted the vectors, not the pivots.', tell: 'Three vectors, so 3-D.', fix: 'Count pivots. A vector that repeats a direction adds nothing.' },
    zero: { name: 'The Dimension Shrinker', of: ['span'], key: 'math220:span_low', say: 'You took one away for the row of zeros. The pivot count already leaves it out.', tell: 'Subtracts the zero row twice.', fix: 'The dimension is the number of pivots. Stop there.' },
    diag: { name: 'The Staircase Skipper', of: ['span', 'basis'], key: 'math220:diag_only', say: 'You looked for pivots on the diagonal only.', tell: 'Misses a pivot that steps sideways.', fix: 'Take the first nonzero entry of every row, wherever it sits.' },
    home: { name: 'The Wrong Room', of: ['span'], key: 'math220:wrong_room', say: 'You used the number of vectors for the space. The number of entries decides it.', tell: 'Puts k vectors in ℝᵏ.', fix: 'Count the entries of one vector.' },
    pairs: { name: 'The Pair Checker', of: ['indep'], key: 'math220:pair_check', say: 'You compared the vectors two at a time.', tell: 'No two are multiples, so it calls the set independent.', fix: 'Three vectors can share a plane with no two on one line. Row reduce all of them together.' },
    flip: { name: 'The Mirror Reader', of: ['indep'], key: 'math220:free_flip', say: 'You read the free variable the wrong way round.', tell: 'Free variable, so “independent”.', fix: 'A free weight lets you take real steps and still end at zero: dependent.' },
    relsign: { name: 'The Sign Keeper', of: ['indep'], key: 'math220:rel_sign', say: 'You moved a term across the equals sign and kept its sign.', tell: 'The weights are right except for the sign.', fix: 'Add up v₁, v₂, v₃ with your weights. Every entry must be 0.' },
    forger: { name: 'The RREF Forger', of: ['basis'], key: 'math220:col_rref', say: 'You took the columns of the reduced matrix, not of the original.', tell: 'Copies its basis from the reduced matrix.', fix: 'Pivots name the positions. The vectors come from the original list.' },
    rows: { name: 'The Row Borrower', of: ['basis'], key: 'math220:row_basis', say: 'You took the nonzero rows. They span the row space, a different space.', tell: 'Hands in a basis for the row space.', fix: 'Your vectors went in as columns, so the basis comes out as columns.' },
    all: { name: 'The Hoarder', of: ['basis'], key: 'math220:hoarder', say: 'You kept every vector. A basis has none to spare.', tell: 'Spans the space, but keeps a vector it does not need.', fix: 'Drop each vector whose column has no pivot.' },
  };
  M.LESSON_SLIPS = SLIPS;
  // Every way this slip can happen on this problem, as chains.
  function slipped(p, id) {
    if (!SLIPS[id].of.includes(p.lesson)) return [];
    const good = chain(p), out = [];
    if (id === 'sign') {
      const ops = good.lines.filter((l) => l.op).length;
      for (let at = 0; at < ops; at++) for (let j = 0; j < p.k; j++) {
        const c = chainAt(p, at, j); if (c) out.push(c);
      }
      return out;
    }
    if (id === 'count' && (p.k === p.rank || p.k > 3)) return [];
    if (id === 'zero' && (p.rank === p.n || p.rank < 2)) return [];
    if (id === 'home' && (p.k === p.n || p.k < 2)) return [];
    if (id === 'diag' && !p.piv.some((c, i) => c !== i)) return [];
    if ((id === 'pairs' || id === 'relsign') && !good.free.length) return [];
    if (id === 'forger' && M.rankOf(good.final.set.concat(good.piv.map((c) => good.E.map((r) => r[c])))) === p.rank) return [];
    if (id === 'rows' && (p.n !== p.k || M.rankOf(good.final.set.concat(good.E.slice(0, p.rank))) === p.rank)) return [];
    const c = chain(p, { id }); return c && c.lines.some((l) => l.bad) ? [Object.assign(c, { slip: id })] : [];
  }
  function chainAt(p, at, entry) {
    // Only the last row operation: an earlier slip would need different operations after it, and the solution would not follow.
    const good = chain(p), ops = good.lines.filter((l) => l.op); if (at !== ops.length - 1) return null;
    const c = chain(p, { id: 'sign', at, entry }); if (!c) return null;
    const bad = c.lines.find((l) => l.bad), ok = ops[at]; if (!bad || bad.ask.answer.every((x, j) => x === ok.ask.answer[j])) return null;
    const lead = p.piv[p.piv.length - 1]; if (entry <= lead && p.rank < p.n) return null; // the column it clears must still be cleared
    return Object.assign(c, { slip: 'sign' });
  }
  M.lessonSlipped = slipped;
  // A basis that is not one (too many vectors) must still be recognised, so compare the vectors themselves.
  function sameAnswer(p, f, inputs) {
    if (p.lesson !== 'basis') return M.gradeItem({ steps: finalSteps(p, f) }, inputs).ok;
    let L = []; try { L = M.parseVecList(inputs[0].value); } catch (e) { return false; }
    const key = (l) => l.map(String).sort().join(';');
    return key(L) === key(f.set) && M.tryEval(inputs[1].value) === f.dim;
  }
  // Trace for this thread: which slips lead to exactly these answers? Most likely first.
  M.lessonTrace = function (p, inputs) {
    const out = []; if (M.gradeItem({ steps: finalSteps(p, chain(p).final) }, inputs).ok) return out;
    Object.keys(SLIPS).forEach((id) => { slipped(p, id).some((c) => { if (!sameAnswer(p, c.final, inputs)) return false; out.push({ id, chain: c }); return true; }); });
    const rank = ['forger', 'count', 'pairs', 'flip', 'relsign', 'rows', 'all', 'diag', 'home', 'zero', 'sign'];
    return out.sort((a, b) => rank.indexOf(a.id) - rank.indexOf(b.id));
  };
  // The Depths: a full solution with one bad line, or with none. prefer: the slip the player made, if any.
  M.lessonDepths = function (id, seed, o) {
    const rng = M.makeRng((seed ^ 0x5eed) >>> 0), want = o && o.prefer, valid = o && o.valid != null ? o.valid : false;
    for (let i = 0; i < 120; i++) {
      const p = M.lessonProblem(id, (seed + i * 7919) >>> 0);
      if (valid) return { p, chain: chain(p), bad: -1, slip: null };
      const ids = want && SLIPS[want] && SLIPS[want].of.includes(id) ? [want] : rng.shuffle(Object.keys(SLIPS).filter((s) => SLIPS[s].of.includes(id) && !(o && o.skip === s)));
      for (const s of ids) { const cs = slipped(p, s); if (cs.length) { const c = rng.pick(cs); return { p, chain: c, bad: c.lines.findIndex((l) => l.bad), slip: s }; } }
    }
    return M.lessonDepths(id, seed + 1, {});
  };
  // The repair: the right version of the line that slipped.
  M.lessonRepair = function (d) {
    const good = chain(d.p), b = d.chain.lines[d.bad];
    if (d.slip === 'pairs') return good.lines.find((l) => l.id === 'free');
    return good.lines.find((l) => l.id === b.id);
  };

  // ---------- Cold: two questions before any teaching. Both right = you may skip to the Descent ----------
  const COLD = {
    span: [
      (r) => { const a = r.pick([[1, 2], [2, 1], [1, 3], [3, 1]]), m = r.pick([2, -1, -2]); return { prompt: 'You stand at the centre of a map. You may move along <b>' + vH(a) + '</b> and along <b>' + vH(a.map((x) => m * x)) + '</b>, forward or backward, any distance. Which places can you reach?', steps: [{ kind: 'choice', options: ['Only the points on one line', 'The whole map', 'Only those two points'], answer: 0 }], why: 'The second move is ' + sg(m) + ' times the first. It points along the same line, so it opens no new direction.' }; },
      (r) => { const p = build(r, 3, 3, [0, 1]); return { prompt: 'Now in 3-D, with three moves: <b>' + p.vecs.map(vH).join('</b>, <b>') + '</b>. What do all the places you can reach form?', steps: [{ kind: 'choice', options: ['A line', 'A plane', 'All of 3-D space'], answer: 1 }], why: 'The third move is a combination of the first two: ' + combo(p.rel[2], 'v') + '. So there are two real directions: a plane.' }; },
    ],
    indep: [
      (r) => { const a = [1, r.int(1, 3)], b = [r.pick([2, 3]), -1], c = a.map((x, i) => x + b[i]); return { prompt: 'Three moves on a flat map: <b>' + [a, b, c].map(vH).join('</b>, <b>') + '</b>. Can you make a trip with real steps that ends where it began?', steps: [{ kind: 'choice', options: ['Yes', 'No, only by standing still'], answer: 0 }], why: 'Take the first two moves, then the third one backward. You are home.' }; },
      (r) => { const p = build(r, 3, 3, [0, 1]); return { prompt: '<b>' + p.vecs.map(vH).join('</b>, <b>') + '</b>. No two of these point along the same line. Is the set independent?', steps: [{ kind: 'choice', options: ['Yes', 'No', 'It cannot be decided'], answer: 1 }], why: 'The third is ' + combo(p.rel[2], 'v') + '. Checking pairs is not enough.' }; },
    ],
    basis: [
      () => ({ prompt: 'Three lanterns light one plane. One of them can go out and the plane stays lit. How many lanterns does a <i>basis</i> of that plane have?', steps: [{ kind: 'choice', options: ['1', '2', '3'], answer: 1 }], why: 'A plane has two directions. Two lanterns light it, and one is too few.' }),
      (r) => { const p = build(r, 3, 3, [0, 1]), g = chain(Object.assign({ lesson: 'basis', seed: 0 }, p)); const f = g.piv.map((c) => g.E.map((x) => x[c])); return { prompt: 'The columns of ' + mat(p.A) + ' reduce to ' + mat(g.E) + ' Which pair is a basis for the space the original columns span?', steps: [{ kind: 'choice', options: [p.vecs.slice(0, 2).map(vH).join(' and '), f.map(vH).join(' and ')], answer: 0 }], why: 'Row operations move the columns. The reduced ones have a 0 at the bottom, so they light a different plane.' }; },
    ],
  };
  M.lessonCold = (id, i, seed) => Object.assign(COLD[id][i](M.makeRng((seed + i * 977) >>> 0)), { seed });

  // ---------- Return: kinds of problem that appear nowhere else in the game. One week later, no labels, no help ----------
  const poly = (v) => { let s = ''; ['', 't', 't²'].forEach((w, i) => { const x = v[i]; if (!x) return; const a = Math.abs(x); s += (s ? (x < 0 ? ' − ' : ' + ') : x < 0 ? '−' : '') + (a === 1 && w ? '' : a) + w; }); return s; };
  const RETURN = {
    span: [
      (r) => { const p = build(r, 3, 3, [0, 1]); const [u, v, b] = p.vecs; return { kind: 'unknown', prompt: 'u = ' + vH(u) + ', v = ' + vH(v) + '. For which number <b>h</b> can the vector (' + sg(b[0]) + ', ' + sg(b[1]) + ', <b>h</b>) be built from u and v?', steps: [{ kind: 'expr', label: 'h', answer: b[2], placeholder: 'a number' }], why: 'The first two entries fix the weights: ' + combo(p.rel[2], 'v').replace(/v₁/, 'u').replace(/v₂/, 'v') + '. The third entry must follow: h = ' + sg(b[2]) + '.' }; },
      (r) => { const p = build(r, 3, 3, r.pick([[0, 1], [0, 1, 2]])); return { kind: 'polynomials', prompt: 'You may multiply these by numbers and add them: <b>' + p.vecs.map(poly).join('</b>, &nbsp;<b>') + '</b>. Can you build every polynomial a + bt + ct²?', steps: [{ kind: 'choice', options: ['Yes, every one', 'No, only some'], answer: p.rank === 3 ? 0 : 1 }, { kind: 'expr', label: 'How many real directions do they give?', answer: p.rank, placeholder: 'a whole number' }], why: 'Write each polynomial as a column (constant, t, t²) and reduce: ' + p.rank + ' pivots. ' + (p.rank === 3 ? 'Three directions fill the whole space.' : 'Two directions fill only a plane in it.') }; },
    ],
    indep: [
      (r) => { const p = build(r, r.pick([3, 4]), 3, r.pick([[0, 1], [0, 1, 2]])); const c = chain(Object.assign({ lesson: 'indep', seed: 0 }, p)); return { kind: 'system', prompt: 'A = ' + mat(p.A) + ' Does Ax = 0 have a solution other than x = 0? If it does, give one.', steps: [{ kind: 'choice', options: ['Only x = 0', 'Yes, another one'], answer: c.final.indep ? 0 : 1 }, { kind: 'vec', label: 'x', answer: c.final.rel || [0, 0, 1], parallel: true, na: c.final.indep, showIf: { step: 0, value: 1 }, placeholder: 'e.g. 2, -1, 1' }], why: 'This is the same question as “are the columns independent?” ' + (c.final.indep ? 'Every column has a pivot, so only x = 0.' : 'Column 3 has no pivot: x = ' + vH(c.final.rel) + ', or any multiple.') }; },
      (r) => { const p = build(r, 3, 3, [0, 1]), b = p.vecs[2]; return { kind: 'unknown', prompt: '(' + p.vecs[0].map(sg).join(', ') + '), ' + vH(p.vecs[1]) + ' and (' + sg(b[0]) + ', ' + sg(b[1]) + ', <b>h</b>) are dependent for exactly one number h. Which one?', steps: [{ kind: 'expr', label: 'h', answer: b[2], placeholder: 'a number' }], why: 'Dependent means the third column gets no pivot. Reduce with h in place: the last entry must be 0, so h = ' + sg(b[2]) + '.' }; },
    ],
    basis: [
      (r) => { const p = build(r, 3, 3, [0, 1]); const term = (row) => { let s = ''; ['a', 'b', 'c'].forEach((w, i) => { const x = row[i]; if (!x) return; const q = Math.abs(x); s += (s ? (x < 0 ? ' − ' : ' + ') : x < 0 ? '−' : '') + (q === 1 ? '' : q) + w; }); return s || '0'; }; return { kind: 'form', prompt: 'W is the set of all vectors (' + p.A.map(term).join(', &nbsp;') + '), where a, b and c can be any numbers. Give a basis for W and its dimension.', steps: [{ kind: 'basis', label: 'A basis', answer: p.vecs.slice(0, 2), n: 3, placeholder: '(1, 0, 2), (0, 1, -1)' }, { kind: 'expr', label: 'Dimension', answer: 2, placeholder: 'a whole number' }], why: 'Split it: a' + vH(p.vecs[0]) + ' + b' + vH(p.vecs[1]) + ' + c' + vH(p.vecs[2]) + '. So W is a span. The third vector is ' + combo(p.rel[2], 'v') + ', so the first two are a basis.' }; },
      (r) => { const p = build(r, 3, 4, [0, 2]); const B = [0, 2].map((c) => p.vecs[c]); return { kind: 'matrix', prompt: 'A = ' + mat(p.A) + ' The outputs Ax, for every input x, form a space. Give a basis for it and its dimension.', steps: [{ kind: 'basis', label: 'A basis', answer: B, n: 3, placeholder: '(1, 0, 2), (0, 1, -1)' }, { kind: 'expr', label: 'Dimension', answer: 2, placeholder: 'a whole number' }], why: 'Ax is a combination of the columns of A, so this is their span. The pivots are in columns 1 and 3: ' + B.map(vH).join(', ') + '.' }; },
    ],
  };
  M.lessonReturn = (id, i, seed) => Object.assign(RETURN[id][i % 2](M.makeRng((seed ^ 0x7e7) >>> 0)), { seed });

  // ---------- The light: what you can do on the board, and when a goal is met ----------
  M.lightAt = (task, w) => task.vecs[0].map((_, i) => task.vecs.reduce((s, v, j) => s + (w[j] || 0) * v[i], 0));
  M.lightGoal = function (task, w, on) {
    if (task.goal === 'reach') return M.lightAt(task, w).every((x, i) => x === task.target[i]);
    if (task.goal === 'home') return w.some((x) => x) && M.lightAt(task, w).every((x) => x === 0);
    if (task.goal === 'fewest') { const v = task.vecs.filter((_, i) => on[i]); return M.rankOf(v) === M.rankOf(task.vecs) && v.length === M.rankOf(task.vecs); }
    return false;
  };
  M.LESSONS = {
    span: { id: 'span', kc: 'math220.span', kcs: ['math220.span', 'math220.lincomb'], name: 'Span', line: 'Everywhere a few directions can take you', next: 'indep',
      light: [
        { dim: 2, vecs: [[2, 1]], goal: 'reach', target: [-4, -2], title: 'One lantern', say: 'v₁ is a direction. Its <b>weight</b> says how far you go: 2 is twice as far, −1 is backward. Reach the star.', done: 'Weight −2. Every place you can reach lies on one line, and your light fills that line.' },
        { dim: 2, vecs: [[2, 1], [-1, 1]], goal: 'reach', target: [1, 5], title: 'Two lanterns', say: 'Now you have two directions. Add some of each: this is a <b>combination</b>. Reach the star.', done: '2v₁ + 3v₂. With two different directions, no place on the map stays dark.' },
        { dim: 2, vecs: [[2, 1], [-4, -2]], goal: 'reach', target: [1, 3], never: 'It cannot be reached', title: 'Two lanterns again', say: 'Same goal, other directions. Reach the star, or decide that nobody can.', done: 'v₂ is −2 times v₁. It points along the same line, so it adds no light. Two vectors, one direction.', stuck: 'Not yet proven. Move both weights and watch where the light stays.' },
        { dim: 3, vecs: [[2, 0, 1], [0, 2, 1], [2, 2, 2]], goal: 'shape', options: ['A line', 'A plane', 'All of 3-D space'], answer: 1, title: 'Three lanterns in 3-D', say: 'Turn the view. What do these three light?', done: 'Seen from its edge it is flat: a plane. v₃ = v₁ + v₂, so the third lantern adds nothing.', stuck: 'Turn it until you look along its edge. Is it still thick?' },
      ],
      word: 'The <b>span</b> of some vectors is every place their combinations can reach. Count the <i>real</i> directions, not the vectors: one gives a line, two a plane, three all of 3-D.',
      ask: { at: 'dim', q: 'Why does v₃ not make this 3-D?', options: ['It has no pivot: it is a combination of v₁ and v₂', 'It has smaller numbers than the others', 'Only the first two vectors ever count'], answer: 0, no: 'Look at the column without a pivot. What does a missing pivot say about that vector?' } },
    indep: { id: 'indep', kc: 'math220.indep', kcs: ['math220.indep'], name: 'Independence', line: 'Is every direction doing real work?', next: 'basis',
      light: [
        { dim: 2, vecs: [[2, 1], [-1, 2], [1, 3]], goal: 'home', title: 'Find a way home', say: 'Take real steps with these three and end where you began. The weights may not all be 0.', done: 'v₁ + v₂ − v₃ = 0, or any multiple. A round trip exists, so one of the three repeats what the others do.' },
        { dim: 2, vecs: [[2, 1], [-1, 2]], goal: 'home', never: 'Only by standing still', title: 'Now with two', say: 'Same goal. Find a round trip, or decide that there is none.', done: 'Right. Each step takes you somewhere the other one cannot undo. The only way home is not to leave.', stuck: 'Not yet proven. Move both weights and try to get back.' },
        { dim: 3, vecs: [[2, 0, 1], [0, 2, -1], [2, 2, 0]], goal: 'home', title: 'No two on one line', say: 'In 3-D, no two of these point the same way. Is there still a round trip?', done: 'There is: v₁ + v₂ − v₃ = 0. Checking pairs misses it. You must test all of them together.' },
      ],
      word: 'Vectors are <b>dependent</b> when a trip with real steps can bring you back to zero. They are <b>independent</b> when only standing still does.',
      ask: { at: 'free', q: 'Why does a free variable mean “dependent”?', options: ['You can choose it to be 1, so a round trip with real steps exists', 'Free means the vectors are free of each other', 'It means there are more rows than columns'], answer: 0, no: 'A free weight can be any number. So choose 1: what trip have you found?' } },
    basis: { id: 'basis', kc: 'math220.nulcol', kcs: ['math220.nulcol'], name: 'Basis', line: 'The fewest directions that lose nothing', next: null,
      light: [
        { dim: 2, vecs: [[1, 1], [2, 2], [1, -1]], goal: 'fewest', title: 'Put lanterns out', say: 'All three are lit and the whole map is bright. Put out as many as you can. Keep the map bright.', done: 'Two are left, and v₁ or v₂ would both do. There are many bases of one space, but they all have the same size.' },
        { dim: 3, vecs: [[1, 1, 1], [0, 1, 1]], ghost: [[1, 0, 0], [0, 1, 0]], goal: 'shape', options: ['The same plane', 'A different plane'], answer: 1, title: 'The forged pair', say: 'Amber and teal are v₁ and v₂. Row reduction turned them into (1, 0, 0) and (0, 1, 0), drawn in red. Do the red ones light the same plane?', done: 'A different one. Row reduction tells you <i>which</i> columns to keep. The columns themselves must come from the original list.', stuck: 'Turn the view until one of the planes is a thin line.' },
      ],
      word: 'A <b>basis</b> lights the whole space with no lantern to spare: it spans, and it is independent. The number of vectors in it is the <b>dimension</b>.',
      ask: { at: 'pick', q: 'Why not copy the columns from the reduced matrix?', options: ['Row operations moved the columns, so they can span a different space', 'They have too many zeros to be a basis', 'It makes no difference, both are right'], answer: 0, no: 'Remember the forged pair: did the red vectors light the same plane?' } },
  };
  M.lessonFor = (kcId) => Object.values(M.LESSONS).find((l) => l.kcs.includes(kcId)) || null;

  // ---------- Progress through a lesson. Help and independent success are stored apart ----------
  const WEEK = 7 * 24 * M.HOUR;
  M.RETURN_AFTER = WEEK;
  M.diveState = function (id) {
    const S = M.state(); S.dives = S.dives || {};
    return S.dives[id] || (S.dives[id] = { beat: 'cold', cold: [], blanks: 0, helps: 0, alone: [], traces: [], depths: [], ret: [], slip: null, ms: 0 });
  };
  M.diveDue = (now) => { const S = M.state(); return Object.keys(M.LESSONS).filter((id) => { const d = S.dives && S.dives[id]; return d && d.due && d.due <= (now || Date.now()); }); };
  // Two in a row, with no help, end the Descent.
  M.diveClear = (d) => { const l = d.alone.slice(-2); return l.length === 2 && l.every((x) => x.ok && !x.help); };
})(typeof window !== 'undefined' ? window : globalThis);
