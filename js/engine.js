/* Margin of Error — engine: packs, grading, mastery model, nemeses, scheduler, persistence. */
(function (G) {
  'use strict';
  const M = G.MOE;
  const { makeRng, hashStr, close, HOUR } = M;

  // ---------- Pack registry ----------
  const packs = {};
  const packOrder = [];
  M.registerPack = function (pack) {
    pack.kcs.forEach((k) => { k.course = pack.id; k.weight = k.weight || 1; });
    pack.kcIndex = Object.fromEntries(pack.kcs.map((k) => [k.id, k]));
    Object.entries(pack.misconceptions || {}).forEach(([id, m]) => { m.id = id; m.course = pack.id; });
    packs[pack.id] = pack;
    if (!packOrder.includes(pack.id)) packOrder.push(pack.id);
  };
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
    return it;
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
    for (let i = 0; i < (ctx.tries || 14); i++) {
      const it = M.makeItem(kcId, null, opts);
      const fp = M.itemPrint(it), age = (k && k.seen) ? k.seen.length - k.seen.lastIndexOf(fp) : 0;
      // an exact repeat costs most, more the more recently it was seen; a repeated kind of problem costs a little
      const score = (seen.has(fp) ? 100 + (SEEN_MAX - Math.min(SEEN_MAX, age)) * 4 : 0) + (runSurf[it.surface] || 0) * 6;
      if (score < bestScore) { best = it; bestScore = score; }
      if (score === 0) break;
    }
    return best;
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
          // Right number, wrong level unit (e.g. dB re: 20 µPa on a power level): a known error with its own nemesis.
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
            try { alt = step.ecf(stepValues(ctx)); } catch (e) { alt = null; }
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
            if (!r.correct && step.traps) for (const t of step.traps) { const tv = typeof t.value === 'number' ? t.value : M.tryEval(String(t.value)); if (tv != null && close(v, tv, step.rel || 1e-4, 1e-9)) { r.trap = t; break; } }
          }
          r.parts.push({ name: 'Answer', ok: r.correct });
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
          r.parts.push({ name: 'Reason', ok: reasonOk, note: reasonOk ? '' : 'A verdict without a valid reason earns little on this exam.' });
          r.correct = verdictOk && reasonOk;
          r.credit = verdictOk ? (reasonOk ? 1 : 0.5) : 0;
          if (!verdictOk && step.traps) { const t = step.traps.find((t) => t.value === b); if (t) r.trap = t; }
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
          r.parts.push({ name: got + '/' + n + ' key ideas', ok: r.correct, partial: !r.correct && got > 0 });
          break;
        }
        default: r.note = 'Unknown step kind';
      }
    } catch (e) {
      r.note = e.message || String(e);
      r.correct = false;
      r.parseError = true;
    }
    if (r.credit == null) r.credit = r.correct ? 1 : 0;
    return r;
  }
  M.gradeStep = gradeStep;
  // Fraction of the item earned (0..1): the mean of its steps' credit. Exams give partial credit; so does the game.
  M.itemCredit = (results) => (results.length ? results.reduce((s, r) => s + (r.credit || 0), 0) / results.length : 0);

  // keyword presence check for concept answers
  M.ideaMentioned = function (text, idea) {
    if (!idea.kw || !idea.kw.length || /\(answered on paper\)/i.test(String(text || ''))) return null; // controller players may answer on paper
    const t = String(text || '').toLowerCase();
    return idea.kw.some((k) => new RegExp(k, 'i').test(t));
  };

  // ---------- Scoring: certainty-based marking (Gardner-Medwin, UCL) ×10 ----------
  // Right: +10 / +20 / +30. Wrong: 0 / −20 / −60. Honest betting maximizes expected Insight:
  // Sure beats Hunch when P(correct) > 2/3; Certain beats Sure when P(correct) > 4/5.
  // Hunch pays partial credit c as c·win. Sure and Certain pay only a fully correct item (see betCredit).
  // p is the band midpoint used for Brier scores; lo/hi is the band an honest bet implies.
  M.CHIPS = {
    1: { p: 0.5, lo: 0, hi: 2 / 3, name: 'Hunch', win: 10, lose: 0, rule: 'less than 2 in 3' },
    2: { p: 0.75, lo: 2 / 3, hi: 0.8, name: 'Sure', win: 20, lose: -20, rule: '2 in 3 or better' },
    3: { p: 0.9, lo: 0.8, hi: 1, name: 'Certain', win: 30, lose: -60, rule: '4 in 5 or better' },
  };
  // Sure and Certain are all-or-nothing, as in the standard CBM table: only a fully correct item wins the bet.
  // Hunch never loses, so it keeps partial pay. Exam points and mastery keep partial credit either way.
  M.betCredit = (chips, credit) => ((chips || 1) >= 2 ? (credit >= 1 - 1e-9 ? 1 : 0) : credit);
  M.payout = (chips, credit, assisted) => { const C = M.CHIPS[chips || 1]; const c = M.betCredit(chips, credit); return c * C.win * (assisted ? 0.5 : 1) + (1 - c) * C.lose; };

  // ---------- Persistence ----------
  const KEY = 'margin-of-error.v1';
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
    };
  }
  let S = null;
  M.load = function () {
    try { const raw = localStorage.getItem(KEY); S = raw ? Object.assign(freshState(), JSON.parse(raw)) : freshState(); S.settings = Object.assign(freshState().settings, S.settings || {}); }
    catch (e) { S = freshState(); M.storageBlocked = true; }
    return S;
  };
  M.save = function () { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* quota */ } };
  M.state = () => S;
  M.resetAll = function () { S = freshState(); M.save(); };
  M.exportJSON = () => JSON.stringify(S, null, 1);
  M.importJSON = function (txt) { const o = JSON.parse(txt); if (!o || typeof o !== 'object' || !o.kc) throw new Error('Not a Margin of Error save'); S = Object.assign(freshState(), o); S.settings = Object.assign(freshState().settings, o.settings || {}); M.save(); };
  M.useMemoryState = function () { S = freshState(); return S; }; // tests

  // ---------- Mastery model ----------
  const DELAY = 3 * HOUR;
  function kcState(id) {
    if (!S.kc[id]) S.kc[id] = { n: 0, ok: 0, strength: 0, half: 12, last: 0, lastOk: 0, delayedOk: false, novelOk: false, lastCorrect: false, surfaces: [], okSurfaces: [], hist: [] };
    return S.kc[id];
  }
  M.kcState = kcState;
  M.mastery = function (id, now) {
    const k = S.kc[id];
    if (!k || !k.n) return 0;
    now = now || Date.now();
    const dtH = Math.max(0, (now - k.last) / HOUR);
    const R = Math.pow(2, -dtH / k.half);
    return k.strength * (0.45 + 0.55 * R);
  };
  M.tileState = function (id, now) {
    const k = S.kc[id];
    if (!k || !k.n) return 'fog';
    const m = M.mastery(id, now);
    if (m >= 0.85 && k.delayedOk && k.novelOk && k.lastCorrect) return 'proven';
    if (m >= 0.62) return 'solid';
    if (m >= 0.3) return 'fragile';
    return 'seen';
  };
  // evidence: {correct, chips, assisted, revealed, surface, now}
  M.recordAttempt = function (kcId, ev) {
    const k = kcState(kcId);
    const now = ev.now || Date.now();
    const delayed = k.lastOk > 0 && now - k.lastOk >= DELAY;
    const gapH = k.lastOk > 0 ? (now - k.lastOk) / HOUR : 0;
    const novel = ev.correct && k.okSurfaces.length > 0 && !k.okSurfaces.includes(ev.surface);
    k.n++;
    let w = 0;
    if (ev.revealed) w = 0;
    else if (ev.correct) {
      w = ev.assisted ? 0.3 : delayed ? 1.0 : 0.5;
      if (novel && !ev.assisted) w *= 1.2;
      if (ev.chips === 1) w *= 0.7;
    }
    if (ev.correct && !ev.revealed) {
      k.ok++;
      k.strength = Math.min(1, k.strength + w * (1 - k.strength) * 0.62);
      if (delayed && !ev.assisted) { k.half = Math.min(24 * 14, k.half * 2.2); k.delayedOk = true; }
      if (novel && !ev.assisted) k.novelOk = true;
      k.lastOk = now;
      if (!k.okSurfaces.includes(ev.surface)) k.okSurfaces.push(ev.surface);
      k.lastCorrect = true;
    } else {
      const c = ev.revealed ? 0 : Math.max(0, Math.min(1, ev.credit || 0)); // partial answers hurt less
      k.strength *= ev.revealed ? 0.8 : 0.55 + 0.35 * c;
      k.half = Math.max(6, k.half * (0.6 + 0.3 * c));
      k.lastCorrect = false;
    }
    if (!k.surfaces.includes(ev.surface)) k.surfaces.push(ev.surface);
    k.last = now;
    k.hist.push(ev.correct ? 1 : 0); if (k.hist.length > 12) k.hist.shift();
    return { delayed, novel, weight: w, gapH };
  };

  M.courseReadiness = function (course, now) {
    const p = packs[course]; if (!p) return { mean: 0, lo: 0, hi: 0, coverage: 0 };
    let W = 0, sum = 0, seen = 0;
    p.kcs.forEach((k) => { W += k.weight; sum += k.weight * M.mastery(k.id, now); if (S.kc[k.id] && S.kc[k.id].n) seen += k.weight; });
    const mean = W ? sum / W : 0;
    const coverage = W ? seen / W : 0;
    const spread = 0.06 + 0.18 * (1 - coverage);
    return { mean, lo: Math.max(0, mean - spread), hi: Math.min(1, mean + spread), coverage };
  };

  // ---------- Calibration ----------
  M.recordBet = function (course, kc, chips, ok) { if (typeof ok === 'number') ok = M.betCredit(chips, ok); S.bets.push({ t: Date.now(), course, kc, chips, ok: typeof ok === 'number' ? Math.round(Math.max(0, Math.min(1, ok)) * 100) / 100 : ok ? 1 : 0 }); if (S.bets.length > 4000) S.bets.splice(0, 500); };
  M.brier = function (bets) {
    if (!bets.length) return null;
    return bets.reduce((s, b) => s + Math.pow(M.CHIPS[b.chips].p - b.ok, 2), 0) / bets.length;
  };
  M.calibrationTable = function (bets) {
    return [1, 2, 3].map((c) => { const bs = bets.filter((b) => b.chips === c); return { chips: c, n: bs.length, acc: bs.length ? bs.reduce((s, b) => s + b.ok, 0) / bs.length : null, p: M.CHIPS[c].p }; });
  };

  // ---------- Nemeses ----------
  M.nemesisKey = (course, id) => course + ':' + id;
  M.spawnOrFeedNemesis = function (course, miscId, kcId, surface) {
    const key = M.nemesisKey(course, miscId);
    const now = Date.now();
    let n = S.nemeses[key];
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
  // the player answered correctly on an item where this nemesis's trap was armed
  // hidden: the item was not announced as an ambush. A hidden win counts only if it would count anyway;
  // otherwise nothing changes (a normal problem never resets a nemesis's timer).
  M.woundNemesis = function (key, surface, hidden) {
    const n = S.nemeses[key]; if (!n || n.status === 'defeated') return null;
    const now = Date.now();
    const gapOk = now - n.last >= DELAY;
    const needNovel = n.hp === 1;
    const novelOk = surface !== n.surface || n.wounds.some((w) => w.surface !== surface);
    if (hidden && (!gapOk || (needNovel && !novelOk && n.wounds.length))) return null;
    if (!gapOk) { n.lastParry = now; return { nemesis: n, event: 'parry', wait: n.last + DELAY - now }; }
    if (needNovel && !novelOk && n.wounds.length) { n.last = now; n.due = now + DELAY; return { nemesis: n, event: 'parry-surface' }; }
    n.hp--; n.wounds.push({ t: now, surface }); n.last = now; n.due = now + DELAY;
    if (n.hp <= 0) { n.status = 'defeated'; n.defeatedAt = now; return { nemesis: n, event: 'defeat' }; }
    n.status = 'wounded';
    return { nemesis: n, event: 'wound' };
  };
  // The skills where a nemesis can actually strike: its armed item there carries its trap answer. A misconception's kcs
  // list is wider (it says where the idea lives); an ambush on a skill without the trap could never be lost or feel fair.
  const lairCache = {};
  M.lairKcs = function (n) {
    const p = packs[n.course]; if (!p) return [];
    const m = p.misconceptions[n.id];
    const all = (m && m.kcs && m.kcs.length ? m.kcs : [n.kc]).filter((id) => p.kcIndex[id]);
    if (/^tag:/.test(n.id) || !m) return all; // a named nemesis has no trap: any solve of its skill counts
    const ck = n.course + ':' + n.id;
    if (!lairCache[ck]) {
      lairCache[ck] = all.filter((id) => { for (let i = 0; i < 24; i++) { try { const it = M.makeItem(id, null, { armed: n.id }); if (it.steps.some((s) => (s.traps || []).some((t) => t.id === n.id) || (s.units && s.units.traps && Object.values(s.units.traps).includes(n.id)))) return true; } catch (e) { return false; } } return false; });
    }
    return lairCache[ck].length ? lairCache[ck] : all;
  };
  M.dueNemeses = function (course, now) {
    now = now || Date.now();
    return Object.values(S.nemeses).filter((n) => n.status !== 'defeated' && (!course || n.course === course) && n.due <= now);
  };
  M.activeNemeses = function (course) { return Object.values(S.nemeses).filter((n) => n.status !== 'defeated' && (!course || n.course === course)); };

  // ---------- Scheduler ----------
  M.AMBUSH_MAX = 4;
  // Ambush stakes, separate from the bet. They depend only on the outcome, never on chips, so the bet stays a proper scoring rule.
  M.BOUNTY = { wound: 25, defeat: 50, steal: -25 };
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
    const filter = ctx.filter || (() => true);
    const cands = p.kcs.filter((k) => filter(k) && !k.disabled);
    // blueprint balance
    const bp = p.blueprint || null;
    const catCount = { C: 0, S: 0, L: 0 };
    (ctx.cats || []).forEach((c) => { catCount[c] = (catCount[c] || 0) + 1; });
    const total = (ctx.cats || []).length || 1;
    const scored = cands.map((k) => {
      const m = M.mastery(k.id, now);
      const st = S.kc[k.id];
      let pr = k.weight * (1 - m) + 0.08;
      if (!st || !st.n) pr *= 1.35;
      if (M.tileState(k.id, now) === 'proven') pr *= 0.15;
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
  M.examTime = (course) => new Date(packs[course].exam).getTime();
  M.nextExam = function (now) {
    now = now || Date.now();
    const list = packOrder.map((id) => packs[id]).filter((p) => new Date(p.exam).getTime() > now - 2 * HOUR).sort((a, b) => new Date(a.exam) - new Date(b.exam));
    return list[0];
  };
})(typeof window !== 'undefined' ? window : globalThis);
