/* Margin of Error — progression: XP from learning evidence, academic ranks, feats, and the music they unlock.
   Design rules:
   - XP pays for evidence of learning only: correct answers, spaced (delayed) recall, transfer to new surfaces,
     skills reaching a new tile level for the first time, nemeses wounded and defeated, honest calibration.
   - XP never pays for bet size directly. Insight (a proper scoring rule) is the only score of confidence, and a
     quarter of a run's positive Insight is banked as XP. A linear share of a proper score stays proper, so honest
     betting is still the best strategy (a threshold or a bet-scaled reward would make over-betting pay).
   - Nothing is ever taken away. A wrong answer earns 0, not a penalty: errors are where the learning starts.
   - Tile XP is paid once per level per skill (best level ever reached), so decay and re-study cannot be farmed.
   - Existing players are credited from their saved record on first load (endowed progress). */
(function (G) {
  'use strict';
  const M = G.MOE;
  const HOUR = 3600 * 1000;

  const LV = { fog: 0, seen: 1, fragile: 2, solid: 3, proven: 4 };
  const LV_NAME = ['fog', 'seen', 'fragile', 'solid', 'proven'];
  const TILE_XP = [0, 3, 8, 15, 40]; // paid on first reaching each level
  const XP = { partial: 4, insightShare: 0.25, correct: 10, assisted: 4, delayed: 15, novel: 5, wound: 20, defeat: 50, seal: 40, sweep: 25, warden: 60, redeem: 10, tag: 2, relit: 3, mock: 30, feat: 50, calib: 30, calibSharp: 50 };
  const RANKS = [
    [0, 'Undeclared'], [100, 'Freshman'], [250, 'Sophomore'], [450, 'Junior'], [700, 'Senior'], [1000, 'Graduate Student'],
    [1400, 'Teaching Assistant'], [1900, 'Research Assistant'], [2500, 'Doctoral Candidate'], [3200, 'Postdoc'],
    [4000, 'Assistant Professor'], [5000, 'Associate Professor'], [6200, 'Professor'], [7600, 'Dean'],
    [9200, 'Distinguished Professor'], [11000, 'Provost'], [13000, 'Chancellor'], [15500, 'Emeritus'],
  ];
  // No cap (Diablo III removed its Paragon cap because capped players "no longer feel rewarded"):
  // after Emeritus come Laureate I, II, III … each step 500 XP longer than the last.
  const LAUREATE_STEP = 3000, LAUREATE_GROW = 500;
  const roman = (n) => { const R = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let o = ''; R.forEach(([v, r]) => { while (n >= v) { o += r; n -= v; } }); return o; };
  const rankAt = (i) => { if (i < RANKS.length) return RANKS[i]; const k = i - RANKS.length + 1; return [RANKS[RANKS.length - 1][0] + k * LAUREATE_STEP + (LAUREATE_GROW * k * (k - 1)) / 2, 'Laureate ' + roman(k)]; };
  // Course levels (RuneScape-style skills): each course levels on the XP earned in it; total level is the sum,
  // so the ceiling rises with every course you study. Level L needs 35·(L−1)^1.8 XP. No cap.
  const levelXp = (L) => Math.round(35 * Math.pow(Math.max(0, L - 1), 1.8));
  const levelOf = (xp) => { let L = 1; while (levelXp(L + 1) <= xp) L++; const a = levelXp(L), b = levelXp(L + 1); return { L, floor: a, next: b, pct: (xp - a) / (b - a), toNext: b - xp }; };
  // The soundtrack grows with you: each unlock is a real change to the music.
  const UNLOCKS = [
    { rank: 1, id: 'vibes', kind: 'lead', name: 'Vibraphone lead', desc: 'A mallet voice for the theme.' },
    { rank: 2, id: 'counter', kind: 'layer', name: 'Counter-melody', desc: 'A second line answers the theme.' },
    { rank: 4, id: 'shaker', kind: 'layer', name: 'Shaker & ride', desc: 'Extra percussion in the groove.' },
    { rank: 5, id: 'glass', kind: 'lead', name: 'Glass lead', desc: 'A bright bell voice for the theme.' },
    { rank: 7, id: 'strings', kind: 'layer', name: 'Tape strings', desc: 'A warm string section under the chords.' },
    { rank: 9, id: 'analog', kind: 'lead', name: 'Analog lead', desc: 'A gliding synth voice for the theme.' },
    { rank: 11, id: 'echo', kind: 'layer', name: 'Dub echo', desc: 'A tape echo trails the melody.' },
    { rank: 13, id: 'celesta', kind: 'lead', name: 'Celesta lead', desc: 'The dean’s music box.' },
  ];
  const LEADS = [{ id: 'rhodes', name: 'Electric piano' }].concat(UNLOCKS.filter((u) => u.kind === 'lead').map((u) => ({ id: u.id, name: u.name.replace(/ lead$/, '') })));

  // Feats: milestones that name good study behaviour. ctx = counters (see counters()).
  const FEATS = [
    { id: 'proof', name: 'Proof of Work', desc: 'Prove a skill: a delayed, novel, unassisted win.', test: (c) => c.proven >= 1 },
    { id: 'evidence', name: 'Body of Evidence', desc: 'Prove 10 skills.', test: (c) => c.proven >= 10 },
    { id: 'firstblood', name: 'First Blood', desc: 'Defeat a nemesis.', test: (c) => c.defeated >= 1 },
    { id: 'exterminator', name: 'Exterminator', desc: 'Defeat 5 nemeses.', test: (c) => c.defeated >= 5 },
    { id: 'sweep', name: 'Clean Sweep', desc: 'Clear a gauntlet without a miss.', test: (c) => c.sweeps >= 1 },
    { id: 'calibrated', name: 'Know Thyself', desc: 'Finish a run of 8+ bets with a Brier score ≤ 0.15.', test: (c) => c.calibRuns >= 1 },
    { id: 'hyper', name: 'Hypercorrected', desc: 'Win chips back on a redemption item.', test: (c) => c.redeems >= 1 },
    { id: 'overnight', name: 'Slept On It', desc: 'Get a skill right 8+ hours after your last success on it.', test: (c) => c.overnight >= 1 },
    { id: 'juggler', name: 'Juggler', desc: 'Study 3 courses in one day.', test: (c) => c.coursesToday >= 3 },
    { id: 'rehearsal', name: 'Dress Rehearsal', desc: 'Score 80%+ on a mock exam.', test: (c) => c.mock80 >= 1 },
    { id: 'cartographer', name: 'Cartographer', desc: 'Leave no skill in the dark: try every one in a course.', test: (c) => c.fullCoverage >= 1 },
    { id: 'analyst', name: 'Error Analyst', desc: 'Name the cause of 10 unexplained misses.', test: (c) => c.tags >= 10 },
    { id: 'examready', name: 'Exam Ready', desc: 'Prove half the skills in a course.', test: (c) => c.halfProven >= 1 },
  ];

  const P = { LV, LV_NAME, TILE_XP, XP, RANKS, UNLOCKS, LEADS, FEATS, rankAt, levelOf, levelXp };
  M.progress = P;

  const S = () => M.state();
  const allKcs = () => M.packOrder.flatMap((id) => M.packs[id].kcs.map((k) => k.id));
  const lvl = (id, now) => LV[M.tileState(id, now)] || 0;

  P.rankOf = function (xp) {
    let i = 0;
    while (xp >= rankAt(i + 1)[0]) i++;
    const floor = rankAt(i)[0], next = rankAt(i + 1)[0];
    return { i, n: i + 1, title: rankAt(i)[1], floor, next, nextTitle: rankAt(i + 1)[1], pct: (xp - floor) / (next - floor), toNext: next - xp };
  };
  P.courseXp = (id) => { const pr = P.ensure(); return (pr && pr.courseXp && pr.courseXp[id]) || 0; };
  P.courseLevel = (id) => levelOf(P.courseXp(id));
  P.totalLevel = () => M.packOrder.reduce((s, id) => s + P.courseLevel(id).L, 0);
  P.unlocked = function (id) {
    const u = UNLOCKS.find((x) => x.id === id);
    if (!u) return id === 'rhodes';
    const st = S(); return !!(st && st.prog) && P.rankOf(st.prog.xp).i >= u.rank;
  };
  P.nextUnlock = function (xp) { const r = P.rankOf(xp); return UNLOCKS.find((u) => u.rank > r.i) || null; };
  P.lead = function () { const st = S(); const l = st && st.settings && st.settings.lead; return l && P.unlocked(l) ? l : 'rhodes'; };

  function counters(now) {
    const st = S(); const c = { proven: 0, defeated: 0, sweeps: 0, calibRuns: 0, redeems: 0, overnight: 0, coursesToday: 0, mock80: 0, fullCoverage: 0, tags: 0, halfProven: 0 };
    const best = st.prog.best;
    M.packOrder.forEach((id) => {
      const ks = M.packs[id].kcs; let seen = 0, pr = 0;
      ks.forEach((k) => { const b = Math.max(best[k.id] || 0, lvl(k.id, now)); if (b >= 1) seen++; if (b >= 4) pr++; });
      c.proven += pr;
      if (seen === ks.length) c.fullCoverage++;
      if (pr * 2 >= ks.length) c.halfProven++;
    });
    c.defeated = Object.values(st.nemeses).filter((n) => n.status === 'defeated').length;
    const k = st.prog.count; c.sweeps = k.sweeps; c.redeems = k.redeems; c.overnight = k.overnight;
    c.calibRuns = st.runs.filter((r) => r.brier != null && r.n >= 8 && r.brier <= 0.15).length;
    c.mock80 = st.runs.filter((r) => r.mode === 'boss' && r.max > 0 && r.pts / r.max >= 0.8).length;
    const day = new Date(now); day.setHours(0, 0, 0, 0);
    c.coursesToday = new Set(st.runs.filter((r) => r.end >= day.getTime()).map((r) => r.course)).size;
    c.tags = st.unknownErrors.filter((e) => e.tag).length;
    return c;
  }
  P.counters = (now) => counters(now || Date.now());

  // Create the progression record, crediting an existing save (runs once per save).
  P.ensure = function () {
    const st = S(); if (!st) return null;
    if (st.prog && st.prog.v === 1) {
      // v1 saves: split the XP already earned across courses by attempts, so course levels start from the record
      if (!st.prog.courseXp) {
        const cnt = {}; st.bets.forEach((b) => { if (b.course) cnt[b.course] = (cnt[b.course] || 0) + 1; });
        const tot = Object.values(cnt).reduce((a, b) => a + b, 0);
        st.prog.courseXp = {};
        if (tot) Object.entries(cnt).forEach(([id, n]) => { st.prog.courseXp[id] = Math.round((st.prog.xp * n) / tot); });
      }
      return st.prog;
    }
    const now = Date.now();
    const pr = st.prog = { v: 1, xp: 0, best: {}, feats: {}, count: { sweeps: 0, redeems: 0, overnight: 0 }, credited: 0, seenRank: 0 };
    let xp = 0;
    allKcs().forEach((id) => { const L = lvl(id, now); pr.best[id] = L; for (let i = 1; i <= L; i++) xp += TILE_XP[i]; });
    xp += st.bets.filter((b) => b.ok).length * XP.correct;
    Object.values(st.nemeses).forEach((n) => { xp += (n.wounds || []).length * XP.wound + (n.status === 'defeated' ? XP.defeat : 0); });
    xp += st.runs.filter((r) => r.mode === 'boss').length * XP.mock;
    const c = counters(now);
    FEATS.forEach((f) => { if (f.test(c)) { pr.feats[f.id] = now; xp += XP.feat; } });
    pr.xp = pr.credited = Math.round(xp);
    pr.courseXp = {};
    { const cnt = {}; st.bets.forEach((b) => { if (b.course) cnt[b.course] = (cnt[b.course] || 0) + 1; }); const tot = Object.values(cnt).reduce((a, b) => a + b, 0); if (tot) Object.entries(cnt).forEach(([id, n]) => { pr.courseXp[id] = Math.round((pr.xp * n) / tot); }); }
    pr.seenRank = P.rankOf(pr.xp).i;
    return pr;
  };

  // Called once when a run ends. Builds the ledger shown in the debrief, applies XP, and awards feats.
  // Uses only what the run recorded (run.hist, run.xpLog) plus the state, so it works for runs, drills, last calls and mocks.
  P.settle = function (run, summary) {
    const pr = P.ensure(), now = Date.now();
    const before = pr.xp, rankBefore = P.rankOf(before);
    const lines = [];
    const add = (k, label, n, each, detail) => { if (n > 0) lines.push({ k, label, n, xp: Math.round(n * each), detail: detail || '' }); };
    const H = run.hist.filter((h) => !h.skipped);
    const log = run.xpLog || {};
    const okFull = H.filter((h) => h.ok && !h.assisted).length, okAssist = H.filter((h) => h.ok && h.assisted).length;
    add('correct', 'Correct answers', okFull, XP.correct);
    add('partial', 'Partial credit', H.filter((h) => !h.ok && !h.revealed && h.credit > 0).length, XP.partial, 'Some of the answer was right. Exams pay for that too.');
    add('assisted', 'Correct with a hint', okAssist, XP.assisted);
    add('delayed', 'Spaced recall', H.filter((h) => h.ok && !h.assisted && h.delayed).length, XP.delayed, 'A win 3 h or more after your last look at the skill. This is the evidence that lasts.');
    add('novel', 'Transfer', H.filter((h) => h.ok && h.novel).length, XP.novel, 'Solved on a surface you had not solved before.');
    add('redeem', 'Redemptions', H.filter((h) => h.ok && h.redeemed).length, XP.redeem, 'Fixed a confident error after a gap.');
    // tiles: new best levels for every skill touched
    const ups = [];
    const touched = Array.from(new Set(H.map((h) => h.kc)));
    touched.forEach((id) => {
      const was = pr.best[id] || 0; // best is only raised here, so it is the best level before this run
      const L = lvl(id, now);
      if (L > was) {
        let x = 0; for (let i = was + 1; i <= L; i++) x += TILE_XP[i];
        ups.push({ kc: id, from: was, to: L, xp: x });
      }
      pr.best[id] = Math.max(pr.best[id] || 0, L);
    });
    ups.sort((a, b) => b.to - a.to || b.xp - a.xp);
    const tileXp = ups.reduce((s, u) => s + u.xp, 0);
    if (ups.length) lines.push({ k: 'tiles', label: 'Skills levelled up', n: ups.length, xp: tileXp, detail: '' });
    add('wound', 'Nemeses wounded', log.wound || 0, XP.wound);
    add('defeat', 'Nemeses defeated', log.defeat || 0, XP.defeat);
    add('seal', 'Masks sealed', log.seal || 0, XP.seal, 'An error you beat came back a week later, unannounced, and missed.');
    add('warden', 'Warden beaten', run.wardens || 0, XP.warden, 'You solved what you had missed on the way down.');
    add('sweep', 'Gauntlet sweeps', run.sweeps || 0, XP.sweep);
    add('relit', 'Lines relit', log.relit || 0, XP.relit, 'You found the step that broke.');
    add('tag', 'Errors named', Math.min(5, log.tag || 0), XP.tag, 'Naming why you missed is itself practice.');
    const bets = H.filter((h) => !h.revealed && h.chips).length;
    if (summary.brier != null && bets >= 8 && summary.brier <= 0.2) {
      const sharp = summary.brier <= 0.12;
      lines.push({ k: 'calib', label: sharp ? 'Sharp calibration' : 'Calibrated', n: 1, xp: sharp ? XP.calibSharp : XP.calib, detail: 'Brier ' + summary.brier.toFixed(2) + ': your bets matched how often you were right.' });
    }
    // Insight: banked as XP, and the best 'run' per course is kept as a score to beat.
    let insBest = null;
    if (run.mode !== 'boss' && summary.insight > 0) lines.push({ k: 'insight', label: 'Insight banked', n: 1, xp: Math.round(summary.insight * XP.insightShare), detail: 'A quarter of your ' + summary.insight + ' Insight. Honest bets maximize it.' });
    if (run.mode === 'run' && H.length >= Math.min(8, run.target)) {
      // Runs differ in length, so the best is kept per problem. Version 1 runs were 15 problems.
      const st = S(); st.insBest = st.insBest || {};
      const prev = st.insBest[run.course], per = (x) => x.v / (x.n || 15), me = { v: summary.insight, n: H.length, t: now };
      insBest = { prev: prev ? Math.round(per(prev) * H.length) : null, v: summary.insight, isNew: !prev || per(me) > per(prev) };
      if (insBest.isNew) st.insBest[run.course] = me;
    }
    if (run.mode === 'boss') {
      const pct = summary.max ? summary.pts / summary.max : 0;
      lines.push({ k: 'mock', label: 'Mock exam sat', n: 1, xp: XP.mock + Math.round(pct * 40), detail: Math.round(pct * 100) + '% of exam points' });
    }
    pr.count.sweeps += run.sweeps || 0;
    pr.count.redeems += H.filter((h) => h.ok && h.redeemed).length;
    pr.count.overnight += H.filter((h) => h.ok && h.gapH >= 8).length;
    let xp = lines.reduce((s, l) => s + l.xp, 0);
    // feats after counters are updated (summary is already in S.runs)
    const c = counters(now), feats = [];
    FEATS.forEach((f) => { if (!pr.feats[f.id] && f.test(c)) { pr.feats[f.id] = now; feats.push(f); xp += XP.feat; } });
    pr.xp = before + xp;
    pr.courseXp = pr.courseXp || {};
    const cBefore = levelOf(pr.courseXp[run.course] || 0);
    pr.courseXp[run.course] = (pr.courseXp[run.course] || 0) + xp;
    const cAfter = levelOf(pr.courseXp[run.course]);
    const rankAfter = P.rankOf(pr.xp);
    const unlocks = UNLOCKS.filter((u) => u.rank > rankBefore.i && u.rank <= rankAfter.i);
    return { lines, ups, feats, unlocks, total: xp, before, after: pr.xp, rankBefore, rankAfter, insBest, course: { id: run.course, before: cBefore, after: cAfter, xp: pr.courseXp[run.course] } };
  };

  P.tileName = (L) => LV_NAME[L] || 'fog';
  // The words a player sees for each state, the same on every screen.
  P.STATE = { fog: 'Never tried', seen: 'Tried', fragile: 'Shaky', solid: 'Solid', proven: 'Proven' };
  P.featsEarned = function () { const pr = P.ensure(); return FEATS.map((f) => Object.assign({ earned: pr.feats[f.id] || 0 }, f)); };
})(typeof window !== 'undefined' ? window : globalThis);
