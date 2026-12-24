/* Margin of Error — engine: packs, grading, mastery model, nemeses, scheduler, persistence. */
(function (G) {
  'use strict';
  const M = G.MOE;
  const { makeRng, hashStr, close, HOUR } = M;

  // ---------- Pack registry ----------
  const packs = {};
  const packOrder = [];
  const kinds = {}, disguises = {}, lairCache = {}; // facts about a course's problems, found by sampling
  M.registerPack = function (pack) {
    pack.kcs.forEach((k) => { k.course = pack.id; k.weight = k.weight || 1; });
    pack.kcIndex = Object.fromEntries(pack.kcs.map((k) => [k.id, k]));
    Object.entries(pack.misconceptions || {}).forEach(([id, m]) => { m.id = id; m.course = pack.id; });
    packs[pack.id] = pack; M.forgetPack(pack.id);
    if (!packOrder.includes(pack.id)) packOrder.push(pack.id);
  };
  M.dropPack = function (id) { delete packs[id]; const i = packOrder.indexOf(id); if (i >= 0) packOrder.splice(i, 1); M.forgetPack(id); };
  // A course can change while the game runs (a new unit, a new exam date). Nothing may remember the old one.
  M.forgetPack = function (id) { [kinds, disguises, lairCache].forEach((c) => Object.keys(c).forEach((k) => { if (k.split(/[.:]/)[0] === id) delete c[k]; })); };
  M.packs = packs;
  M.packOrder = packOrder;
  M.getKC = (id) => { const c = id.split('.')[0]; return packs[c] && packs[c].kcIndex[id]; };
  M.getMisc = (course, id) => (packs[course] && packs[course].misconceptions[id]) || (/^tag:/.test(id || '') ? tagMisc(course, id) : undefined);
  // Personal nemeses: an unexplained miss that the player names ("Name it to hunt it") becomes a nemesis of that skill.
  // It has no trap answer; any correct solve of the skill after the delay counts against it.
  M.TAG_KINDS = {
    slip: { name: 'The Fumble', tell: 'You knew the method and slipped on the arithmetic.', fix: 'Redo the final calculation once, in a different order.' },
    formula: { name: 'The Wrong Tool', tell: 'You reached for the wrong formula or method.', fix: 'Write the principle in one line before any numbers.' },
    units: { name: 'The Unit Thief', tell: 'A unit or a conversion went wrong.', fix: 'Carry units on every line. Convert once, at the start.' },
    misread: { name: 'The Misreader', tell: 'You answered a different question than the one asked.', fix: 'Underline what is asked and every given before you start.' },
    // Named by Trace, after you confirmed the same slip on two problems.
    sign: { name: 'The Sign Thief', tell: 'A plus became a minus, or a minus was lost.', fix: 'Say each sign out loud as you copy the line.' },
    reverse: { name: 'The Backward Walker', tell: 'You subtracted the wrong way round.', fix: 'Write which one is the start before you subtract.' },
    flip: { name: 'The Fraction Flipper', tell: 'You multiplied where the line divides, or turned the fraction over.', fix: 'Check the units: they must cancel the right way up.' },
    drop: { name: 'The Term Eater', tell: 'A term or a factor went missing between two lines.', fix: 'Count the terms on each line before you go on.' },
    swap: { name: 'The Switched Given', tell: 'You put one given in the place of another.', fix: 'Label every number the moment you write it down.' },
    const: { name: 'The False Constant', tell: 'You recalled a constant with wrong digits.', fix: 'Write the constant at the top of the page, once, from the sheet.' },
    copy: { name: 'The Miscopier', tell: 'A number changed while you copied it.', fix: 'Look back at the source once after each copied number.' },
    power: { name: 'The Flat Square', tell: 'You skipped a square, or doubled in its place.', fix: 'Write the square as a product: a × a.' },
    decimal: { name: 'The Wandering Point', tell: 'The digits were right and the decimal point moved.', fix: 'Estimate the size of the answer first.' },
    round: { name: 'The Early Rounder', tell: 'You rounded a middle step too hard.', fix: 'Keep four figures until the last line.' },
    factor: { name: 'The Doubler', tell: 'The answer was exactly twice or half the right one.', fix: 'Ask of each factor of 2: where does it come from?' },
    fn: { name: 'The Wrong Button', tell: 'You used a neighbouring function: ln for log, sine for cosine.', fix: 'Name the function out loud as you press it.' },
    limit: { name: 'The Limit Breaker', tell: 'You passed a limit that the line sets.', fix: 'Ask if the result is possible: more than the whole, less than none?' },
    blank: { name: 'The Blank', tell: 'You did not know how to start.', fix: 'Study the worked solution now. Beat it again after a gap.' },
  };
  function tagMisc(course, id) {
    const kcId = id.slice(4), kc = M.getKC(kcId);
    const n = S && S.nemeses[course + ':' + id];
    const k = M.TAG_KINDS[(n && n.tag) || 'slip'] || M.TAG_KINDS.slip;
    return { id, course, name: k.name + ' · ' + (kc ? kc.name : kcId), tell: k.tell, fix: k.fix, kcs: [kcId], personal: true };
  }

  // ---------- Item generation ----------
  M.makeItem = function (kcId, seed, opts) {
    const kc = M.getKC(kcId);
    if (!kc) throw new Error('Unknown KC ' + kcId);
    seed = seed == null ? (Math.random() * 2 ** 31) >>> 0 : seed;
    const rng = makeRng(seed ^ hashStr(kcId));
    const it = kc.gen(rng, opts || {});
    it.kc = kcId; it.course = kc.course; it.seed = seed;
    it.cat = it.cat || kc.cat || 'S';
    it.surface = it.surface || 'default';
    it.steps = it.steps || [];
    it.points = it.points || (it.cat === 'L' ? 8 : it.cat === 'C' ? 3 : 4);
    // "Is … a subspace?" is answered Yes or No. "True / False" buttons on such a question invite a wrong click.
    it.steps.forEach((st) => { if (st.kind === 'tf') st.yn = /^\s*(is|are|does|do|can|must|will)\b/i.test(stripTags(it.prompt)); });
    // Drop traps that a student could not be distinguished from the key at grading tolerance.
    it.steps.forEach((st) => {
      if (st.kind !== 'num' || !st.traps) return;
      st.traps = st.traps.filter((t) => {
        if (t.value == null || !Number.isFinite(t.value)) return false;
        if (st.db) return Math.abs(Math.round(t.value) - Math.round(st.answer)) >= 1 && Math.abs(t.value - st.answer) >= 1;
        if (st.tol && st.tol.abs != null) return Math.abs(t.value - st.answer) > 2 * st.tol.abs;
        const rel = (st.tol && st.tol.rel) || 0.01;
        return Math.abs(t.value - st.answer) > 2.5 * rel * Math.max(Math.abs(t.value), Math.abs(st.answer));
      });
    });
    if (M.wireGraph) M.wireGraph(it);
    return it;
  };

  // Can this named error actually happen on this item? An ambush, a hit or a hidden ambush counts only where it can.
  M.itemTraps = function (it) {
    const ids = new Set();
    (it.steps || []).forEach((s) => { if (s.na) return; (s.traps || []).forEach((t) => ids.add(t.id)); if (s.units && s.units.traps) Object.values(s.units.traps).forEach((id) => ids.add(id)); });
    return ids;
  };
  // A saved run is JSON, and JSON drops functions: method credit (ecf) used to vanish after a reload. Rebuild the item
  // from its skill and seed. If an update changed that generator, keep the saved item so the question never swaps mid-run.
  M.rehydrate = function (saved) {
    if (!saved || saved.seed == null) return saved;
    try {
      const it = M.makeItem(saved.kc, saved.seed);
      if (it.steps.length !== saved.steps.length || it.prompt !== saved.prompt || JSON.stringify(it.steps) !== JSON.stringify(saved.steps)) return saved;
      it.points = saved.points;
      return it;
    } catch (e) { return saved; }
  };

  // ---------- Fresh items: never the same question twice in a row ----------
  // A generator with a small bank (concept questions, a few fixed numbers) used to repeat itself inside one drill.
  // freshItem draws a few candidates and keeps the one you have seen least: first by exact question (remembered
  // across sessions, last SEEN_MAX per skill), then by kind of problem (surface) within this run.
  const SEEN_MAX = 24;
  const stripTags = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  M.itemPrint = function (it) {
    const t = stripTags(it.prompt) + '|' + (it.steps || []).map((s) => (s.label || '') + (s.options ? ':' + s.options.join(',') : '')).join('/');
    return M.hashStr(t).toString(36);
  };
  const SEEN_KEY = 'margin-of-error.seen';
  let SEEN = null;
  function seenStore() {
    if (!SEEN) { try { SEEN = JSON.parse((G.localStorage && G.localStorage.getItem(SEEN_KEY)) || '{}') || {}; } catch (e) { SEEN = {}; } }
    return SEEN;
  }
  M.resetSeen = () => { SEEN = {}; };
  M.freshItem = function (kcId, opts, ctx) {
    ctx = ctx || {};
    const list = seenStore()[kcId] || [], seen = new Set(list), k = { seen: list };
    const runSurf = ctx.surfaces || {}; // surface -> times used for this skill this run
    let best = null, bestScore = Infinity;
    const armed = opts && opts.armed && !/^tag:/.test(opts.armed) ? opts.armed : null;
    for (let i = 0; i < (ctx.tries || (armed ? 90 : 14)); i++) {
      const it = M.makeItem(kcId, null, opts);
      if (armed && !M.itemTraps(it).has(armed)) continue; // the announced enemy must be able to strike here
      const fp = M.itemPrint(it), age = (k && k.seen) ? k.seen.length - k.seen.lastIndexOf(fp) : 0;
      // an exact repeat costs most, more the more recently it was seen; a repeated kind of problem costs a little
      const score = (seen.has(fp) ? 100 + (SEEN_MAX - Math.min(SEEN_MAX, age)) * 4 : 0) + (runSurf[it.surface] || 0) * 6;
      if (score < bestScore) { best = it; bestScore = score; }
      if (score === 0) break;
    }
    return best || M.makeItem(kcId, null, opts);
  };
  M.noteSeen = function (it) {
    if (!it) return;
    const st = seenStore(), fp = M.itemPrint(it);
    const l = (st[it.kc] || []).filter((x) => x !== fp);
    l.push(fp); if (l.length > SEEN_MAX) l.splice(0, l.length - SEEN_MAX);
    st[it.kc] = l;
    try { if (G.localStorage) G.localStorage.setItem(SEEN_KEY, JSON.stringify(st)); } catch (e) { /* quota: the in-memory list still works */ }
  };

  // ---------- Grading ----------
  function parseNum(s) {
    if (s == null) return null;
    const str = String(s).trim().replace(/,/g, '');
    if (!str) return null;
    const v = M.tryEval(str.replace(/x\s*10\^/gi, '*10^'));
    return v;
  }
  // Error carried forward: the numbers and choices the student entered on every step of the item.
  function stepValues(ctx) {
    return ctx.steps.map((s, i) => { const inp = ctx.inputs[i] || {}; if (s.kind === 'choice') return inp.choice == null ? null : inp.choice; if (s.kind !== 'num') return null; try { return parseNum(inp.value); } catch (e) { return null; } });
  }
  const ECF_CREDIT = 0.8;
  // ctx (optional) = { steps, inputs } of the whole item: enables error-carried-forward and swap checks.
  function gradeStep(step, input, ctx) {
    const r = { kind: step.kind, correct: false, parts: [], trap: null, note: '' };
    try {
      switch (step.kind) {
        case 'num': {
          const v = parseNum(input && input.value);
          if (v == null) { r.note = 'Could not read a number.'; break; }
          r.value = v;
          let valueOk;
          if (step.db) {
            valueOk = Math.abs(v - step.answer) <= 0.6;
            const target = Math.round(step.answer);
            const nearHalf = Math.abs(Math.abs(step.answer - Math.trunc(step.answer)) - 0.5) < 0.1;
            const isInt = Math.abs(v - Math.round(v)) < 1e-9;
            const roundOk = isInt && (v === target || (nearHalf && Math.abs(v - step.answer) < 0.6));
            r.parts.push({ name: 'Value', ok: valueOk });
            r.parts.push({ name: 'Whole dB', ok: valueOk && roundOk, note: valueOk && !roundOk ? 'Round to the nearest whole dB (' + target + ').' : '' });
            r.roundOk = roundOk;
            if (step.units) { r.unitOk = !!(input && input.unit === step.units.correct); r.parts.push({ name: 'Units', ok: r.unitOk }); }
            r.correct = valueOk && roundOk && (!step.units || r.unitOk);
            r.credit = valueOk ? 1 - (roundOk ? 0 : 0.1) - (step.units && !r.unitOk ? 0.25 : 0) : 0;
          } else {
            const tol = step.tol || { rel: 0.01 };
            valueOk = tol.abs != null ? Math.abs(v - step.answer) <= tol.abs : close(v, step.answer, tol.rel, 1e-12);
            // The key rounded to the student's own precision (at least 2 significant figures) is the right number:
            // 0.36 Pa for 0.356 Pa. It is correct, with a sig-fig note, as an exam would mark it.
            let roundedTo = 0;
            if (!valueOk && tol.abs == null && step.answer !== 0) {
              const sf = M.countSigFigs(input && input.value);
              const isTrap = (step.traps || []).some((t) => t.value != null && Number.isFinite(t.value) && close(v, +t.value.toPrecision(sf ? sf.n : 3), 1e-9, 1e-15));
              if (sf && !sf.ambiguous && sf.n >= 2 && sf.n <= 6 && !isTrap && close(v, +step.answer.toPrecision(sf.n), 1e-9, 1e-15)) { valueOk = true; roundedTo = sf.n; }
            }
            r.parts.push({ name: 'Value', ok: valueOk });
            if (step.units) { r.unitOk = !!(input && input.unit === step.units.correct); r.parts.push({ name: 'Units', ok: r.unitOk }); }
            if (roundedTo && roundedTo < (step.minSig || 3)) { r.sigNote = 'Right, rounded to ' + roundedTo + ' significant figures. Report about 3.'; r.parts.push({ name: 'Sig figs', ok: false, minor: true, note: r.sigNote }); }
            else if (step.sig && valueOk) {
              const sf = M.countSigFigs(input.value);
              if (sf && !sf.ambiguous && sf.n > (step.maxSig || 4)) { r.sigNote = 'Excess significant figures (' + sf.n + '). Report about 3. Exam: −0.1.'; r.parts.push({ name: 'Sig figs', ok: false, minor: true, note: r.sigNote }); }
              else if (sf && !sf.ambiguous && sf.n < (step.minSig || 2)) { r.sigNote = 'Too few significant figures (' + sf.n + '). Report about 3.'; r.parts.push({ name: 'Sig figs', ok: false, minor: true, note: r.sigNote }); }
              else r.parts.push({ name: 'Sig figs', ok: true, minor: true });
            }
            r.correct = valueOk && (!step.units || r.unitOk);
            r.credit = valueOk ? 1 - (step.units && !r.unitOk ? 0.25 : 0) : 0;
          }
          // Right number, wrong level unit (rpm where rad/s belongs): a known error with its own nemesis.
          if (valueOk && step.units && !r.unitOk && step.units.traps && input && input.unit && step.units.traps[input.unit]) {
            r.trap = { id: step.units.traps[input.unit], unit: input.unit };
            r.parts.push({ name: 'Reference', ok: false, note: 'The number is right. The unit is not: ' + input.unit + ' → ' + step.units.correct + '.' });
          }
          if (!valueOk && step.nearNote && Math.abs(v - step.answer) <= Math.max(0.03, 0.05 * Math.abs(step.answer))) r.note = step.nearNote;
          if (!valueOk && step.traps) {
            for (const t of step.traps) {
              if (t.value == null || !Number.isFinite(t.value)) continue;
              const hit = step.db ? Math.abs(v - t.value) <= 0.6 : Math.abs(v - t.value) <= Math.max((step.tol && step.tol.abs) || 0, ((step.tol && step.tol.rel) || 0.01) * Math.abs(t.value), 1e-12);
              if (hit && !(step.db ? Math.abs(t.value - step.answer) <= 0.6 : close(t.value, step.answer, 0.005))) { r.trap = t; break; }
            }
          }
          // A known error wins over method credit: it should still become a nemesis.
          if (!valueOk && !r.trap && ctx && step.ecf) {
            let alt = null;
            try { alt = step.ecf(stepValues(ctx), ctx.inputs); } catch (e) { alt = null; }
            if (alt != null && Number.isFinite(alt)) {
              const tol = step.tol || { rel: 0.01 };
              const ok2 = step.db ? Math.abs(v - alt) <= 0.6 : tol.abs != null ? Math.abs(v - alt) <= Math.max(tol.abs, 0.01 * Math.abs(alt)) : close(v, alt, Math.max(tol.rel || 0.01, 0.01), 1e-12);
              if (ok2) {
                r.ecf = true;
                r.credit = ECF_CREDIT - (step.units && !r.unitOk ? 0.25 : 0);
                r.parts.push({ name: 'Carried forward', ok: true, note: 'An earlier value was wrong, but this step follows correctly from your numbers. Method credit, as on the exam.' });
              }
            }
          }
          // Right number in the wrong box (e.g. sum and max swapped).
          if (!valueOk && !r.trap && !r.ecf && ctx && step.swapWith != null) {
            const o = ctx.steps[step.swapWith];
            if (o && o.kind === 'num' && (o.db ? Math.abs(v - o.answer) <= 0.6 : Math.abs(v - o.answer) <= Math.max((o.tol && o.tol.abs) || 0, 0.01 * Math.abs(o.answer)))) {
              r.swapped = true; r.credit = 0.5;
              r.parts.push({ name: 'Swapped?', ok: false, partial: true, note: 'This is the answer to "' + (o.label || 'another step') + '". Check which box each value goes in.' });
            }
          }
          break;
        }
        case 'expr': {
          const src = input && input.value;
          if (!src || !String(src).trim()) { r.note = 'Empty answer.'; break; }
          if (step.vars && step.vars.length) {
            const eq = M.exprEquiv(src, String(step.answer), step.vars, step);
            if (eq.error) { r.note = eq.error; r.parseError = /Unexpected|Expected|Unknown variable/.test(eq.error); }
            r.correct = eq.ok;
            if (!r.correct && step.traps) for (const t of step.traps) { if (M.exprEquiv(src, String(t.value), step.vars, step).ok) { r.trap = t; break; } }
          } else {
            const v = M.evalExpr(src);
            const a = typeof step.answer === 'number' ? step.answer : M.evalExpr(String(step.answer));
            r.value = v;
            r.correct = close(v, a, step.rel || 1e-4, 1e-9);
            // 0.894 for √(4/5): the right number, rounded. Some courses ask for the exact form, so it earns 0.8, not zero.
            const sf = !r.correct && /^\s*[-−+]?\d*\.\d+\s*$/.test(src) ? M.countSigFigs(src) : null;
            if (sf && sf.n >= 3 && close(v, +a.toPrecision(sf.n), 1e-9, 1e-12)) { r.credit = ECF_CREDIT; r.rounded = true; r.note = 'The right number, rounded. Give the exact form: a root or a fraction.'; }
            if (!r.correct && !r.rounded && step.traps) for (const t of step.traps) { const tv = typeof t.value === 'number' ? t.value : M.tryEval(String(t.value)); if (tv != null && close(v, tv, step.rel || 1e-4, 1e-9)) { r.trap = t; break; } }
          }
          r.parts.push({ name: r.rounded ? 'Exact form' : 'Answer', ok: r.correct, partial: !!r.rounded });
          break;
        }
        case 'eqn': {
          const src = input && input.value;
          if (!src || !String(src).trim()) { r.note = 'Empty answer.'; break; }
          const eq = M.eqnEquiv(src, step.answer, step.vars);
          if (eq.error) { r.note = eq.error; if (eq.parse) r.parseError = true; }
          r.correct = eq.ok;
          if (!r.correct && step.traps) for (const t of step.traps) { if (M.eqnEquiv(src, t.value, step.vars).ok) { r.trap = t; break; } }
          r.parts.push({ name: 'Equation', ok: r.correct });
          break;
        }
        case 'basis': {
          const L = M.parseVecList(input && input.value);
          const ans = step.answer, dim = ans.length;
          const n = dim ? ans[0].length : (step.n || 0);
          const sameSpan = (U, V) => U.length === V.length && (U.length === 0 || (U.every((u) => u.length === n) && M.rankOf(U) === U.length && M.rankOf(U.concat(V)) === V.length));
          if (L.some((u) => u.length !== n) && n) r.note = 'Each vector needs ' + n + ' components.';
          r.correct = sameSpan(L, ans);
          if (!r.correct && L.length !== dim) r.note = (r.note ? r.note + ' ' : '') + 'This space has dimension ' + (L.length > dim ? 'smaller' : 'larger') + ' than the number of vectors you gave.';
          if (!r.correct && step.traps) for (const t of step.traps) { if (sameSpan(L, t.value)) { r.trap = t; break; } }
          r.parts.push({ name: 'Basis', ok: r.correct });
          break;
        }
        case 'solves': {
          const u = M.parseVector(input && input.value);
          const A = step.A, b = step.b;
          r.correct = u.length === A[0].length && A.every((row, i) => Math.abs(row.reduce((s, a, j) => s + a * u[j], 0) - b[i]) < 1e-6);
          if (u.length !== A[0].length) r.note = 'Expected ' + A[0].length + ' components.';
          r.parts.push({ name: 'Satisfies Ax = b', ok: r.correct });
          break;
        }
        case 'vec': {
          const u = M.parseVector(input && input.value);
          const tol = step.rel || 1e-4;
          if (!step.parallel && u.length !== step.answer.length) r.note = 'Expected ' + step.answer.length + ' components.';
          r.correct = step.parallel ? M.parallel(u, step.answer, tol) : M.vecClose(u, step.answer, tol);
          if (!r.correct && step.traps) for (const t of step.traps) { if (step.parallel ? M.parallel(u, t.value, tol) : M.vecClose(u, t.value, tol)) { r.trap = t; break; } }
          r.parts.push({ name: 'Vector', ok: r.correct });
          break;
        }
        case 'mat': {
          const A = M.parseMatrix(input && input.value);
          const B = step.answer;
          r.correct = A.length === B.length && A.every((row, i) => M.vecClose(row, B[i], 1e-4));
          if (!r.correct && step.traps) for (const t of step.traps) { const T = t.value; if (A.length === T.length && A.every((row, i) => M.vecClose(row, T[i], 1e-4))) { r.trap = t; break; } }
          r.parts.push({ name: 'Matrix', ok: r.correct });
          break;
        }
        case 'set': {
          const L = M.parseNumList(input && input.value);
          r.correct = M.setClose(L, step.answer, step.rel || 1e-4);
          if (!r.correct && step.traps) for (const t of step.traps) { if (M.setClose(L, t.value, step.rel || 1e-4)) { r.trap = t; break; } }
          r.parts.push({ name: 'Set', ok: r.correct });
          break;
        }
        case 'pts': {
          const L = M.parsePointList(input && input.value);
          r.correct = M.pointSetClose(L, step.answer, step.rel || 1e-4);
          if (!r.correct && step.traps) for (const t of step.traps) { if (M.pointSetClose(L, t.value, step.rel || 1e-4)) { r.trap = t; break; } }
          r.parts.push({ name: 'Points', ok: r.correct });
          break;
        }
        case 'choice': {
          const i = input && input.choice;
          r.correct = i === step.answer;
          if (!r.correct && step.traps) { const t = step.traps.find((t) => t.value === i); if (t) r.trap = t; }
          r.parts.push({ name: 'Choice', ok: r.correct });
          if (!r.correct && ctx && step.ecf) {
            let alt = null; try { alt = step.ecf(stepValues(ctx)); } catch (e) { alt = null; }
            if (alt != null && alt === i) { r.ecf = true; r.credit = ECF_CREDIT; r.trap = null; r.parts.push({ name: 'Carried forward', ok: true, note: 'This choice follows correctly from your own earlier numbers. Method credit.' }); }
          }
          break;
        }
        case 'tf': {
          const b = input && input.choice;
          const verdictOk = b === step.answer;
          const reasonOk = !!(input && input.reasonOk);
          r.parts.push({ name: 'Verdict', ok: verdictOk });
          r.parts.push({ name: 'Reason', ok: reasonOk, note: reasonOk ? '' : 'A verdict without a valid reason earns half.' });
          r.correct = verdictOk && reasonOk;
          r.credit = verdictOk ? (reasonOk ? 1 : 0.5) : 0;
          if (!verdictOk && step.traps) { const t = step.traps.find((t) => t.value === b); if (t) r.trap = t; }
          break;
        }
        case 'word': { // a term from your own notes (js/notes.js)
          const w = M.wordMatch(input && input.value, step);
          r.correct = w.ok; r.credit = w.ok ? 1 : w.half ? 0.5 : 0; r.parts.push({ name: 'Word', ok: w.ok, partial: !!w.half });
          r.note = w.near ? 'Spelled “' + step.answer + '”.' : w.other ? 'That is another line of your notes: “' + w.other.q + '”' : w.half ? 'A part of it. The whole term counts.' : '';
          break;
        }
        case 'text': {
          const ticks = (input && input.ticks) || [];
          const n = step.ideas.length;
          const need = step.need || Math.max(1, Math.ceil(n * 0.6));
          const got = ticks.filter(Boolean).length;
          r.got = got; r.need = need;
          r.correct = got >= need;
          r.credit = Math.min(1, got / need); // 2 of 3 needed ideas earns 2/3, not zero
          r.parts.push({ name: Math.min(got, need) + ' of ' + need + ' needed', ok: r.correct, partial: !r.correct && got > 0, note: need < n ? 'The question needs ' + need + ' of the ' + n + ' listed ideas. You had ' + got + '.' : '' });
          break;
        }
        default: r.note = 'Unknown step kind';
      }
    } catch (e) {
      r.note = e.message || String(e);
      r.correct = false;
      r.parseError = true;
    }
    // Method credit for exact answers: this line follows from the player's own earlier line.
    if (!r.correct && !r.trap && !r.rounded && !r.parseError && ctx && step.ecf && (step.kind === 'expr' || step.kind === 'vec')) {
      let alt = null; try { alt = step.ecf(null, ctx.inputs); } catch (e) { alt = null; }
      let ok = false;
      try { ok = alt != null && (step.kind === 'expr' ? r.value != null && close(r.value, alt, 1e-4, 1e-9) : (step.parallel ? M.parallel : M.vecClose)(M.parseVector(input.value), alt, 1e-4)); } catch (e) { ok = false; }
      if (ok) { r.ecf = true; r.credit = ECF_CREDIT; r.parts.push({ name: 'Carried forward', ok: true, note: 'An earlier line was wrong, but this one follows correctly from it. Method credit, as on the exam.' }); }
    }
    if (r.credit == null) r.credit = r.correct ? 1 : 0;
    return r;
  }
  M.gradeStep = gradeStep;
  // Fraction of the item earned (0..1): the mean of its steps' credit. Exams give partial credit; so does the game.
  // A step that does not apply ("find the weights" when there are none) is left out of the mean.
  M.itemCredit = (results) => { const rs = results.filter((r) => !r.skip); return rs.length ? rs.reduce((s, r) => s + (r.credit || 0), 0) / rs.length : 0; };
  // A follow-up such as "if so, which eigenvalue?" opens from YOUR verdict, never from the key. Before this, the number of
  // boxes on screen gave the verdict away.
  M.stepOpen = function (steps, inputs, i) {
    const g = steps[i].showIf; if (!g) return true;
    return !!(inputs[g.step] && inputs[g.step].choice === g.value);
  };
  M.gradeItem = function (it, inputs) {
    const ctx = { steps: it.steps, inputs };
    const results = it.steps.map((s, i) => {
      if (s.na) return { kind: s.kind, correct: true, credit: 0, parts: [], skip: true };
      if (!M.stepOpen(it.steps, inputs, i)) return { kind: s.kind, correct: false, credit: 0, missed: true, parts: [{ name: 'Not reached', ok: false, note: 'This part exists, but your verdict skipped it.' }] };
      return gradeStep(s, inputs[i] || {}, ctx);
    });
    const ok = results.every((r) => r.correct);
    return { results, ok, credit: ok ? 1 : M.itemCredit(results) };
  };

  // keyword presence check for concept answers
  M.ideaMentioned = function (text, idea) {
    if (!idea.kw || !idea.kw.length || /\(answered on paper\)/i.test(String(text || ''))) return null; // controller players may answer on paper
    const t = String(text || '').toLowerCase();
    return idea.kw.some((k) => new RegExp(k, 'i').test(t));
  };

  // ---------- Scoring: certainty-based marking (Gardner-Medwin, UCL) ×10 ----------
  // Full marks: +10 / +20 / +30. No marks: 0 / −20 / −60. Partial credit c pays in proportion on every bet:
  // Hunch 10c, Sure 40c − 20, Certain 90c − 60. One wrong unit in a five-part problem no longer costs the whole bet.
  // The question a bet asks is "how much of the credit will I earn?". Honest betting stays the best strategy at the same
  // thresholds: Sure beats Hunch when you expect more than 2/3 of the credit, Certain beats Sure above 4/5.
  // p is the band midpoint used for Brier scores; lo/hi is the band an honest bet implies.
  M.CHIPS = {
    1: { p: 0.5, lo: 0, hi: 2 / 3, name: 'Hunch', win: 10, lose: 0, rule: 'under 2/3 of the credit' },
    2: { p: 0.75, lo: 2 / 3, hi: 0.8, name: 'Sure', win: 20, lose: -20, rule: '2/3 of the credit or more' },
    3: { p: 0.9, lo: 0.8, hi: 1, name: 'Certain', win: 30, lose: -60, rule: '4/5 of the credit or more' },
  };
  M.payout = (chips, credit, assisted) => { const C = M.CHIPS[chips || 1]; const v = credit * C.win + (1 - credit) * C.lose; return assisted && v > 0 ? v * 0.5 : v; };

  // ---------- Persistence ----------
  const KEY = 'margin-of-error.v1', BACKUP_KEY = 'margin-of-error.before-2.0', UNREAD_KEY = 'margin-of-error.unreadable';
  function freshState() {
    return {
      v: 1, created: Date.now(),
      kc: {}, // kcId -> stats
      nemeses: {}, // course:miscId -> nemesis
      bets: [], // {t, course, kc, chips, ok}
      runs: [], // summaries
      log: [], // recent attempts (trimmed)
      unknownErrors: [],
      disputes: [],
      settings: { sound: true, music: true, musicVol: 0.6, sfxVol: 0.8, motion: true, sessionMin: 25 },
      heldOut: {},
      mem: 2, // memory model version
      predictions: {}, // course -> the estimate as it stood when the exam started. Written once.
      reopened: {}, // course -> time you brought back a course whose exams are over
      away: {}, // course -> time you put it away
      waiting: {}, // course -> the dive you left in it when you put it away
      found: {}, // lens -> time you first met it
      reach: {}, // course -> the topic you said you have reached
      examDates: {}, // a course without files -> the exam date you gave it
      depths: {}, // course -> { dives, wins, beacons }
      times: {}, // course -> [{ k, c, s, r }]: seconds solving and reviewing, newest last
      dives: {}, // lesson -> progress: help and unaided wins are stored apart
      traces: [], // { t, kc, kind, p, yes }: did Trace name the slip you really made?
    };
  }
  let S = null;
  M.load = function () {
    let raw = null;
    try { raw = M.spill || localStorage.getItem(KEY); adopt(raw ? JSON.parse(raw) : freshState(), raw); }
    catch (e) { // never let the next save overwrite a record this version could not read
      if (raw) { try { localStorage.setItem(UNREAD_KEY, raw); } catch (e2) { /* quota */ } M.loadError = String((e && e.message) || e); }
      S = freshState(); M.storageBlocked = !raw;
    }
    return S;
  };
  // A window that lost the pen (js/safe.js) must not write. A refused write is never silent.
  M.save = function () { if (M.passive) return; let bad = null; try { localStorage.setItem(KEY, JSON.stringify(S)); try { localStorage.setItem(KEY + '.at', Date.now()); } catch (e) { /* the save itself is in */ } } catch (e) { bad = e; } if (M.safe) M.safe.wrote(bad); };
  M.state = () => S;
  M.resetAll = function () { S = freshState(); M.save(); try { [BACKUP_KEY, UNREAD_KEY].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* storage blocked */ } };
  M.exportJSON = () => JSON.stringify(M.shelf ? Object.assign({}, S, { shelf: M.shelf.snapshot() }) : S, null, 1); // imported courses travel with the save
  // ---------- a save from outside is data, never a page ----------
  // A save can hold an open dive, and its problem is drawn as HTML. A file from somebody else could hide a script there, so only the
  // markup that real problems use comes through (tests/security.js compares the two). Everything else becomes plain text.
  const TAGS = new Set('b i em strong br p div span sub sup table tbody tr th td ul ol li svg g path line polyline polygon circle ellipse rect text'.split(' '));
  const ATTR = /^(class|style|role|aria-label|aria-hidden|colspan|rowspan|viewBox|transform|d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|fill|stroke|stroke-width|stroke-dasharray|text-anchor)$/;
  const okAttr = (k, v) => ATTR.test(k) && (k === 'aria-label' || !/url|position|[\\@]/i.test(v));
  const VEC = /^<[a-z]\w*,[\w ,.-]*>/i; // "<f_x, f_y>" is a vector. With the comma it can be no tag that a browser knows
  M.safeHtml = (s) => (/<[a-z!/?]/i.test(s) ? s.replace(/<(\/?)([a-z]+)((?:\s+[a-z][a-z0-9-]*="[^"<>]*")*)\s*(\/?)>|<(?=[a-z!/?])/gi, (m, end, tag, at, x, i) => { // "4 m < 7 m" stays as it is: a problem is compared with its saved text
    if (!tag && VEC.test(s.slice(i, i + 200))) return m; if (!tag || !TAGS.has(tag) || (end && at)) return m === '<' ? '&lt;' : '&lt;' + m.slice(1);
    return [...at.matchAll(/([a-z][a-z0-9-]*)="([^"<>]*)"/gi)].every(([, k, v]) => okAttr(k, v)) ? m : '&lt;' + m.slice(1);
  }) : s);
  const count = (o, ks) => ks.forEach((k) => { if (o && o[k] != null && typeof o[k] !== 'number') o[k] = +o[k] || 0; });
  M.tame = function (o) {
    const walk = (x) => Object.keys(x).forEach((k) => { if (k === '__proto__') delete x[k]; else if (k === 'inputs') return; else if (typeof x[k] === 'string') x[k] = M.safeHtml(x[k]); else if (x[k] && typeof x[k] === 'object') walk(x[k]); }); // inputs: what you typed yourself. It is escaped where it is shown
    walk(o); if (o.prog && typeof o.prog === 'object') count(o.prog, ['xp']);
    const W = o.waiting; if (W && typeof W === 'object') Object.keys(W).forEach((c) => {
      const r = W[c], d = r && r.d; if (!r || typeof r !== 'object' || !/^[a-z]{1,12}$/.test(r.mode) || (d && !/^[\w-]{1,60}$/.test(d.topic))) { delete W[c]; return; }
      count(r, ['target', 'index', 'insight', 'started']); if (d) count(d, ['max', 'lamps', 'at', 'col']); if (r.cur && r.cur.item) count(r.cur.item, ['points']);
    });
    return o;
  };
  M.importJSON = function (txt) { const o = JSON.parse(txt); if (!o || typeof o !== 'object' || !o.kc) throw new Error('Not a Margin of Error save'); const sh = o.shelf; delete o.shelf; M.tame(o); if (sh && M.shelf) M.shelf.restore(sh); const keep = S; try { adopt(o, txt); } catch (e) { S = keep; throw e; } M.save(); }; // a bad file leaves your current progress alone
  M.useMemoryState = function () { S = freshState(); return S; }; // tests
  // Take in a save of any age. An older save is copied aside untouched before anything is upgraded.
  function adopt(o, raw) {
    const old = !o.mem;
    if (old && raw && o.bets && o.bets.length) { try { if (!localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, raw); } catch (e) { /* quota */ } }
    S = Object.assign(freshState(), o);
    S.settings = Object.assign(freshState().settings, o.settings || {});
    ['bets', 'runs', 'log', 'unknownErrors', 'disputes', 'traces'].forEach((k) => { if (!Array.isArray(S[k])) S[k] = []; });
    ['kc', 'nemeses', 'predictions', 'reopened', 'times', 'dives', 'reach', 'depths', 'away', 'waiting', 'found', 'examDates'].forEach((k) => { if (!S[k] || typeof S[k] !== 'object') S[k] = {}; });
    // In an earlier version a finished course that you chose stayed on home, and only the time of that choice was kept. It is a course you brought back.
    { const s = S.settings, c = s.course, t = +s.coursePicked; if (t && packs[c] && past(c, t) && !S.away[c]) S.reopened[c] = S.reopened[c] || t; delete s.coursePicked; }
    if (old) upgrade();
    M.freezePredictions();
  }

  // ---------- Memory model ----------
  // Two separate questions: how well do you do this skill (accuracy), and how long will it last (stability, in days)?
  // Accuracy: your recent credit on the skill, pulled toward your course average while there are few attempts.
  // Stability: the FSRS-4.5 forgetting curve and default weights, the open scheduler used by Anki
  // (github.com/open-spaced-repetition). Recall is 90 % after S days. A win right after another win barely moves S; a win
  // after a real gap multiplies it. The weights come from flashcards, not from multi-step problems: an assumption.
  const DELAY = 3 * HOUR, NIGHT = 18 * HOUR, DAY = 24 * HOUR;
  const FS = { first: 3.7145, miss: 0.4872, grow: Math.exp(1.6474) * (11 - 5), b: 0.1367, c: 1.0461, la: 2.1072 * Math.pow(5, -0.0793), lb: 0.3246, lc: 1.587, max: 365 };
  const FADE = 0.85, PRIOR_N = 4, PRIOR_P = 0.6
  M.recallAt = (days, S0) => Math.pow(1 + (19 / 81) * Math.max(0, days) / S0, -0.5);
  function kcState(id) {
    if (!S.kc[id]) S.kc[id] = { n: 0, ok: 0, a: 0, w: 0, S: 0, wins: 0, sp: 0, nt: 0, last: 0, lastOk: 0, delayedOk: false, novelOk: false, lastCorrect: false, surfaces: [], okSurfaces: [], hist: [] };
    return S.kc[id];
  }
  M.kcState = kcState;
  M.measured = (id) => !!(S.kc[id] && S.kc[id].n);
  // Your average in a course: the starting guess for a skill with little evidence.
  M.coursePrior = function (course) {
    let a = PRIOR_P * PRIOR_N, w = PRIOR_N;
    packs[course].kcs.forEach((x) => { const k = S.kc[x.id]; if (k && k.n) { a += k.a || 0; w += k.w || 0; } });
    return a / w;
  };
  M.recall = function (id, now) { const k = S.kc[id]; return k && k.n && k.S ? M.recallAt(((now || Date.now()) - k.last) / DAY, k.S) : 0; };
  // The share of the credit you would earn on this skill now. 0 for a skill nobody has measured: check M.measured first.
  M.mastery = function (id, now) {
    const k = S.kc[id];
    if (!k || !k.n) return 0;
    const acc = ((k.a || 0) + M.coursePrior(id.split('.')[0]) * PRIOR_N) / ((k.w || 0) + PRIOR_N);
    return acc * M.recall(id, now);
  };
  // Some skills have only one kind of problem, so "win on a second kind" could never happen and the skill could never be
  // proven. Those ask for one more overnight win instead.
  M.kindsOf = function (id) {
    if (!kinds[id]) { const s = new Set(); for (let i = 0; i < 80 && s.size < 2; i++) s.add(M.makeItem(id, i * 31 + 7).surface); kinds[id] = s.size; }
    return kinds[id];
  };
  // What "proven" needs, as a list the skill panel can show.
  M.proofOf = function (id, now) {
    const k = S.kc[id] || {}, one = M.kindsOf(id) < 2, R = M.recall(id, now);
    return [
      { ok: (k.nt || 0) >= 1 && (k.sp || 0) >= 2, label: 'Two wins after a gap, one of them overnight', now: Math.min(2, k.sp || 0) + ' of 2' },
      one ? { ok: (k.nt || 0) >= 2, label: 'A second overnight win (this skill has one kind of problem)', now: Math.min(2, k.nt || 0) + ' of 2' }
        : { ok: !!k.novelOk, label: 'A win on a second kind of problem', now: '' },
      { ok: !!k.lastCorrect, label: 'Your latest attempt fully right, with no hint', now: '' },
      { ok: R >= 0.8, label: 'Still fresh: at least 80 % chance you remember it', now: k.n ? Math.round(R * 100) + ' % now' : '' },
    ];
  };
  M.tileState = function (id, now) {
    const k = S.kc[id];
    if (!k || !k.n) return 'fog';
    const R = M.recall(id, now);
    if (k.lastCorrect && R >= 0.8 && M.proofOf(id, now).every((x) => x.ok)) return 'proven';
    if (k.lastCorrect && R >= 0.7 && k.wins >= 2 && k.sp >= 1) return 'solid';
    if (k.wins >= 1 && (k.lastCorrect || k.a / Math.max(1e-9, k.w) >= 0.5)) return 'fragile';
    return 'seen';
  };
  // One attempt. Only a full, unaided answer is a win. The gap is counted from your last look at the skill, right or wrong:
  // solving a problem minutes after you read its solution is not spaced recall.
  function learn(k, ev) {
    const now = ev.now, gap = k.n ? now - k.last : 0, win = ev.credit >= 0.999 && !ev.assisted && !ev.revealed;
    const cr = ev.revealed ? 0 : ev.assisted ? ev.credit * 0.5 : ev.credit;
    const out = { win, gapH: gap / HOUR, delayed: k.n > 0 && gap >= DELAY, cold: !k.n };
    k.a = (k.a || 0) * FADE + cr; k.w = (k.w || 0) * FADE + 1;
    if (!k.S) k.S = win ? FS.first : FS.miss;
    else {
      const R = M.recallAt(gap / DAY, k.S);
      if (win) k.S = Math.min(FS.max, k.S * (1 + FS.grow * Math.pow(k.S, -FS.b) * (Math.exp(FS.c * (1 - R)) - 1)));
      else k.S = Math.max(0.3, Math.min(k.S, FS.la * (Math.pow(k.S + 1, FS.lb) - 1) * Math.exp(FS.lc * (1 - R))));
    }
    if (win) { k.wins = (k.wins || 0) + 1; if (out.delayed) { k.sp = (k.sp || 0) + 1; k.delayedOk = true; if (gap >= NIGHT) k.nt = (k.nt || 0) + 1; } }
    k.lastCorrect = win; k.last = now;
    return out;
  }
  // evidence: {correct, credit, assisted, revealed, surface, now}
  M.recordAttempt = function (kcId, ev) {
    const now = ev.now || Date.now();
    M.freezePredictions(now); // before this answer can change what the model said at exam time
    const k = kcState(kcId), credit = ev.credit != null ? ev.credit : ev.correct ? 1 : 0;
    const r = learn(k, { now, credit, assisted: ev.assisted, revealed: ev.revealed });
    const novel = r.win && k.okSurfaces.length > 0 && !k.okSurfaces.includes(ev.surface);
    k.n++;
    if (ev.correct && !ev.revealed) k.ok++;
    if (r.win) { if (novel) k.novelOk = true; k.lastOk = now; if (!k.okSurfaces.includes(ev.surface)) k.okSurfaces.push(ev.surface); }
    if (!k.surfaces.includes(ev.surface)) k.surfaces.push(ev.surface);
    k.hist.push(ev.correct ? 1 : 0); if (k.hist.length > 12) k.hist.shift();
    delete k.again; if (ev.blank) { k.blanks = (k.blanks || 0) + 1; k.again = now + NIGHT; } // a blank books one retry after a night
    const rested = settleRest(kcId, k, r, ev, now);
    if (r.win) (USES[kcId] || []).forEach((id) => { const u = S.kc[id]; if (u && u.n && u.lastCorrect && u.last < now) u.last += (now - u.last) / 2; }); // solving the big problem used the small skill: half a refresh, never a win
    return { delayed: r.delayed, novel, gapH: r.gapH, cold: r.cold, win: r.win, rested };
  };
  // ---------- Rest: a skill you have shown twice after a gap leaves the rotation ----------
  // It comes back once a month for one check, and always at least three days before the exam. Any miss ends the rest.
  const REST = 30 * DAY;
  const USES = { 'math220.pvf': ['math220.gj'], 'math220.nulcol': ['math220.gj', 'math220.pvf'], 'math220.inverse': ['math220.gj'], 'math220.projW': ['math220.proj'], 'math220.gs': ['math220.proj'], 'math220.diag': ['math220.eigen'] };
  function restUntil(id, now) { const t = M.examTime(id.split('.')[0]) - 3 * DAY; return t > now ? Math.min(now + REST, t) : M.courseStatus(id.split('.')[0], now) === 'ahead' ? 0 : now + REST; }
  function settleRest(id, k, r, ev, now) {
    if (!r.win) { delete k.restTo; return false; }
    if (!ev.hard && !((k.sp || 0) >= 2 && (k.nt || 0) >= 1 && r.delayed)) return false;
    const t = restUntil(id, now); if (t <= now) return false;
    k.restTo = t; return true;
  }
  M.restingSkill = (id, now) => { const k = S.kc[id]; return !!(k && k.restTo && k.restTo > (now || Date.now())); };
  // "Too easy": one harder version. More parts, a kind of problem you have not won yet. Pass it and the skill rests.
  M.hardItem = function (kcId) {
    const k = S.kc[kcId], won = (k && k.okSurfaces) || []; let best = null, top = -1;
    for (let i = 0; i < 60; i++) { const it = M.makeItem(kcId, null), v = it.steps.filter((x) => !x.na).length + it.points / 4 + (won.includes(it.surface) ? 0 : 4) + (it.cat === 'L' ? 2 : 0); if (v > top) { best = it; top = v; } }
    return best;
  };

  // Readiness keeps two things apart that used to be one number: how well you do on what has been measured (known), and how
  // much of the exam has been measured at all (coverage). Not practised does not mean not known.
  M.courseReadiness = function (course, now) {
    const p = packs[course]; if (!p) return { known: null, mean: 0, lo: 0, hi: 0, coverage: 0, enough: false, left: 0 };
    let W = 0, sum = 0, seen = 0, left = 0;
    p.kcs.forEach((k) => { if (k.disabled || !M.inScope(k.id, now)) return; W += k.weight; if (M.measured(k.id)) { sum += k.weight * M.mastery(k.id, now); seen += k.weight; } else left++; });
    const coverage = W ? seen / W : 0, known = seen ? sum / seen : null;
    // The range: unmeasured topics earn somewhere between half of what the measured ones earn and the same, and a
    // ten-item exam moves about 10 points by luck alone.
    const lo = known == null ? 0 : known * (coverage + 0.5 * (1 - coverage)) - 0.1, hi = known == null ? 1 : known + 0.1;
    return { known, mean: (known || 0) * coverage, coverage, left, enough: coverage >= 0.5, lo: Math.max(0, lo), hi: Math.min(1, hi) };
  };

  // ---------- Predictions: what the model said when each exam began ----------
  // Written once, at the first moment the app runs after an exam starts and before any later answer counts.
  M.freezePredictions = function (now) {
    now = now || Date.now(); S.predictions = S.predictions || {};
    packOrder.forEach((id) => {
     M.examsOf(id).filter((x) => x.at <= now).forEach((past) => { // in order, so that an exam you never opened the app after is not skipped
      const t = past.at, had = S.predictions[id];
      if (S.created > t || (had && had.t >= t)) return;
      if (had) (S.sealedBefore = S.sealedBefore || []).push(Object.assign({ course: id }, had)); // an earlier exam of the same course stays on record
      const last = Math.max(0, ...packs[id].kcs.map((k) => (S.kc[k.id] && S.kc[k.id].last) || 0));
      if (!last) { S.predictions[id] = { t, none: true }; return; }
      if (last > t) { S.predictions[id] = { t, unknown: true }; return; }
      const r = M.courseReadiness(id, t);
      S.predictions[id] = { t, name: past.name, model: 2, lo: r.lo, hi: r.hi, coverage: r.coverage, enough: r.enough };
     });
    });
  };
  // The readiness formula of version 1, kept only to seal what that version said about exams it was used for.
  function readinessV1(course, t) {
    let W = 0, sum = 0, seen = 0;
    packs[course].kcs.forEach((x) => {
      const k = S.kc[x.id]; W += x.weight; if (!k || !k.n) return;
      seen += x.weight; sum += x.weight * (k.strength || 0) * (0.45 + 0.55 * Math.pow(2, -Math.max(0, t - k.last) / HOUR / (k.half || 12)));
    });
    const mean = sum / W, coverage = seen / W, sp = 0.06 + 0.18 * (1 - coverage);
    return { lo: Math.max(0, mean - sp), hi: Math.min(1, mean + sp), coverage };
  }
  // Rebuild accuracy and stability for every skill from the saved list of answers, up to time t.
  function replayBets(t) {
    const by = {};
    S.bets.slice().sort((a, b) => a.t - b.t).forEach((b) => { if (b.t > t) return; const k = by[b.kc] = by[b.kc] || { n: 0 }; learn(k, { now: b.t, credit: +b.ok }); k.n++; });
    return by;
  }
  function upgrade() {
    const now = Date.now(), real = S.kc, dated = new Set(S.bets.map((b) => b.kc));
    // 1. Seal what version 1 said about each past exam. If you practised after the exam, that number is gone: say so.
    //    Beside it, what this version would have said from the answers you had given by then.
    packOrder.forEach((id) => {
      const t = M.examTime(id); if (t > now) return;
      const ks = packs[id].kcs.map((k) => real[k.id]).filter((k) => k && k.n); if (!ks.length) return;
      const later = ks.some((k) => k.last > t), pr = S.predictions[id] = later ? { t, unknown: true } : Object.assign({ t, model: 1 }, readinessV1(id, t));
      S.kc = replayBets(t); const r = M.courseReadiness(id, t); S.kc = real;
      if (r.known != null) pr.rebuilt = { lo: r.lo, hi: r.hi, coverage: r.coverage, enough: r.enough };
    });
    // 2. Give every skill the new memory fields. A skill with no dated answers keeps what its totals show.
    const mem = replayBets(Infinity);
    Object.entries(real).forEach(([id, k]) => {
      const m = dated.has(id) && mem[id];
      if (m) { ['a', 'w', 'S'].forEach((f) => { k[f] = m[f]; }); k.wins = m.wins || 0; k.sp = Math.max(m.sp || 0, k.delayedOk ? 1 : 0); k.nt = m.nt || 0; }
      else { const h = k.hist || []; k.a = 0; k.w = 0; h.forEach((v) => { k.a = k.a * FADE + v; k.w = k.w * FADE + 1; }); k.S = Math.max(FS.miss, Math.min(FS.max, (k.half || 12) / 24)); k.wins = k.ok || 0; k.sp = k.delayedOk ? 1 : 0; k.nt = 0; }
    });
    Object.values(S.nemeses).forEach((n) => { if (n.status === 'defeated' && !n.checkAt) n.checkAt = (n.defeatedAt || now) + WEEK; });
    S.mem = 2;
  }

  // ---------- Calibration ----------
  // ok is the credit earned, 0 to 1, for every bet. r: 2 marks answers paid in proportion: before that, a partly right Sure
  // or Certain answer was stored as 0.
  M.recordBet = function (course, kc, chips, ok) { S.bets.push({ t: Date.now(), course, kc, chips, ok: typeof ok === 'number' ? Math.round(Math.max(0, Math.min(1, ok)) * 100) / 100 : ok ? 1 : 0, r: 2 }); if (S.bets.length > 4000) S.bets.splice(0, 500); };
  M.brier = function (bets) {
    if (!bets.length) return null;
    return bets.reduce((s, b) => s + Math.pow(M.CHIPS[b.chips].p - b.ok, 2), 0) / bets.length;
  };
  M.calibrationTable = function (bets) {
    return [1, 2, 3].map((c) => { const bs = bets.filter((b) => b.chips === c); return { chips: c, n: bs.length, acc: bs.length ? bs.reduce((s, b) => s + b.ok, 0) / bs.length : null, p: M.CHIPS[c].p }; });
  };

  // ---------- Nemeses ----------
  // For a term, not for a weekend: the first hit after 3 h, the second after a night, and a week after the kill one silent
  // check. Pass it and the mask is sealed for good. In the last two days before an exam a night is not always left: 3 h.
  const WEEK = 7 * DAY;
  M.nemesisKey = (course, id) => course + ':' + id;
  M.nemGap = function (n, now) { const left = M.examTime(n.course) - (now || Date.now()); return n.hp < n.maxHp && !(left > 0 && left < 2 * DAY) ? NIGHT : DELAY; };
  // A course that is put away does not hunt you. Its nemeses rest until you bring the course back.
  M.retired = (n, now) => !packs[n.course] || M.away(n.course, now);
  M.spawnOrFeedNemesis = function (course, miscId, kcId, surface) {
    const key = M.nemesisKey(course, miscId);
    const now = Date.now();
    let n = S.nemeses[key];
    if (M.away(course, now)) return { nemesis: n || null, event: 'retired' };
    let event;
    if (!n || n.status === 'defeated') {
      const reborn = !!n;
      n = S.nemeses[key] = { key, course, id: miscId, kc: kcId, surface, born: now, captures: (n ? n.captures : 0) + 1, hp: 2, maxHp: 2, wounds: [], status: 'lurking', last: now, due: now + DELAY, reborn };
      event = reborn ? 'reborn' : 'spawn';
    } else {
      n.captures++; n.hp = n.maxHp; n.wounds = []; n.last = now; n.due = now + DELAY; n.status = 'lurking'; n.surface = surface;
      event = 'feed';
    }
    return { nemesis: n, event };
  };
  // Is there a second kind of problem where this nemesis can strike? If not, it cannot demand one.
  function hasDisguise(n) {
    if (disguises[n.key] == null) {
      const tag = /^tag:/.test(n.id), s = new Set();
      M.lairKcs(n).forEach((id) => { for (let i = 0; i < 60 && s.size < 2; i++) { const it = M.makeItem(id, i * 31 + 7); if (tag || M.itemTraps(it).has(n.id)) s.add(it.surface); } });
      disguises[n.key] = s.size > 1;
    }
    return disguises[n.key];
  }
  // You answered fully, with no help, an item where this error was possible.
  // hidden: the item was not announced as an ambush. A hidden win counts only if it would count anyway;
  // otherwise nothing changes (a normal problem never resets a nemesis's timer).
  M.woundNemesis = function (key, surface, hidden) {
    const n = S.nemeses[key]; if (!n || n.status === 'defeated') return null;
    const now = Date.now(), need = M.nemGap(n, now);
    const gapOk = now - n.last >= need;
    const needNovel = n.hp === 1 && n.wounds.length > 0 && hasDisguise(n);
    const novelOk = surface !== n.surface || n.wounds.some((w) => w.surface !== surface);
    if (hidden && (!gapOk || (needNovel && !novelOk))) return null;
    if (!gapOk) { n.lastParry = now; return { nemesis: n, event: 'parry', wait: n.last + need - now }; }
    if (needNovel && !novelOk) return { nemesis: n, event: 'parry-surface' }; // the clock does not restart: the next problem in another disguise counts
    n.hp--; n.wounds.push({ t: now, surface }); n.last = now;
    if (n.hp <= 0) { n.status = 'defeated'; n.defeatedAt = now; n.checkAt = now + WEEK; delete n.sealed; return { nemesis: n, event: 'defeat' }; }
    n.status = 'wounded'; n.due = now + M.nemGap(n, now);
    return { nemesis: n, event: 'wound' };
  };
  // A week after the kill: you met the error again with no warning and did not make it.
  M.sealNemesis = function (key) {
    const n = S.nemeses[key], now = Date.now();
    if (!n || n.status !== 'defeated' || n.sealed || now < (n.checkAt || Infinity)) return null;
    n.sealed = now; return { nemesis: n, event: 'seal' };
  };
  // The skills where a nemesis can actually strike: an item there carries its trap answer. A misconception's kcs
  // list is wider (it says where the idea lives); an ambush on a skill without the trap could never be lost or feel fair.
  M.lairKcs = function (n) {
    const p = packs[n.course]; if (!p) return [];
    const m = p.misconceptions[n.id];
    const all = (m && m.kcs && m.kcs.length ? m.kcs : [n.kc]).filter((id) => p.kcIndex[id]);
    if (/^tag:/.test(n.id) || !m) return all; // a named nemesis has no trap: any solve of its skill counts
    const ck = n.course + ':' + n.id;
    if (!lairCache[ck]) lairCache[ck] = all.filter((id) => { for (let i = 0; i < 120; i++) if (M.itemTraps(M.makeItem(id, i * 7919 + 13)).has(n.id)) return true; return false; });
    return lairCache[ck];
  };
  M.activeNemeses = function (course, now) {
    const l = Object.values(S.nemeses).filter((n) => n.status !== 'defeated' && (!course || n.course === course) && !M.retired(n, now));
    l.forEach((n) => { n.due = n.last + M.nemGap(n, now); }); // due always means "a win would count", also after an upgrade or as an exam gets near
    return l;
  };
  M.dueNemeses = function (course, now) { now = now || Date.now(); return M.activeNemeses(course, now).filter((n) => n.due <= now); };
  M.retiredNemeses = function (course, now) { return Object.values(S.nemeses).filter((n) => n.status !== 'defeated' && (!course || n.course === course) && M.retired(n, now)); };

  // ---------- Trace: what you said about each proposed slip ----------
  // The same slip confirmed on a second problem of a skill is no longer a guess, and becomes a nemesis. One "yes" is not enough.
  M.recordTrace = function (kcId, seed, kind, p, yes) {
    const twice = yes && S.traces.some((x) => x.yes && x.kc === kcId && x.kind === kind && x.seed !== seed);
    S.traces.push({ t: Date.now(), kc: kcId, seed, kind, p: Math.round(p * 100) / 100, yes: !!yes }); if (S.traces.length > 400) S.traces.shift();
    return twice;
  };
  M.traceScore = () => { const by = {}; S.traces.forEach((x) => { by[x.kc + x.seed] = by[x.kc + x.seed] || x.yes; }); const l = Object.values(by); return { n: l.length, yes: l.filter(Boolean).length }; };

  // ---------- Scheduler ----------
  M.AMBUSH_MAX = 4;
  // Ambush stakes, separate from the bet. They depend only on the outcome, never on chips, so the bet stays a proper scoring rule.
  M.BOUNTY = { wound: 25, defeat: 50, steal: -25, seal: 40 };
  // priority = weight × (1 − mastery) × fog boost × recency + blueprint + nemesis
  M.pickNext = function (course, ctx) {
    const p = packs[course];
    const now = Date.now();
    const recent = ctx.recent || [];
    const lastKc = recent[recent.length - 1];
    const lastFam = lastKc && M.getKC(lastKc) && M.getKC(lastKc).family;
    // Nemesis ambush first, if due and not yet faced this run
    const due = M.dueNemeses(course, now).filter((n) => !(ctx.facedNemeses || []).includes(n.key));
    // Ambushes are events, not the run: at most one in any 3 items and AMBUSH_MAX per run.
    const sinceLast = (ctx.index || 0) - (ctx.lastAmbushAt == null ? -99 : ctx.lastAmbushAt);
    if (!ctx.noAmbush && due.length && sinceLast >= 3 && (ctx.ambushes || 0) < M.AMBUSH_MAX) {
      const n = due.sort((a, b) => a.due - b.due)[0];
      const kcs = M.lairKcs(n);
      if (kcs.length) {
        const kc = kcs[Math.floor(Math.random() * kcs.length)];
        return { kc, nemesis: n.key, armed: n.id };
      }
    }
    // One silent check per run: an error you beat a week ago, on a normal-looking problem. Nothing announces it.
    if (!ctx.noAmbush && !ctx.checked && (ctx.index || 0) >= 2 && !M.away(course, now)) {
      const q = Object.values(S.nemeses).find((n) => n.course === course && n.status === 'defeated' && !n.sealed && now >= (n.checkAt || Infinity) && M.lairKcs(n).length);
      if (q) { const kcs = M.lairKcs(q); return { kc: kcs[Math.floor(Math.random() * kcs.length)], armed: q.id, quiet: q.key }; }
    }
    const filter = ctx.filter || (() => true);
    let cands = p.kcs.filter((k) => filter(k) && !k.disabled);
    if (!ctx.filter && p.made) { const deep = M.reach(course, now), near = cands.filter((k) => deep.has(k.topic)); if (near.length >= 3) cands = near; }
    if (!ctx.filter) { const awake = cands.filter((k) => !M.restingSkill(k.id, now)); if (awake.length >= Math.min(4, cands.length)) cands = awake; } // rested skills stay out, unless almost nothing is left
    // blueprint balance
    const bp = p.blueprint || null;
    const catCount = { C: 0, S: 0, L: 0 };
    (ctx.cats || []).forEach((c) => { catCount[c] = (catCount[c] || 0) + 1; });
    const total = (ctx.cats || []).length || 1;
    const scored = cands.map((k) => {
      const m = M.mastery(k.id, now);
      const st = S.kc[k.id];
      let pr = k.weight * (1 - m) + 0.08;
      if (!M.inScope(k.id, now)) pr *= 0.35; // not on the next exam: keep it warm, no more
      if (!st || !st.n) pr *= 1.35;
      if (M.tileState(k.id, now) === 'proven') pr *= 0.15;
      if (st && st.again && st.again <= now) pr *= 3; // you drew a blank here, and a night has passed
      const idx = recent.lastIndexOf(k.id);
      if (idx >= 0) { const ago = recent.length - idx; pr *= ago <= 2 ? 0.02 : ago <= 5 ? 0.3 : 0.7; }
      if (lastFam && k.family === lastFam && k.id !== lastKc) pr *= 1.25; // interleave look-alikes
      if (bp) {
        const cat = k.cat || 'S';
        const want = bp[cat] || 0;
        const have = (catCount[cat] || 0) / total;
        pr *= 1 + Math.max(-0.6, Math.min(1.2, (want - have) * 3));
      }
      // nemesis-linked KC gets a small bump even when not due
      return { k, pr: Math.max(0.0001, pr) };
    });
    // softmax-ish sampling among top candidates
    scored.sort((a, b) => b.pr - a.pr);
    const top = scored.slice(0, Math.max(3, Math.ceil(scored.length * 0.35)));
    const sum = top.reduce((s, x) => s + x.pr * x.pr, 0);
    let r = Math.random() * sum;
    for (const x of top) { r -= x.pr * x.pr; if (r <= 0) return { kc: x.k.id }; }
    return { kc: top[0].k.id };
  };

  // ---------- Exams ----------
  // A course has one exam (exam: a date) or several over a term (exams: [{ name, at, weight, units }], in order of time).
  // examTime is the one that matters now: running or next, else the last. A course without any date returns Infinity.
  const LIVE = 3 * HOUR; // an exam counts as running for 3 h after it starts
  M.examsOf = function (course) {
    const p = packs[course]; if (!p) return [];
    const mine = !p.made && S && S.examDates && +S.examDates[course];
    return mine ? [{ name: 'Exam', at: mine }] : p.exams ? p.exams : p.exam ? [{ name: 'Final exam', at: new Date(p.exam).getTime() }] : [];
  };
  M.examNow = (course, now) => { const l = M.examsOf(course); now = now || Date.now(); return l.find((x) => x.at > now - LIVE) || l[l.length - 1] || null; };
  M.examTime = (course, now) => { const e = M.examNow(course, now); return e ? e.at : Infinity; };
  // A course is on, or it is put away. That is the one switch for off, finished and archived. The calendar puts a course away when its last
  // exam is over, you do it whenever you like, and only you bring it back. Nothing is deleted.
  // ahead → live → finished, open (its exams are over and it is still on), or away (put away by you).
  const past = (course, now) => now - M.examTime(course, now) >= LIVE;
  M.courseStatus = function (course, now) {
    now = now || Date.now(); if (!packs[course]) return 'finished'; if (S && S.away && S.away[course]) return 'away';
    if (!past(course, now)) return M.examTime(course, now) > now ? 'ahead' : 'live';
    return (S && S.reopened && S.reopened[course]) || packs[course].until > now ? 'open' : 'finished'; // until: the end of its term. An exam without a date may still come
  };
  M.away = (course, now) => !!(S && S.away && S.away[course]) || (!!packs[course] && M.courseStatus(course, now) === 'finished');
  M.setAway = function (course, away) {
    const now = Date.now(); delete S.away[course]; delete S.reopened[course];
    if (!away && past(course, now)) S.reopened[course] = now; if (away && !M.away(course, now)) S.away[course] = now;
  };
  M.allAway = (now) => packOrder.length > 0 && packOrder.every((id) => M.away(id, now));
  M.termOver = (now) => packOrder.length > 0 && packOrder.every((id) => past(id, now || Date.now()));
  M.nextExam = function (now) {
    now = now || Date.now();
    return packOrder.filter((id) => M.examTime(id, now) > now - 2 * HOUR && !M.away(id, now)).sort((a, b) => { const x = M.examTime(a, now), y = M.examTime(b, now); return x === y ? 0 : x - y; }).map((id) => packs[id])[0];
  };
  // Is a skill on the next exam? An exam without a list of units covers everything.
  M.inScope = function (id, now) { const k = M.getKC(id), e = k && M.examNow(k.course, now); return !(e && e.units && e.units.length && !e.units.includes(k.topic)); };

  // ---------- How far down a live course is open ----------
  // A term goes in order. In week 2 nobody should meet week 12. A topic opens when most of the topic above it has been tried,
  // when you have solved something in it, when it is on an exam list, or when you say that you are already there (S.reach).
  // Only for courses built from units; a course made by hand (js/packs/math220.js) stays fully open.
  M.reach = function (course, now) {
    const p = packs[course], ts = [...new Set(p.kcs.map((k) => k.topic))]; if (!p.made) return new Set(ts);
    const ks = (t) => p.kcs.filter((k) => k.topic === t && !k.disabled), e = M.examNow(course, now), out = new Set(); let open = true, n = 0;
    const said = S && S.reach ? ts.indexOf(S.reach[course]) : -1;
    ts.forEach((t, i) => {
      const l = ks(t), tried = l.filter((k) => M.measured(k.id)).length;
      if (open || i <= said || tried || (e && e.units && e.units.includes(t))) { out.add(t); n += l.length; }
      if (open && n >= 4 && tried < Math.ceil(l.length * 0.6)) open = false;
    });
    return out;
  };

  // ---------- Mock exams: the blueprint is a share of POINTS ----------
  // Counting items gave long problems 60 % of a mock against a blueprint of 40 %, because they carry more points.
  const CAT_PTS = { C: 3, S: 4, L: 8 };
  M.mockCounts = function (p) {
    const bp = p.blueprint || { C: 0.34, S: 0.33, L: 0.33 }, n = p.boss ? p.boss.n : 10;
    const cats = ['C', 'S', 'L'].filter((c) => bp[c] > 0 && p.kcs.some((k) => (k.cat || 'S') === c && !k.disabled));
    const raw = cats.map((c) => bp[c] / CAT_PTS[c]), tot = raw.reduce((a, b) => a + b, 0);
    const want = raw.map((x) => Math.max(1, (x / tot) * n)), out = want.map(Math.floor);
    while (out.reduce((a, b) => a + b, 0) < n) { let j = 0; want.forEach((w, i) => { if (w - out[i] > want[j] - out[j]) j = i; }); out[j]++; }
    while (out.reduce((a, b) => a + b, 0) > n) { let j = 0; out.forEach((o, i) => { if (o > out[j]) j = i; }); out[j]--; }
    return Object.fromEntries(cats.map((c, i) => [c, out[i]]));
  };
  // Rescale item points so the exam totals 100 and each category carries exactly its blueprint share.
  M.weighMock = function (p, items) {
    const bp = p.blueprint || { C: 0.34, S: 0.33, L: 0.33 }, sum = {}; let share = 0;
    items.forEach((it) => { sum[it.cat] = (sum[it.cat] || 0) + it.points; });
    Object.keys(sum).forEach((c) => { share += bp[c] || 0; });
    items.forEach((it) => { it.points = share ? (100 * (bp[it.cat] || 0) / share) * (it.points / sum[it.cat]) : it.points; });
  };

  // ---------- Time: how long one problem really takes you ----------
  M.recordTime = function (course, kc, cat, solve, review) {
    if (!(solve > 0)) return;
    S.times = S.times || {}; const l = S.times[course] = S.times[course] || [];
    l.push({ k: kc, c: cat, s: Math.round(solve / 1000), r: Math.round((review || 0) / 1000) }); if (l.length > 120) l.shift();
  };
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // Problems that fit in a session. Measured screen time first; else the clock time of your past runs; else 15.
  M.sessionPlan = function (course, want) {
    const mins = want || S.settings.sessionMin || 25, t = (S.times && S.times[course]) || [];
    const rs = S.runs.filter((r) => r.course === course && r.mode === 'run' && r.n >= 5).map((r) => (r.end - r.t) / 60000 / r.n);
    const per = t.length >= 8 ? median(t.slice(-40).map((x) => (x.s + x.r) / 60)) : rs.length >= 2 ? median(rs.slice(-6)) : null;
    if (!per) return { n: Math.max(5, Math.min(20, Math.round(mins * 0.6))), mins, per: null, from: 'default' }; // 15 in 25 minutes
    return { n: Math.max(5, Math.min(20, Math.round(mins / per))), mins, per, from: t.length >= 8 ? 'measured' : 'runs' };
  };
})(typeof window !== 'undefined' ? window : globalThis);
