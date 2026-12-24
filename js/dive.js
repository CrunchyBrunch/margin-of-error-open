/* Margin of Error — the lesson screen ("dive"). One lesson goes down through seven depths:
   Surface (two cold questions) → Light (move the vectors yourself) → Worked (one full solution) → Together (the last lines
   are yours) → Alone (no help) → Depths (find the wrong line in a full solution) → Return (a new kind of problem, a week later).
   The maths is in lessons.js. This file draws it, takes the answers and keeps your place.
   Your place is S.dives[id]: beat, cur (the open problem: seeds and inputs only), and the results of each depth. */
(function (G) {
  'use strict';
  const M = G.MOE, H = M.HOUR;
  const $ = (q) => document.querySelector(q);
  const sub = (n) => '₀₁₂₃₄₅₆₇₈₉'[n], sg = (x) => String(x).replace('-', '−'), vH = (v) => '(' + v.map(sg).join(', ') + ')';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BEATS = [['cold', 'Surface', 'Two questions, no help'], ['light', 'Light', 'Move the vectors'], ['worked', 'Worked', 'One full solution'], ['fade', 'Together', 'You finish it'], ['alone', 'Alone', 'No help'], ['depths', 'Depths', 'Find the wrong line'], ['return', 'Return', 'A week later']];
  const RANGE = 4, ORDER = ['span', 'indep', 'basis'];
  let id = null, box = null; // the open lesson; the answer boxes on screen
  const D = () => M.diveState(id), L = () => M.LESSONS[id];
  const newSeed = () => (Math.random() * 0x7fffffff) | 0;
  const empty = (steps) => steps.map(() => ({}));
  const kit = () => M.uiKit;

  // ---------- Moving between depths ----------
  function enter(beat) {
    const d = D(); d.beat = beat; const s = newSeed();
    if (beat === 'cold') { d.cold = []; coldItem(0, s); }
    else if (beat === 'light') lightTask(0);
    else if (beat === 'word') d.cur = {};
    else if (beat === 'worked') d.cur = { seed: s, at: 1, ask: null };
    else if (beat === 'fade') { d.fade = []; fadeItem(0); }
    else if (beat === 'alone') aloneItem();
    else if (beat === 'depths') { d.won = []; d.plan = depthPlan(d); depthItem(); }
    else if (beat === 'wait') { if (!d.done) { d.done = Date.now(); d.due = d.done + M.RETURN_AFTER; } d.cur = {}; }
    else if (beat === 'return') { d.now = []; returnItem(0, s); }
    M.save();
  }
  function coldItem(i, seed) { D().cur = { i, seed, inputs: empty(M.lessonCold(id, i, seed).steps), phase: 'answer' }; }
  function lightTask(i) { const t = L().light[i]; D().cur = { i, w: t.vecs.map(() => 0), on: t.vecs.map(() => true), seen: [], yaw: 35, pitch: 24, phase: 'try' }; }
  const fadeProblem = (n, seed) => M.lessonProblem(id, seed, n ? null : { shape: [3, 3, [0, 1]] }); // a short one first
  // The first problem asks the lines after the pivots; the next ones also ask the last row operation and the pivots.
  function fadeItem(n) {
    const seed = newSeed(), p = fadeProblem(n, seed), ls = M.lessonChain(p).lines, piv = ls.findIndex((l) => l.id === 'piv');
    let last = piv; for (let i = piv; i > 0; i--) if (ls[i].op) { last = i; break; }
    D().cur = { n, seed, at: n ? last : piv + 1, from: n ? last : piv + 1, inputs: [{}], tries: 0, miss: 0 };
  }
  function aloneItem() { const seed = newSeed(); D().cur = { seed, inputs: empty(M.lessonItem(M.lessonProblem(id, seed)).steps), phase: 'answer' }; }
  // Three rounds: your own slip if you made one, a second common one, and one that may be fully right. In a random order.
  function depthPlan(d) {
    const own = { span: ['count', 'home'], indep: ['pairs', 'relsign'], basis: ['forger', 'rows'] }[id].slice();
    if (d.slip && M.LESSON_SLIPS[d.slip].of.includes(id)) { own.unshift(d.slip); }
    const two = own.filter((x, i) => own.indexOf(x) === i).slice(0, 2);
    return M.makeRng(newSeed()).shuffle(two.concat(Math.random() < 0.7 ? 'valid' : 'any'));
  }
  function depthItem() { const d = D(); d.cur = { seed: newSeed(), want: d.plan[d.won.length], phase: 'find', inputs: [{}] }; }
  const depthOf = (c) => M.lessonDepths(id, c.seed, c.want === 'valid' ? { valid: true } : c.want === 'any' ? {} : { prefer: c.want });
  function returnItem(i, seed) { D().cur = { i, seed, inputs: empty(M.lessonReturn(id, i, seed).steps), phase: 'answer' }; }

  // ---------- The light: a flat board, or a view you can turn ----------
  const COL = ['#ffb547', '#4fd8cf', '#c7a4ff'], CX = 200, CY = 200;
  function flat(t, c) {
    const U = 19, X = (v) => CX + v[0] * U, Y = (v) => CY - v[1] * U, won = c.phase === 'done';
    let g = ''; for (let i = -10; i <= 10; i++) g += '<path d="M' + (CX + i * U) + ' 0V400M0 ' + (CY + i * U) + 'H400" class="' + (i ? 'gl' : 'gx') + '"/>';
    const lit = t.vecs.filter((_, i) => c.on[i]), r = lit.length ? M.rankOf(lit) : 0;
    if (won || t.goal === 'fewest') { // the whole reach of the lanterns that burn
      if (r === 2) g = '<rect width="400" height="400" class="lit-all"/><g class="warm">' + g + '</g>';
      if (r === 1) { const v = lit.find((x) => x.some((y) => y)), k = 30 / Math.hypot(v[0], v[1]); g += '<path class="lit-line" d="M' + X(v.map((x) => -k * x)) + ' ' + Y(v.map((x) => -k * x)) + 'L' + X(v.map((x) => k * x)) + ' ' + Y(v.map((x) => k * x)) + '"/>'; }
    }
    c.seen.forEach((s) => { const p = s.split(',').map(Number); g += '<circle class="wake" cx="' + X(p) + '" cy="' + Y(p) + '" r="7"/>'; });
    t.vecs.forEach((v, i) => { if (c.on[i]) g += arrow([CX, CY], [X(v), Y(v)], COL[i], 'dir'); else g += arrow([CX, CY], [X(v), Y(v)], '#55647a', 'dir off'); });
    if (t.goal !== 'fewest') g += trip(t, c, (p) => [X(p), Y(p)]);
    if (t.target) g += star(X(t.target), Y(t.target));
    return g;
  }
  function turn(c) {
    const a = c.yaw * Math.PI / 180, b = c.pitch * Math.PI / 180, U = 34;
    return (v) => { const x = v[0] * Math.cos(a) - v[1] * Math.sin(a), y = v[0] * Math.sin(a) + v[1] * Math.cos(a); return [CX + x * U, CY - (v[2] * Math.cos(b) - y * Math.sin(b)) * U, y * Math.cos(b) + v[2] * Math.sin(b)]; };
  }
  function deep(t, c) {
    const P = turn(c), pts = [], grid = (vs, col) => {
      const S = new Set(), go = (a) => { if (a.length === vs.length) { const p = M.lightAt({ vecs: vs }, a), k = p.join(); if (S.has(k) || Math.hypot(...p) > 5.2) return; S.add(k); const q = P(p); pts.push([q, col]); return; } for (let i = -4; i <= 4; i++) go(a.concat(i / 2)); };
      go([]);
    };
    let g = ''; [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((e, i) => { const a = P(e.map((x) => -5 * x)), b = P(e.map((x) => 5 * x)); g += '<path class="gx" d="M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1] + '"/><text class="ax" x="' + b[0] + '" y="' + (b[1] - 4) + '">' + 'xyz'[i] + '</text>'; });
    const sheet = (a, b, col) => { const q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => P(a.map((x, k) => 1.7 * (i * x + j * b[k])))); g += '<path d="M' + q.map((x) => x[0].toFixed(1) + ' ' + x[1].toFixed(1)).join('L') + 'Z" fill="' + col + '" opacity=".16"/>'; };
    if (t.ghost) { sheet(t.vecs[0], t.vecs[1], COL[0]); sheet(t.ghost[0], t.ghost[1], '#ff4d6d'); } else if (t.goal === 'shape' && c.phase === 'done') sheet(t.vecs[0], t.vecs[1], COL[0]); // the answer is drawn only after you gave it
    if (t.goal === 'shape') { grid(t.vecs, COL[0]); if (t.ghost) grid(t.ghost, '#ff4d6d'); }
    pts.sort((a, b) => b[0][2] - a[0][2]).forEach(([q, col]) => { g += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + Math.max(1.4, 3.4 - q[2] * 0.35).toFixed(1) + '" fill="' + col + '" opacity="' + Math.max(0.3, Math.min(0.95, 0.65 - q[2] * 0.07)).toFixed(2) + '"/>'; });
    c.seen.forEach((s) => { const q = P(s.split(',').map(Number)); g += '<circle class="wake" cx="' + q[0] + '" cy="' + q[1] + '" r="6"/>'; });
    const O = P([0, 0, 0]);
    t.vecs.forEach((v, i) => { const q = P(v); g += arrow(O, q, COL[i], 'dir'); }); (t.ghost || []).forEach((v) => { g += arrow(O, P(v), '#ff4d6d', 'dir'); });
    if (t.goal !== 'shape') g += trip(t, c, P);
    return g;
  }
  function arrow(a, b, col, cls) {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy); if (n < 3) return '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="4" fill="' + col + '"/>';
    const ux = dx / n, uy = dy / n, h = Math.min(11, n * 0.5), p = (k, s) => (b[0] - ux * k - uy * s).toFixed(1) + ' ' + (b[1] - uy * k + ux * s).toFixed(1);
    return '<g class="' + cls + '"><path d="M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + p(h * 0.8, 0) + '" stroke="' + col + '"/><path d="M' + p(0, 0) + 'L' + p(h, h * 0.5) + 'L' + p(h, -h * 0.5) + 'Z" fill="' + col + '"/></g>';
  }
  // The trip: each weight × vector, laid end to end from the centre. The lantern stands where it ends.
  function trip(t, c, P) {
    let at = t.vecs[0].map(() => 0), g = '';
    t.vecs.forEach((v, i) => { if (!c.w[i]) return; const to = at.map((x, k) => x + c.w[i] * v[k]); g += arrow(P(at), P(to), COL[i], 'go'); at = to; });
    const q = P(at); return g + '<circle class="halo" cx="' + q[0] + '" cy="' + q[1] + '" r="17"/><circle class="lamp" cx="' + q[0] + '" cy="' + q[1] + '" r="6"/>';
  }
  const star = (x, y) => '<path class="star" d="M' + Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 5 : 12, a = i * Math.PI / 5 - Math.PI / 2; return (x + r * Math.cos(a)).toFixed(1) + ' ' + (y + r * Math.sin(a)).toFixed(1); }).join('L') + 'Z"/>';
  function readout(t, c) {
    if (t.goal === 'fewest') { const v = t.vecs.filter((_, i) => c.on[i]), r = v.length ? M.rankOf(v) : 0; return v.length + ' burning. They light ' + ['only the centre', 'one line', t.dim === 2 ? 'the whole map' : 'a plane'][r] + '.'; }
    if (t.goal === 'shape') return 'Drag the picture, or use the two sliders. Turned ' + sg(Math.round(c.yaw)) + '°, tilted ' + sg(Math.round(c.pitch)) + '°.';
    const at = M.lightAt(t, c.w), sum = c.w.map((w, i) => (i ? (w < 0 ? ' − ' : ' + ') : w < 0 ? '−' : '') + (Math.abs(w) === 1 ? '' : Math.abs(w)) + 'v' + sub(i + 1)).join('');
    return sum + ' = <b>' + vH(at) + '</b>' + (t.target ? '<br>The star is at ' + vH(t.target) : at.every((x) => !x) ? (c.w.some((x) => x) ? ' · home' : ' · you have not left') : '') + (t.dim === 2 && at.some((x) => Math.abs(x) > 10) ? ' · off the map' : '');
  }
  const board = (t, c) => '<svg class="dv-board" viewBox="0 0 400 400" role="img" aria-label="' + esc(t.dim === 2 ? 'A map with the vectors ' : 'A 3-D view of the vectors ') + t.vecs.map(vH).join(', ') + '. The line of text below says the same thing.">' + (t.dim === 2 ? flat(t, c) : deep(t, c)) + '</svg>';
  function moved(t, c) {
    if (t.goal === 'reach' || t.goal === 'home') { const k = M.lightAt(t, c.w).join(); if (!c.seen.includes(k) && c.seen.length < 120) c.seen.push(k); c.moves = (c.moves || 0) + 1; c.used = c.used || []; c.w.forEach((x, i) => { if (x) c.used[i] = 1; }); }
    if (c.phase === 'try' && t.goal !== 'shape' && M.lightGoal(t, c.w, c.on)) { c.phase = 'done'; M.sfx('win'); return true; }
    return false;
  }

  const pct = (x, r) => Math.round((x + r) / (2 * r) * 100) + '%';

  // ---------- Pieces of the page ----------
  function gauge(d) {
    const b = { word: 'light', wait: 'return' }[d.beat] || d.beat, at = BEATS.findIndex((x) => x[0] === b);
    return '<ol class="dv-gauge" aria-label="Depth">' + BEATS.map((x, i) => '<li class="' + (i < at || (d.passed && i === at) ? 'was' : i === at ? 'now' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><i></i><b>' + x[1] + '</b><span>' + x[2] + '</span></li>').join('') + '</ol>';
  }
  const foot = (...b) => '<div class="foot">' + b.filter(Boolean).join('') + '</div>';
  const btn = (act, label, cls, attr) => '<button class="btn ' + (cls == null ? 'primary' : cls) + '" data-act="dv-' + act + '"' + (attr ? ' ' + attr : '') + '>' + label + '</button>';
  const row = (l, o) => { o = o || {}; return '<li class="dv-line' + (o.cls ? ' ' + o.cls : '') + '">' + (o.pick != null ? '<button class="dv-pick" data-act="dv-pick" data-k="' + o.pick + '" aria-label="Line ' + (o.pick + 1) + ' is the first wrong one: ' + esc(l.title) + '">' : '<div>') + '<b>' + l.title + '</b>' + (l.body || '') + (o.why && l.why ? '<p>' + l.why + '</p>' : '') + (o.note || '') + (o.pick != null ? '</button>' : '</div>') + '</li>'; };
  const lines = (ls, f) => '<ol class="dv-lines">' + ls.map((l, i) => row(l, f ? f(l, i) : { why: true })).join('') + '</ol>';
  const vecs = (p) => '<div class="dv-vecs">' + p.vecs.map((v, i) => '<span class="dv-v dv-c' + (i % 4) + '">v' + sub(i + 1) + ' = ' + vH(v) + '</span>').join('') + '</div>';
  function ask(steps, inputs, seed, results) {
    box = { phase: results ? 'fb' : 'answer', inputs, results: results || null, item: { steps, seed } };
    return '<div class="steps">' + steps.map((s, i) => kit().stepInput(s, i, inputs[i], box)).join('') + '</div>';
  }
  const verdict = (ok, text) => '<div class="dv-verdict ' + (ok ? 'ok' : 'bad') + '" role="status"><b>' + (ok ? 'Right' : 'Not yet') + '</b> ' + text + '</div>';
  const keys = (steps) => steps.filter((s) => !s.na).map((s) => '<b>' + (s.label ? esc(s.label) + ': ' : '') + kit().fmtAns(s) + '</b>').join(' · ');

  // ---------- The seven depths ----------
  const VIEW = {
    cold(d, c) {
      const q = M.lessonCold(id, c.i, c.seed), fb = c.phase === 'fb', r = fb ? M.gradeItem(q, c.inputs) : null;
      return head('Question ' + (c.i + 1) + ' of 2', 'Before anyone explains anything', 'A guess helps you learn, even a wrong one. If you have no idea, say so. It costs nothing.') +
        '<div class="dv-q">' + q.prompt + '</div>' + ask(q.steps, c.inputs, c.seed, fb && !c.blank ? r.results : null) +
        (fb ? (c.blank ? '<div class="dv-verdict" role="status">Good to know. This is what the lesson is for.</div>' : verdict(r.ok, r.ok ? q.why : 'Keep the question in mind. You will answer it yourself in a few minutes.')) + foot(btn('next', c.i ? 'Go on' : 'Next question')) : foot(btn('submit', 'Answer'), btn('blank', 'I don’t know yet', 'ghost')));
    },
    skip() { return head('Surface', 'You may know this already', 'Both cold answers were right. Prove it alone, or take the lesson from the start.') + foot(btn('skip', 'Solve it alone'), btn('lesson', 'Take the lesson', '')); },
    light(d, c) {
      const t = L().light[c.i], done = c.phase === 'done', w = t.goal === 'reach' || t.goal === 'home';
      let ctl = '';
      if (w) ctl = t.vecs.map((v, i) => '<div class="dv-w dv-c' + i + '"><label for="dvw' + i + '">v' + sub(i + 1) + ' = ' + vH(v) + '</label><div><button class="iconbtn" data-act="dv-step" data-k="' + i + '" data-v="-1" aria-label="Less v' + (i + 1) + '">−</button><input type="range" id="dvw' + i + '" data-dv="w" data-k="' + i + '" min="-' + RANGE + '" max="' + RANGE + '" step="1" value="' + c.w[i] + '" style="--v:' + pct(c.w[i], RANGE) + '" aria-label="Weight of v' + (i + 1) + '"><button class="iconbtn" data-act="dv-step" data-k="' + i + '" data-v="1" aria-label="More v' + (i + 1) + '">+</button><output id="dvo' + i + '">' + sg(c.w[i]) + '</output></div></div>').join('');
      else if (t.goal === 'fewest') ctl = t.vecs.map((v, i) => '<button class="dv-lamp dv-c' + i + (c.on[i] ? ' on' : '') + '" data-act="dv-lamp" data-k="' + i + '" aria-pressed="' + c.on[i] + '"><i></i>v' + sub(i + 1) + ' = ' + vH(v) + '<span>' + (c.on[i] ? 'burning' : 'out') + '</span></button>').join('');
      else ctl = '<div class="dv-vecs">' + t.vecs.map((v, i) => '<span class="dv-v dv-c' + i + '">v' + sub(i + 1) + ' = ' + vH(v) + '</span>').join('') + '</div>';
      if (t.dim === 3) ctl += '<div class="dv-turn"><label for="dvyaw">Turn</label><input type="range" id="dvyaw" data-dv="yaw" min="-180" max="180" step="5" value="' + c.yaw + '" style="--v:' + pct(c.yaw, 180) + '"><label for="dvpit">Tilt</label><input type="range" id="dvpit" data-dv="pitch" min="-85" max="85" step="5" value="' + c.pitch + '" style="--v:' + pct(c.pitch, 85) + '"></div>';
      if (!done && t.options) ctl += '<div class="opts">' + t.options.map((o, k) => '<button class="opt" data-act="dv-shape" data-k="' + k + '"><span class="k">' + 'ABC'[k] + '</span>' + o + '</button>').join('') + '</div>';
      return head('Light · ' + (c.i + 1) + ' of ' + L().light.length, t.title, t.say) + '<div class="dv-light"><div class="dv-stage' + (t.dim === 3 ? ' turns' : '') + '" id="dvstage">' + board(t, c) + '</div><div class="dv-ctl"><p class="dv-read" id="dvread" aria-live="polite">' + readout(t, c) + '</p>' + ctl +
        (c.note ? '<p class="dv-note" role="status">' + c.note + '</p>' : '') + (done ? verdict(true, t.done) + foot(btn('next', 'Go on')) : foot(t.never ? btn('never', t.never, '') : '', t.goal === 'shape' || t.never ? '' : btn('show', 'Show me one way', 'ghost'))) + '</div></div>';
    },
    word() { return head('Light', 'Now it has a name', '') + '<p class="dv-word">' + L().word + '</p><p class="dim">On paper you cannot turn the view. Row reduction counts the directions for you. Next, one full solution.</p>' + foot(btn('next', 'Show me the solution')); },
    worked(d, c) {
      const p = M.lessonProblem(id, c.seed, { shape: [3, 3, [0, 1]] }), ls = M.lessonChain(p).lines, all = c.at >= ls.length, a = L().ask, here = ls[c.at - 1], stop = here.id === a.at && c.ask !== a.answer;
      return head('Worked example', M.lessonItem(p).prompt.replace(/^.*<p>|<\/p>$/g, ''), '') + vecs(p) + '<ol class="dv-lines">' + ls.slice(0, c.at).map((l, i) => row(l, { why: true, cls: i === c.at - 1 ? 'new' : '' })).join('') + '</ol>' +
        (here.id === a.at ? '<div class="dv-why"><b>' + a.q + '</b><div class="opts">' + a.options.map((o, k) => '<button class="opt ' + (c.ask === k ? (k === a.answer ? 'right' : 'wrong') : '') + '" data-act="dv-why" data-k="' + k + '"' + (stop ? '' : ' disabled') + '><span class="k">' + 'ABC'[k] + '</span>' + o + '</button>').join('') + '</div>' + (stop && c.ask != null ? '<p class="dv-note" role="status">' + a.no + '</p>' : '') + '</div>' : '') +
        foot(stop ? '' : btn('next', all ? 'Now you finish one' : 'Next line'));
    },
    fade(d, c) {
      const p = fadeProblem(c.n, c.seed), ls = M.lessonChain(p).lines, end = c.at >= ls.length, l = ls[c.at];
      return head('Together · problem ' + (c.n + 1), end ? 'That one is finished' : 'The last lines are yours', '') + vecs(p) + lines(ls.slice(0, c.at), (x, i) => ({ why: i >= c.from, cls: i >= c.from ? 'mine' : '' })) +
        (end ? foot(btn('next', fadeOver(d, c) ? 'Go down alone' : 'One more, with more lines')) : '<div class="dv-ask"><b>' + (l.op ? l.title : 'Your line') + '</b>' + ask([l.ask], c.inputs, c.seed) + (c.note ? '<div class="dv-verdict bad" role="status"><b>Not yet</b> ' + c.note + '</div>' : '') + foot(btn('submit', 'Check this line'), c.tries ? btn('show', 'Show me this line', 'ghost') : '') + '</div>');
    },
    alone(d, c) {
      const p = M.lessonProblem(id, c.seed), it = M.lessonItem(p), fb = c.phase === 'fb', r = fb ? M.gradeItem(it, c.inputs) : null, run = streak(d);
      let h = head('Alone', it.prompt.replace(/^.*<p>|<\/p>$/g, ''), fb ? '' : 'Two in a row, with no help, open the Depths. Use paper.') + '<div class="dv-pips" aria-label="' + run + ' of 2">' + [0, 1].map((i) => '<i class="' + (i < run ? 'on' : '') + '"></i>').join('') + '</div>' + vecs(p) + ask(it.steps, c.inputs, c.seed, fb && !c.blank ? r.results : null);
      if (!fb) return h + foot(btn('submit', 'Submit'), btn('blank', 'I drew a blank', 'ghost'), btn('again', 'Back to a worked example', 'ghost'));
      const hyp = c.blank || r.ok ? [] : M.lessonTrace(p, c.inputs), S = M.LESSON_SLIPS;
      h += c.blank ? '<div class="dv-verdict" role="status">A blank is honest. Read the lines, then try a new one.</div>' : r.ok ? verdict(true, run >= 2 ? 'Twice in a row, alone.' : 'Once more and you go deeper.') : '<div class="dv-verdict bad" role="status"><b>Not yet</b> ' + keys(it.steps) + '</div>';
      if (hyp.length) h += '<section class="trace"><div class="tr-h"><span class="kicker">Trace</span><b>' + (c.said == null ? 'Is this what you did?' : c.said >= 0 ? 'Found it' : 'Not this time') + '</b></div>' + (c.said == null ? '<div class="tr-l">' + hyp.slice(0, 3).map((x, i) => '<div class="tr-i"><b>' + S[x.id].say + '</b><button class="btn small" data-act="dv-said" data-k="' + i + '">That’s it</button></div>').join('') + '</div><button class="btn small ghost" data-act="dv-said" data-k="-1">No, something else</button>' : '<p>' + (c.said >= 0 ? S[hyp[c.said].id].fix + ' You will meet this one in the Depths.' : 'Noted. That counts against Trace, not against you.') + '</p>') + '</section>';
      const bad = c.said >= 0 && hyp[c.said] ? hyp[c.said].chain.lines.find((l) => l.bad) : null;
      if (!r.ok || c.blank) h += '<h3 class="dv-h3">The solution, line by line</h3>' + lines(M.lessonChain(p).lines, (l) => ({ why: true, cls: bad && bad.id === l.id ? 'here' : '', note: bad && bad.id === l.id ? '<p class="dv-yours">Your line: ' + bad.title + '</p>' : '' }));
      return h + foot(btn('next', M.diveClear(d) ? 'Into the Depths' : 'Next problem'), d.alone.length > 3 && !run ? btn('again', 'Back to a worked example', '') : '');
    },
    depths(d, c) {
      const x = depthOf(c), S = x.slip && M.LESSON_SLIPS[x.slip], fb = c.phase === 'fb', rep = c.phase === 'repair', hit = c.pick === x.bad;
      const slots = '<div class="dv-slots" aria-label="' + d.won.length + ' of 3">' + [0, 1, 2].map((i) => '<span>' + (d.won[i] ? (d.won[i] === 'valid' ? '<i class="ok"></i>' : M.creature(M.LESSON_SLIPS[d.won[i]].key, 46, { state: 'dead' })) : '<i></i>') + '</span>').join('') + '</div>';
      let h = head('Depths · ' + Math.min(3, d.won.length + (fb && c.ok ? 0 : 1)) + ' of 3', c.phase === 'find' ? 'Somebody handed this in. Which line is the first wrong one?' : fb ? (c.ok ? (x.bad < 0 ? 'Right: nothing was wrong' : S.name + ' is beaten') : x.bad < 0 ? 'This one was fully right' : c.fixed ? 'Repaired, with a hint' : S.name + ' got past you') : 'You found it. Now repair it', c.phase === 'find' ? 'Some of these are fully right. Lines after a slip can follow from it and still be wrong.' : '') + slots + vecs(x.p);
      h += '<ol class="dv-lines' + (c.phase === 'find' ? ' picks' : '') + '">' + x.chain.lines.map((l, i) => row(l, c.phase === 'find' ? { pick: i } : { cls: i === x.bad ? 'here' : !hit && i === c.pick ? 'mispick' : x.bad >= 0 && i > x.bad ? 'after' : '', why: i !== x.bad && fb })).join('') + '</ol>';
      if (c.phase === 'find') return h + foot(btn('pick', 'Every line is right', '', 'data-k="-1"'));
      const fix = x.bad >= 0 && M.lessonRepair(x);
      if (rep) return h + '<div class="dv-ask"><b>What should line ' + (x.bad + 1) + ' say?</b>' + ask([fix.ask], c.inputs, c.seed) + (c.note ? '<div class="dv-verdict bad" role="status"><b>Not yet</b> ' + c.note + '</div>' : '') + foot(btn('submit', 'Repair the line')) + '</div>';
      if (S) h += '<div class="dv-foe">' + M.creature(S.key, 92, { state: c.ok ? 'dead' : 'full' }) + '<div><b>' + S.say.replace(/^You /, 'They ').replace(/\byour\b/g, 'their') + '</b><p>' + S.fix + '</p>' + (fix ? '<p>The line should say: <b>' + fix.title + '</b></p>' + (fix.op ? fix.body : '') : '') + '</div></div>';
      else h += verdict(c.ok, c.ok ? 'Trusting a right solution is a skill too.' : 'Check a line before you doubt it: redo it, and compare.');
      return h + foot(btn('next', d.won.length >= 3 ? 'Come up' : c.ok ? 'Next one' : 'Try another'));
    },
    wait(d) {
      const nx = L().next, solo = d.alone.filter((x) => x.ok && !x.help).length, left = Math.max(0, d.due - Date.now()), days = Math.ceil(left / (24 * H));
      return head(d.passed ? 'Returned' : 'Back at the surface', d.passed ? 'You kept it for a week' : L().name + ' is not yours yet', d.passed ? 'New kind of problem, a week later, no help.' : 'You solved it today, right after you learned it. That is the easy part. In ' + days + ' day' + (days === 1 ? '' : 's') + ' two problems of a kind you have not seen decide it.') +
        '<dl class="dv-sum"><div><dt>Solved alone</dt><dd>' + solo + '</dd></div><div><dt>Help used</dt><dd>' + d.helps + '</dd></div><div><dt>Blanks</dt><dd>' + d.blanks + '</dd></div>' + (d.traces.length ? '<div><dt>Trace was right</dt><dd>' + d.traces.filter((x) => x.yes).length + ' of ' + d.traces.length + '</dd></div>' : '') + '</dl>' +
        foot(nx && !(M.state().dives[nx] && M.state().dives[nx].done) ? btn('open', 'Next lesson: ' + M.LESSONS[nx].name, null, 'data-id="' + nx + '"') : '', btn('leave', 'Home', nx ? '' : 'primary'), btn('restart', 'Take it again', 'ghost'));
    },
    return(d, c) {
      const q = M.lessonReturn(id, c.i, c.seed), fb = c.phase === 'fb', r = fb ? M.gradeItem(q, c.inputs) : null;
      return head('Return · ' + (c.i + 1) + ' of 2', 'A new kind of problem', fb ? '' : 'No lesson name, no hints. This is the check that counts.') + '<div class="dv-q">' + q.prompt + '</div>' + ask(q.steps, c.inputs, c.seed, fb && !c.blank ? r.results : null) +
        (fb ? (r.ok && !c.blank ? verdict(true, q.why) : '<div class="dv-verdict bad" role="status"><b>Not yet</b> ' + keys(q.steps) + '. ' + q.why + '</div>') + foot(btn('next', c.i ? 'Finish' : 'Second problem')) : foot(btn('submit', 'Submit'), btn('blank', 'I drew a blank', 'ghost')));
    },
  };
  const head = (k, t, s) => '<header class="dv-head"><span class="kicker">' + k + '</span><h1 tabindex="-1">' + t + '</h1>' + (s ? '<p>' + s + '</p>' : '') + '</header>';
  const streak = (d) => { let n = 0; for (let i = d.alone.length - 1; i >= 0 && d.alone[i].ok && !d.alone[i].help; i--) n++; return Math.min(2, n); };
  const fadeOver = (d, c) => c.n >= 2 || (c.n === 1 && c.miss < 2);

  // ---------- What the buttons do ----------
  const ACT = {
    open(el) { id = el.dataset.id; const d = D(); if (!d.cur) enter('cold'); else if (d.beat === 'wait' && !d.passed && d.due <= Date.now()) enter('return'); M.sfx('start'); kit().setHue('math220'); kit().go('dive'); return true; },
    due() { const k = M.diveDue()[0]; return ACT.open({ dataset: { id: k } }); }, // the button does not say which lesson it is
    leave() { kit().go('home'); return true; },
    lesson() { enter('light'); }, skip() { D().tested = true; enter('alone'); }, restart() { const S = M.state(), old = D(); S.dives[id] = null; delete S.dives[id]; const d = D(); d.ret = old.ret; d.traces = old.traces; enter('cold'); },
    again() { const d = D(); d.helps++; enter('worked'); },
    submit() {
      const d = D(), c = d.cur, now = Date.now(); collect();
      if (d.beat === 'fade') {
        const l = M.lessonChain(fadeProblem(c.n, c.seed)).lines[c.at], r = M.gradeStep(l.ask, c.inputs[0]);
        if (blankBox(c.inputs[0]) || r.parseError) { kit().toast(r.parseError ? 'I cannot read that yet: ' + r.parseError : 'Write an answer first.'); return true; }
        if (r.correct) { M.sfx('win'); c.at++; c.inputs = [{}]; c.tries = 0; c.note = ''; } else { M.sfx('lose'); if (!c.tries) c.miss++; c.tries++; c.note = l.fix; }
        return;
      }
      if (d.beat === 'depths') {
        const x = depthOf(c), l = M.lessonRepair(x), r = M.gradeStep(l.ask, c.inputs[0]);
        if (blankBox(c.inputs[0]) || r.parseError) { kit().toast(r.parseError ? 'I cannot read that yet: ' + r.parseError : 'Write the right line first.'); return true; }
        if (r.correct) { c.phase = 'fb'; c.ok = !c.tries; c.fixed = true; depthDone(d, x, c); } else if (c.tries) { c.phase = 'fb'; c.ok = false; depthDone(d, x, c); } else { c.tries = 1; c.note = l.fix; M.sfx('lose'); }
        return;
      }
      const it = d.beat === 'cold' ? M.lessonCold(id, c.i, c.seed) : d.beat === 'return' ? M.lessonReturn(id, c.i, c.seed) : M.lessonItem(M.lessonProblem(id, c.seed));
      const open = it.steps.map((s, i) => M.stepOpen(it.steps, c.inputs, i));
      if (c.inputs.some((x, i) => open[i] && blankBox(x))) { kit().toast('One part is still empty.'); return true; }
      const r = M.gradeItem(it, c.inputs), pe = r.results.find((x) => x && x.parseError); if (pe) { kit().toast('I cannot read that yet: ' + pe.parseError); return true; }
      c.phase = 'fb'; M.sfx(r.ok ? 'win' : 'lose');
      if (d.beat === 'cold') d.cold.push({ ok: r.ok, t: now }); else if (d.beat === 'return') { d.now.push(r.ok); remember(it, r.ok, false); } else d.alone.push({ ok: r.ok, help: false, t: now });
    },
    blank() { const d = D(), c = d.cur; c.phase = 'fb'; c.blank = true; if (d.beat === 'cold') d.cold.push({ ok: false, blank: true, t: Date.now() }); else if (d.beat === 'return') { d.now.push(false); d.blanks++; remember(M.lessonReturn(id, c.i, c.seed), false, true); } else { d.blanks++; d.alone.push({ ok: false, help: true, t: Date.now() }); } M.sfx('ui'); },
    next() {
      const d = D(), c = d.cur;
      if (d.beat === 'cold') { if (!c.i) coldItem(1, c.seed); else if (d.cold.length === 2 && d.cold.every((x) => x.ok)) d.beat = 'skip'; else enter('light'); }
      else if (d.beat === 'light') { if (c.i + 1 < L().light.length) lightTask(c.i + 1); else enter('word'); }
      else if (d.beat === 'word') enter('worked');
      else if (d.beat === 'worked') { const n = M.lessonChain(M.lessonProblem(id, c.seed, { shape: [3, 3, [0, 1]] })).lines.length; if (c.at < n) c.at++; else enter('fade'); }
      else if (d.beat === 'fade') { d.fade.push(c.miss); if (fadeOver(d, c)) enter('alone'); else fadeItem(c.n + 1); }
      else if (d.beat === 'alone') { if (M.diveClear(d)) enter('depths'); else aloneItem(); }
      else if (d.beat === 'depths') { if (d.won.length >= 3) enter('wait'); else depthItem(); }
      else if (d.beat === 'return') { if (!c.i) returnItem(1, newSeed()); else finishReturn(d); }
      M.sfx('ui');
    },
    step(el) { const c = D().cur, k = +el.dataset.k; c.w[k] = Math.max(-RANGE, Math.min(RANGE, c.w[k] + +el.dataset.v)); c.note = ''; moved(L().light[c.i], c); },
    lamp(el) { const c = D().cur, k = +el.dataset.k; if (c.phase === 'done') return; c.on[k] = !c.on[k]; M.sfx('ui'); moved(L().light[c.i], c); },
    shape(el) { const c = D().cur, t = L().light[c.i]; if (+el.dataset.k === t.answer) { c.phase = 'done'; c.note = ''; M.sfx('win'); } else { c.note = t.stuck; M.sfx('lose'); } },
    never() { const c = D().cur, t = L().light[c.i]; if (c.moves >= 5 && t.vecs.every((_, i) => c.used[i])) { c.phase = 'done'; c.note = ''; M.sfx('win'); } else c.note = t.stuck; },
    show() {
      const d = D(), c = d.cur; d.helps++;
      if (d.beat === 'fade') { c.at++; c.inputs = [{}]; c.tries = 0; c.note = ''; return; }
      const t = L().light[c.i];
      if (t.goal === 'fewest') c.on = t.vecs.map((v, i) => M.rankOf(t.vecs.slice(0, i + 1)) > (i ? M.rankOf(t.vecs.slice(0, i)) : 0));
      else { let best = null; const go = (a) => { if (a.length === t.vecs.length) { if (M.lightGoal(t, a) && (!best || cost(a) < cost(best))) best = a; return; } for (let i = -RANGE; i <= RANGE; i++) go(a.concat(i)); }; go([]); c.w = best; }
      moved(t, c);
    },
    why(el) { const c = D().cur; c.ask = +el.dataset.k; M.sfx(c.ask === L().ask.answer ? 'win' : 'lose'); },
    said(el) {
      const d = D(), c = d.cur, p = M.lessonProblem(id, c.seed), h = M.lessonTrace(p, c.inputs), k = +el.dataset.k; c.said = k;
      const x = h[Math.max(0, k)]; d.traces.push({ slip: x.id, yes: k >= 0, t: Date.now() }); if (k >= 0) d.slip = x.id;
      M.recordTrace(L().kc, c.seed, 'dive.' + x.id, 1 / Math.min(3, h.length), k >= 0);
    },
    pick(el) {
      const d = D(), c = d.cur, x = depthOf(c); c.pick = +el.dataset.k;
      if (c.pick === x.bad && x.bad >= 0) { c.phase = 'repair'; M.sfx('win'); return; }
      c.phase = 'fb'; c.ok = c.pick === x.bad; depthDone(d, x, c);
    },
  };
  const cost = (a) => a.reduce((s, x) => s + Math.abs(x), 0);
  const blankBox = (x) => x.choice == null && !String(x.value || '').trim();
  function depthDone(d, x, c) { d.depths.push({ slip: x.slip, ok: c.ok, t: Date.now() }); if (c.ok) d.won.push(x.slip || 'valid'); M.sfx(c.ok ? 'defeat' : 'lose'); }
  // The first Return is the one real test: its kinds of problem were new. A later one is only a repeat, and is stored as one.
  function finishReturn(d) {
    const ok = d.now.every(Boolean), now = Date.now(); d.ret.push({ t: now, right: d.now.filter(Boolean).length, first: !d.ret.length, gapDays: Math.round((now - d.done) / (24 * H) * 10) / 10 });
    if (ok) { d.passed = now; delete d.due; } else d.due = now + M.RETURN_AFTER;
    d.beat = 'wait'; d.cur = {}; if (!ok) kit().toast('Not yet. Take the lesson again, or try once more in a week.', 4000);
  }
  // Only a Return feeds the skill's memory: it is unaided and late. Answers given during the lesson prove nothing yet.
  const remember = (q, ok, blank) => M.recordAttempt(L().kc, { correct: ok, credit: ok ? 1 : 0, assisted: false, revealed: blank, blank, surface: 'return:' + q.kind });
  function collect() { document.querySelectorAll('.dv [data-step][data-f]').forEach((el) => { const i = +el.dataset.step; if (box && box.inputs[i]) box.inputs[i][el.dataset.f] = el.value; }); }

  M.dive = {
    render() {
      if (!id) id = ORDER[0]; const d = D(); if (!d.cur) enter('cold'); box = null; kit().setHue('math220');
      const at = Math.max(0, BEATS.findIndex((x) => x[0] === ({ word: 'light', skip: 'cold', wait: 'cold' }[d.beat] || d.beat)));
      return '<div class="dv" data-deep="' + (at / 6).toFixed(2) + '"><aside>' + '<button class="btn small ghost" data-act="dv-leave">Home</button>' + (kit().hasRun() ? '<button class="btn small" data-act="resume">Back to your run</button>' : '') + '<h2>' + (d.beat === 'return' ? 'One week later' : L().name) + '</h2><p class="muted">' + (d.beat === 'return' ? 'Which idea is it? That is part of the question.' : L().line) + '</p>' + gauge(d) + '</aside><section class="dv-main beat-' + d.beat + '">' + VIEW[d.beat](d, d.cur || {}) + '</section></div>';
    },
    key: () => { const d = id && D(), c = (d && d.cur) || {}; return id + ':' + (d && d.beat) + ':' + (c.i || 0) + ':' + (c.n || 0) + ':' + (c.seed || 0); },
    box: () => box,
    act(name, el) { if (name === 'open' || name === 'due') { ACT[name](el); return; } if (!ACT[name] || !id) return; const f = document.activeElement, fk = f && f.dataset && f.dataset.act ? '[data-act="' + f.dataset.act + '"]' + (f.dataset.k != null ? '[data-k="' + f.dataset.k + '"]' : '') + (f.dataset.v != null ? '[data-v="' + f.dataset.v + '"]' : '') : ''; const key = M.dive.key(); if (ACT[name](el) === true) return; M.save(); M.render(); if (key !== M.dive.key()) { scrollTo({ top: 0 }); return; }
      const same = fk && $('.dv-main ' + fk + ':not(:disabled)'), to = same || $('.dv-main .steps .inp:not(:disabled)') || $('.dv-main .btn.primary'); if (to) to.focus({ preventScroll: !!same }); if (!same) { const v = $('.dv-main .dv-verdict, .dv-main .dv-line.new'); if (v) v.scrollIntoView({ block: 'nearest' }); } },
    // Sliders redraw only the board, so the slider keeps its focus and its drag.
    input(el) {
      const k = el.dataset.dv; if (!k) return false; const c = D().cur, t = L().light[c.i];
      if (k === 'w') { c.w[+el.dataset.k] = +el.value; c.note = ''; } else c[k] = +el.value;
      if (k === 'w' && moved(t, c)) { M.save(); M.render(); const b = $('.dv-main .btn.primary'); if (b) b.focus({ preventScroll: true }); return true; }
      redraw(); return true;
    },
    key_(e, typing) {
      if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return; const a = document.activeElement; if (a && /BUTTON|A|SUMMARY/.test(a.tagName)) return;
      const b = $('.dv-main .btn.primary:not(:disabled)'); if (b) { e.preventDefault(); b.click(); }
    },
    after(entering) {
      document.body.style.setProperty('--deep', $('.dv').dataset.deep); // the whole page darkens, not only this block
      if (entering) { const h = $('.dv-head h1'); if (h) h.focus({ preventScroll: true }); }
      const st = $('#dvstage.turns'); if (!st) return; let p = null;
      st.onpointerdown = (e) => { p = [e.clientX, e.clientY]; st.setPointerCapture(e.pointerId); };
      st.onpointermove = (e) => { if (!p) return; const c = D().cur; c.yaw = ((c.yaw + (e.clientX - p[0]) * 0.6 + 540) % 360) - 180; c.pitch = Math.max(-85, Math.min(85, c.pitch + (e.clientY - p[1]) * 0.5)); p = [e.clientX, e.clientY]; redraw(); };
      st.onpointerup = st.onpointercancel = () => { p = null; M.save(); };
    },
    card(now) {
      const S = M.state(), ds = S.dives || {}, due = M.diveDue(now);
      return '<section class="card dv-card"><div class="row"><div><span class="kicker">Lessons · Linear algebra</span><h3>' + (due.length ? 'One week is over. Do you still have it?' : 'Learn it from zero') + '</h3></div>' + (due.length ? '<span class="spacer"></span>' + btn('due', 'Start the Return') : '') + '</div><div class="dv-three">' + ORDER.map((k) => {
        const l = M.LESSONS[k], d = ds[k], st = !d ? 'New' : due.includes(k) ? 'Learned' : d.passed ? 'Kept for a week' : d.done ? 'Returns ' + new Date(d.due).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'Continue: ' + (BEATS.find((b) => b[0] === ({ word: 'light', skip: 'cold' }[d.beat] || d.beat)) || BEATS[0])[1];
        return '<button class="dv-go' + (d && d.passed ? ' kept' : '') + '" data-act="dv-open" data-id="' + k + '"><b>' + l.name + '</b><span>' + l.line + '</span><em>' + st + '</em></button>';
      }).join('') + '</div></section>';
    },
  };
  function redraw() { const c = D().cur, t = L().light[c.i], s = $('#dvstage'); if (!s) return; s.innerHTML = board(t, c); $('#dvread').innerHTML = readout(t, c); c.w.forEach((w, i) => { const o = $('#dvo' + i); if (o) { o.textContent = sg(w); $('#dvw' + i).style.setProperty('--v', pct(w, RANGE)); } }); [['#dvyaw', c.yaw, 180], ['#dvpit', c.pitch, 85]].forEach(([q, x, r]) => { const e = $(q); if (e) { e.value = x; e.style.setProperty('--v', pct(x, r)); } }); }
})(typeof window !== 'undefined' ? window : globalThis);
