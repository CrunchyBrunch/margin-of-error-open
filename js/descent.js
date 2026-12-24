/* Margin of Error — the Descent: a run you steer. A map of rooms leads down to a Warden made of what you missed on the way.
   Design rules, so that the game never works against the learning:
   - Every door is a good choice. The scheduler (M.pickNext) fills the doors; you choose between its best candidates.
   - Lamps are lost by missing, never by betting. The bet still pays in a straight line, so the honest bet stays the best bet.
   - A lens may save a run. If it tells you anything about your answer, that answer counts as helped, not as proof.
   - A miss comes back twice: as an echo you may choose, and in the Warden, which you cannot avoid.
   - Losing ends the dive, not the practice: everything you did is kept and paid.
   Also here: the course as a cut through the ground (M.descent.world), lit by what you know. */
(function (G) {
  'use strict';
  const M = G.MOE, D = (M.descent = {}); const esc = M.esc, HOUR = M.HOUR;
  const S = () => M.state(), $ = (q) => document.querySelector(q);
  const LAMPS = 3, HP = 3, FED = 3; // tuned with tests/descent.js: at 75 % right you win about seven dives in eight

  // text: what it does, in one sentence. cost: the price, for a lens that tells you something about your answer. The choice screen, the bar and the
  // journal (js/book.js) all read them from here.
  const HALF = 'That answer then pays half.';
  const LENSES = (D.LENSES = {
    oil: { name: 'Spare Oil', text: 'Two more lamps, both lit.', icon: 'M0 -6C4 -1 5 1 5 3A5 5 0 0 1 -5 3C-5 1 -4 -1 0 -6Z' },
    second: { name: 'Second Look', text: 'Once per dive, a wrong answer comes back to you before it counts.', cost: HALF, icon: 'M-6 0C-3 -5 3 -5 6 0C3 5 -3 5 -6 0ZM0 -2A2 2 0 1 0 0 2A2 2 0 1 0 0 -2Z' },
    plumb: { name: 'Plumb Bob', text: 'It swings when a unit is wrong, before your answer counts.', cost: HALF, icon: 'M0 -7V-1M0 -1L4 2L0 7L-4 2Z' },
    fork: { name: 'Tuning Fork', text: 'Once per problem, strike it to hear which of your numbers are right.', cost: HALF, icon: 'M-3 -7V-1A3 3 0 0 0 3 -1V-7M0 2V7' },
    moth: { name: 'Moth Jar', text: 'You see every room on the map.', icon: 'M0 -4V5M0 -2C-6 -7 -7 0 0 1C7 0 6 -7 0 -2M0 1C-4 2 -4 6 0 4C4 6 4 2 0 1' },
    steady: { name: 'Steady Hand', text: 'Your first miss puts out no lamp.', icon: 'M-6 5H6M-4 5V-2M0 5V-6M4 5V-2' },
    whet: { name: 'Whetstone', text: 'Every hit on a nemesis pays double.', icon: 'M-6 5L4 -5M1 -6L6 -1M-6 5L-3 6' },
    ember: { name: 'Ember', text: 'Solve a skill for the first time, without help, and a lamp comes back.', icon: 'M0 -6L2 -2L6 0L2 2L0 6L-2 2L-6 0L-2 -2Z' },
    bloom: { name: 'Night Bloom', text: 'Solve something you last saw 3 or more hours ago, and a lamp comes back.', icon: 'M4 -5A6 6 0 1 0 5 4A5 5 0 0 1 4 -5Z' },
    thread: { name: 'Long Thread', text: 'You can enter every room of the next row, also without a path to it.', icon: 'M-6 -4C0 -4 0 4 6 4M-6 4C-3 4 -2 2 -1 1M1 -1C2 -2 3 -4 6 -4' },
  });
  const ORDER = (D.ORDER = ['oil', 'second', 'steady', 'ember', 'moth', 'bloom', 'plumb', 'whet', 'fork', 'thread']);
  // A lens you met goes into the journal, also when you leave it there: else the book would pay you for taking the worse one.
  D.meet = function (l) { const f = S().found = S().found || {}, n = l.filter((k) => LENSES[k] && !f[k]); if (!n.length) return n; n.forEach((k) => { f[k] = Date.now(); }); M.save(); return n; };
  D.pool = () => ORDER.slice(0, Math.min(ORDER.length, 5 + Object.values(S().depths || {}).reduce((s, x) => s + (x.wins || 0), 0)));
  // A different current each day. Everyone who dives today meets the same one.
  const CURRENTS = (D.CURRENTS = [['still', 'Still water', 'Nothing unusual tonight.'], ['thin', 'Thin air', 'One lamp fewer. You start with a lens.'], ['clear', 'Clear air', 'You see one row further.'], ['rich', 'Rich seam', 'More hard rooms, each with a lens.'], ['echo', 'Long echoes', 'Echoes give back all you lost, not 70 %.']]);
  D.current = (t) => { const d = new Date(t || Date.now()); return CURRENTS[M.hashStr('current' + d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate()) % CURRENTS.length]; };

  const KIND = { path: ['Room', 'One problem'], den: ['Den', 'A nemesis waits here'], echo: ['Echo', 'Something you missed, with new numbers'], vault: ['Vault', 'A harder version. Solve it for a lens'], trial: ['Trial', 'Three look-alikes, sealed until the third. Sweep them for a lens'], camp: ['Hollow', 'No problem here'], warden: ['The Warden', 'It is made of what you missed'] };
  const ICON = { path: 'M-3 5V-1A3 3 0 0 1 3 -1V5ZM-5 5H5', echo: 'M0 -1A1 1 0 1 0 0 1A1 1 0 1 0 0 -1M0 -4A4 4 0 1 0 0 4A4 4 0 1 0 0 -4M0 -7A7 7 0 1 0 0 7A7 7 0 1 0 0 -7', vault: 'M0 -6L6 0L0 6L-6 0ZM0 -2.6L2.6 0L0 2.6L-2.6 0Z', trial: 'M-5 3A2 2 0 1 0 -5 7A2 2 0 1 0 -5 3M5 3A2 2 0 1 0 5 7A2 2 0 1 0 5 3M0 -6A2 2 0 1 0 0 -2A2 2 0 1 0 0 -6', camp: 'M0 -7C4 -2 5 0 5 2A5 5 0 0 1 -5 2C-5 0 -3 -1 -2 -3C-1 -2 0 -3 0 -7Z', den: 'M-6 -2C-6 5 -2 7 0 7S6 5 6 -2C6 -6 -6 -6 -6 -2M-3.4 -.4L-1 .6M3.4 -.4L1 .6', warden: 'M-7 5L-7 -4L-3 -1L0 -7L3 -1L7 -4L7 5Z' };
  const ico = (k, x, y, s, cls) => '<path class="' + (cls || 'ic') + '" transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')" d="' + (ICON[k] || LENSES[k].icon) + '"/>';
  const glass = D.glass = (k, s) => { const inner = ico(k, 0, 0, s); return '<svg class="glass" viewBox="-30 -30 60 60" aria-hidden="true"><defs><radialGradient id="glassy" cx=".36" cy=".28" r=".9"><stop offset="0" stop-color="#ffe9c0" stop-opacity=".55"/><stop offset=".25" stop-color="#ffbf62" stop-opacity=".20"/><stop offset=".7" stop-color="#5a3205" stop-opacity=".34"/><stop offset="1" stop-color="#ffb547" stop-opacity=".5"/></radialGradient><linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2a6"/><stop offset=".35" stop-color="#b57a2c"/><stop offset=".6" stop-color="#5d3a10"/><stop offset="1" stop-color="#d79a47"/></linearGradient></defs><path class="gl-t" d="M-3.200 -28H3.200V-24H-3.200Z"/><circle class="gl-g" r="22.500"/><g class="gl-m">' + inner + '</g><path class="gl-s" d="M-15.500 -7A17 17 0 0 1 -4 -16.500"/><circle class="gl-r" r="24"/><circle class="gl-i" r="21.200"/></svg>'; };
  const lensIco = D.lensIco = (k, size) => '<svg class="lens-i" viewBox="-9 -9 18 18" width="' + (size || 28) + '" height="' + (size || 28) + '" aria-hidden="true">' + ico(k, 0, 0) + '</svg>';

  // ---------- the map ----------
  D.plan = function (course, seed, o) {
    o = o || {}; const rng = M.makeRng(seed), n = o.n || M.sessionPlan(course).n, cur = o.current || D.current()[0], rows = Math.max(3, Math.min(10, n - 5)), map = [], p = M.packs[course];
    const width = (r) => (r === 0 ? 3 : r === rows - 1 ? 1 : rng.int(2, 3));
    for (let r = 0; r < rows; r++) { const w = width(r); map.push(Array.from({ length: w }, (_, i) => ({ x: +((i + 0.5 + (rng.next() - 0.5) * 0.36) / w).toFixed(3), kind: 'path', to: [] }))); }
    map[rows - 1][0].kind = 'camp'; map[rows - 1][0].x = 0.5; map.push([{ x: 0.5, kind: 'warden', to: [] }]);
    // paths: every room has a way in and a way on, and lines never cross
    for (let r = 0; r < rows; r++) { const a = map[r], b = map[r + 1]; a.forEach((q, i) => { const j = Math.round((i / Math.max(1, a.length - 1)) * (b.length - 1)) || 0; q.to.push(Math.min(b.length - 1, a.length === 1 ? 0 : j)); }); if (a.length === 1) a[0].to = b.map((_, j) => j); b.forEach((_, j) => { if (!a.some((q) => q.to.includes(j))) { const i = a.length === 1 ? 0 : Math.round((j / Math.max(1, b.length - 1)) * (a.length - 1)); a[i].to.push(j); } }); a.forEach((q, i) => { if (i + 1 < a.length && rng.chance(0.4)) { const hi = Math.max(...q.to), nx = Math.min(...a[i + 1].to); if (nx > hi) q.to.push(nx); } q.to = [...new Set(q.to)].sort((x, y) => x - y); }); }
    const free = (r) => map[r].filter((q) => q.kind === 'path'), put = (r, kind, x) => { const f = free(r); if (f.length < 2 && kind !== 'den') return false; if (!f.length) return false; Object.assign(rng.pick(f), { kind }, x || {}); return true; };
    const mid = Math.floor(rows / 2); if (rows > 4) put(mid, 'camp'); // a short way down has one hollow, before the Warden
    if (p.gauntlets && p.gauntlets.length && rows >= 6) put(rng.int(2, rows - 3), 'trial');
    put(rng.int(1, rows - 2), 'vault'); if (cur === 'rich') { put(rng.int(1, rows - 2), 'vault'); put(rng.int(1, rows - 2), 'vault'); }
    M.dueNemeses(course).filter((x) => M.lairKcs(x).length).sort((a, b) => a.due - b.due).slice(0, 3).forEach((x, i) => { for (let t = 0; t < 8; t++) { const r = Math.min(rows - 2, 1 + i * 2 + rng.int(0, 1)); if (put(r, 'den', { nem: x.key })) break; } });
    return map;
  };
  // Which topic does the Warden guard? The one worth most that is not yet lit.
  function wardenTopic(course) {
    const p = M.packs[course], now = Date.now(), done = ((S().depths || {})[course] || {}).beacons || {}, by = {};
    p.kcs.forEach((k) => { if (k.disabled) return; const t = by[k.topic] = by[k.topic] || { w: 0, m: 0, seen: 0 }; t.w += k.weight * (M.inScope(k.id, now) ? 1 : 0.3); t.m += k.weight * M.mastery(k.id, now); if (M.measured(k.id)) t.seen++; });
    const deep = M.reach(course, now), order = Object.keys(by).filter((t) => deep.has(t)).sort((a, b) => { const f = (t) => (by[t].w - 0.8 * by[t].m) * (done[t] ? 0.55 : 1) * (by[t].seen ? 1.35 : 1); return f(b) - f(a); });
    return order[0] || Object.keys(by)[0];
  }
  const dv = () => M.UI.run && M.UI.run.d, node = (d) => (d.at < 0 ? null : d.map[d.at][d.col]);
  D.begin = function (run, o) {
    o = o || {}; const cur = o.current || (S().runs.length ? D.current()[0] : 'still'), seed = o.seed || (Math.random() * 2 ** 31) >>> 0;
    const d = run.d = { v: 1, seed, current: cur, map: D.plan(run.course, seed, { current: cur, n: o.n }), focus: o.focus || null, at: -1, col: 0, max: LAMPS,  sight: cur === 'clear' ? 3 : 2, lenses: [], used: {}, missed: [], topic: o.focus ? o.focus[0] : wardenTopic(run.course), warden: null, match: false, end: null };
    d.max = Math.max(2, LAMPS - (cur === 'thin' ? 1 : 0) - (d.map.length < 6 ? 1 : 0)); // a short way down asks for a steadier hand: two lamps
    d.lamps = d.max; run.target = d.map.length + 2; run.cur = blankCur('map'); if (cur === 'thin') offer(d, 'start'); doors(run);
  };
  const blankCur = (phase) => ({ phase, item: null, spec: {}, inputs: [], ms: 0, rev: 0 });
  // The doors you can take now: [{ col, node }]
  D.open = function (d) { const nx = d.map[d.at + 1]; if (!nx) return []; const all = nx.map((n, col) => ({ col, node: n })); if (d.at < 0 || d.lenses.includes('thread')) return all; const to = node(d).to; return all.filter((x) => to.includes(x.col)); };
  // Fill the doors in reach with skills. Two doors never offer the same skill while another one is free.
  function doors(run) {
    const d = run.d, now = D.open(d), taken = new Set(now.map((x) => x.node.kc).filter(Boolean)); // what is already behind a door is taken before the first empty door is filled
    now.forEach(({ node: n }) => {
      if (n.kc && n.kind !== 'warden') { taken.add(n.kc); return; }
      if (n.kind === 'den') { const x = S().nemeses[n.nem]; if (!x || x.status === 'defeated' || x.due > Date.now() || run.facedNemeses.includes(n.nem)) { n.kind = 'path'; delete n.nem; } else { const l = M.lairKcs(x); n.kc = l[Math.floor(Math.random() * l.length)]; taken.add(n.kc); return; } }
      if (n.kind === 'trial') { const g = M.packs[run.course].gauntlets, x = g[Math.floor(Math.random() * g.length)]; n.trial = x.name; n.kcs = x.kcs.slice().sort(() => Math.random() - 0.5).slice(0, 3); return; }
      if (n.kind === 'path' || n.kind === 'vault') { let pick = null; const fresh = d.focus && taken.size % 3 < 2 && M.packs[run.course].kcs.some((k) => d.focus.includes(k.topic) && !taken.has(k.id) && !k.disabled) ? (k) => d.focus.includes(k.topic) && !taken.has(k.id) : null; // right after an import, most doors lead into what came in
        const ask = (filter = fresh) => M.pickNext(run.course, Object.assign({ recent: run.recent, cats: run.cats, index: run.index, noAmbush: true }, filter ? { filter } : {})).kc; for (let i = 0; i < 14; i++) { pick = ask(); if (!taken.has(pick) && !(n.kind === 'vault' && !M.measured(pick) && i < 9)) break; }
        if (taken.has(pick)) { const deep = M.reach(run.course, Date.now()), free = (k) => !k.disabled && !taken.has(k.id) && deep.has(k.topic); if (M.packs[run.course].kcs.some(free)) pick = ask(free); }
        n.kc = pick; taken.add(pick); }
    });
  }
  D.enter = function (run, col) {
    const d = run.d, o = D.open(d).find((x) => x.col === col); if (!o || run.cur.phase !== 'map') return false;
    d.at++; d.col = col; const n = o.node; n.done = 1; d.room = n.kind;
    if (n.kind === 'camp') { run.cur = blankCur('camp'); return 'screen'; }
    if (n.kind === 'warden') { d.warden = { hp: HP + Math.min(FED, d.missed.length), n: 0 }; d.warden.max = d.warden.hp; run.queue = [wardenSpec(run)]; }
    else if (n.kind === 'trial') { run.gauntlet = { name: n.trial, n: n.kcs.length, sealed: [], res: [] }; run.gauntletIntro = true; run.queue = n.kcs.map((kc) => ({ kc, gauntlet: true })); }
    else if (n.kind === 'den') run.queue = [{ kc: n.kc, nemesis: n.nem, armed: n.nem.slice(run.course.length + 1) }];
    else if (n.kind === 'echo') run.queue = [n.refund ? { kc: n.kc, redeem: { refund: n.refund, chips: 0 } } : { kc: n.kc, retry: true }];
    else run.queue = [{ kc: n.kc, hard: n.kind === 'vault' }];
    return 'problem';
  };
  function wardenSpec(run) {
    const d = run.d, w = d.warden, back = d.missed[0]; if (back) { d.missed.shift(); return { kc: back, warden: true, from: 'miss' }; }
    const p = M.packs[run.course], own = p.kcs.filter((k) => k.topic === d.topic && !k.disabled);
    const kc = M.pickNext(run.course, { recent: run.recent.slice(-2), cats: run.cats, index: run.index, noAmbush: true, filter: own.length > 1 ? (k) => k.topic === d.topic : () => true }).kc; w.n++; return { kc, warden: true };
  }

  // ---------- what an answer does to the dive ----------
  const relight = (d, k) => { const a = d.lamps; d.lamps = Math.min(d.max, d.lamps + k); return d.lamps - a; };
  const has = (k) => { const d = dv(); return !!d && d.lenses.includes(k); };
  // Called after grading and before the feedback shows. It adds lines to outcome.events and to run.insight.
  D.after = function (run, cur, out) {
    const d = run.d, n = node(d), say = (t) => out.events.push(t), kc = cur.item.kc, win = out.ok && !cur.assisted, miss = !out.revealed && out.credit < 0.5;
    const first = win && S().kc[kc] && S().kc[kc].wins === 1;
    if (n && !cur.spec.match && !cur.spec.warden) n.res = out.ok ? 2 : out.credit >= 0.5 ? 1 : 0; // for the path
    if (win) { d.sight = Math.min(d.map.length, d.sight + 1); d.missed = d.missed.filter((x) => x !== kc); }
    if (win && has('ember') && first && relight(d, 1)) say('<b class="amb">Ember</b>: a new skill. One lamp relit.');
    if (win && has('bloom') && (run.hist[run.hist.length - 1] || {}).delayed && relight(d, 1)) say('<b class="amb">Night Bloom</b>: you kept it. One lamp relit.');
    if (has('whet')) { const b = (out.hits || []).reduce((s, h) => s + (h.bounty > 0 ? h.bounty : 0), 0); if (b) { run.insight += b; out.bounty += b; say('<b class="amb">Whetstone</b>: bounty doubled.'); } }
    if (cur.spec.match) { if (out.ok) { relight(d, 1); d.dark = false; say('<b class="amb">One lamp burns again.</b> The dive goes on.'); } else d.end = 'dark'; return; }
    if (miss) {
      d.sight = Math.max(1, d.sight - 1);
      if (has('steady') && !d.used.steady) { d.used.steady = 1; say('<b class="amb">Steady Hand</b>: no lamp lost.'); } else { d.lamps--; out.lamp = true; say('A lamp goes out. ' + (d.lamps ? d.lamps + ' left.' : 'It is dark.')); }
    }
    if (!out.ok && !cur.spec.warden && !d.missed.includes(kc)) { // it comes back: as an echo you may take, and in the Warden
      d.missed.push(kc); const far = d.map.slice(d.at + 2, -2).flat().filter((x) => x.kind === 'path');
      if (far.length && !cur.spec.redeem && !cur.spec.retry) { const e = far[Math.floor(Math.random() * Math.min(far.length, 3))]; e.kind = 'echo'; e.kc = kc; e.refund = !out.revealed && out.delta < 0 && cur.chips >= 2 ? Math.abs(out.delta) * (d.current === 'echo' ? 1 : 0.7) : 0; out.hyper = e.refund && cur.chips === 3 ? e.refund : 0; say('It left an <b>echo</b> further down. ' + (e.refund ? 'Solve it there to win back ' + Math.round(e.refund) + '.' : 'Solve it there, or the Warden will use it.')); } else say('The Warden will use this.');
    }
    if (cur.spec.warden) { const w = d.warden, hit = win ? 1 : out.credit >= 0.5 ? 0.5 : 0; w.last = hit; w.hp = hit ? Math.max(0, w.hp - hit) : Math.min(w.max, w.hp + 0.5); if (hit) say(w.hp ? 'The Warden takes ' + (hit === 1 ? 'a full hit' : 'half a hit') + '. ' + hpTxt(w.hp) + ' to go.' : '<b class="amb">The Warden falls.</b>'); else say('It feeds on that. ' + hpTxt(w.hp) + ' to go.'); if (!w.hp) d.end = 'won'; else if (w.n > w.max + 3) d.end = 'long'; }
    if (n && n.kind === 'vault' && win) offer(d, 'vault');
    if (d.lamps <= 0 && !d.end) { if (d.match) d.end = 'dark'; else d.dark = true; }
  };
  const hpTxt = (h) => (h % 1 ? (h > 1 ? Math.floor(h) + '½' : '½') : h) + (h > 1 ? ' hits' : ' hit');
  D.afterTrial = function (run, g) { const d = run.d, bad = g.res.filter((x) => !x.ok), at = node(d); if (at) at.res = g.sweep ? 2 : bad.length < 2 ? 1 : 0; if (g.sweep) offer(d, 'trial'); bad.forEach((x) => { if (!d.missed.includes(x.kc)) d.missed.push(x.kc); }); if (bad.length >= 2) { if (has('steady') && !d.used.steady) d.used.steady = 1; else d.lamps--; } if (d.lamps <= 0) { if (d.match) d.end = 'dark'; else d.dark = true; } };
  function offer(d, why) { const l = D.pool().filter((k) => !d.lenses.includes(k)); if (!l.length) { relight(d, 1); return; } const r = l.sort(() => Math.random() - 0.5).slice(0, 3); d.offer = { why, l: r }; D.meet(r); }
  // A question was thrown out, and its skill may be gone with it. Nothing on the map may point to it any more.
  D.mend = function (run) { const d = run.d, has = (kc) => !!M.getKC(kc); d.missed = d.missed.filter(has); d.map.flat().forEach((n) => { if (n.kc && !n.done && !has(n.kc)) { delete n.kc; if (/^(echo|den)$/.test(n.kind)) { n.kind = 'path'; delete n.nem; } } }); if (d.study && !has(d.study)) d.study = null; };
  // What comes after a room: 'problem' (the queue has one), 'screen', or 'end'.
  D.next = function (run) {
    const d = run.d; if (d.end) return 'end'; if (run.queue.length) return 'problem';
    if (d.offer) { run.cur = blankCur('lens'); return 'screen'; }
    if (d.dark) { run.cur = blankCur('dark'); return 'screen'; }
    if (d.warden) { run.queue = [wardenSpec(run)]; return 'problem'; }
    run.cur = blankCur('map'); doors(run);
    const o = D.open(d); if (d.at >= 0 && o.length === 1 && o[0].node.kind === 'path') { if (M.sfx) M.sfx('fall'); return D.enter(run, o[0].col); } // one plain way on is not a question
    return 'screen';
  };
  D.takeLens = function (run, k) { const d = run.d; if (!d.offer || !d.offer.l.includes(k)) return; d.lenses.push(k); if (k === 'oil') { d.max += 2; d.lamps += 2; } d.offer = null; };
  D.strike = function (run) { const d = run.d, now = Date.now(); d.match = true; const ks = M.packs[run.course].kcs.filter((k) => !k.disabled && M.measured(k.id)).sort((a, b) => M.mastery(b.id, now) - M.mastery(a.id, now)); const kc = (ks[Math.floor(Math.random() * Math.min(3, ks.length))] || M.packs[run.course].kcs[0]).id; run.queue = [{ kc, match: true }]; };
  D.rest = function (run, what) { const d = run.d; if (what === 'light') { relight(d, 2); return; } if (what === 'lens') { offer(d, 'camp'); return; } d.study = studyKc(run); };
  // Study: the worked solution of what you need most. Reading it restarts the memory clock, so a win right after it is no proof.
  function studyKc(run) { const d = run.d; if (d.missed[0]) return d.missed[0]; const now = Date.now(); return M.packs[run.course].kcs.filter((k) => k.topic === d.topic).sort((a, b) => M.mastery(a.id, now) - M.mastery(b.id, now))[0].id; }
  D.finish = function (run) {
    const d = run.d, st = S(), x = (st.depths = st.depths || {})[run.course] = (st.depths[run.course] || { dives: 0, wins: 0, beacons: {} }); x.dives++;
    if (d.end === 'won') { x.wins++; if (!x.beacons[d.topic]) { x.beacons[d.topic] = Date.now(); d.lit = true; } run.wardens = 1; } if (!d.end) d.end = 'left';
    const n = D.pool().length; d.newLens = d.end === 'won' && ORDER[n - 1] && x.wins && n > 5 && Object.values(st.depths).reduce((s, y) => s + y.wins, 0) <= ORDER.length - 5 ? ORDER[n - 1] : null;
  };
  // ---------- lenses that act before an answer is handed in ----------
  // Returns a message when the answer goes back to the player.
  D.guard = function (run, cur) {
    if (run.mode !== 'descent' || cur.spec.gauntlet) return '';
    if (has('plumb') && !cur.plumb) { const bad = cur.item.steps.some((s, i) => s.units && M.stepOpen(cur.item.steps, cur.inputs, i) && cur.inputs[i].unit && cur.inputs[i].unit !== s.units.correct); if (bad) { cur.plumb = true; cur.assisted = true; return 'The plumb bob swings. A unit is wrong.'; } }
    if (has('second') && !dv().used.second && cur.item.steps.every((s) => s.kind !== 'text' && s.kind !== 'tf')) { const g = M.gradeItem(cur.item, cur.inputs); if (!g.ok) { dv().used.second = 1; cur.assisted = true; return 'Not right yet. Your second look gives it back to you, once.'; } }
    return '';
  };
  D.canFork = (run, cur) => run.mode === 'descent' && has('fork') && !cur.fork && !cur.spec.gauntlet && cur.item.steps.some((s) => s.kind !== 'text' && s.kind !== 'tf');
  D.fork = function (run, cur) { const l = cur.item.steps.map((s, i) => { const v = cur.inputs[i] || {}; if (s.kind === 'text' || s.kind === 'tf' || (v.value == null && v.choice == null) || v.value === '') return null; const r = M.gradeStep(s, Object.assign({}, v, s.units ? { unit: s.units.correct } : {}), { steps: cur.item.steps, inputs: cur.inputs }); return { i, ok: r.correct }; }).filter(Boolean); if (l.length) { cur.fork = true; cur.assisted = true; cur.rings = l; } return l; }; // an empty page costs nothing

  // ---------- screens inside a dive ----------
  // The lamp that this answer put out dies on screen, once.
  const lampRow = (d) => { const c = M.UI.run && M.UI.run.cur, dying = c && c.phase === 'fb' && !c.fbSeen && c.outcome && c.outcome.lamp; return '<span class="lamps" role="img" aria-label="' + d.lamps + ' of ' + d.max + ' lamps lit">' + Array.from({ length: d.max }, (_, i) => '<i class="' + (i < d.lamps ? 'on' : dying && i === d.lamps ? 'dying' : '') + '"></i>').join('') + '</span>'; };
  // The way down as a row of marks, one per room and one for the Warden: what was lit, what was half lit, what stayed dark.
  D.marks = function (d) { return d.map.map((row, r) => { const n = row.find((x) => x.done), k = r === d.map.length - 1 ? 'warden' : n ? n.kind : ''; if (k === 'warden') return d.end === 'won' ? 'won' : d.warden ? 'at boss' : 'boss'; if (!n) return r <= d.at ? 'skip' : 'far'; return (r === d.at && !d.warden && !d.end ? 'at ' : '') + (k === 'camp' ? 'camp' : n.res == null ? (r === d.at ? '' : 'r2') : 'r' + n.res); }); };
  D.strip = (d) => '<span class="dstrip" role="img" aria-label="' + esc(D.depthTxt(d)) + '">' + D.marks(d).map((k) => '<i class="' + k + '"></i>').join('') + '</span>';
  // The same path as text. It names the course and nothing else: no question, no answer, no grade.
  D.shareText = function (run) {
    const E = { r2: '🟨', r1: '🟧', r0: '⬛', camp: '🔥', won: '👑', boss: '👁️', skip: '', far: '' }, h = run.hist.filter((x) => !x.revealed), sure = h.filter((x) => x.chips === 3), end = { won: 'Warden beaten', dark: 'The dark closed in', long: 'The Warden held', left: 'Surfaced early' }[run.d.end] || 'Surfaced';
    return 'Margin of Error, ' + M.packs[run.course].title + '\n' + D.marks(run.d).map((k) => E[k.replace('at ', '')]).filter(Boolean).join('') + '\n' + end + '. ' + run.hist.filter((x) => x.ok).length + ' of ' + run.hist.length + ' right' + (sure.length ? ', ' + sure.filter((x) => x.ok).length + ' of ' + sure.length + ' when certain' : '') + '.';
  };
  D.depth = (d) => Math.max(0, d.warden ? 1 : (d.at + 1) / d.map.length);
  D.hud = (run) => { const d = run.d; return lampRow(d); };
  D.spent = (d, k) => (k === 'second' || k === 'steady') && !!d.used[k];
  D.depthTxt = (d) => (d.at < 0 ? 'At the top' : d.warden ? 'Warden' : 'Room ' + Math.max(0, d.at + 1) + ' of ' + (d.map.length - 1));
  const wardenKey = (D.wardenKey = (run) => run.course + ':warden-' + run.d.topic), topicName = (c, t) => { const p = M.packs[c]; return (p.topics && p.topics[t]) || t; };
  // One full hit would fell him. He knows it: he steps closer, the room darkens, the music tightens. The rules do not change.
  D.lastStand = (d) => !!(d && d.warden && d.warden.hp > 0 && d.warden.hp <= 1);
  D.wardenBar = function (run, cur) {
    const d = run.d, w = d.warden, last = D.lastStand(d) && cur.phase !== 'fb', st = w.hp <= 0 ? 'dead' : w.hp < w.max ? 'wounded' : 'full';
    return '<div class="bossbar warden' + (last ? ' last' : '') + '" role="group" aria-label="' + esc('The Warden of ' + topicName(run.course, d.topic) + ', ' + hpTxt(w.hp) + ' to go') + '">' + '<span class="fig-spot">' + M.creature(wardenKey(run), 64, { state: st, level: 3 }) + '</span><div class="bb-main"><div class="bb-k">Warden</div><div class="bb-name">' + esc(topicName(run.course, d.topic)) + '</div></div><div class="bb-side"><div class="hp bb-hp" aria-hidden="true">' + Array.from({ length: w.max }, (_, i) => '<i class="' + (i + 1 <= w.hp ? '' : i < w.hp ? 'half' : 'x') + '"></i>').join('') + '</div><div class="bb-stakes muted">' + (last ? (w.hp < 1 ? 'Half marks fell it now' : 'One full hit fells it') : cur.spec.from === 'miss' ? 'It uses what you missed' : 'Full marks: one hit. Half marks: half') + '</div></div></div>';
  };
  function mapSvg(run) {
    const d = run.d, R = d.map.length, H = 58, W = 300, X = (n) => 26 + n.x * (W - 52), Y = (r) => 34 + r * H, sight = d.lenses.includes('moth') ? 99 : d.sight, open = D.open(d).map((x) => x.col);
    let g = '<path class="shaft" d="M' + W / 2 + ' 0V' + (R * H) + '"/>';
    d.map.forEach((row, r) => { if (r + 1 < R) row.forEach((n, i) => n.to.forEach((j) => { const m = d.map[r + 1][j], live = r === d.at && i === d.col, past = n.done && m.done; g += '<path class="way' + (past ? ' past' : live ? ' live' : '') + (r + 1 > d.at + sight ? ' far' : '') + '" d="M' + X(n).toFixed(0) + ' ' + Y(r) + 'C' + X(n).toFixed(0) + ' ' + (Y(r) + H / 2) + ' ' + X(m).toFixed(0) + ' ' + (Y(r) + H / 2) + ' ' + X(m).toFixed(0) + ' ' + Y(r + 1) + '"/>'; })); });
    d.map.forEach((row, r) => row.forEach((n, i) => { const here = r === d.at && i === d.col, can = r === d.at + 1 && open.includes(i), seen = r <= d.at + sight || n.kind === 'warden', x = X(n), y = Y(r); g += '<g class="room k-' + (seen ? n.kind : 'dim') + (n.done ? ' done' + (n.res === 0 ? ' lost' : n.res === 1 ? ' half' : '') : '') + (here ? ' here' : '') + (can ? ' can' : '') + (r <= d.at && !n.done ? ' missed' : '') + '"' + (can ? ' data-act="dv2-enter" data-c="' + i + '"' : '') + '><circle cx="' + x.toFixed(0) + '" cy="' + y + '" r="' + (n.kind === 'warden' ? 27 : 15) + '"/>' + (n.kind === 'warden' ? M.creature(wardenKey(run), 62, { level: Math.min(3, d.missed.length) }).replace('<svg ', '<svg x="' + (x - 31).toFixed(0) + '" y="' + (y - 34) + '" ') : seen ? ico(n.kind, x.toFixed(0), y, 1) : '') + '</g>'; }));
    return '<svg class="dmap" viewBox="0 0 ' + W + ' ' + (R * H + 24) + '" role="img" aria-label="Map. ' + D.depthTxt(d) + '. ' + (R - d.at - 1) + ' rows to the Warden.">' + g + '</svg>';
  }
  const stateTxt = (kc) => { const t = M.tileState(kc), r = M.recall(kc); return t === 'fog' ? 'Never tried' : t === 'proven' ? 'Proven' : r < 0.75 ? 'Fading' : M.progress.STATE[t]; };
  // A doorway. The light inside it is how well you know the skill: black for never tried, full for proven.
  const HOLE = 'M40 168V76a40 40 0 0 1 80 0V168Z', LIT = (kc) => M.tileState(kc);
  const litOf = (kc) => (LIT(kc) === 'fog' ? 0 : Math.max(0.2, Math.min(1, M.mastery(kc) * (LIT(kc) === 'proven' ? 1.1 : 0.9))));
  // Stones around the hole: two jambs and a ring of wedges. Drawn once, the same for every door.
  const STONES = (() => { let g = ''; const P = (a, r) => (80 + Math.cos(a) * r).toFixed(1) + ' ' + (76 - Math.sin(a) * r).toFixed(1), n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + 0.02, b = ((i + 1) / n) * Math.PI - 0.02, R = i === 4 ? 66 : 60 + (i % 3) * 1.6; g += '<path d="M' + P(a, 41.500) + 'L' + P(a, R) + 'L' + P(b, R) + 'L' + P(b, 41.500) + 'Z"/>'; } [[77, 24], [102, 21], [124, 25], [150, 18]].forEach(([y, h], i) => { const w = 19 + (i % 2) * 4; g += '<path d="M38.500 ' + y + 'H' + (38.5 - w) + 'V' + (y + h) + 'H38.500Z"/><path d="M121.500 ' + y + 'H' + (121.5 + w - (i % 3)) + 'V' + (y + h) + 'H121.500Z"/>'; }); return g; })();
  const STEPS = [[40, 120, 168, 158], [46, 114, 158, 149.5], [51, 109, 149.5, 142.5], [55, 105, 142.5, 137], [58.5, 101.5, 137, 132.5]].map(([a, b, y, t], i) => '<path style="--s:' + i + '" d="M' + a + ' ' + y + 'V' + t + 'H' + b + 'V' + y + 'Z"/>').join('');
  const arch = (lit, mark) => '<svg class="arch" viewBox="0 0 160 184" aria-hidden="true" style="--lit:' + lit.toFixed(2) + '"><defs><radialGradient id="archlit" cx=".5" cy=".92" r=".95"><stop offset="0" stop-color="#fff0cf"/><stop offset=".22" stop-color="#ffc668"/><stop offset=".62" stop-color="#e8831c" stop-opacity=".72"/><stop offset="1" stop-color="#7a3a08" stop-opacity=".25"/></radialGradient><radialGradient id="archspill"><stop offset="0" stop-color="#ffb547" stop-opacity=".75"/><stop offset="1" stop-color="#ff8f1f" stop-opacity="0"/></radialGradient></defs><ellipse class="ar-sp" cx="80" cy="170" rx="80" ry="15"/><g class="ar-stn">' + STONES + '</g><path class="ar-in" d="' + HOLE + '"/><path class="ar-lit" d="' + HOLE + '"/><g class="ar-st">' + STEPS + '</g>' + (mark || '') + '</svg>';
  const seal = (k) => '<g class="ar-mk">' + ico(k, 80, 92, 2.9) + '</g>';
  function door(run, o, i) {
    const n = o.node, k = KIND[n.kind], kc = n.kc && M.getKC(n.kc), nm = n.nem && S().nemeses[n.nem], ms = nm && M.getMisc(nm.course, nm.id);
    const title = n.kind === 'den' ? (ms ? ms.name : 'A nemesis') : n.kind === 'trial' ? n.trial : n.kind === 'warden' ? topicName(run.course, run.d.topic) : n.kind === 'camp' ? 'Rest or study' : kc.name;
    const sub = n.kind === 'path' ? topicName(run.course, kc.topic) : n.kind === 'den' ? 'Beat it for +' + (nm.hp <= 1 ? M.BOUNTY.defeat : M.BOUNTY.wound) + ', on ' + kc.name : n.kind === 'echo' ? (n.refund ? 'Win back ' + Math.round(n.refund) + ' Insight' : k[1]) : n.kind === 'warden' ? (run.d.missed.length ? run.d.missed.length + ' of your misses inside. ' : '') + hpTxt(HP + Math.min(FED, run.d.missed.length)) + ' to beat it' : k[1];
    const art = n.kind === 'den' ? '<span class="dr-den">' + arch(0) + M.creature(n.nem, 74, { state: M.creatureState(nm) }) + '</span>' : n.kind === 'warden' ? M.creature(wardenKey(run), 132, { level: 3 }) : n.kind === 'path' ? arch(litOf(n.kc)) : arch(n.kind === 'camp' ? 0.55 : n.kind === 'echo' && n.kc ? litOf(n.kc) : 0.08, seal(n.kind));
    const lit = n.kind === 'path' || (n.kind === 'echo' && n.kc) ? litOf(n.kc) : n.kind === 'camp' ? 0.8 : n.kind === 'den' ? 0 : 0.06;
    return '<button class="door k-' + n.kind + '" data-lit="' + lit.toFixed(2) + '" data-act="dv2-enter" data-c="' + o.col + '"' + (i === 0 ? ' id="nextbtn"' : '') + '><span class="dr-i">' + art + '</span><span class="dr-t">' + (n.kind === 'path' ? '<span class="dr-k t-' + M.tileState(n.kc) + '">' + stateTxt(n.kc) + '</span>' : '<span class="dr-k">' + k[0] + '</span>') + '<b>' + esc(title) + '</b><span class="dr-s">' + esc(sub) + '</span></span><span class="kbd" aria-hidden="true">' + (i + 1) + '</span></button>';
  }
  // The bottom: nothing to choose, so nothing else is on the screen.
  function lair(run, o) {
    const d = run.d, n = d.missed.length;
    return '<section class="lair-in"><button class="door k-warden" data-act="dv2-enter" data-c="' + o.col + '" id="nextbtn"><span class="dr-i">' + M.creature(wardenKey(run), 210, { level: 3 }) + '</span><span class="dr-t"><span class="dr-k">The Warden</span><b' + (topicName(run.course, d.topic).length > 20 ? ' class="long"' : '') + '>' + esc(topicName(run.course, d.topic)) + '</b><span class="dr-s">' + (n ? 'It carries ' + (n === 1 ? 'the one thing' : 'the ' + n + ' things') + ' you missed on the way.' : 'You missed nothing on the way. It has only its own.') + ' ' + hpTxt(HP + Math.min(FED, n)) + ' to beat it.</span></span><span class="btn primary" aria-hidden="true">Face it <span class="kbd">Enter</span></span></button></section>';
  }
  // After a dive: who waits next, and how much of that level is lit already. A goal you can see is the reason to go again.
  D.below = function (course) { const t = wardenTopic(course), l = D.layers(course, t); return { t, top: l[0].lit }; }; // who waits next, and how lit the ground under your feet is
  D.ahead = function (course) {
    const t = wardenTopic(course), now = Date.now(), ks = M.packs[course].kcs.filter((k) => k.topic === t && !k.disabled), lit = ks.filter((k) => /^(solid|proven)$/.test(M.tileState(k.id, now))).length;
    return '<div class="ahead"><div><span class="muted">Next at the bottom</span><b>The Warden of ' + esc(topicName(course, t)) + '</b><span class="st-lamps" role="img" aria-label="' + lit + ' of ' + ks.length + ' skills solid">' + ks.map((k) => '<i class="' + M.tileState(k.id, now) + '"></i>').join('') + '</span></div></div>';
  };
  const SAY = {
    last: ['One lamp left. Choose with care.', 'One flame between you and the dark.'], near: ['You can hear it breathe.', 'It is close now.'], den: ['Something waits behind one of these.', 'One of these is not empty.'],
    sure: ['You called it. The dark steps back.', 'Certain, and right.'], run: ['The rock begins to glow.', 'The dark gives way to you.'], right: ['The light holds.', 'One room brighter.', 'Deeper, then.', 'Good. Go on down.'],
    csure: ['You were certain. Now it is, too.', 'It liked how certain you were.'], miss: ['It kept that one.', 'Below, something woke.', 'That one waits for you now.'], half: ['Half a light is still a light.', 'It flickers, but it burns.'], back: ['You took that one back.', 'It has one thing less.'], calm: ['Rested. Which way?', 'Up on your feet. Which way?'], plain: ['Which way?'] };
  D.say = function (run) {
    const d = run.d, h = run.hist.filter((x) => !x.gauntlet).slice(-1)[0], at = d.map[d.at] && d.map[d.at][d.col], o = D.open(d), wins = run.hist.slice(-3), left = d.map.length - 2 - d.at;
    const k = d.lamps === 1 && d.max > 1 ? 'last' : at && at.kind === 'camp' ? 'calm' : at && at.kind === 'echo' && at.res === 2 ? 'back' : o.some((x) => x.node.kind === 'den') ? 'den' : left <= 1 ? 'near' : !h || h.revealed ? 'plain' : h.ok ? (wins.length === 3 && wins.every((x) => x.ok) ? 'run' : h.chips === 3 ? 'sure' : 'right') : h.credit >= 0.5 ? 'half' : h.chips === 3 ? 'csure' : 'miss';
    const l = SAY[k]; return l[M.hashStr(run.started + ':' + d.at) % l.length];
  };
  D.render = function (run) {
    const d = run.d, ph = run.cur.phase, cur = CURRENTS.find((x) => x[0] === d.current) || CURRENTS[0]; let main = '';
    if (ph === 'map') {
      const o = D.open(d);
      if (o[0].node.kind === 'warden') return lair(run, o[0]);
      main = '<h2>' + (d.at < 0 ? 'Choose a way down' : D.say(run)) + '</h2>' + (d.at < 0 ? '<p class="dim">' + (M.tip('descent', 3, run.started) ? 'The light in a doorway shows how well you know what is inside. A miss puts out a lamp, and the Warden at the bottom keeps it. ' : '') + (d.current !== 'still' ? '<b class="amb">Tonight: ' + cur[1] + '.</b> ' + cur[2] : '') + '</p>' : '') + '<div class="doors n' + o.length + '">' + o.map((x, i) => door(run, x, i)).join('') + '</div>';
    } else if (ph === 'lens') main = '<h2>Take one lens</h2><p class="dim">' + ({ vault: 'The vault opens.', trial: 'A clean sweep.', start: 'Thin air: you start with one.', camp: 'Something glints in the ashes.' }[d.offer.why] || '') + ' It lasts for this dive.</p><div class="doors n' + d.offer.l.length + '">' + d.offer.l.map((k, i) => '<button class="door k-lens" data-act="dv2-lens" data-k="' + k + '"' + (i === 0 ? ' id="nextbtn"' : '') + '><span class="dr-i">' + glass(k, 1.7) + '</span><span class="dr-t"><b>' + LENSES[k].name + '</b><span class="dr-s">' + LENSES[k].text + (LENSES[k].cost ? ' ' + LENSES[k].cost : '') + '</span></span><span class="kbd" aria-hidden="true">' + (i + 1) + '</span></button>').join('') + '</div>';
    else if (ph === 'camp') {
      if (d.study) { const it = d.studySeed ? M.makeItem(d.study, d.studySeed) : M.makeItem(d.study, (d.studySeed = 1 + (Math.random() * 1e9 | 0))); main = '<div class="kicker">Study · ' + esc(M.getKC(d.study).name) + '</div><div class="prompt" style="margin:8px 0 12px">' + it.prompt + '</div>' + (it.triage ? '<div class="triage"><div class="q">' + M.tx(it.triage.q) + '</div><div class="a">' + M.tx(it.triage.a) + '</div></div>' : '') + (d.studyLit === undefined ? ((d.studyLit = M.relight.make(it, { from: 'study' })), '') : '') + (d.studyLit ? M.relight.render(it, d.studyLit) : '<div class="study-sol">' + it.solution + '</div>') + '<div class="foot"><button class="btn' + (M.relight.open(d.studyLit) ? '' : ' primary') + '" id="nextbtn" data-act="dv2-rest" data-w="done">Go on</button></div>'; }
      else { const full = d.lamps >= d.max, sk = M.getKC(studyKc(run)); main = '<h2>A dry hollow</h2><p class="dim">Nothing hunts here. Do one thing.</p><div class="doors n3">' + '<button class="door k-camp" data-act="dv2-rest" data-w="light"' + (full ? ' disabled' : ' id="nextbtn"') + '><span class="dr-i">' + glass('camp', 1.8) + '</span><span class="dr-t"><b>Relight two lamps</b><span class="dr-s">' + (full ? 'All your lamps are lit' : d.lamps + ' of ' + d.max + ' lit') + '</span></span><span class="kbd" aria-hidden="true">1</span></button>' + '<button class="door k-camp" data-act="dv2-rest" data-w="study"' + (full ? ' id="nextbtn"' : '') + '><span class="dr-i">' + glass('second', 1.8) + '</span><span class="dr-t"><b>Study one solution</b><span class="dr-s">' + esc(sk.name) + (d.missed.length ? '. You missed it, and the Warden has it' : '') + '</span></span><span class="kbd" aria-hidden="true">2</span></button>' + '<button class="door k-camp" data-act="dv2-rest" data-w="lens"><span class="dr-i">' + glass('ember', 1.8) + '</span><span class="dr-t"><b>Search the ashes</b><span class="dr-s">Take one lens</span></span><span class="kbd" aria-hidden="true">3</span></button></div>'; }
    } else main = '<h2>All lamps are out</h2><p class="dim">You have one match. Solve something you know, and one lamp burns again. Miss it, and you surface with everything you earned.</p><div class="foot"><button class="btn primary" id="nextbtn" data-act="dv2-match">Strike the match</button><button class="btn ghost" data-act="endrun">Surface now</button></div>';
    return '<section class="dive2"><div class="dive2-map">' + mapSvg(run) + '</div><div class="dive2-main' + (ph === 'camp' && d.study ? ' on-slate' : '') + '">' + main + '</div></section>';
  };
  D.act = function (act, el) {
    const run = M.UI.run; if (!run || !run.d) return null; const d = run.d;
    if (act === 'enter') { const r = D.enter(run, +el.dataset.c); if (r) M.sfx(run.d.room === 'warden' ? 'spawn' : 'steps'); if (r && run.d.room === 'echo') setTimeout(() => M.sfx('drop1'), 900); return r; }
    if (act === 'lens') { D.takeLens(run, el.dataset.k); M.sfx('win', 1); return D.next(run); }
    if (act === 'match') { D.strike(run); M.sfx('start'); return 'problem'; }
    if (act === 'rest') { const w = el.dataset.w; if (w === 'done') { const k = S().kc[d.study]; if (k && k.n) k.last = Date.now(); d.study = null; delete d.studySeed; delete d.studyLit; M.save(); return D.next(run); } D.rest(run, w); M.sfx(w === 'light' ? 'win' : 'ui', 1); return w === 'study' ? 'screen' : D.next(run); }
    return null;
  };
  const END = { won: ['The Warden is beaten', 'A beacon burns on this level.'], dark: ['The dark closed in', 'You keep everything you earned.'], long: ['The Warden withdrew', 'It outlasted you. It will be there next time.'], left: ['You surfaced', 'You keep everything you earned.'] };
  D.debrief = function (run) {
    const d = run.d, e = END[d.end] || END.left, deep = d.end === 'won' ? 'All ' + (d.map.length - 1) + ' rooms and the Warden' : d.warden ? 'You reached the Warden' : 'Room ' + Math.max(0, d.at + 1) + ' of ' + (d.map.length - 1);
    return '<div class="dend e-' + d.end + '"><div><h1>' + e[0] + '</h1><p class="dim">' + esc(topicName(run.course, d.topic)) + '. ' + deep + '. ' + e[1] + '</p></div>' + D.strip(d) + (d.missed.length ? '<p class="muted dn-open">Still dark: ' + d.missed.map((k) => esc(M.getKC(k).name)).join(', ') + '.</p>' : '') + '</div>';
  };

  // Beside the title: what tonight's dive is like.
  D.tonight = function (course) {
    const c = D.current(), t = wardenTopic(course), dep = (S().depths || {})[course], due = M.dueNemeses(course).length, back = dep && dep.beacons && dep.beacons[t];
    return '<p class="tonight">The Warden of <b>' + esc(topicName(course, t)) + '</b> ' + (back ? 'is back, at the bottom.' : 'waits at the bottom. It is made of what you miss on the way.') + (due ? ' ' + (due === 1 ? 'One nemesis waits in its den.' : due + ' nemeses wait in their dens.') : '') + (c[0] === 'still' ? '' : ' <span class="amb">' + c[1] + ' tonight.</span> ' + c[2]) + '</p>';
  };

  // ---------- the course as a cut through the ground ----------
  function skyline(seed, w, h) { const r = M.makeRng(seed); let x = 0, d = 'M0 ' + h; const kind = r.int(0, 2); while (x < w) { const s = r.int(18, 60), y = r.int(4, h - 8); d += kind === 0 ? 'L' + (x + s / 2) + ' ' + y + 'L' + (x + s) + ' ' + (h - r.int(0, 6)) : kind === 1 ? 'V' + y + 'H' + (x + s * 0.7).toFixed(0) + 'V' + (h - 4) + 'H' + (x + s) : 'Q' + (x + s / 2) + ' ' + y + ' ' + (x + s) + ' ' + (h - 3); x += s; } return d + 'V' + h + 'Z'; }
  // One level's skills. It opens over the ground (css: .st-body), so nothing below it moves.
  D.level = function (course, t) {
    const now = Date.now(), ks = M.packs[course].kcs.filter((k) => k.topic === t && !k.disabled), W = ks.reduce((s, k) => s + k.weight, 0), m = ks.reduce((s, k) => s + k.weight * M.mastery(k.id, now), 0) / W, far = !M.reach(course, now).has(t);
    return '<div class="st-body">' + (far ? '<div class="st-skill"><span class="grow">Is your class already here?</span><button class="btn small primary" data-act="reach" data-c="' + course + '" data-t="' + esc(t) + '">Let dives go this deep</button></div>' : '') + ks.map((k) => '<div class="st-skill"><i class="lg-dot ' + M.tileState(k.id, now) + '"></i><span class="grow">' + esc(k.name) + '<span class="muted"> · ' + stateTxt(k.id) + '</span></span><button class="btn small ghost" data-act="drill" data-kc="' + k.id + '" aria-label="' + esc('Drill ' + k.name) + '">Drill</button></div>').join('') + '<div class="st-skill st-all"><span class="grow muted">' + (m ? pc(m) + ' % of this level is lit' : 'Not lit yet') + '</span><button class="btn small" data-act="drill" data-course="' + course + '" data-topic="' + esc(t) + '">Drill the level</button></div></div>';
  };
  // The same ground as plain data, for a trip (js/trip.js): the levels down to the Warden, how lit each one is, and every skill on it.
  const triedTxt = (n, un, pv) => (un === n ? 'In the dark' : un ? n - un + ' of ' + n + ' tried' : pv === n ? 'All proven' : pv ? pv + ' of ' + n + ' proven' : 'All tried');
  D.layers = function (course, topic) {
    const p = M.packs[course], now = Date.now(), by = {}; p.kcs.forEach((k) => { if (!k.disabled) (by[k.topic] = by[k.topic] || []).push(k); }); const ts = Object.keys(by), last = Math.max(0, ts.indexOf(topic));
    return ts.slice(0, last + 1).map((t) => { const ks = by[t], w = ks.reduce((s, k) => s + k.weight, 0); return { t, name: topicName(course, t), txt: triedTxt(ks.length, ks.filter((k) => !M.measured(k.id)).length, ks.filter((k) => M.tileState(k.id, now) === 'proven').length), lit: ks.reduce((s, k) => s + k.weight * M.mastery(k.id, now), 0) / w, skills: ks.map((k) => ({ id: k.id, st: M.tileState(k.id, now) })) }; });
  };
  D.world = function (course, open) {
    const p = M.packs[course], now = Date.now(), by = {}, B = ((S().depths || {})[course] || {}).beacons || {}; p.kcs.forEach((k) => { if (!k.disabled) (by[k.topic] = by[k.topic] || []).push(k); });
    const act = M.activeNemeses(course, now), ts = Object.keys(by), deep = M.reach(course, now), wt = wardenTopic(course), last = Math.max(0, ts.indexOf(wt)); // the shaft goes down to tonight's Warden and no further
    return '<section class="world" aria-label="' + esc(p.code + ' from the surface down') + '">' + ts.map((t, i) => {
      const ks = by[t], W = ks.reduce((s, k) => s + k.weight, 0), m = ks.reduce((s, k) => s + k.weight * M.mastery(k.id, now), 0) / W, on = open === t, un = ks.filter((k) => !M.measured(k.id)).length, pv = ks.filter((k) => M.tileState(k.id, now) === 'proven').length, scope = ks.some((k) => M.inScope(k.id, now));
      const eyes = act.filter((n) => { const mi = M.getMisc(n.course, n.id); return ((mi && mi.kcs) || [n.kc]).some((id) => ks.some((k) => k.id === id)); }).slice(0, 4);
      const far = !deep.has(t), sub = far ? 'Dives do not reach this yet' : triedTxt(ks.length, un, pv) + (scope || un === ks.length ? '' : ' · not on the next exam');
      return '<div class="stratum' + (on ? ' open' : '') + (far ? ' far' : '') + (t === wt ? ' lair' : '') + '" style="--lit:' + m.toFixed(3) + ';--n:' + i + ';--deep:' + (i / Math.max(1, ts.length - 1)).toFixed(2) + '">' + (i <= last ? '<span class="st-shaft' + (i === last ? ' end' : '') + '" aria-hidden="true">' + (t === wt ? M.creature(course + ':warden-' + t, 62, { level: 3 }) : '') + '</span>' : '') + '<button class="st-row" data-act="stratum" data-t="' + esc(t) + '" aria-expanded="' + on + '"><svg class="st-sky" viewBox="0 0 800 46" preserveAspectRatio="none" aria-hidden="true"><path d="' + skyline(M.hashStr(course + t), 800, 46) + '"/></svg><span class="st-name"><b>' + esc(topicName(course, t)) + '</b><span>' + sub + '</span></span><span class="st-lamps" aria-hidden="true">' + ks.map((k) => '<i class="' + M.tileState(k.id, now) + '"></i>').join('') + '</span>' + (eyes.length ? '<span class="st-eyes" title="' + esc(eyes.map((n) => (M.getMisc(n.course, n.id) || {}).name || n.id).join(', ')) + '">' + eyes.map((n) => M.creature(n.key, 34, { state: M.creatureState(n) })).join('') + '</span>' : '') + (B[t] ? '<span class="beacon" title="Warden beaten"><i></i></span>' : '') + '</button>' +
        (on ? D.level(course, t) : '') + '</div>';
    }).join('') + '</section>';
  };
  const pc = (x) => Math.round(x * 100);
})(typeof window !== 'undefined' ? window : globalThis);
