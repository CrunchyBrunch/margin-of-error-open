/* Margin of Error — step graphs. One problem = givens → lines → answers, written as formulas the game can read.
   A pack writes  graph: { given: { h1: [40, 'h₁', 'Btu/lb'] }, lines: [['RE', 'h1 - h3', 'refrigerating effect']], ans: ['RE'] }.
   ans[i] names the line that step i of the item asks for. From that one description this file gets:
     M.runGraph      every line's value, also from the player's own earlier numbers (method credit)
     M.trace         the single slips that turn the key into the wrong number the player typed
     M.graphLines    the solution line by line, with real numbers (hints, worked steps)
   A trace is a hypothesis. The player confirms it or rejects it; the game never states it as fact. */
(function (G) {
  'use strict';
  const M = G.MOE;

  // ---------- Formulas: a small parser that keeps the tree, so that one operation can be changed ----------
  const cache = Object.create(null);
  function parse(src) {
    if (cache[src]) return cache[src];
    const tk = String(src).match(/\d+\.?\d*(?:e[-+]?\d+)?|\.\d+|[A-Za-z_]\w*|[-+*/^(),[\]]/g) || []; let i = 0;
    if (tk.join('') !== String(src).replace(/\s+/g, '')) throw new Error('Graph: cannot read ' + src); // never skip a sign it does not know
    const eat = (x) => { if (tk[i] !== x) throw new Error('Graph: expected ' + x + ' in ' + src); i++; };
    const list = (end) => { const l = []; if (tk[i] !== end) { l.push(sum()); while (tk[i] === ',') { i++; l.push(sum()); } } eat(end); return l; };
    function atom() {
      const t = tk[i++];
      if (t === '(') { const e = sum(); eat(')'); return e; }
      if (t === '[') return { t: 'list', args: list(']') };
      if (/^[\d.]/.test(t || '')) return { t: 'num', v: +t };
      if (t === 'pi' && tk[i] !== '(') return { t: 'num', v: Math.PI, pi: true };
      if (/^[A-Za-z_]/.test(t || '')) { if (tk[i] === '(') { i++; return { t: 'fn', f: t, args: list(')') }; } return { t: 'var', name: t }; }
      throw new Error('Graph: cannot read ' + src);
    }
    const pow = () => { const a = atom(); if (tk[i] === '^') { i++; return { t: 'op', op: '^', a, b: unary() }; } return a; };
    function unary() { if (tk[i] === '-') { i++; return { t: 'neg', a: unary() }; } return pow(); }
    function prod() { let a = unary(); while (tk[i] === '*' || tk[i] === '/') { const op = tk[i++]; a = { t: 'op', op, a, b: unary() }; } return a; }
    function sum() { let a = prod(); while (tk[i] === '+' || tk[i] === '-') { const op = tk[i++]; a = { t: 'op', op, a, b: prod() }; } return a; }
    const e = sum(); if (i < tk.length) throw new Error('Graph: extra "' + tk[i] + '" in ' + src);
    return (cache[src] = e);
  }

  const isV = Array.isArray;
  const map2 = (a, b, f) => (isV(a) && isV(b) ? a.map((x, i) => map2(x, b[i], f)) : isV(a) ? a.map((x) => map2(x, b, f)) : isV(b) ? b.map((y) => map2(a, y, f)) : f(a, b));
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const FN = { sqrt: Math.sqrt, ln: Math.log, log: Math.log10, exp: Math.exp, abs: Math.abs, sind: (x) => Math.sin((x * Math.PI) / 180), cosd: (x) => Math.cos((x * Math.PI) / 180), tand: (x) => Math.tan((x * Math.PI) / 180), asind: (x) => (Math.asin(x) * 180) / Math.PI, acosd: (x) => (Math.acos(x) * 180) / Math.PI, atand: (x) => (Math.atan(x) * 180) / Math.PI, atan2d: (y, x) => (Math.atan2(y, x) * 180) / Math.PI, sin: Math.sin, cos: Math.cos, tan: Math.tan, rad: (x) => (x * Math.PI) / 180, deg: (x) => (x * 180) / Math.PI, min: Math.min, max: Math.max, dot, cross, norm: (a) => Math.sqrt(dot(a, a)) };
  function ev(n, env) {
    switch (n.t) {
      case 'num': case 'val': return n.v;
      case 'var': if (!Object.prototype.hasOwnProperty.call(env, n.name)) throw new Error('Graph: no value for ' + n.name); return env[n.name];
      case 'neg': return map2(ev(n.a, env), -1, (x, y) => x * y);
      case 'list': return n.args.map((a) => ev(a, env));
      case 'fn': if (!Object.prototype.hasOwnProperty.call(FN, n.f)) throw new Error('Graph: unknown function ' + n.f); return FN[n.f](...n.args.map((a) => ev(a, env)));
      default: {
        const a = ev(n.a, env), b = ev(n.b, env);
        return map2(a, b, n.op === '+' ? (x, y) => x + y : n.op === '-' ? (x, y) => x - y : n.op === '*' ? (x, y) => x * y : n.op === '/' ? (x, y) => x / y : Math.pow);
      }
    }
  }
  const same = (a, b) => (isV(a) ? isV(b) && a.length === b.length && a.every((x, i) => same(x, b[i])) : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));
  const finite = (v) => (isV(v) ? v.every(finite) : Number.isFinite(v));

  // ---------- Showing a line with its numbers ----------
  const minus = (s) => String(s).replace(/-/g, '−');
  let dec = false; // measured quantities print as decimals; exact algebra keeps its fractions
  function show(v) {
    if (isV(v)) return '(' + v.map(show).join(', ') + ')';
    if (Number.isInteger(v) && Math.abs(v) < 1e7) return minus(Math.abs(v) >= 10000 ? v.toLocaleString('en-US') : v);
    if (Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-3)) return M.sig(v, 3);
    for (let d = 2; d <= 60 && !dec && Math.abs(v) < 100; d++) { const n = Math.round(v * d); if (Math.abs(n / d - v) < 1e-12 && !Number.isInteger(+(v * 1e4).toFixed(6))) return minus(n + '/' + d); }
    return minus(+v.toPrecision(Math.abs(v) >= 1000 ? 5 : 4));
  }
  const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
  // The formula with numbers in place of names. The changed part (n.hot) is marked.
  function render(n, env, up) {
    let s, p = 9;
    if (n.pi) s = 'π'; else if (n.t === 'num' || n.t === 'val') { s = show(n.v); if (/^−|\//.test(s)) p = 1; }
    else if (n.t === 'var') { s = show(env[n.name]); if (/^−|\//.test(s)) p = 1; }
    else if (n.t === 'neg') { s = '−' + render(n.a, env, 3); p = 1; }
    else if (n.t === 'list') s = '(' + n.args.map((a) => render(a, env, 0)).join(', ') + ')';
    else if (n.t === 'fn') {
      const a = n.args.map((x) => render(x, env, 0));
      s = n.f === 'sqrt' ? '√(' + a + ')' : n.f === 'dot' ? a[0] + '·' + a[1] : n.f === 'cross' ? a[0] + ' × ' + a[1] : n.f === 'norm' ? '‖' + a[0] + '‖' : n.f === 'abs' ? '|' + a[0] + '|' : /^(sin|cos|tan)d$/.test(n.f) ? n.f.slice(0, 3) + ' ' + (/^[\d.]+$/.test(a[0]) ? a[0] : '(' + a[0] + ')') + '°' : /^a(sin|cos|tan)d$/.test(n.f) ? n.f.slice(1, 4) + '⁻¹(' + a[0] + ')' : n.f === 'atan2d' ? 'tan⁻¹(' + a[0] + ' ÷ ' + a[1] + ')' : n.f + '(' + a.join(', ') + ')';
      if (n.f === 'dot' || n.f === 'cross') p = 2;
    } else {
      p = PREC[n.op];
      if (n.op === '^') s = render(n.a, env, 5) + '<sup>' + render(n.b, env, 0) + '</sup>';
      else s = render(n.a, env, p) + ' ' + ({ '-': '−', '*': '×', '/': '÷' }[n.op] || n.op) + ' ' + render(n.b, env, p + (n.op === '-' || n.op === '/' ? 0.5 : 0.2));
    }
    if (up > p) s = '(' + s + ')';
    return n.hot ? '<mark>' + s + '</mark>' : s;
  }

  // ---------- Running a graph ----------
  const inputsOf = (n, out) => { out = out || new Set(); if (n.t === 'var') out.add(n.name); ['a', 'b'].forEach((k) => n[k] && inputsOf(n[k], out)); (n.args || []).forEach((a) => inputsOf(a, out)); return out; };
  const givens = (g) => Object.fromEntries(Object.entries(g.given).map(([k, v]) => [k, v[0]]));
  // Every line in order. held: line values to use as they are (the player's own numbers).
  M.runGraph = function (g, held) {
    const env = givens(g);
    g.lines.forEach(([id, f]) => { env[id] = held && held[id] != null ? held[id] : ev(parse(f), env); });
    return env;
  };
  M.graphLines = function (g) { dec = !!g.dec;
    const env = M.runGraph(g);
    return g.lines.map(([id, f, label, why]) => ({ id, label, why, work: render(parse(f), env, 0), value: env[id], shown: show(env[id]), echo: /^\w+ \* 1$/.test(f) })); // echo: the line only repeats a given, so it teaches nothing and, as a hint, would print the answer
  };
  M.showValue = (v, decimal) => { const keep = dec; if (decimal) dec = true; const s = show(v); dec = keep; return s; };
  // For the unit checker (forge.js): the same parser and the same arithmetic the game grades with.
  M.formula = { parse, eval: (src, env) => ev(parse(src), env), inputs: (src) => [...inputsOf(parse(src))], fns: Object.keys(FN) };
  M.TRACE_SURE = 0.5; // below this, a slip is offered as a question among others, never as the likely cause

  // ---------- What the player typed, as a value with a tolerance ----------
  function readInput(step, inp) {
    const raw = inp && inp.value; if (raw == null || !String(raw).trim()) return null;
    try {
      if (step.kind === 'vec') return { v: M.parseVector(raw), tol: 0.002, exact: true };
      if (step.kind === 'mat') return { v: M.parseMatrix(raw), tol: 0.002, exact: true };
      const v = M.tryEval(String(raw).replace(/,/g, '').replace(/x\s*10\^/gi, '*10^')); if (v == null || !Number.isFinite(v)) return null;
      if (step.db) return { v, tol: 0.6 / Math.max(1, Math.abs(v)) };
      const sf = M.countSigFigs(raw), n = sf ? sf.n : 4;
      // half a unit in the last digit written, plus the small drift of rounded middle steps
      const ulp = v ? 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - n + 1) / Math.abs(v) : 0;
      return { v, tol: Math.min(0.03, Math.max(ulp, step.kind === 'expr' && Number.isInteger(v) ? 1e-6 : 0.004)), int: Number.isInteger(v) && Math.abs(v) < 40 };
    } catch (e) { return null; }
  }
  const parallel = (a, b) => isV(b) && a.length === b.length && M.parallel(a, b, 1e-4);
  function matches(typed, v, step) {
    if (isV(typed.v) !== isV(v)) return false;
    if (!isV(v)) return Math.abs(typed.v - v) <= Math.max(typed.tol * Math.abs(v), step.db ? 0.6 : 0, 1e-12);
    if (typed.v.length !== v.length) return false;
    return step.parallel ? parallel(typed.v, v) : typed.v.every((x, i) => matches({ v: x, tol: typed.tol }, v[i], {}));
  }

  // ---------- Slips: every way to do ONE thing wrong on a line ----------
  // cost is a rough guess of how unusual the slip is (natural log units). It only orders the hypotheses.
  const hot = (n) => Object.assign({}, n, { hot: true });
  const val = (v) => ({ t: 'val', v, hot: true });
  const digits = (v) => (Number.isFinite(v) && Math.abs(v) < 1e6 ? String(+Math.abs(v).toPrecision(6)) : '');
  function digitSlips(v) {
    const s = digits(v), out = []; if (s.replace(/\D/g, '').length < 2) return out;
    for (let i = 0; i < s.length - 1; i++) {
      let j = i + 1; if (s[j] === '.') j++; if (s[i] === '.' || j >= s.length || s[i] === s[j]) continue;
      const a = s.split(''); [a[i], a[j]] = [a[j], a[i]]; if (a[0] !== '0' || a[1] === '.') out.push({ v: Math.sign(v) * +a.join(''), how: 'swap' });
    }
    for (let i = 0; i < s.length; i++) { if (s[i] === '.' || (s[i] === '0' && i === s.length - 1)) continue; const x = +(s.slice(0, i) + s.slice(i + 1)); if (x) out.push({ v: Math.sign(v) * x, how: 'drop' }); }
    return out;
  }
  const TWIN = { 10: 20, 20: 10, 0.049: 0.16, 0.16: 0.049, 1000: 3413, 3413: 1000, 12000: 1000 };
  function slipsOf(root, env, g) {
    const out = [], name = (n) => { const v = show(ev(n, env)); const d = n.t === 'var' && g.given[n.name]; return d && d[1] ? v + ' (' + d[1] + ')' : v; };
    const add = (tree, kind, cost, say) => out.push({ tree, kind, cost, say });
    (function walk(n, put) {
      const mk = (x) => put(hot(x));
      if (n.t === 'op') {
        const { a, b, op } = n, A = name(a), B = name(b), scalar = !isV(ev(b, env));
        if (op === '+') { add(mk({ t: 'op', op: '-', a, b }), 'sign', 1.1, 'You subtracted ' + B + '. This line adds it.'); }
        if (op === '-') {
          add(mk({ t: 'op', op: '+', a, b }), 'sign', 1, 'You added ' + B + '. This line subtracts it.');
          add(mk({ t: 'op', op: '-', a: b, b: a }), 'reverse', 1.2, 'You subtracted the wrong way round: ' + B + ' − ' + A + ', not ' + A + ' − ' + B + '.');
        }
        if (op === '+' || op === '-') { add(put(hot(a)), 'drop', 1.4, 'You left out ' + (op === '-' ? '− ' : '+ ') + B + '.'); add(put(hot(b)), 'drop', 1.7, 'You left out ' + A + '.'); }
        if (op === '*') {
          add(mk({ t: 'op', op: '/', a, b }), 'flip', 1.4, 'You divided by ' + B + '. This line multiplies by it.');
          add(put(hot(a)), 'drop', 1.4, 'You left out × ' + B + '.'); add(put(hot(b)), 'drop', 1.5, 'You left out × ' + A + '.');
        }
        if (op === '/' && scalar) {
          add(mk({ t: 'op', op: '*', a, b }), 'flip', 1.4, 'You multiplied by ' + B + '. This line divides by it.');
          if (!isV(ev(a, env))) add(mk({ t: 'op', op: '/', a: b, b: a }), 'flip', 1.2, 'You turned the division over: ' + B + ' ÷ ' + A + ', not ' + A + ' ÷ ' + B + '.');
          add(put(hot(a)), 'drop', 1.4, 'You left out ÷ ' + B + '.');
        }
        if (op === '^') {
          const p = ev(b, env);
          if (p === 2) { add(put(hot(a)), 'power', 1.2, 'You did not square ' + A + '.'); add(mk({ t: 'op', op: '*', a, b }), 'power', 1.3, 'You doubled ' + A + '. This line squares it.'); }
          else if (b.t !== 'num') add(mk({ t: 'op', op: '^', a, b: { t: 'neg', a: b } }), 'sign', 1.2, 'The exponent has the wrong sign.');
        }
        // One entry of a vector sum with the wrong sign.
        if ((op === '+' || op === '-') && isV(ev(b, env))) { const r = ev(n, env), x = ev(a, env), y = ev(b, env); r.forEach((_, i) => { if (isV(r[i]) || !y[i]) return; const w = r.slice(); w[i] = op === '-' ? x[i] + y[i] : x[i] - y[i]; add(put(val(w)), 'sign', 1.6, 'Sign slip in entry ' + (i + 1) + ': ' + show(x[i]) + (op === '-' ? ' − (' : ' + (') + show(y[i]) + ') = ' + show(r[i]) + ', not ' + show(w[i]) + '.'); }); }
        walk(a, (x) => put(Object.assign({}, n, { a: x }))); walk(b, (x) => put(Object.assign({}, n, { b: x })));
      } else if (n.t === 'neg') {
        add(put(hot(n.a)), 'sign', 1, 'You lost a minus sign.'); walk(n.a, (x) => put({ t: 'neg', a: x }));
      } else if (n.t === 'fn') {
        const one = n.args.length === 1, x = one && n.args[0];
        if (n.f === 'sqrt') add(put(hot(x)), 'drop', 1.2, 'You left out the square root.');
        if (n.f === 'norm') add(mk({ t: 'fn', f: 'dot', args: [x, x] }), 'drop', 1.2, 'You left out the square root in the length.');
        if (n.f === 'ln' || n.f === 'log') add(mk({ t: 'fn', f: n.f === 'ln' ? 'log' : 'ln', args: n.args }), 'fn', 1.2, n.f === 'ln' ? 'You used log₁₀. This line uses ln.' : 'You used ln. This line uses log₁₀.');
        if (n.f === 'sind' || n.f === 'cosd') add(mk({ t: 'fn', f: n.f === 'sind' ? 'cosd' : 'sind', args: n.args }), 'fn', 1.2, 'You used ' + (n.f === 'sind' ? 'cosine. This line uses sine.' : 'sine. This line uses cosine.'));
        if (n.f === 'min' || n.f === 'max') n.args.forEach((q, i) => { if (q.t !== 'num') add(put(hot(q)), 'limit', 1.1, 'You passed the limit of ' + n.args.filter((_, j) => j !== i).map(name).join(', ') + ' on this line.'); });
        if (n.f === 'dot') { const [a, b] = n.args.map((q) => ev(q, env)); if (a.length === b.length) a.forEach((_, i) => { const t = a[i] * b[i]; if (!t) return; const d = dot(a, b); add(put(val(d - 2 * t)), 'sign', 1.6, 'Sign slip in the dot product: ' + show(a[i]) + ' × ' + show(b[i]) + ' = ' + show(t) + ', not ' + show(-t) + '.'); add(put(val(d - t)), 'drop', 1.9, 'You left out ' + show(a[i]) + ' × ' + show(b[i]) + ' in the dot product.'); }); }
        if (n.f === 'cross') { const c = ev(n, env); c.forEach((x0, i) => { if (!x0) return; const w = c.slice(); w[i] = -x0; add(put(val(w)), 'sign', i === 1 ? 1.1 : 1.8, 'Entry ' + (i + 1) + ' of the cross product has the wrong sign.'); }); }
        n.args.forEach((q, i) => walk(q, (x2) => put(Object.assign({}, n, { args: n.args.map((o, j) => (j === i ? x2 : o)) }))));
      } else if (n.t === 'list') {
        n.args.forEach((q, i) => walk(q, (x2) => put({ t: 'list', args: n.args.map((o, j) => (j === i ? x2 : o)) })));
      } else {
        const v = ev(n, env), d = n.t === 'var' && g.given[n.name];
        if (d && d[2]) Object.entries(g.given).forEach(([k, o]) => { if (k !== n.name && o[2] === d[2] && !same(o[0], v)) add(put(hot({ t: 'var', name: k })), 'swap', 1.3, 'You used ' + show(o[0]) + ' (' + o[1] + ') where ' + show(v) + ' (' + d[1] + ') belongs.'); });
        if (!isV(v) && !n.pi) {
          if (n.t === 'num' && TWIN[v]) add(put(val(TWIN[v])), 'const', 1.5, 'You used ' + show(TWIN[v]) + ' where ' + show(v) + ' belongs.');
          digitSlips(v).forEach((x) => add(put(val(x.v)), n.t === 'num' ? 'const' : 'copy', x.how === 'swap' ? 2 : 2.6, 'You used ' + show(x.v) + ' for ' + show(v) + '. ' + (x.how === 'swap' ? 'Two digits changed places.' : 'A digit is missing.')));
        }
      }
    })(root, (x) => x);
    // Two givens of the same kind exchanged on the whole line.
    const ns = [...inputsOf(root)].filter((k) => g.given[k] && g.given[k][2]);
    ns.forEach((p, i) => ns.slice(i + 1).forEach((q) => { if (g.given[p][2] !== g.given[q][2]) return; const sw = (n) => (n.t === 'var' ? (n.name === p ? hot({ t: 'var', name: q }) : n.name === q ? hot({ t: 'var', name: p }) : n) : Object.assign({}, n, n.a ? { a: sw(n.a) } : {}, n.b ? { b: sw(n.b) } : {}, n.args ? { args: n.args.map(sw) } : {})); add(sw(root), 'swap', 1.5, 'You exchanged ' + show(env[p]) + ' (' + g.given[p][1] + ') and ' + show(env[q]) + ' (' + g.given[q][1] + ').'); }));
    return out;
  }
  // Slips on the finished value of a line.
  function endSlips(v, last) {
    const out = [], add = (x, kind, cost, say) => out.push({ value: x, kind, cost, say });
    if (isV(v)) {
      if (isV(v[0])) { v.forEach((r, i) => add(v.map((q, j) => (j === i ? q.map((x) => -x) : q)), 'sign', 1.6, 'Every sign in row ' + (i + 1) + ' is reversed.')); v.forEach((r, i) => r.forEach((x, j) => { if (x) add(v.map((q, k) => (k === i ? q.map((y, m) => (m === j ? -y : y)) : q)), 'sign', 1.7, 'The entry in row ' + (i + 1) + ', column ' + (j + 1) + ' has the wrong sign.'); })); add(v[0].map((_, j) => v.map((r) => r[j])), 'reverse', 1.6, 'Rows and columns are exchanged.'); }
      else { v.forEach((x, i) => { if (x) add(v.map((y, j) => (j === i ? -y : y)), 'sign', 1.6, 'Entry ' + (i + 1) + ' has the wrong sign: ' + show(x) + ', not ' + show(-x) + '.'); }); add(v.map((x) => -x), 'sign', 1.3, 'Every sign is reversed.'); }
      return out;
    }
    if (last) add(-v, 'sign', 1.3, 'The number is right and the sign is reversed.');
    [[10, 1], [0.1, 1], [100, 2], [0.01, 2], [1000, 3], [0.001, 3], [1e4, 4], [1e-4, 4]].forEach(([f, k]) => add(v * f, k === 3 ? 'units' : 'decimal', k === 3 ? 1.9 : 1.6 + 0.3 * k, k === 3 ? 'Off by exactly 1000: a conversion is missing or done twice.' : 'The digits are right. The decimal point is ' + k + ' place' + (k > 1 ? 's' : '') + ' off.'));
    [[2, 'double'], [0.5, 'half']].forEach(([f, w]) => add(v * f, 'factor', 2.1, 'This is exactly ' + w + ' the right value.'));
    if (!last) { [2, 1].forEach((n) => { const r = +v.toPrecision(n); if (r !== v && Math.abs(r / v - 1) > 0.012) add(r, 'round', n === 2 ? 1.7 : 2.2, 'You rounded ' + show(v) + ' to ' + show(r) + ' too early.'); }); digitSlips(v).forEach((x) => { if (Number.isInteger(v)) add(x.v, 'copy', x.how === 'swap' ? 2.2 : 2.6, 'You carried ' + show(x.v) + ' forward in place of ' + show(v) + '.'); }); }
    return out;
  }

  // Every single slip that could reach step i, with the value it leads to. held = the player's own earlier answers.
  M.slipValues = function (g, target, held) { dec = !!g.dec;
    const env = M.runGraph(g, held), byId = Object.fromEntries(g.lines.map((l) => [l[0], l])), need = [], seen = new Set();
    (function back(id) { if (seen.has(id) || !byId[id]) return; seen.add(id); if (id !== target && held && held[id] != null) return; inputsOf(parse(byId[id][1])).forEach(back); need.push(id); })(target);
    const out = [];
    need.forEach((id) => {
      const root = parse(byId[id][1]), hit = (s, v, tree) => {
        if (!finite(v)) return;
        let end = v;
        if (id !== target) { try { end = M.runGraph(g, Object.assign({}, held || {}, { [id]: v }))[target]; } catch (e) { return; } }
        if (!finite(end) || isV(end) !== isV(env[target]) || (isV(end) && end.length !== env[target].length) || same(end, env[target])) return;
        out.push({ line: id, label: byId[id][2], kind: s.kind, cost: s.cost + (id === target ? 0 : 0.2), say: s.say, value: end, lineValue: v, tree });
      };
      slipsOf(root, env, g).forEach((s) => { let v; try { v = ev(s.tree, env); } catch (e) { return; } hit(s, v, s.tree); });
      endSlips(env[id], id === target).forEach((s) => hit(s, s.value, null));
    });
    return { env, slips: out };
  };

  // One line of the solution as a question: the right version among wrong ones that a single slip would write.
  // mine: the sentence of the slip the trace found, so that the player's own mistake is one of the choices.
  // Returns [{ work, shown, ok, say }] in an order fixed by the seed, or null if no fair wrong version exists.
  M.lineChoices = function (g, id, mine, seed) {
    const line = g.lines.find((l) => l[0] === id); if (!line) return null;
    let run; try { run = M.slipValues(g, id); } catch (e) { return null; }
    const plain = (t) => render(t, run.env, 0).replace(/<\/?mark>/g, ''), right = { work: plain(parse(line[1])), shown: show(run.env[id]), ok: true, say: '' };
    const all = run.slips.filter((s) => s.line === id && s.tree).map((s) => ({ work: plain(s.tree), shown: show(s.lineValue), ok: false, say: s.say, kind: s.kind, cost: s.cost - (s.say === mine ? 9 : 0) }))
      .filter((o) => o.work !== right.work && o.shown !== right.shown && !/NaN|Infinity|∞/.test(o.shown) && !(/^(copy|const)$/.test(o.kind) && o.cost > 0)).sort((a, b) => a.cost - b.cost);
    const pick = []; [true, false].forEach((fresh) => all.forEach((o) => { if (pick.length < 2 && !pick.some((q) => q.work === o.work || q.shown === o.shown || (fresh && q.kind === o.kind))) pick.push(o); })); // two different kinds of slip, if there are two
    return pick.length ? M.makeRng((seed >>> 0) + 11).shuffle([right].concat(pick)) : null;
  };

  // The player's numbers on every step that names a graph line, as line values.
  function heldFrom(it, inputs, upto) {
    const held = {};
    it.steps.forEach((s, i) => { if (i >= upto || !it.graph.ans[i] || s.na) return; const t = readInput(s, inputs[i]); if (t) held[it.graph.ans[i]] = s.db ? t.v : t.v; });
    return held;
  }
  // Which single slip gives this wrong answer? Returns { step, label, hyps: [{ say, kind, p, yours, key }] } or null.
  // p weighs each slip against chance: with a two-digit answer, many slips land on the same number, and p says so.
  M.trace = function (it, inputs, results) {
    if (!it.graph) return null;
    const i = results.findIndex((r, k) => !r.skip && !r.correct && !r.ecf && !r.rounded && it.graph.ans[k] && !(r.parts[0] && r.parts[0].ok));
    if (i < 0 || results[i].trap || results[i].missed || results[i].swapped) return null;
    const step = it.steps[i], typed = readInput(step, inputs[i]); if (!typed) return null;
    const target = it.graph.ans[i], held = heldFrom(it, inputs, i);
    let run; try { run = M.slipValues(it.graph, target, held); } catch (e) { return null; }
    const best = new Map(); let near = 0, hitW = 0;
    run.slips.forEach((s) => {
      const w = Math.exp(-s.cost);
      if (matches(typed, s.value, step)) { hitW += w; const k = s.say; if (!best.has(k) || best.get(k).cost > s.cost) best.set(k, s); }
      else if (!isV(s.value) && typed.v && s.value / typed.v > 0.5 && s.value / typed.v < 2) near += w;
    });
    if (!best.size) return { step: i, label: step.label, hyps: [] };
    const width = isV(typed.v) ? 0.02 : typed.int ? 0.25 : 2 * typed.tol; // how much of the number line this answer covers
    const chance = width * (0.8 + near / 1.39);
    const byId = Object.fromEntries(it.graph.lines.map((l) => [l[0], l]));
    const hyps = [...best.values()].sort((a, b) => a.cost - b.cost).slice(0, 3).map((s) => ({
      line: s.line, label: s.label, kind: s.kind, say: s.say, p: Math.exp(-s.cost) / (hitW + chance),
      yours: (s.tree ? render(s.tree, run.env, 0) + ' = ' : '') + show(s.lineValue), key: render(parse(byId[s.line][1]), run.env, 0) + ' = ' + show(run.env[s.line]),
    }));
    return { step: i, label: step.label, hyps, p: hitW / (hitW + chance) };
  };

  // Method credit for every graphed step that has none of its own: redo the line from the player's earlier numbers.
  M.wireGraph = function (it) {
    if (!it.graph) return;
    it.graph.dec = it.steps.some((s) => s.kind === 'num');
    const g = it.graph, order = g.lines.map((l) => l[0]);
    it.steps.forEach((s, i) => {
      if (s.ecf || !g.ans[i] || !/^(num|expr|vec)$/.test(s.kind)) return;
      const before = g.ans.map((id, k) => [id, k]).filter(([id, k]) => id && k < i && order.indexOf(id) < order.indexOf(g.ans[i]));
      if (!before.length) return;
      s.ecf = (vals, inputs) => {
        const held = {}; before.forEach(([id, k]) => { const t = readInput(it.steps[k], (inputs || [])[k]); if (t) held[id] = t.v; });
        return Object.keys(held).length ? M.runGraph(g, held)[g.ans[i]] : null;
      };
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
