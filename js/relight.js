/* Margin of Error — relight the line: the teaching that happens inside a miss.
   A miss puts the room in the dark. The solution then shows every line up to the one that broke, and leaves that line dark.
   You see two or three versions of it: the right one, and wrong ones that a single slip would write. If the trace found your
   own slip, your version is among them. Picking the right one lights the line, the lines after it and the room.
   Why this and not the full solution at once: you compare a right step with a near miss and decide, instead of nodding along.
   The versions come from the step graph (M.lineChoices), so every course with formulas gets them, without an AI.

   It is an offer, never a gate: "Go on" and "Show me" are always there. It pays a little XP and proves nothing: the skill is
   proven only by solving a new problem later. */
(function (G) {
  'use strict';
  const M = G.MOE, R = (M.relight = {}), esc = M.esc;

  // Which line is dark, and its versions. from: 'miss' (a wrong number), 'start' (a blank: how does it begin?) or 'study'.
  R.make = function (it, o) {
    o = o || {}; const g = it && it.graph; if (!g) return null;
    const L = M.graphLines(g).filter((l) => !l.echo); if (!L.length) return null;
    const want = o.line && L.find((l) => l.id === o.line), order = want ? [want] : L; // an unknown line falls back to the first one that can be asked
    for (const l of order) { const opts = M.lineChoices(g, l.id, o.mine, it.seed || 1); if (opts) return { line: l.id, from: o.from || 'miss', opts, tried: [], done: false, shown: false }; }
    return null;
  };
  // After a miss: the line the trace points at, else the line of the first wrong answer. After a blank: the first line.
  R.forMiss = function (cur) {
    const it = cur.item, out = cur.outcome; if (!it.graph || !out || out.ok) return null;
    if (out.revealed) return R.make(it, { from: 'start' });
    const t = cur.trace && cur.trace.hyps[0], i = (cur.results || []).findIndex((r, k) => r && !r.skip && !r.correct && it.graph.ans[k]);
    const wrongValue = i >= 0 && !(cur.results[i].parts[0] && cur.results[i].parts[0].ok); // only the unit was wrong: every line of the method is right
    return t ? R.make(it, { line: t.line, mine: t.say }) : wrongValue ? R.make(it, { line: it.graph.ans[i] }) : null;
  };
  R.open = (st) => !!st && !st.done;
  // Returns 'lit', 'no' or null (nothing to do).
  R.pick = function (st, i) { if (!st || st.done || !st.opts[i] || st.tried.includes(i)) return null; st.tried.push(i); if (st.opts[i].ok) { st.done = true; return 'lit'; } return 'no'; };
  R.show = function (st) { if (st && !st.done) { st.done = true; st.shown = true; } };

  const ASK = { miss: 'This line went dark. Which one lights it?', start: 'How does it start?', study: 'Before you look: which line is right?' };
  // The solution as lines. Lit up to the dark one, a choice there, and unlit after it.
  R.render = function (it, st) {
    const L = M.graphLines(it.graph).filter((l) => !l.echo), at = L.findIndex((l) => l.id === st.line);
    const lit = (l, cls, k) => '<li class="' + cls + '" style="--k:' + k + '"><b>' + M.tx(l.label) + '</b><span class="lw">' + l.work + ' = <strong>' + l.shown + '</strong></span>' + (l.why ? '<span class="ly">' + M.tx(l.why) + '</span>' : '') + '</li>';
    return '<section class="relight' + (st.done ? ' done' : '') + '" id="relight" tabindex="-1" aria-label="' + (st.done ? 'The solution, line by line' : ASK[st.from]) + '"><ol class="lines">' + L.map((l, i) => {
      if (i < at) return lit(l, '', 0);
      if (st.done) return lit(l, i === at ? 'relit' : 'after', i - at);
      if (i > at) return '<li class="wait"><b>' + M.tx(l.label) + '</b></li>';
      return '<li class="dark"><b>' + M.tx(l.label) + '</b><span class="rl-q">' + ASK[st.from] + '</span><div class="rl-o">' + st.opts.map((o, k) => { const no = st.tried.includes(k); return '<button class="rlb' + (no ? ' no' : '') + '" data-act="relight" data-i="' + k + '"' + (no ? ' disabled' : '') + '><span class="kbd" aria-hidden="true">' + (k + 1) + '</span><span class="lw">' + o.work + (no ? ' = ' + o.shown : '') + '</span>' + (no ? '<span class="ly">' + M.tx(o.say) + '</span>' : '') + '</button>'; }).join('') + '</div><button class="linkbtn quiet" data-act="relight-show">Show me</button></li>';
    }).join('') + '</ol></section>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
