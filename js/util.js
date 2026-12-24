/* Margin of Error — utilities: RNG, math parsing, formatting, comparison.
   Classic script (no modules) so index.html works from file:// by double-click. */
(function (G) {
  'use strict';

  // ---------- Seeded RNG ----------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seed) {
    const r = mulberry32(seed);
    const R = {
      seed,
      next: r,
      int: (a, b) => a + Math.floor(r() * (b - a + 1)),
      pick: (arr) => arr[Math.floor(r() * arr.length)],
      range: (a, b, step) => { const n = Math.round((b - a) / step); return +(a + step * Math.floor(r() * (n + 1))).toFixed(10); },
      chance: (p) => r() < p,
      shuffle: (arr) => { const c = arr.slice(); for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return c; },
      sample: (arr, k) => R.shuffle(arr).slice(0, k),
      sign: () => (r() < 0.5 ? -1 : 1),
      nz: (a, b) => { let v = 0; while (v === 0) v = a + Math.floor(r() * (b - a + 1)); return v; },
    };
    return R;
  }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ---------- Expression parser ----------
  const FUNCS = {
    sqrt: Math.sqrt, ln: Math.log, log: Math.log10, exp: Math.exp, abs: Math.abs,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
    asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  };
  const CONSTS = { pi: Math.PI, e: Math.E };
  const VARS = ['x', 'y', 'z', 't', 'u', 'v', 's', 'r', 'w', 'a', 'b', 'c', 'k', 'n', 'θ', 'λ'];

  const SUPMAP = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
  function normalize(src) {
    return String(src)
      .replace(/[×·∙⋅]/g, '*').replace(/[−–—]/g, '-').replace(/÷/g, '/')
      .replace(/π/g, 'pi').replace(/√/g, 'sqrt')
      // superscripts: x² → x^(2), x⁻¹ → x^(-1)
      .replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '^(' + m.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => SUPMAP[c]) + ')')
      // |x| → abs(x) (no nesting)
      .replace(/\|([^|]+)\|/g, 'abs($1)')
      .replace(/\*\*/g, '^').replace(/\s+/g, ' ').trim();
  }

  function tokenize(src) {
    const s = normalize(src);
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === ' ') { i++; continue; }
      let m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (m && !(m[2] && /^e[a-z]/i.test(s.slice(i + m[1].length)))) {
        if (s[i + m[0].length] === '.') throw new Error('A number has two decimal points');
        // guard: "2e" followed by letter treated as 2*e... handled when no exponent digits
        toks.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (m && s[i + m[0].length] === '.') throw new Error('A number has two decimal points');
      if (m) { toks.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
      m = /^[a-zA-Zθλ]+/.exec(s.slice(i));
      if (m) {
        let word = m[0];
        i += word.length;
        // split word into known pieces: functions, constants, single-letter vars
        while (word.length) {
          let matched = false;
          const fnames = Object.keys(FUNCS).sort((a, b) => b.length - a.length);
          for (const f of fnames) {
            if (word.toLowerCase().startsWith(f)) { toks.push({ t: 'fn', v: f }); word = word.slice(f.length); matched = true; break; }
          }
          if (matched) continue;
          if (word.toLowerCase().startsWith('pi')) { toks.push({ t: 'const', v: 'pi' }); word = word.slice(2); continue; }
          const c = word[0];
          if (c === 'e' && !VARS.includes('e')) { toks.push({ t: 'const', v: 'e' }); word = word.slice(1); continue; }
          toks.push({ t: 'var', v: c }); word = word.slice(1);
        }
        continue;
      }
      if ('+-*/^(),'.includes(ch)) { toks.push({ t: 'op', v: ch }); i++; continue; }
      if (ch === '[' || ch === '{') { toks.push({ t: 'op', v: '(' }); i++; continue; }
      if (ch === ']' || ch === '}') { toks.push({ t: 'op', v: ')' }); i++; continue; }
      throw new Error('Unexpected "' + ch + '"');
    }
    // implicit multiplication
    const out = [];
    for (let k = 0; k < toks.length; k++) {
      const a = out[out.length - 1], b = toks[k];
      if (a) {
        const aEnd = a.t === 'num' || a.t === 'var' || a.t === 'const' || (a.t === 'op' && a.v === ')');
        const bStart = b.t === 'num' || b.t === 'var' || b.t === 'const' || b.t === 'fn' || (b.t === 'op' && b.v === '(');
        if (aEnd && bStart) out.push({ t: 'op', v: '*', implicit: true });
      }
      out.push(b);
    }
    return out;
  }

  function parse(src) {
    const toks = tokenize(src);
    let p = 0;
    const peek = () => toks[p];
    const eat = (v) => { const t = toks[p]; if (!t || (v && t.v !== v)) throw new Error('Expected ' + (v || 'more input')); p++; return t; };
    function expr() {
      let node = term();
      while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
        const op = eat().v; const r = term(); const l = node;
        node = op === '+' ? (env) => l(env) + r(env) : (env) => l(env) - r(env);
      }
      return node;
    }
    function term() {
      let node = factor();
      while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
        const op = eat().v; const r = factor(); const l = node;
        node = op === '*' ? (env) => l(env) * r(env) : (env) => l(env) / r(env);
      }
      return node;
    }
    function factor() {
      const t = peek();
      if (t && t.t === 'op' && (t.v === '-' || t.v === '+')) { eat(); const f = factor(); return t.v === '-' ? (env) => -f(env) : f; }
      return power();
    }
    function power() {
      const base = primary();
      if (peek() && peek().t === 'op' && peek().v === '^') { eat(); const ex = factor(); return (env) => Math.pow(base(env), ex(env)); }
      return base;
    }
    function primary() {
      const t = eat();
      if (t.t === 'num') { const v = t.v; return () => v; }
      if (t.t === 'const') { const v = CONSTS[t.v]; return () => v; }
      if (t.t === 'var') { const name = t.v; return (env) => { if (!env || !(name in env)) throw new Error('Unknown variable ' + name); return env[name]; }; }
      if (t.t === 'fn') {
        const f = FUNCS[t.v];
        // sin^2(x) / sin^2 x means (sin x)^2
        let fexp = null;
        if (peek() && peek().t === 'op' && peek().v === '^') { eat(); fexp = primary(); if (peek() && peek().implicit) eat(); }
        let arg;
        if (peek() && peek().t === 'op' && peek().v === '(') { eat('('); arg = expr(); eat(')'); }
        else {
          // No parentheses: the argument is the whole implicit product ("sin 2x" = sin(2x), "cos xy" = cos(xy)),
          // stopping at an explicit operator or the next function ("sin x cos y" = sin(x)·cos(y)).
          arg = power();
          // Radicals and abs take only the next factor: "√3 e^t" = √3·e^t, "√2 x" = √2·x.
          while (t.v !== 'sqrt' && t.v !== 'abs' && peek() && peek().implicit && toks[p + 1] && toks[p + 1].t !== 'fn') { eat(); const a = arg, b = power(); arg = (env) => a(env) * b(env); }
        }
        const g = (env) => f(arg(env));
        return fexp ? (env) => Math.pow(g(env), fexp(env)) : g;
      }
      if (t.t === 'op' && t.v === '(') { const e = expr(); eat(')'); return e; }
      throw new Error('Unexpected "' + t.v + '"');
    }
    const root = expr();
    if (p < toks.length) throw new Error('Unexpected "' + toks[p].v + '"');
    return root;
  }

  function evalExpr(src, env) {
    const f = parse(src);
    const v = f(env || {});
    if (typeof v !== 'number' || Number.isNaN(v)) throw new Error('Not a number');
    return v;
  }
  function tryEval(src, env) { try { return evalExpr(src, env); } catch (e) { return null; } }

  // split top-level by separator (commas inside parentheses ignored)
  function splitTop(s, sep) {
    const out = []; let depth = 0, cur = '';
    for (const ch of s) {
      if ('([{'.includes(ch)) depth++;
      if (')]}'.includes(ch)) depth--;
      if (ch === sep && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    if (cur.trim() !== '' || out.length) out.push(cur);
    return out.map((x) => x.trim()).filter((x) => x !== '');
  }
  function stripBrackets(s) {
    s = s.trim();
    while (/^[<⟨(\[{]/.test(s) && /[>⟩)\]}]$/.test(s)) {
      // only strip if the outer pair matches as a whole
      let depth = 0, ok = true;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if ('<⟨([{'.includes(ch)) depth++;
        if ('>⟩)]}'.includes(ch)) depth--;
        if (depth === 0 && i < s.length - 1) { ok = false; break; }
      }
      if (!ok) break;
      s = s.slice(1, -1).trim();
    }
    return s;
  }
  function parseVector(src) {
    const inner = stripBrackets(String(src).replace(/⟨/g, '<').replace(/⟩/g, '>').replace(/[<>]/g, (m) => (m === '<' ? '(' : ')')));
    return splitTop(inner, ',').map((x) => evalExpr(x));
  }
  function parseMatrix(src) {
    const rows = String(src).split(/[;\n]+/).map((r) => r.trim()).filter(Boolean);
    return rows.map((r) => {
      r = stripBrackets(r);
      const parts = r.includes(',') ? splitTop(r, ',') : r.split(/\s+/);
      return parts.map((x) => evalExpr(x));
    });
  }
  // list of points: "(1,2), (3,4)" or "(1,2); (3,4)"
  function parsePointList(src) {
    const s = String(src).trim();
    if (!s || /^none$|^empty$|^∅$/i.test(s)) return [];
    const pts = [];
    const re = /\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g;
    let m;
    while ((m = re.exec(s))) pts.push(splitTop(m[1], ',').map((x) => evalExpr(x)));
    if (!pts.length) throw new Error('Write points like (1, 2), (3, -1)');
    return pts;
  }
  function parseNumList(src) {
    const s = String(src).trim();
    if (!s || /^none$|^empty$|^∅$/i.test(s)) return [];
    return splitTop(stripBrackets(s).replace(/;/g, ','), ',').map((x) => evalExpr(x));
  }

  // ---------- Comparison ----------
  function close(a, b, rel, abs) {
    rel = rel == null ? 1e-6 : rel; abs = abs == null ? 1e-9 : abs;
    return Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)));
  }
  function vecClose(u, v, rel) { return u.length === v.length && u.every((x, i) => close(x, v[i], rel, 1e-6)); }
  function parallel(u, v, rel) {
    if (u.length !== v.length) return false;
    // find scale from largest component of v
    let k = -1, best = 0;
    for (let i = 0; i < v.length; i++) if (Math.abs(v[i]) > best) { best = Math.abs(v[i]); k = i; }
    if (k < 0) return u.every((x) => Math.abs(x) < 1e-9);
    if (Math.abs(u[k]) < 1e-12) return false;
    const s = u[k] / v[k];
    return u.every((x, i) => close(x, s * v[i], rel || 1e-6, 1e-6));
  }
  function setClose(a, b, rel) {
    if (a.length !== b.length) return false;
    const used = new Array(b.length).fill(false);
    return a.every((x) => { const j = b.findIndex((y, k) => !used[k] && close(x, y, rel, 1e-6)); if (j < 0) return false; used[j] = true; return true; });
  }
  function pointSetClose(a, b, rel) {
    if (a.length !== b.length) return false;
    const used = new Array(b.length).fill(false);
    return a.every((p) => { const j = b.findIndex((q, k) => !used[k] && vecClose(p, q, rel)); if (j < 0) return false; used[j] = true; return true; });
  }
  // symbolic equality by random evaluation
  function exprEquiv(userSrc, ansSrc, vars, opts) {
    opts = opts || {};
    let fu, fa;
    try { fu = parse(userSrc); } catch (e) { return { ok: false, error: e.message }; }
    fa = parse(ansSrc);
    const rng = makeRng(12345);
    let tested = 0;
    for (let i = 0; i < 40 && tested < 8; i++) {
      const env = {};
      vars.forEach((v) => { env[v] = (opts.positive ? 0.2 : -2.2) + rng.next() * 3.1 + 0.137 * i % 1; });
      let a, u;
      try { a = fa(env); } catch (e) { return { ok: false, error: e.message }; }
      if (!Number.isFinite(a)) continue;
      try { u = fu(env); } catch (e) { return { ok: false, error: e.message }; }
      tested++;
      if (!Number.isFinite(u) || !close(u, a, 1e-6, 1e-8)) return { ok: false };
    }
    return { ok: tested > 0 };
  }

  // equations compared up to a nonzero scalar: "2x - y + 3z = 7" ~ "4x - 2y + 6z - 14 = 0"
  function eqnSides(src) {
    const s = String(src);
    const parts = s.split('=');
    if (parts.length > 2) throw new Error('Use a single "="');
    const L = parse(parts[0]);
    const R = parts.length === 2 ? parse(parts[1]) : () => 0;
    return (env) => L(env) - R(env);
  }
  function eqnEquiv(userSrc, ansSrc, vars) {
    let fu, fa;
    try { fu = eqnSides(userSrc); } catch (e) { return { ok: false, error: e.message, parse: true }; }
    fa = eqnSides(ansSrc);
    const rng = makeRng(777);
    let k = null, tested = 0;
    for (let i = 0; i < 40 && tested < 8; i++) {
      const env = {}; vars.forEach((v) => { env[v] = -3 + rng.next() * 6; });
      let a, u;
      try { a = fa(env); u = fu(env); } catch (e) { return { ok: false, error: e.message, parse: /Unknown variable/.test(e.message) }; }
      if (!Number.isFinite(a) || !Number.isFinite(u) || Math.abs(a) < 1e-6) continue;
      const r = u / a;
      if (k === null) { if (Math.abs(r) < 1e-9) return { ok: false }; k = r; }
      else if (!close(r, k, 1e-6, 1e-9)) return { ok: false };
      tested++;
    }
    return { ok: tested >= 3 };
  }

  // rank of a list of vectors (rows), floating elimination
  function rankOf(vecs, tol) {
    tol = tol || 1e-9;
    if (!vecs.length) return 0;
    const A = vecs.map((v) => v.slice());
    const m = A.length, n = A[0].length;
    let r = 0;
    for (let c = 0; c < n && r < m; c++) {
      let p = r, best = Math.abs(A[r][c]);
      for (let i = r + 1; i < m; i++) if (Math.abs(A[i][c]) > best) { best = Math.abs(A[i][c]); p = i; }
      const scale = Math.max(1, ...A.map((row) => Math.abs(row[c])));
      if (best <= tol * scale) continue;
      [A[r], A[p]] = [A[p], A[r]];
      for (let i = 0; i < m; i++) if (i !== r) { const f = A[i][c] / A[r][c]; for (let j = c; j < n; j++) A[i][j] -= f * A[r][j]; }
      r++;
    }
    return r;
  }
  function parseVecList(src) {
    const s = String(src).trim();
    if (!s || /^(none|empty|∅|\{\s*\}|0)$/i.test(s)) return [];
    const t = s.replace(/[⟨<\[]/g, '(').replace(/[⟩>\]]/g, ')');
    return parsePointList(t);
  }

  // ---------- Significant figures ----------
  function countSigFigs(str) {
    let s = String(str).trim().replace(/[−–]/g, '-').replace(/^[+-]/, '');
    s = s.split(/e|E|[×x*]\s*10/)[0].trim();
    if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') return null;
    const hasDot = s.includes('.');
    let digits = s.replace('.', '');
    digits = digits.replace(/^0+/, '');
    if (!hasDot) {
      const stripped = digits.replace(/0+$/, '');
      if (stripped.length !== digits.length) return { n: stripped.length || 1, ambiguous: true };
      return { n: digits.length || 1, ambiguous: false };
    }
    return { n: digits.length || 1, ambiguous: false };
  }

  // ---------- Formatting ----------
  const SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  function toSup(n) { return String(n).split('').map((c) => SUP[c] || c).join(''); }
  function sig(x, n) {
    n = n || 3;
    if (x === 0) return '0';
    if (!Number.isFinite(x)) return String(x);
    const e = Math.floor(Math.log10(Math.abs(x)));
    if (e >= 5 || e <= -3) {
      const m = x / Math.pow(10, e);
      return m.toFixed(n - 1) + ' × 10' + toSup(e);
    }
    const dec = Math.max(0, n - 1 - e);
    return x.toFixed(dec);
  }
  function plain(x, n) { // plain decimal with n sig figs, no sci notation
    n = n || 3;
    if (x === 0) return '0';
    const e = Math.floor(Math.log10(Math.abs(x)));
    const dec = Math.max(0, n - 1 - e);
    return x.toFixed(dec);
  }
  function round(x, d) { const k = Math.pow(10, d || 0); return Math.round(x * k) / k; }
  function trimNum(x, d) { // up to d decimals, strip trailing zeros
    d = d == null ? 4 : d;
    let s = x.toFixed(d);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s === '-0' ? '0' : s;
  }
  // fraction formatting for exact rationals
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; }
  function frac(n, d) {
    d = d == null ? 1 : d;
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d) || 1; n /= g; d /= g;
    return d === 1 ? String(n) : n + '/' + d;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // log helpers
  const log10 = Math.log10;
  const dbsum = (levels) => 10 * log10(levels.reduce((s, L) => s + Math.pow(10, L / 10), 0));

  // time helpers
  const HOUR = 3600 * 1000;
  function fmtDur(ms) {
    if (ms <= 0) return 'now';
    const m = Math.round(ms / 60000);
    if (m < 60) return m + 'm';
    const h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return h + 'h' + (mm ? ' ' + mm + 'm' : '');
    const d = Math.floor(h / 24), hh = h % 24;
    return d + 'd' + (hh ? ' ' + hh + 'h' : '');
  }

  G.MOE = G.MOE || {};
  Object.assign(G.MOE, {
    makeRng, hashStr, parse, evalExpr, tryEval, parseVector, parseMatrix, parsePointList, parseNumList, splitTop,
    close, vecClose, parallel, setClose, pointSetClose, exprEquiv, eqnEquiv, countSigFigs, rankOf, parseVecList,
    sig, plain, round, trimNum, frac, gcd, esc, toSup, log10, dbsum, HOUR, fmtDur,
  });
  // Plain text to HTML, with the subscripts that authors write as S_T, p_ref or [x]_B set small.
  const small = (s) => s.replace(/a_aV/g, 'a<sub>a</sub>V').replace(/(?<=[\p{L}\p{M}\]²³])_(⊥|∥|[A-Za-z]+(?:,[a-z]+)?|\d+|[α-ω])/gu, '<sub>$1</sub>');
  G.MOE.tx = (s) => small(esc(s));
  G.MOE.txHtml = (h) => String(h).split(/(<svg[\s\S]*?<\/svg>)/).map((p, i) => (i % 2 ? p : p.replace(/(^|>)([^<]+)/g, (m, a, t) => a + small(t)))).join(''); // only the words, never tags or drawings
})(typeof window !== 'undefined' ? window : globalThis);
