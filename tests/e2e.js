/* Every rule of the game on real pages. Run: node tests/e2e.js                  (two passes: in a term, and between terms)
                                          node tests/e2e.js --clock=term     (one pass)
   The browser's clock is set by the test, never by the calendar.
   Needs Node 22+ (global WebSocket) and Edge, Chrome or Chromium. Set CHROME_PATH to pick one. No dependencies. */
'use strict';
const { stop, fs, sleep, findBrowser, serve, launch, cdp, HELPERS } = require('./browser.js');
const CLOCKS = { term: '2031-02-12T12:00:00', summer: '2031-07-14T11:00:00' };
async function suite(clock) {
  const exe = findBrowser();
  if (!exe) { console.log('SKIP  no Chrome/Edge/Chromium found (set CHROME_PATH)'); process.exit(0); }
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await launch(exe);
  const c = cdp(b.ws); await c.ready;
  await c.send('Runtime.enable'); await c.send('Page.enable');
  // Shift the page's clock. Time still runs, so timers and durations behave.
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const R = Date, off = new R('${CLOCKS[clock]}').getTime() - R.now(); window.T = { off }; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + window.T.off); } static now() { return R.now() + window.T.off; } }; })()` });
  let pass = 0, fail = 0;
  const check = (name, ok, info) => { if (ok) { pass++; console.log('ok    ' + name); } else { fail++; console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info) : '')); } };
  const nav = async (url) => { await c.send('Page.navigate', { url }); for (let i = 0; i < 60; i++) { await sleep(100); try { if (await c.evalJs('return !!(window.MOE && window.MOE.UI && document.querySelector("#main"))')) break; } catch (e) { /* loading */ } } await c.evalJs(HELPERS + `
    T.when = (id, h) => { const p = window.MOE.packs[id], at = Date.now() + h * 3600e3; if (p.made) p.exams = h == null ? [] : [{ name: 'Exam 1', at }]; else if (h == null) delete p.exam; else p.exam = new Date(at).toISOString(); };
    T.term = (kind) => { const at = { ahead: [46, 92], over: [-200, -158] }[kind] || []; T.when('emch212', at[0]); T.when('math220', at[1]); };`); };

  try {
    // ---- Service worker: must not delete other apps' caches on a shared origin ----
    await c.send('Page.navigate', { url: base + 'css/style.css' }); await sleep(500); // a page without the game: the old caches must be there before the worker starts, because it cleans up only once
    await c.evalJs(`await caches.open('other-app:/other/:v1'); await caches.open('margin-of-error:/:open-0'); if (window.MOE || (await navigator.serviceWorker.getRegistration())) throw new Error('the worker was there first'); return true;`);
    await nav(base + 'index.html?sw');
    const swState = await c.evalJs(`
      const reg = await navigator.serviceWorker.getRegistration() || await navigator.serviceWorker.register('sw.js');
      for (let i = 0; i < 80 && !(reg.active && reg.active.state === 'activated'); i++) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 300));
      return { state: reg.active && reg.active.state, keys: await caches.keys() };`);
    check('SW activates', swState.state === 'activated', swState);
    check('SW keeps unrelated caches on the same origin', swState.keys.includes('other-app:/other/:v1'), swState.keys);
    check('SW removes its own older cache', !swState.keys.includes('margin-of-error:/:open-0'), swState.keys);
    check('SW cache name is scoped', swState.keys.some((k) => /^margin-of-error:\/:open-\d+$/.test(k)), swState.keys);
    await nav(base + 'index.html');
    await c.send('Network.enable');
    await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await nav(base + 'index.html');
    check('works offline after first visit', await c.evalJs(`return !!document.querySelector('#main section') && !!window.MOE.packs.math220`));
    await c.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

    // ---- Boot ----
    await nav(base + 'index.html');
    await c.evalJs(`await T.fresh('emch212'); return true;`);
    check('home shows the coach', await c.evalJs(`return !!document.querySelector('.coach [data-act="coach-go"]')`));

    // ---- Mock exam: nothing leaks before pencils-down ----
    for (const course of ['emch212', 'math220']) {
      const r = await c.evalJs(`
        await T.fresh('${course}'); const M = window.MOE;
        document.querySelector('[data-act="start"][data-mode="boss"]').click(); await wait(100);
        const leaks = []; let n = 0, bad = 0;
        while (M.UI.run && !M.UI.run.marking && n < 30) {
          const txt0 = document.querySelector('#main').innerText;
          await T.answer(n % 3 + 1, n % 2 === 1); n++; if (T.corrupted) bad++;
          const txt = document.querySelector('#main').innerText;
          if (M.UI.run && !M.UI.run.marking) {
            if (/Correct|Not quite|Called it|You knew it|Honest miss|Confident miss|Key:|Reason key|Worked solution|Mark yourself/.test(txt)) leaks.push('text@' + n);
            if (document.querySelector('#ins')) leaks.push('insight@' + n);
            if (M.state().bets.length || Object.keys(M.state().kc).length || Object.keys(M.state().nemeses).length) leaks.push('state@' + n);
            if (document.querySelector('[data-act="hint"],[data-act="giveup"]')) leaks.push('assist@' + n);
          }
        }
        const marking = M.UI.run && M.UI.run.marking;
        const toMark = document.querySelectorAll('[data-act="mtick"],[data-act="mreason"]').length;
        document.querySelectorAll('[data-act="mtick"],[data-act="mreason"]').forEach((c) => c.click());
        const btn = document.querySelector('[data-act="mscore"]'); if (btn) { btn.click(); await wait(150); }
        const s = M.UI.debrief && M.UI.debrief.summary;
        return { n, bad, leaks, marking, toMark, screen: M.UI.screen, ok: s && s.ok, total: s && s.n, bets: M.state().bets.length, reviews: document.querySelectorAll('.review-item').length, next: !!document.querySelector('.foot [data-act="coach-go"]') };`);
      check(course + ' mock: no feedback, score or state change before the end', r.leaks.length === 0, r.leaks);
      check(course + ' mock: ends in marking or straight to results', r.screen === 'debrief' && r.total === r.n, r);
      check(course + ' mock: graded at the end (bets recorded, every item reviewed)', r.bets === r.n && r.reviews === r.n, r);
      check(course + ' mock: right answers right, wrong answers wrong', r.ok === r.n - r.bad, r);
      check(course + ' debrief offers the next session', r.next, r);
    }
    // ---- Mock exam: time runs out ----
    const tu = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE;
      document.querySelector('[data-act="start"][data-mode="boss"]').click(); await wait(100);
      await T.answer(2); await T.answer(2);
      M.UI.run.started -= M.UI.run.limitMs + 1000; await wait(1400);
      if (document.querySelector('[data-act="mscore"]')) { document.querySelectorAll('[data-act="mtick"],[data-act="mreason"]').forEach((c) => c.click()); document.querySelector('[data-act="mscore"]').click(); await wait(150); }
      const s = M.UI.debrief.summary;
      return { screen: M.UI.screen, n: s.n, ok: s.ok, skipped: M.UI.debrief.run.hist.filter((h) => h.skipped).length, target: M.UI.debrief.run.target };`);
    check('mock: time-up ends the exam and zero-scores the rest', tu.screen === 'debrief' && tu.n === tu.target && tu.skipped === tu.target - 2 && tu.ok === 2, tu);

    // ---- Run: a miss comes back later as a fresh variant ----
    const rr = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(100);
      const first = M.UI.run.cur.item.kc;
      $('.betbtn[data-c="1"]').click(); await wait(40); $('[data-act="giveup"]').click(); await wait(80);
      const fbRetry = /returns in a few items/.test(document.querySelector('.fb').innerText);
      const seen = [];
      for (let i = 0; i < 8 && M.UI.run; i++) {
        if (M.UI.run.cur.phase === 'fb') { document.querySelector('[data-act="next"]').click(); await wait(80); }
        if (M.UI.run.cur.phase === 'gfb') { document.querySelector('[data-act="gnext"]').click(); await wait(80); }
        seen.push({ kc: M.UI.run.cur.item.kc, retry: !!M.UI.run.cur.spec.retry, i: M.UI.run.index });
        await T.answer(2);
      }
      return { first, fbRetry, seen };`);
    const back = rr.seen.find((x) => x.retry);
    check('run: wrong answer schedules a retry', rr.fbRetry, rr);
    check('run: retry arrives after a gap, same skill', back && back.kc === rr.first && back.i >= 3, rr.seen);

    // ---- Gauntlet: no feedback of any kind until all three are in; the music switches to its event arrangement ----
    const gt = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(100);
      for (let i = 0; i < 12 && !(M.UI.run.gauntlet && M.UI.run.cur.spec.gauntlet); i++) {
        await T.answer(1);
        if (M.UI.run.cur.phase === 'fb') { document.querySelector('[data-act="next"]').click(); await wait(80); }
      }
      if (!M.UI.run.gauntlet) return { started: false };
      const ins0 = document.querySelector('#ins').textContent, held0 = M.UI.run.insight;
      const during = [];
      for (let k = 0; k < 3; k++) {
        during.push({ known: M.state().bets.length + Object.values(M.state().kc).reduce((s, x) => s + x.n, 0), hint: !!document.querySelector('[data-act="hint"],[data-act="tick"],[data-act="reasonok"]'), scene: M.audio.mood.scene, intensity: M.audio.mood.intensity, ins: document.querySelector('#ins') && document.querySelector('#ins').textContent, held: M.UI.run.insight, fb: !!document.querySelector('.fb'), banner: !!document.querySelector('.gauntlet-banner') });
        await T.answer(k === 1 ? 3 : 2, k === 1); await wait(60);
      }
      await wait(1400);
      const phase = M.UI.run.cur.phase, after = M.UI.run.insight, shown = document.querySelector('#ins').dataset.to;
      const sum = M.UI.run.gauntlet.res.reduce((s, x) => s + x.delta, 0) + (M.UI.run.gauntlet.sweep ? 30 : 0);
      const rows = Array.from(document.querySelectorAll('.gres')).map((g, i) => ({ ok: M.UI.run.gauntlet.res[i].ok, cmp: g.querySelectorAll('.cmp').length, wrong: g.querySelectorAll('.cmp.n .ca').length }));
      return { started: true, ins0, held0, during, phase, after, shown, sum, scene: M.audio.mood.scene, rows };`);
    check('gauntlet starts in a run', gt.started, gt);
    if (gt.started) check('gauntlet review: each item shows your answer next to the key', gt.rows.length === 3 && gt.rows.every((r) => r.cmp >= 1 && (r.ok || r.wrong >= 1)), gt.rows);
    if (gt.started) {
      check('gauntlet: Insight on screen does not move until the reveal', gt.during.every((d) => d.ins === gt.ins0 && d.held === gt.held0 && !d.fb), gt.during);
      check('gauntlet: no hint, no self-marking and no saved result before the reveal', gt.during.every((d) => !d.hint && d.known === gt.during[0].known), gt.during);
      check('gauntlet: music switches to the gauntlet arrangement and builds', gt.during.every((d, i) => d.scene === 'gauntlet' && d.intensity === i), gt.during);
      check('gauntlet: the reveal pays out the whole batch at once', gt.phase === 'gfb' && gt.after === gt.held0 + gt.sum && +gt.shown === Math.round(gt.after), gt);
      check('gauntlet: reveal returns to the feedback arrangement', gt.scene === 'feedback', gt.scene);
    }

    // ---- Debrief: XP ledger, rank, and the next session ----
    const db = await c.evalJs(`
      const M = window.MOE; const xp0 = M.state().prog.xp;
      if (M.UI.run && M.UI.run.cur.phase === 'gfb') { document.querySelector('[data-act="gnext"]').click(); await wait(80); }
      document.querySelector('[data-act="endrun"]').click(); await wait(200);
      const L = M.UI.debrief && M.UI.debrief.ledger;
      document.querySelector('#ledger').click(); await wait(80);
      const lines = document.querySelectorAll('.ledger .lg-line.in').length;
      return { screen: M.UI.screen, total: L && L.total, sum: L && L.lines.reduce((s, l) => s + l.xp, 0) + L.feats.length * M.progress.XP.feat, xp0, xp1: M.state().prog.xp, lines, nLines: L && L.lines.length + L.feats.length,
        shown: document.querySelector('#xptotal').textContent, chip: !!document.querySelector('.rankchip'), next: !!document.querySelector('.nextup [data-act="coach-go"]'), mood: M.audio.mood.scene };`);
    check('debrief: XP ledger adds up and is saved', db.screen === 'debrief' && db.total > 0 && db.total === db.sum && db.xp1 === db.xp0 + db.total, db);
    check('debrief: skipping shows every line and the final total', db.lines === db.nLines && db.shown === '+' + db.total, db);
    check('debrief: rank chip, next session and debrief music', db.chip && db.next && db.mood === 'debrief', db);

    // ---- Brief + last call ----
    const br = await c.evalJs(`
      const M = window.MOE; M.UI.run = null; M.UI.screen = 'brief'; M.render(); await wait(50);
      const items = document.querySelectorAll('.brief-item').length;
      const purge = document.querySelector('[data-act="start"][data-mode="purge"]');
      let purgeN = 0; if (purge) { purge.click(); await wait(100); purgeN = M.UI.run && M.UI.run.target; }
      return { items, purge: !!purge, purgeN, nem: M.activeNemeses('emch212').length };`);
    check('brief lists weak skills', br.items >= 5, br);
    check('last call queues one item per active nemesis', !br.nem || (br.purge && br.purgeN === br.nem), br);

    // ---- Old saves still load ----
    const old = await c.evalJs(`
      const M = window.MOE; M.UI.run = null;
      M.importJSON(JSON.stringify({ v: 1, kc: { 'emch212.line_const': { n: 3, ok: 2, strength: 0.5, half: 12, last: Date.now(), lastOk: Date.now(), delayedOk: false, novelOk: false, lastCorrect: true, surfaces: ['a'], okSurfaces: ['a'], hist: [1, 0, 1] } }, nemeses: {}, bets: [{ t: 1, course: 'emch212', kc: 'emch212.line_const', chips: 2, ok: 1 }], runs: [], log: [], unknownErrors: [], disputes: [], settings: { sound: false } }));
      M.UI.screen = 'home'; M.render(); await wait(30);
      return { tile: M.tileState('emch212.line_const'), settings: Object.keys(M.state().settings).length, home: !!document.querySelector('.hero'), credited: M.state().prog && M.state().prog.credited, notice: !!document.querySelector('.credit') };`);
    check('a save from the previous version imports', old.home && old.tile !== 'fog' && old.settings >= 6, old);
    check('an older save is credited with XP for what it already shows (notice from 50 XP)', old.credited >= 10 && old.notice === (old.credited >= 50), old);

    // ---- Prediction check after an exam ----
    const pc = await c.evalJs(`
      const M = window.MOE; await T.fresh('emch212'); for (const k of M.packs.emch212.kcs) M.recordAttempt(k.id, { correct: true, credit: 1, surface: 'a' });
      const keep = M.packs.emch212.exams; T.off += 47 * 3600e3;
      M.UI.screen = 'home'; M.render(); const said = JSON.stringify(M.state().predictions.emch212);
      for (const k of M.packs.emch212.kcs) M.recordAttempt(k.id, { correct: false, credit: 0, surface: 'a' });
      M.UI.screen = 'stats'; M.render(); await wait(30);
      const inp = document.querySelector('[data-act="actual"][data-id="emch212"]'); inp.value = '91'; inp.dispatchEvent(new Event('change', { bubbles: true })); await wait(30);
      const out = { saved: M.state().actual && M.state().actual.emch212, shown: /off by \\d+/.test(document.querySelector('[data-act="actual"]').closest('.mg-row').innerText), same: said && JSON.stringify(M.state().predictions.emch212) === said, said };
      T.off -= 47 * 3600e3; return out;`);
    check('prediction check stores the real score and shows the gap', pc.saved === 91 && pc.shown, pc);
    check('prediction: sealed at exam time; 29 wrong answers afterwards do not move it', pc.same, pc);

    // ---- Partial credit, the plan question, the error log, the controller ----
    const pcr = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE; M.state().reach.emch212 = 'd8';
      M.UI.screen = 'map'; M.UI.treeSel = 'emch212.proj_level'; M.render(); await wait(50);
      document.querySelector('#treepanel [data-act="drill"][data-kc="emch212.proj_level"]').click(); await wait(150);
      let it; for (let s = 1; s < 500; s++) { it = M.makeItem('emch212.proj_level', s); if (it.steps.length === 3) break; }
      const cur = M.UI.run.cur; cur.item = it; cur.inputs = it.steps.map(() => ({})); cur.plan = true; M.render(); await wait(40);
      const before = document.querySelector('#main').innerText, leak = before.includes(it.triage.a), plan = !!document.querySelector('.plan') && before.includes(it.triage.q);
      T.fill(); const h = document.querySelector('[data-step="2"][data-f="value"]'); h.value = String(+(it.steps[2].answer * 1.07).toPrecision(4)); h.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.betbtn[data-c="2"]').click(); await wait(150); await T.land(); { const b = document.querySelector('[data-act="relight-show"]'); if (b) { b.click(); await wait(60); } }
      const r = M.UI.run.hist[M.UI.run.hist.length - 1], after = document.querySelector('#main').innerText;
      return { leak, plan, credit: r.credit, delta: r.delta, verdict: document.querySelector('.fb .verdict h2').innerText, explains: /67% of the credit pays \\+7/.test(document.querySelector('.fb').innerText), shownAfter: after.includes(it.triage.a), planBtns: !!document.querySelector('[data-act="triage-mark"]'), bet: M.state().bets[M.state().bets.length - 1].ok };`);
    check('plan: the principle is hidden until the answer is in', !pcr.leak && pcr.plan, pcr);
    check('plan: the principle and a check of your plan appear in the feedback', pcr.shownAfter && pcr.planBtns, pcr);
    check('partial credit: 2 of 3 steps right earn two thirds of the problem', Math.abs(pcr.credit - 2 / 3) < 1e-9 && /Partial/i.test(pcr.verdict), pcr);
    check('proportional bet: two thirds of the credit on Sure pays +7 and says why', Math.round(pcr.delta) === 7 && pcr.bet === 0.67 && pcr.explains, pcr);

    const txt = await c.evalJs(`
      const M = window.MOE; let it, kc;
      for (const k of M.packs.emch212.kcs) { for (let s = 1; s < 60 && !it; s++) { const x = M.makeItem(k.id, s); if (x.steps.length === 1 && x.steps[0].kind === 'text' && x.steps[0].ideas.length >= 3) { it = x; kc = k.id; } } if (it) break; }
      const st = it.steps[0], need = st.need || Math.max(1, Math.ceil(st.ideas.length * 0.6));
      const ticks = st.ideas.map((_, k) => k < need - 1);
      const r = M.gradeStep(st, { value: 'words', ticks });
      return { need, got: need - 1, credit: r.credit, correct: r.correct, pay3: M.payout(3, r.credit), pay1: M.payout(1, r.credit) };`);
    check('partial credit: a concept answer with some key ideas earns some credit, not a full loss', !txt.correct && txt.credit > 0 && Math.abs(txt.credit - txt.got / txt.need) < 1e-9 && Math.abs(txt.pay3 - (90 * txt.credit - 60)) < 1e-9 && txt.pay1 > 0, txt);

    const log = await c.evalJs(`
      const M = window.MOE; M.UI.run = null; M.UI.screen = 'stats'; M.render(); await wait(40);
      M.logCrash('synthetic', 'test.js:1:1', 'stack');
      document.querySelector('[data-act="copy-unknown"]').click(); await wait(80);
      const ta = document.querySelector('.modal textarea'); let o = null; try { o = JSON.parse(ta.value); } catch (e) { /* bad */ }
      document.querySelector('.modal [data-d="cancel"]').click(); await wait(30);
      M.state().crashes = [];
      return { dialog: !!ta, parsed: !!o, crashes: o && o.crashes.length, unknown: o && o.unknownErrors.length, step: o && o.unknownErrors[0] && o.unknownErrors[0].steps && o.unknownErrors[0].steps.length, q: o && o.unknownErrors[0] && o.unknownErrors[0].question && !/<svg|<table/.test(o.unknownErrors[0].question) };`);
    check('error log: always shown in a dialog, with crashes and each miss regenerated (question, key, your answer)', log.dialog && log.parsed && log.crashes === 1 && log.unknown >= 1 && log.step >= 1 && log.q, log);

    const pad = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE, P = M.pad;
      M.UI.screen = 'map'; M.UI.treeSel = 'emch212.line_const'; M.render(); await wait(50);
      document.querySelector('#treepanel [data-act="drill"][data-kc="emch212.line_const"]').click(); await wait(150);
      let it; for (let s = 1; s < 5000; s++) { it = M.makeItem('emch212.line_const', s); if (it.steps.length === 1 && String(it.steps[0].answer).length <= 5) break; }
      const cur = M.UI.run.cur; cur.item = it; cur.inputs = it.steps.map(() => ({})); M.render(); await wait(120);
      P._press('X'); await wait(60); const noAutoBet = !cur.chips;
      P._press('RB'); await wait(120); P._press('RB'); await wait(120);
      const chips = M.UI.run.cur.chips;
      document.querySelector('#in0').focus(); P._press('A'); await wait(60);
      const opened = !!document.querySelector('.keypad');
      for (const ch of String(it.steps[0].answer)) { document.querySelector('.keypad .key[data-k="' + ch + '"]').focus(); P._press('A'); await wait(10); }
      P._press('X'); await wait(60);
      const typed = document.querySelector('#in0').value, closed = !document.querySelector('.keypad');
      document.querySelector('.unit[data-step="0"][data-u="' + it.steps[0].units.correct + '"]').focus(); P._press('A'); await wait(20); const unit = M.UI.run.cur.inputs[0].unit === it.steps[0].units.correct;
      P._press('X'); await wait(200);
      const phase = M.UI.run.cur.phase, ok = M.UI.run.hist.length && M.UI.run.hist[M.UI.run.hist.length - 1].ok;
      P._press('X'); await wait(60); const landed = M.UI.run.index === 0 && !document.body.classList.contains('hushed') && +getComputedStyle(document.querySelector('.fb .verdict')).opacity === 1; // the first press only brings the verdict
      P._press('X'); await wait(200);
      return { landed, unit, noAutoBet, chips, opened, typed, want: String(it.steps[0].answer), closed, phase, ok, next: M.UI.run.index, pad: document.body.classList.contains('pad'), hint: !!document.querySelector('#padhint') };`);
    check('controller: X never places a bet for you; RB raises it', pad.noAutoBet && pad.chips === 2, pad);
    check('controller: A opens the keypad, keys type, X closes it', pad.opened && pad.typed === pad.want && pad.closed, pad);
    check('controller: A picks a unit, X submits, X brings the verdict at once, X again moves on', pad.landed && pad.unit && pad.phase === 'fb' && pad.ok && pad.next === 1 && pad.pad && pad.hint, pad);

    // ---- Answer first, then the bet hands it in ----
    const lk = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      await T.drill('emch212.impact'); { let it; for (let s = 1; s < 500; s++) { it = M.makeItem('emch212.impact', s); if (it.steps.length === 2) break; } M.UI.run.cur.item = it; M.UI.run.cur.inputs = it.steps.map(() => ({})); M.render(); await wait(40); }
      const cur = M.UI.run.cur, st = cur.item.steps;
      const before = { phase: cur.phase, inputs: !!document.querySelector('#in0'), chips: cur.chips };
      st.forEach((s, i) => { const u = document.querySelector('select[data-step="' + i + '"]'); if (u && s.units) { u.value = s.units.correct; u.dispatchEvent(new Event('change', { bubbles: true })); } });
      const a = document.querySelector('#in0'); a.value = T.key(st[0]); a.dispatchEvent(new Event('input', { bubbles: true })); a.focus();
      a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(40);
      const moved = document.activeElement && document.activeElement.id;
      for (let i = 1; i < st.length; i++) { const b = document.querySelector('#in' + i); b.value = T.key(st[i]); b.dispatchEvent(new Event('input', { bubbles: true })); }
      const last = document.querySelector('#in' + (st.length - 1)); last.focus();
      last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(60);
      const locked = { lock: M.UI.run.cur.lock, phase: M.UI.run.cur.phase, focus: document.activeElement && document.activeElement.id, call: /Light it to hand in/i.test(document.querySelector('#betbox').innerText) };
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(40);
      const stillLocked = M.UI.run.cur.phase === 'answer';
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true })); await wait(150);
      return { before, moved, locked, stillLocked, phase: M.UI.run.cur.phase, chips: M.UI.run.cur.chips, ok: M.UI.run.cur.outcome && M.UI.run.cur.outcome.ok };`);
    check('answer first: the boxes show before any bet', lk.before.phase === 'answer' && lk.before.inputs && !lk.before.chips, lk);
    check('Enter moves to the next empty box', lk.moved === 'in1', lk);
    check('Enter in the last box wakes the flames; Enter alone does not bet', lk.locked.lock && lk.locked.call && lk.locked.focus === 'betbox' && lk.stillLocked, lk);
    check('pressing 2 bets Sure and hands in, one move', lk.phase === 'fb' && lk.chips === 2 && lk.ok, lk);

    // ---- Ambush: a mini-boss with stakes separate from the bet ----
    const am = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      const key = T.nem('emch212', 'n_is_mg', 'emch212.incline', 4);
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(150);
      const cur = M.UI.run.cur;
      const intro = !!document.querySelector('.bossin'), bar = document.querySelector('.bossbar');
      const barTxt = bar ? bar.innerText : '', pips = bar ? bar.querySelectorAll('.hp i:not(.x)').length : 0;
      // nothing between the bar and the card may clip it (it used to sit in the scrolling problem column)
      let clip = null; for (let p = bar && bar.parentElement; p && p.id !== 'enc'; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') clip = p.className;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); // reaches the game: must not
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '3', bubbles: true, cancelable: true })); await wait(320);
      const skipped = !document.querySelector('.bossin') && M.UI.run.cur.chips === 0 && M.UI.run.cur.phase === 'answer';
      const ins0 = M.UI.run.insight;
      await T.answer(2); await wait(150);
      const o = M.UI.run.cur.outcome, n = M.state().nemeses[key];
      return { skipped, amb: cur.spec.nemesis === key, intro, barTxt, clip, own: !!bar && bar.parentElement.id === 'enc', pips, ok: o.ok, gain: M.UI.run.insight - ins0, delta: o.delta, bounty: o.bounty, hp: n.hp, broke: !!document.querySelector('.bossbar .hp i.break'), stakes: (document.querySelector('.bossbar .bb-stakes') || {}).innerText };`);
    check('ambush: an entrance and a boss bar with the name, HP and stakes', am.amb && am.intro && /Ambush/i.test(am.barTxt) && am.pips === 2 && /\+25/.test(am.barTxt) && /−25|-25/.test(am.barTxt), am);
    check('ambush: the boss bar is its own row of the card, never inside a scroll box that clips it', am.own && am.clip === null, am);
    check('ambush: the key that skips the entrance does not bet or submit', am.skipped, am);
    check('ambush: a win breaks an HP pip and pays a +25 bounty on top of the bet', am.ok && am.hp === 1 && am.broke && am.bounty === 25 && am.gain === am.delta + 25 && /Hit/.test(am.stakes), am);
    const st2 = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      const key = T.nem('emch212', 'n_is_mg', 'emch212.incline', 4); M.state().nemeses[key].hp = 1; M.save();
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(150);
      const cur = M.UI.run.cur; let armed = cur.item.steps.some((s) => (s.traps || []).some((t) => t.id === 'n_is_mg'));
      if (!armed) return { armed };
      document.querySelector('.betbtn[data-c="1"]').click(); await wait(30);
      T.fill('n_is_mg'); await wait(30); document.querySelector('[data-act="submit"]').click(); await wait(150);
      const range = document.querySelector('.toast'); if (M.UI.run.cur.phase === 'answer') { document.querySelector('[data-act="submit"]').click(); await wait(150); } await T.land();
      const o = M.UI.run.cur.outcome, n = M.state().nemeses[key];
      return { armed, stolen: !!o.stolen, bounty: o.bounty, hp: n.hp, chip: /stolen/i.test(document.querySelector('.fb').innerText) };`);
    check('ambush: falling for its exact error lets it steal 25 Insight and heal', !st2.armed || (st2.stolen && st2.bounty === -25 && st2.hp === 2 && st2.chip), st2);
    // CBM stays proper: the bounty never depends on the bet, so the best bet for any belief p is unchanged.
    const prop = await c.evalJs(`
      const M = window.MOE, best = (p, extra) => [1, 2, 3].map((c) => ({ c, ev: p * (M.CHIPS[c].win + extra) + (1 - p) * (M.CHIPS[c].lose) })).sort((a, b) => b.ev - a.ev)[0].c;
      return [0.3, 0.6, 0.7, 0.75, 0.85, 0.95].map((p) => [best(p, 0), best(p, M.BOUNTY.wound)]);`);
    check('bounty keeps honest betting optimal (same best bet with and without it)', prop.every(([a, b]) => a === b), prop);

    // ---- Hidden ambush: a normal problem that could have fed a due nemesis ----
    const hd = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      const due = T.nem('emch212', 'one_mass', 'emch212.connected', 4), fresh = T.nem('emch212', 't_is_mg', 'emch212.connected', 1);
      const fresh0 = JSON.stringify(M.state().nemeses[fresh]);
      await T.drill('emch212.connected');
      let tries = 0;
      while (tries++ < 5 && !M.UI.run.cur.item.steps.some((s) => (s.traps || []).some((t) => t.id === 'one_mass'))) { await T.answer(1); document.querySelector('[data-act="next"]').click(); await wait(100); }
      const ambush = !!M.UI.run.cur.spec.nemesis;
      await T.answer(1); await wait(150);
      const o = M.UI.run.cur.outcome;
      return { ambush, hits: o.hits, card: (document.querySelector('.hit.hidden-amb') || {}).innerText || '', hp: M.state().nemeses[due].hp, freshSame: JSON.stringify(M.state().nemeses[fresh]) === fresh0 };`);
    check('hidden ambush: a correct normal problem that could have fed a due nemesis shows it and wounds it', !hd.ambush && hd.hits.length >= 1 && hd.hits[0].hidden && /Hidden ambush/i.test(hd.card) && hd.hp === 1, hd);
    check('hidden ambush: a nemesis that is not due yet is untouched (its timer does not move)', hd.freshSame, hd);

    // ---- Name it to hunt it: a tagged miss becomes a nemesis of that skill ----
    const nt = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      await T.drill('emch212.curve_force');
      await T.answer(1, true); await wait(100);
      { const s = document.querySelector('[data-act="relight-show"]'); if (s) { s.click(); await wait(60); } } // the line first, then its name
      if (!document.querySelector('.errtag')) return { tag: false, trap: M.UI.run.cur.outcome.trap };
      document.querySelector('[data-act="errtag"][data-v="slip"]').click(); await wait(60);
      const key = 'emch212:tag:emch212.curve_force', n1 = M.state().nemeses[key];
      const born = (document.querySelector('.tagborn') || {}).innerText || '';
      document.querySelector('[data-act="errtag"][data-v="units"]').click(); await wait(60);
      const n2 = M.state().nemeses[key], name2 = M.getMisc('emch212', 'tag:emch212.curve_force').name;
      // later: it ambushes on its own skill
      n2.last = Date.now() - 4 * 3600e3; n2.due = n2.last + 3 * 3600e3; M.save();
      M.UI.run = null; localStorage.removeItem('margin-of-error.run'); M.UI.screen = 'home'; M.render(); await wait(40);
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(150);
      return { tag: true, n1: !!n1, born, tag2: n2.tag, captures: n2.captures, name2, ambushKc: M.UI.run.cur.item.kc, ambush: M.UI.run.cur.spec.nemesis };`);
    check('name it to hunt it: tagging a miss spawns a nemesis of that skill; a second tag renames it', !nt.tag || (nt.n1 && /The Fumble/.test(nt.born) && nt.tag2 === 'units' && nt.captures === 1 && /The Unit Thief/.test(nt.name2)), nt);
    check('name it to hunt it: after 3 h it ambushes on that skill', !nt.tag || (nt.ambush === 'emch212:tag:emch212.curve_force' && nt.ambushKc === 'emch212.curve_force'), nt);

    // ---- Ambushes stay events: at most one in any 3 items, 4 per run ----
    const cap = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      [['n_is_mg', 'emch212.incline'], ['one_mass', 'emch212.connected'], ['forgot_half', 'emch212.line_const'], ['sincos', 'emch212.proj_level'], ['no_fric', 'emch212.work'], ['no_v0', 'emch212.conserve']].forEach(([m, k]) => T.nem('emch212', m, k, 5));
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(100);
      const at = [];
      for (let i = 0; i < 15 && M.UI.run; i++) {
        if (M.UI.run.cur.spec.nemesis && !M.UI.run.cur.spec.retry && !M.UI.run.cur.spec.redeem) at.push(M.UI.run.index);
        if (M.UI.run.gauntlet && M.UI.run.cur.spec.gauntlet) { await T.answer(1); if (M.UI.run.cur.phase === 'gfb') { document.querySelector('[data-act="gnext"]').click(); await wait(80); } continue; }
        await T.answer(1); if (M.UI.run && M.UI.run.cur.phase === 'fb') { document.querySelector('[data-act="next"]').click(); await wait(80); }
      }
      return at;`);
    check('ambush cap: at most 4 per run, never two within 3 items', cap.length >= 1 && cap.length <= 4 && cap.every((x, i) => !i || x - cap[i - 1] >= 3), cap);

    // ---- Text diet: the bet rule explains itself 3 times, then gets out of the way ----
    const td = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      await T.drill('emch212.curve_force'); const seen = [];
      for (let i = 0; i < 5; i++) { seen.push(!!document.querySelector('.betrule')); await T.answer(1); document.querySelector('[data-act="next"]') && document.querySelector('[data-act="next"]').click(); await wait(80); if (!M.UI.run) break; }
      return seen;`);
    check('text diet: the bet rule shows for the first 3 problems only', td.slice(0, 3).every(Boolean) && !td[3] && !td[4], td);

    // ---- Power: the background trace stops while you solve ----
    const pw = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(400);
      return { solving: M.scene.running(), calm: M.scene.calm, idle: M.creatureIdleRunning() };`);
    check('power: no animation timer runs while a problem is on screen', pw.calm && !pw.solving && !pw.idle, pw);

    // ---- Disputes, and one card at a time ----
    const gd = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(100);
      for (let i = 0; i < 14 && M.UI.run && M.UI.run.cur.phase !== 'gfb'; i++) {
        await T.answer(1);
        if (M.UI.run.cur.phase === 'fb') { document.querySelector('[data-act="next"]').click(); await wait(80); }
      }
      if (!M.UI.run || M.UI.run.cur.phase !== 'gfb') return { reached: false };
      const btns = document.querySelectorAll('.gres [data-act="dispute"]').length;
      document.querySelectorAll('.gres [data-act="dispute"]')[1].click(); await wait(40);
      const ta = document.querySelector('.modal textarea'); ta.value = 'gauntlet item looks off'; document.querySelector('.modal [data-d="ok"]').click(); await wait(40);
      const d = M.state().disputes[M.state().disputes.length - 1], r = M.UI.run.gauntlet.res[1];
      return { reached: true, btns, kc: d && d.kc, seed: d && d.seed, want: [r.kc, r.seed], note: d && d.note };`);
    check('dispute: every gauntlet result has a Dispute button that logs that item', !gd.reached || (gd.btns === 3 && gd.kc === gd.want[0] && gd.seed === gd.want[1] && /gauntlet/.test(gd.note)), gd);

    const ov = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      const a = M.state().nemeses[T.nem('emch212', 'n_is_mg', 'emch212.incline', 0)], b = M.state().nemeses[T.nem('emch212', 'no_react', 'emch212.line_const', 0)], d = M.state().nemeses[T.nem('emch212', 'forgot_half', 'emch212.line_const', 0)];
      M.showOverlay({ kind: 'spawn', n: a }); M.showOverlay({ kind: 'spawn', n: b }); M.showOverlay({ kind: 'defeat', n: d, bounty: 50 }); await wait(60);
      const first = { cards: document.querySelectorAll('.spawn').length, sigs: document.querySelectorAll('.spawn .sig').length, title: document.querySelector('.spawn .k').innerText };
      document.querySelector('.spawn [data-act="closeov"]').click(); await wait(300);
      const second = { cards: document.querySelectorAll('.spawn').length, defeat: !!document.querySelector('.spawn.defeat') };
      document.querySelector('.spawn [data-act="closeov"]').click(); await wait(300);
      return { first, second, left: document.querySelectorAll('.spawn').length };`);
    check('overlays: two nemeses born from one answer share one card; the next card waits its turn', ov.first.cards === 1 && ov.first.sigs === 2 && /2 nemeses/i.test(ov.first.title) && ov.second.cards === 1 && ov.second.defeat && ov.left === 0, ov);

    const nx = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE; const keep = {}; M.packOrder.forEach((id) => { keep[id] = M.packs[id].exam; });
            T.when('emch212', 60); T.when('math220', 30);
      const long = async (course) => {
        M.state().settings.course = course; M.UI.screen = 'home'; M.render(); await wait(30);
        document.querySelector('[data-act="start"][data-mode="run"]').click(); await wait(80);
        await T.answer(1); M.UI.run.started = Date.now() - 25 * 60000;
        document.querySelector('[data-act="endrun"]').click(); await wait(200);
        const deb = document.querySelector('.nextup [data-act="coach-go"]'); const dId = deb && deb.dataset.id;
        M.UI.screen = 'home'; M.render(); await wait(30);
        const home = document.querySelector('.coach [data-act="coach-go"]'); return { debrief: dId, home: home && home.dataset.id };
      };
      const far = await long('math220');
      T.when('math220', 10); M.state().rest = null;
      const near = await long('math220');
      return { far, near };`);
    check('next step: the debrief and the home coach never disagree after a run', [nx.far, nx.near].every((x) => x.debrief && (x.home === null || x.home === x.debrief)), nx);
    check('next step: after a long run, switch course; but stay when that exam is under 24 h away', nx.far.debrief !== 'math220' && nx.near.debrief === 'math220', nx);

    const pk = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE;
      const key = T.nem('emch212', 'n_is_mg', 'emch212.incline', 5); M.UI.screen = 'home'; M.render(); await wait(40);
      const peek = document.querySelector('.exam-wrap .peeker[data-key="' + key + '"]');
      const out = { peek: !!peek, due: !!(peek && peek.querySelector('.bang')), strip: !!document.querySelector('.nem-strip'), creature: !!(peek && peek.querySelector('svg.creature.st-full')) };
      peek.click(); await wait(150);
      out.screen = M.UI.screen; out.sheet = !!document.querySelector('.bsheet'); out.filter = M.UI.beastCourse;
      document.querySelector('.bsheet [data-d="close"]').click(); await wait(30);
      out.details = document.querySelectorAll('.bgrid details').length; out.cards = document.querySelectorAll('.bcard').length;
      return out;`);
    check('peekers: a course tab hides its nemeses, due ones flagged; the home nemesis strip is gone', pk.peek && pk.due && pk.creature && !pk.strip, pk);
    check('bestiary: a peeker opens that course\'s bestiary and the creature\'s sheet; cards have no dropdowns', pk.screen === 'beasts' && pk.sheet && pk.filter === 'emch212' && pk.details === 0 && pk.cards === 1, pk);

    const cs = await c.evalJs(`
      const M = window.MOE; const n = M.state().nemeses['emch212:n_is_mg']; n.hp = 1; n.status = 'wounded';
      const f = M.creature(n.key, 50, { state: 'full' });
      const w = M.creature(n.key, 50, { state: M.creatureState(n) }); n.hp = 0; n.status = 'defeated'; const d = M.creature(n.key, 50, { state: M.creatureState(n) });
      const fam = (s) => (s.match(/fam-([a-z]+)/) || [])[1];
      const keys = M.packOrder.flatMap((id) => Object.keys(M.packs[id].misconceptions).map((m) => id + ':' + m)), fams = new Set(keys.map((k) => fam(M.creature(k, 50))));
      const gore = (s) => /cr-ichor|cr-legs|cr-scythes|cr-mouth|#c3123f|<text/.test(s); // no blood, limbs, fangs or text on the creature
      return { full: /st-full/.test(f) && /cr-mask/.test(f) && /cr-eye/.test(f) && /cr-pupil/.test(f) && !gore(f) && fam(f) === M.art.profile(n.key).f,
        wounded: /st-wounded/.test(w) && /cr-scar/.test(w) && /cr-pupil/.test(w) && !gore(w),
        dead: /st-dead/.test(d) && /cr-mask/.test(d) && !/cr-pupil/.test(d) && /opacity=".4"/.test(d),
        families: fams.size, mapped: keys.length };`);
    check('creatures: shadow masks; the error kind picks silhouette and mask (6 families); no mouth, gore or text', cs.full && cs.families === 6 && cs.mapped >= 60, cs);
    check('creatures: wounded masks crack and an eye dims; defeated ones go dark and leave the mask', cs.wounded && cs.dead, cs);

    const tr = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE; M.UI.treeSel = null; M.UI.mapView = 'tree'; M.UI.screen = 'map'; M.render(); await wait(60);
      const nodes = document.querySelectorAll('.node').length, next = document.querySelectorAll('.node.next').length, hubs = document.querySelectorAll('.branch:not(.capstone) .hub').length;
      const target = document.querySelector('.node[data-kc="emch212.rolling"]'); target.click(); await wait(60);
      return { nodes, kcs: M.packs.emch212.kcs.length, next, hubs, topics: Object.keys(M.packs.emch212.topics).length, panel: document.querySelector('#treepanel').textContent.includes(M.getKC('emch212.rolling').name), drill: !!document.querySelector('#treepanel [data-act="drill"][data-kc="emch212.rolling"]') };`);
    check('skill tree: one branch per topic, every skill a node, exactly one Next', tr.nodes === tr.kcs && tr.hubs === tr.topics && tr.next === 1, tr);
    check('skill tree: clicking a node shows its panel with a Drill button', tr.panel && tr.drill, tr);

    // Pick any drill, no repeated questions, honest countdown and stakes
    const dp = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE; M.UI.mapView = null;
      document.querySelector('[data-act="pick-drill"]').click(); await wait(80);
      const rows = document.querySelectorAll('.dl-row [data-act="drill"][data-kc]').length, topics = document.querySelectorAll('.dl-topic [data-act="drill"][data-topic]').length;
      const nx = (document.querySelector('.dl-row .chip.amber') || {}).textContent;
      const pick = M.packs.math220.kcs.filter((k) => !k.disabled).map((k) => k.id).find((id) => !document.querySelector('.dl-row [data-kc="' + id + '"].primary'));
      document.querySelector('.dl-row [data-act="drill"][data-kc="' + pick + '"]').click(); await wait(60);
      const one = { screen: M.UI.screen, mode: M.UI.run && M.UI.run.mode, kc: M.UI.run && M.UI.run.cur.item.kc, pick };
      M.UI.run = null; M.UI.mapView = 'list'; M.UI.screen = 'map'; M.render(); await wait(40);
      const tb = document.querySelector('.dl-topic [data-act="drill"][data-topic="3"]'); tb.click(); await wait(60);
      const run = M.UI.run, kcs = new Set();
      for (let i = 0; i < 5; i++) { kcs.add(run.cur.item.kc); M.UI.run.index++; M.UI.run.recent.push(run.cur.item.kc); }
      return { rows, kcsN: M.packs.math220.kcs.filter((k) => !k.disabled).length, topics, topicsN: Object.keys(M.packs.math220.topics).length, nx, one, topic: run.filterTopic, topicKc: M.getKC(run.cur.item.kc).topic, ambush: !!run.cur.spec.nemesis };`);
    check('drill picker: every skill and every topic has its own Drill button', dp.rows === dp.kcsN && dp.topics === dp.topicsN && dp.nx === 'Next', dp);
    check('drill picker: a skill that is not the recommended one starts a drill on that skill', dp.one.screen === 'run' && dp.one.mode === 'drill' && dp.one.kc === dp.one.pick, dp.one);
    check('drill picker: a topic drill stays in its topic and never ambushes', dp.topic === '3' && dp.topicKc === '3' && !dp.ambush, dp);

    const rp = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE; localStorage.removeItem('margin-of-error.seen'); M.resetSeen();
      const seen = [], dup = [];
      for (let d = 0; d < 2; d++) {
        M.UI.run = null; M.uiKit.go('map'); await wait(20);
        M.UI.mapView = 'list'; M.render(); await wait(20);
        document.querySelector('.dl-row [data-kc="math220.det"]').click(); await wait(30);
        for (let i = 0; i < 5; i++) { const fp = M.itemPrint(M.UI.run.cur.item); if (seen.includes(fp)) dup.push(d * 5 + i); seen.push(fp); if (i < 4) { M.UI.run.index++; M.UI.run.hist.push({ kc: 'math220.det', surface: M.UI.run.cur.item.surface }); M.UI.nextEncounterForTest(); } }
      }
      return { dup, n: seen.length, stored: (JSON.parse(localStorage.getItem('margin-of-error.seen') || '{}')['math220.det'] || []).length, kcState: !!M.state().kc['math220.det'] };`);
    check('drills: no question repeats across two back-to-back 5-item drills of one skill', rp.n === 10 && rp.dup.length === 0, rp);
    check('drills: the seen-question memory is kept apart from the mastery state', rp.stored === 10 && !rp.kcState, rp);

    const cd = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE; const ex = M.examTime('math220'), real = Date.now; T.when('emch212', 900);
      const at = (ms) => { Date.now = () => ex - ms; M.UI.screen = 'home'; M.render(); const t = document.querySelector('.countdown').textContent; Date.now = real; return t; };
      return { h1: at(68 * 60000), m40: at(40 * 60000), m1: at(60000), h2: at(2 * 3600000), h30: at(30 * 3600000), d3: at(75 * 3600000) };`);
    check('countdown: minutes under an hour, hours and minutes under 3 h, singular units', cd.h1 === '1hour 8 min' && cd.m40 === '40minutes' && cd.m1 === '1minute' && cd.h2 === '2hours' && cd.h30 === '30hours' && /^3days 3h$/.test(cd.d3), cd);

    const st = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE; const now = Date.now();
      M.state().nemeses['emch212:n_is_mg'] = { key: 'emch212:n_is_mg', course: 'emch212', id: 'n_is_mg', kc: 'emch212.incline', surface: 'x', born: now - 5e6, captures: 1, hp: 1, maxHp: 2, wounds: [{ t: now - 6e4, surface: 'y' }], status: 'wounded', last: now - 6e4, due: now + 3 * 3600e3 - 6e4 };
      M.UI.run = null; document.querySelector('[data-act="start"][data-mode="purge"]') ? 0 : 0;
      M.UI.screen = 'home'; M.render(); await wait(20);
      M.UI.startForTest('emch212', 'purge'); await wait(60);
      const bar = document.querySelector('.bossbar'), txt = bar ? bar.textContent : '';
      return { bar: !!bar, practice: /Practice round/.test(txt), promise: /\\+50|Beat it/.test(txt), lair: M.lairKcs({ course: 'emch212', id: 'only_t', kc: 'emch212.nt' }) };`);
    check('ambush bar: a nemesis hit too recently says "practice round" and promises no bounty', st.bar && st.practice && !st.promise, st);
    check('ambushes only strike skills where their trap answer can occur', st.lair.length >= 1 && !st.lair.includes('emch212.polar'), st.lair);

    const lv = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE, P = M.progress;
      await T.drill(M.packs.math220.kcs[0].id); for (let i = 0; i < 5 && M.UI.run; i++) { await T.answer(1); const nb = document.querySelector('[data-act="next"]'); if (nb) { nb.click(); await wait(80); } }
      const titles = [7600, 15500, 18500, 40000, 1e6].map((x) => P.rankOf(x).title);
      let mono = true; for (let x = 0, prev = 0; x < 200000; x += 997) { const r = P.rankOf(x).i; if (r < prev) mono = false; prev = r; }
      return { cxp: P.courseXp('math220'), lv: P.courseLevel('math220').L, total: P.totalLevel(), titles, mono };`);
    check('XP ceiling: ranks continue past Dean without a cap', lv.titles[0] === 'Dean' && lv.titles[1] === 'Emeritus' && /^Laureate I$/.test(lv.titles[2]) && /^Laureate /.test(lv.titles[4]) && lv.titles[4] !== lv.titles[3] && lv.mono, lv);
    check('course levels: XP earned in a course raises its level and the total level', lv.cxp > 0 && lv.lv >= 2 && lv.total === 2 + lv.lv - 1, lv);

    // ---- What the screen may not give away ----
    // Follow-up boxes open from the player's verdict
    const br2 = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE, out = [];
      for (const yes of [true, false]) {
        M.UI.run = null; M.UI.startForTest('math220', 'drill', { kc: 'math220.eigen', n: 5 });
        let it; for (let s = 0; !it; s++) { const x = M.makeItem('math220.eigen', s); if (x.surface === 'check' && x.steps[1].na === !yes) it = x; }
        M.UI.run.cur.item = it; M.UI.run.cur.inputs = it.steps.map(() => ({})); M.render();
        const boxes = () => document.querySelectorAll('.steps .step').length, a = boxes();
        document.querySelector('.opt[data-k="0"]').click(); const b = boxes(); document.querySelector('.opt[data-k="1"]').click(); const c2 = boxes();
        $('.betbtn[data-c="2"]').click(); await wait(60); // nothing is missing, so the bet hands in
        out.push({ yes, a, b, c: c2, credit: M.UI.run.hist[0].credit, txt: $('.fb').innerText.includes('undefined') });
      }
      return out;`);
    check('answer cue: the screen looks the same whichever verdict is right, and opens a box only after you say Yes', br2.every((x) => x.a === 1 && x.b === 2 && x.c === 1 && !x.txt) && br2[0].credit === 0 && br2[1].credit === 1, br2);

    // A gauntlet with a written answer: marking waits for the end, and survives a reload
    const gm = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE; T.holdMarking = true;
      M.UI.startForTest('math220', 'run'); const r = M.UI.run; r.index = 0; r.gauntlet = { name: 'Test', n: 3, sealed: [], res: [] }; r.queue = [{ kc: 'math220.subspace', gauntlet: true }, { kc: 'math220.eigen', gauntlet: true }, { kc: 'math220.tf', gauntlet: true }];
      M.UI.nextEncounterForTest(); M.render(); const leaks = [];
      for (let i = 0; i < 3; i++) { await T.answer(2); if (i < 2 && (M.state().bets.length || document.querySelector('[data-act="mreason"],.model,.fb'))) leaks.push(i); if (i === 1) { document.querySelector('[data-act="go"][data-to="home"]').click(); M.UI.run = null; M.render(); document.querySelector('[data-act="resume"]').click(); await wait(60); } }
      const phase = M.UI.run.cur.phase, marks = document.querySelectorAll('[data-act="mreason"]').length, bets0 = M.state().bets.length;
      document.querySelectorAll('[data-act="mreason"]').forEach((x) => x.click()); $('[data-act="gscore"]').click(); await wait(80); T.holdMarking = false;
      return { leaks, phase, marks, bets0, bets1: M.state().bets.length, end: M.UI.run.cur.phase, ok: M.UI.run.gauntlet.res.map((x) => x.ok), banner: !!document.querySelector('.hyper') };`);
    check('gauntlet: True/False reasons are marked only after all three are in, also after leaving and resuming', gm.leaks.length === 0 && gm.phase === 'gmark' && gm.marks === 2 && gm.bets0 === 0 && gm.bets1 === 3 && gm.end === 'gfb' && gm.ok.every(Boolean), gm);
    const ge = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE; M.UI.startForTest('math220', 'run'); const r = M.UI.run; r.gauntlet = { name: 'Test', n: 3, sealed: [], res: [] }; r.queue = [{ kc: 'math220.det', gauntlet: true }, { kc: 'math220.det', gauntlet: true }, { kc: 'math220.det', gauntlet: true }];
      M.UI.nextEncounterForTest(); M.render(); await T.answer(2); document.querySelector('[data-act="endrun"]').click(); await wait(60); const p = M.UI.run.cur.phase, n = M.UI.run.gauntlet.res.length;
      $('[data-act="gnext"]').click(); await wait(60); return { p, n, screen: M.UI.screen, hist: M.UI.debrief && M.UI.debrief.run.hist.length };`);
    check('gauntlet: ending early scores what you handed in', ge.p === 'gfb' && ge.n === 1 && ge.screen === 'debrief' && ge.hist === 1, ge);

    // Help does not hurt a nemesis
    const hp = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE, out = {};
      for (const hint of [true, false]) {
        M.resetAll(); M.state().settings.sound = false; const key = T.nem('emch212', 'fric_sign', 'emch212.incline', 4);
        M.UI.startForTest('emch212', 'purge'); await wait(60); document.querySelectorAll('.bossin').forEach((x) => x.remove());
        if (hint) { $('[data-act="hint"]').click(); await wait(30); }
        await T.answer(2); out[hint ? 'helped' : 'alone'] = { hp: M.state().nemeses[key].hp, txt: /took no damage/.test($('.fb').innerText) };
      }
      return out;`);
    check('help: a right answer after a hint leaves the nemesis unhurt and says so; alone it is hit', hp.helped.hp === 2 && hp.helped.txt && hp.alone.hp === 1, hp);

    // Drill and check debriefs offer the right next thing
    const dd = await c.evalJs(`
      await T.fresh('math220', 'over'); const M = window.MOE, txt = () => document.querySelector('.nextup .foot').innerText.toLowerCase();
      M.UI.startForTest('math220', 'drill', { kc: 'math220.det', n: 1 }); await T.answer(2); $('[data-act="next"]').click(); await wait(60); const drill = txt(), kick = document.querySelector('.db-hero .kicker').innerText;
      $('[data-act="drill"]').click(); await wait(60); const again = M.UI.run && M.UI.run.mode === 'drill' && M.UI.run.filterKc;
      M.UI.startForTest('math220', 'check'); const tgt = M.UI.run.target, amb = M.UI.run.queue.every((x) => !x.nemesis), kinds = new Set(M.UI.run.queue.map((x) => x.kc).concat(M.UI.run.cur.item.kc)).size;
      await T.answer(2, true); $('[data-act="next"]').click(); await wait(40); const retry = (M.UI.run.later || []).length; document.querySelector('[data-act="endrun"]').click(); await wait(60);
      return { drill, kick, again, tgt, amb, kinds, retry, check: txt() };`);
    check('debrief: a drill offers the same drill, and a run only as a labelled switch', /same drill again/.test(dd.drill) && /switch to a matrices run/.test(dd.drill) && !/another matrices run/.test(dd.drill) && /drill/i.test(dd.kick) && dd.again === 'math220.det', dd);
    check('check: one problem per skill, no ambush, no repeats', dd.tgt === 12 && dd.kinds === 12 && dd.amb && dd.retry === 0 && /check \d+ more/.test(dd.check), dd);

    // Time on a problem counts while the tab is visible
    const tm = await c.evalJs(`await T.fresh('math220'); const M = window.MOE; M.UI.startForTest('math220', 'drill', { kc: 'math220.det', n: 2 }); await wait(2300); await T.answer(2); await wait(1200); $('[data-act="next"]').click(); return (M.state().times.math220 || [])[0];`);
    check('time: solving and reviewing are saved per problem', tm && tm.s >= 2 && tm.s <= 4 && tm.r >= 1 && tm.k === 'math220.det', tm);

    // The real calendar: the home screen before, during and after the exams
    const cal = await c.evalJs(`
      await T.fresh('math220', 'none'); const M = window.MOE; M.packs.emch212.exams = [{ name: 'Final exam', at: new Date('2030-12-14T10:10:00').getTime() }]; M.packs.math220.exam = '2030-12-16T10:10:00'; const txt = () => document.querySelector('#main').innerText, saved = T.off, out = {};
      const at = (iso) => { T.off += new Date(iso).getTime() - Date.now(); M.UI.screen = 'home'; M.render(); return { zero: Array.from(document.querySelectorAll('#main *')).some((e) => e.childElementCount === 0 && e.textContent.trim() === '0' && parseFloat(getComputedStyle(e).fontSize) > 30), coach: !!document.querySelector('.coach'), count: !!document.querySelector('.countdown'), term: /every exam is done/i.test(txt()), act: M.activeNemeses().length, ret: M.retiredNemeses().length, due: document.querySelectorAll('.peeker').length }; };
      T.off += new Date('2030-12-11T12:00:00').getTime() - Date.now(); M.state().created = Date.now();
      M.packs.emch212.kcs.forEach((k) => M.recordAttempt(k.id, { correct: true, credit: 1, surface: 'a' })); M.spawnOrFeedNemesis('emch212', 'n_is_mg', 'emch212.incline', 'a'); M.spawnOrFeedNemesis('math220', 'proj_norm', 'math220.proj', 'a'); M.save();
      out.before = at('2030-12-12T12:00:00'); out.live = at('2030-12-14T11:00:00'); out.between = at('2030-12-14T20:00:00'); out.after = at('2030-12-18T12:00:00'); out.january = at('2031-01-20T12:00:00');
      out.pred = Object.keys(M.state().predictions).filter((k) => !M.state().predictions[k].none);
      document.querySelector('[data-act="away"][data-id="emch212"]').click(); await wait(40); out.open = { act: M.activeNemeses().length, run: !!document.querySelector('.hero .actions [data-act="start"][data-mode="descent"][data-course="emch212"]') }; // brought back: home is its campus again
      M.uiKit.go('courses'); document.querySelector('[data-act="away"][data-id="emch212"]').click(); await wait(40); out.rest = M.activeNemeses().length; M.uiKit.go('home'); out.quiet = /every exam is done/i.test(txt()) && !document.querySelector('.hero');
      for (const s of ['map', 'beasts', 'stats', 'brief', 'help']) { M.UI.screen = s; M.render(); if (/undefined|NaN|Infinity/.test(txt())) out.bad = (out.bad || []).concat(s); }
      T.off = saved; T.term('ahead'); return out;`);
    check('calendar: before and between exams the next exam leads, and the coach speaks while there is a choice', cal.before.count && cal.before.coach && !cal.before.term && cal.between.count && cal.before.act === 2 && cal.between.act === 1 && cal.between.ret === 1, cal);
    check('calendar: during an exam its nemeses are still yours', cal.live.act === 2 && !cal.live.term, cal.live);
    check('calendar: after finals there is a finished-term home, no giant 0, no coach, no active nemesis', ['after', 'january'].every((k) => cal[k].term && !cal[k].zero && !cal[k].coach && !cal[k].count && cal[k].act === 0 && cal[k].ret === 2 && cal[k].due === 0), cal);
    check('calendar: the estimate was sealed, and a course that is brought back wakes, and rests again when it is put away', cal.pred.join() === 'emch212' && cal.open.act === 1 && cal.open.run && cal.rest === 0 && cal.quiet, cal);
    check('calendar: no screen prints undefined, NaN or Infinity after finals', !cal.bad, cal.bad);

    // A version 1 save in the browser: kept aside untouched, then upgraded
    const bk = await c.evalJs(`
      await T.fresh('emch212'); const M = window.MOE; const v1 = JSON.stringify({ v: 1, created: Date.now() - 9e8, kc: { 'emch212.line_const': { n: 3, ok: 2, strength: 0.5, half: 12, last: Date.now() - 1e7, lastOk: Date.now() - 1e7, delayedOk: true, novelOk: false, lastCorrect: true, surfaces: ['a'], okSurfaces: ['a'], hist: [1, 0, 1] } }, nemeses: {}, bets: [{ t: Date.now() - 1e7, course: 'emch212', kc: 'emch212.line_const', chips: 2, ok: 1 }], runs: [], log: [], unknownErrors: [], disputes: [], settings: { sound: false } });
      localStorage.clear(); localStorage.setItem('margin-of-error.v1', v1); M.load(); M.save(); M.load();
      return { same: localStorage.getItem('margin-of-error.before-2.0') === v1, mem: M.state().mem, n: M.state().kc['emch212.line_const'].n };`);
    check('upgrade: the old save is kept aside, byte for byte', bk.same && bk.mem === 2 && bk.n === 3, bk);

    const rs = await c.evalJs(`
      await T.fresh('emch212', 'over'); const M = window.MOE; localStorage.setItem('margin-of-error.before-2.0', 'x'); M.resetAll(); const gone = !localStorage.getItem('margin-of-error.before-2.0');
      localStorage.setItem('margin-of-error.v1', '{"kc": broken'); M.load(); M.save(); const kept = localStorage.getItem('margin-of-error.unreadable') === '{"kc": broken' && !!M.loadError; M.loadError = null; M.resetAll();
      M.state().predictions = { emch212: { t: 1, model: 1, lo: 0.5, hi: 0.6, coverage: 1 }, math220: { t: 1, model: 1, lo: 0.5, hi: 0.6, coverage: 1 } }; M.UI.screen = 'home'; M.render();
      const a = document.querySelector('#act-emch212'), b = document.querySelector('#act-math220'); a.focus(); a.value = '88'; a.dispatchEvent(new Event('change', { bubbles: true })); b.focus(); await wait(60);
      return { gone, kept, focus: document.activeElement.id, num: document.querySelector('.mg-num') && document.querySelector('.mg-num').innerText };`);
    check('reset really deletes the pre-upgrade copy; an unreadable save is set aside, not overwritten', rs.gone && rs.kept, rs);
    check('scores: tabbing to the next box keeps the cursor there, and the margin updates', rs.focus === 'act-math220' && rs.num === '±33', rs);

    const keep = await c.evalJs(`
      await T.fresh('math220'); const M = window.MOE; M.UI.startForTest('math220', 'run'); const r = M.UI.run; r.gauntlet = { name: 'Test', n: 3, sealed: [], res: [] }; r.queue = [{ kc: 'math220.det', gauntlet: true }, { kc: 'math220.det', gauntlet: true }, { kc: 'math220.det', gauntlet: true }];
      M.UI.nextEncounterForTest(); M.render(); await T.answer(2); M.UI.run = null; M.UI.screen = 'home'; M.render();
      document.querySelector('[data-act="start"][data-mode="boss"]').click(); await wait(40); const asked = !!document.querySelector('.modal'); document.querySelector('.modal [data-d="cancel"]').click(); await wait(30);
      return { asked, still: JSON.parse(localStorage.getItem('margin-of-error.run')).gauntlet.sealed.length, run: !!M.UI.run };`);
    check('a new run never silently drops sealed gauntlet answers', keep.asked && keep.still === 1 && !keep.run, keep);

    // ---- Your own exam date, for a course without files; and what a first visit does not show ----
    const xd = await c.evalJs(`await T.fresh('math220', 'none'); const M = window.MOE, out = {}, ask = async (v) => { $('[data-act="exam-date"]').click(); await wait(40); const i = document.querySelector('.modal input'); i.value = v; document.querySelector('.modal [data-d="ok"]').click(); await wait(60); }, iso = (h) => { const d = new Date(Date.now() + h * 3600e3 - new Date().getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
      out.calm = !document.querySelector('.coach') && document.querySelectorAll('#main .btn.primary').length === 1; await ask(iso(-30)); out.past = [M.examTime('math220') === Infinity, M.away('math220')].join(); await ask(iso(50)); out.count = !!document.querySelector('.countdown'); out.h = Math.round((M.examTime('math220') - Date.now()) / 3600e3);
      await ask(''); out.none = M.examTime('math220') === Infinity && !document.querySelector('.countdown'); M.uiKit.go('courses'); M.courses.act('open', { dataset: { id: 'emch212' } }); await wait(40); out.bare = !document.querySelector('[data-act="cx-remove"],[data-act="cx-export"]'); M.courses.view.course = null; return out;`);
    check('exam date: a day that is over is refused, one ahead counts down, an empty one takes it away', xd.past === 'true,false' && xd.count && xd.h === 50 && xd.none, xd); check('a first visit has one amber button and no coach, and an untouched course offers nothing to remove', xd.calm && xd.bare, xd);

    const ud = await c.evalJs(`await T.fresh('emch212', 'none'); const M = window.MOE, X = M.shelf, rec = (l) => { X.recs.emch212 = Object.assign({}, X.rec('emch212'), { docs: [], units: [], assess: l.map(([title, h], i) => ({ id: 'q' + i, title, at: h == null ? null : Date.now() + h * 3600e3, kind: 'exam', weight: 0, points: 0, from: 'mine' })) }); X.build('emch212'); return M.away('emch212'); };
      const out = { open: rec([['Exam 1', -200], ['Final exam', null]]), over: rec([['Exam 1', -300], ['Final exam', -200]]) }; delete X.recs.emch212; X.build('emch212'); return out;`);
    check('a course whose final has no date yet stays on after the first exam; when all are over it rests', ud.open === false && ud.over === true, ud);
    const as = await c.evalJs(`await T.fresh('emch212', 'none'); const M = window.MOE; M.recordBet('emch212', 'emch212.nt', 1, 1); M.save(); const kv = M.shelf.kv, put = kv.put, before = M.exportJSON(); kv.put = () => Promise.reject(new Error('full')); let said = ''; try { await M.safe.aside('before an import'); } catch (e) { said = e.message; } kv.put = put; await M.safe.aside('before an import'); return { said, copies: (await M.safe.copies()).length, same: M.exportJSON() === before };`);
    check('nothing replaces your progress when no copy of it could be kept', /nothing was changed/.test(as.said) && as.copies >= 1 && as.same, as);

    // ---- Lessons: every depth of every lesson, by the buttons on the page ----
    for (const id of ['span', 'indep', 'basis']) {
      const w = await c.evalJs(`await T.fresh('math220', 'over'); T.open('${id}'); await wait(30); const seen = await T.walk('${id}', 'wait'); const d = T.dcur('${id}'); return { seen, solo: d.alone.length, due: d.due - Date.now(), won: d.won.length, kc: Object.keys(window.MOE.state().kc), text: document.querySelector('.dv').innerText };`);
      check('lesson ' + id + ': all depths in order, to the end', w.seen.join() === 'cold,light,word,worked,fade,alone,depths,wait' && w.solo === 2 && w.won === 3, w);
      check('lesson ' + id + ': the check waits a week, and the lesson itself claims no skill', Math.abs(w.due - 7 * 864e5) < 6e4 && !w.kc.length && !/undefined|NaN|\[object/.test(w.text), w);
      const back = await c.evalJs(`const M = window.MOE, d = T.dcur('${id}'); M.UI.screen = 'home'; M.render(); const before = !!document.querySelector('[data-act="dv-due"]'); d.due = Date.now() - 1; d.done -= 7 * 864e5; M.render(); const after = !!document.querySelector('[data-act="dv-due"]'); document.querySelector('[data-act="dv-due"]').click(); await wait(20);
        const beat = d.beat, leak = /${{ span: 'span|lantern', indep: 'independen', basis: 'pivot' }[id]}/i.test(document.querySelector('.dv').innerText), seen = await T.walk('${id}', 'wait'); return { before, after, beat, leak, ret: d.ret, passed: !!d.passed, kc: M.state().kc[M.LESSONS['${id}'].kc].hist };`);
      check('lesson ' + id + ': the Return opens when it is due, gives no hint, and is stored as a late unaided result', !back.before && back.after && back.beat === 'return' && !back.leak && back.passed && back.ret.length === 1 && back.ret[0].first && back.ret[0].right === 2 && back.kc.join() === '1,1', back);
    }
    const again = await c.evalJs(`
      await T.fresh('math220', 'over'); const M = window.MOE; T.open('indep'); await wait(20); await T.walk('indep', 'alone'); const c0 = T.dcur('indep').cur, p0 = document.querySelector('.dv-vecs').innerText;
      M.load(); M.UI.screen = 'home'; M.render(); T.open('indep'); await wait(20); const same = document.querySelector('.dv-vecs').innerText === p0;
      T.dv('blank'); await wait(20); const lines = document.querySelectorAll('.dv-line').length, d = T.dcur('indep'); const helped = d.alone[0].help && !d.alone[0].ok && d.blanks === 1, nem = Object.keys(M.state().nemeses).length; T.dv('next');
      // the pair checker's answer: call a dependent set independent
      let g = 0; while (M.lessonChain(M.lessonProblem('indep', d.cur.seed)).final.indep && g++ < 40) { T.dv('blank'); T.dv('next'); }
      document.querySelector('.dv .opt[data-step="0"][data-k="0"]').click(); T.dv('submit'); await wait(20); const tr = document.querySelector('.trace') && document.querySelector('.trace').innerText; T.dv('said', 0); await wait(20);
      return { same, lines, helped, nem, tr, slip: d.slip, score: M.traceScore() };`);
    check('lesson: your place survives a reload; a blank shows the solution and creates no nemesis', again.same && again.lines > 3 && again.helped && !again.nem, again);
    check('lesson: Trace names the slip, asks, and stores your answer', /two at a time/.test(again.tr || '') && again.slip === 'pairs' && again.score.n === 1 && again.score.yes === 1, again);
    const cold = await c.evalJs(`await T.fresh('math220', 'over'); T.open('span'); await wait(20); const M = window.MOE, d = T.dcur('span'); for (let i = 0; i < 2; i++) { T.put(M.lessonCold('span', i, d.cur.seed).steps); T.dv('submit'); T.dv('next'); } const offered = d.beat; T.dv('skip'); return { offered, beat: d.beat, tested: d.tested };`);
    check('lesson: two right cold answers let you skip to the hard part', cold.offered === 'skip' && cold.beat === 'alone' && cold.tested, cold);
    // what the light board says in words is what it draws, and the keyboard alone can work it
    const lb = await c.evalJs(`await T.fresh('math220', 'over'); T.open('span'); await wait(20); T.dv('blank'); T.dv('next'); T.dv('blank'); T.dv('next'); await wait(20); const r = document.querySelector('#dvw0'); r.focus(); r.value = '-1'; r.dispatchEvent(new Event('input', { bubbles: true })); const a = document.querySelector('#dvread').innerText, keep = document.activeElement.id; const r2 = document.querySelector('#dvw0'); r2.value = '-2'; r2.dispatchEvent(new Event('input', { bubbles: true })); return { a, keep, done: !!document.querySelector('.dv-verdict.ok') };`);
    check('light board: a slider keeps the focus, the text follows, the goal is noticed', /\(−2, −1\)/.test(lb.a) && lb.keep === 'dvw0' && lb.done, lb);
    // no sideways scroll in a half-width window, at any depth
    await c.send('Emulation.setDeviceMetricsOverride', { width: 860, height: 740, deviceScaleFactor: 1, mobile: false });
    const wide = await c.evalJs(`const out = []; for (const id of ['span', 'indep', 'basis']) { await T.fresh('math220', 'over'); T.open(id); for (const b of ['light', 'word', 'worked', 'fade', 'alone', 'depths', 'wait']) { await T.walk(id, b); await wait(30); const x = document.documentElement.scrollWidth; if (x > 861) out.push(id + ':' + b + ':' + x); } } return out;`);
    check('lesson: fits a half-width window at every depth', !wide.length, wide);
    await c.send('Emulation.clearDeviceMetricsOverride');

    // ---- Runs: Trace, blank, too easy, hints by line, rest ----
    const one = (kc, extra) => `await T.fresh('${kc.split('.')[0]}'); const M = window.MOE; await T.drill('${kc}'); const cur = () => M.UI.run.cur; ${extra}`;
    const trc = await c.evalJs(one('emch212.line_const', `
      const slip = async () => { for (let g = 0; g < 30; g++) { const it = cur().item, G = it.graph; if (G) { const i = G.ans.findIndex((a, k) => a && it.steps[k].kind === 'num'), s = M.slipValues(G, G.ans[i], {}).slips.find((x) => x.kind === 'reverse' || x.kind === 'flip' || x.kind === 'sign'); if (s) { T.fill(); const el = document.querySelector('[data-step="' + i + '"][data-f="value"]'); el.value = String(+s.value.toPrecision(5)); el.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.betbtn[data-c="1"]').click(); await wait(60); const k = cur().trace && cur().trace.hyps.findIndex((h) => h.kind === s.kind); if (k >= 0) return [k, s.kind]; } } M.UI.run.target++; if (cur().phase === 'answer') { $('[data-act="giveup"]').click(); await wait(40); } document.querySelectorAll('.spawn [data-act="closeov"]').forEach((b) => b.click()); $('#nextbtn').click(); await wait(40); } return null; };
      const a = await slip(); T.early = !!document.querySelector('.trace'); { const st = M.UI.run.cur.relit; document.querySelector('.rlb[data-i="' + st.opts.findIndex((o) => o.ok) + '"]').click(); await wait(60); } const txt = document.querySelector('.trace').innerText, marks = document.querySelectorAll('.trace mark').length, bad = document.querySelectorAll('.lines li.relit').length; document.querySelectorAll('[data-act="trace"]')[a[0]].click(); await wait(20); const first = Object.keys(M.state().nemeses).filter((k) => /tag:/.test(k)).length;
      return { early: T.early, a, txt, marks, bad, first, traces: M.state().traces.length, twice: M.recordTrace('emch212.line_const', 1, a[1], 0.9, true), no: M.recordTrace('emch212.line_const', 2, 'drop', 0.9, false) };`));
    check('Trace: waits until you found the line, names the slip there, and one yes does not create a nemesis', !trc.early && trc.a && trc.marks >= 1 && trc.bad === 1 && trc.first === 0 && trc.traces === 1, trc);
    check('Trace: the same slip on a second problem does', trc.twice === true && trc.no === false, trc);
    const blk = await c.evalJs(one('emch212.incline', `
      const ins = M.UI.run.insight; $('[data-act="blank"]').click(); await wait(80); const k = M.state().kc['emch212.incline'];
      return { lost: ins - M.UI.run.insight, nem: Object.keys(M.state().nemeses).length, blanks: k.blanks, again: (k.again - Date.now()) / 3600e3, txt: document.querySelector('.fb').innerText, lines: document.querySelectorAll('.lines li').length };`));
    check('blank: costs nothing, hunts nobody, comes back after a night, and shows the lines', blk.lost === 0 && blk.nem === 0 && blk.blanks === 1 && blk.again > 4 && blk.lines > 1 && /blank is honest/i.test(blk.txt), blk);
    const hin = await c.evalJs(one('emch212.incline', `
      let g = 0; while ($('[data-act="hint"]') && g++ < 12) { $('[data-act="hint"]').click(); await wait(10); } const list = document.querySelector('.lines.hints'); return { g, n: list && list.children.length, answerShown: !!(list && list.querySelector('strong')), help: cur().assisted };`));
    check('hints: line by line, and a hint never prints the result', hin.g >= 2 && hin.n >= 2 && !hin.answerShown && hin.help, hin);
    const ez = await c.evalJs(`
      await T.fresh('math220', 'ahead'); const M = window.MOE; M.packs.math220.exam = new Date(Date.now() + 40 * 864e5).toISOString(); M.UI.startForTest('math220', 'run'); let g = 0, r = {};
      while (g++ < 6) { T.answer && await T.answer(2); const b = $('[data-act="tooeasy"]'); if (b) { const kc = M.UI.run.cur.item.kc; b.click(); await wait(20); $('#nextbtn').click(); await wait(60); r = { kc, hard: M.UI.run.cur.spec.hard, same: M.UI.run.cur.item.kc === kc, chip: /Harder version/i.test(document.querySelector('#main').innerText) }; await T.answer(2); r.rest = M.restingSkill(kc); M.packs.math220.exam = new Date(Date.now() + 2 * 864e5).toISOString(); delete M.state().kc[kc].restTo; M.recordAttempt(kc, { correct: true, credit: 1, surface: 'x', hard: true }); r.near = M.restingSkill(kc); break; } $('#nextbtn').click(); await wait(60); } return r;`);
    check('too easy: one harder version, and solving it rests the skill, but never in the last three days before the exam', ez.hard && ez.same && ez.chip && ez.rest && !ez.near, ez);
    const tmk = await c.evalJs(one('math220.span', `
      $('[data-act="blank"]').click(); await wait(80); const b = $('.teachme [data-act="dv-open"]'); if (!b) return 'no link'; b.click(); await wait(40); const on = !!$('.dv'), back = $('.dv [data-act="resume"]'); back.click(); await wait(80); return { on, back: M.UI.screen, kc: M.UI.run && M.UI.run.cur.item.kc };`));
    check('a practice problem links to its lesson, and the lesson links back to the run', tmk.on && tmk.back === "run" && tmk.kc === "math220.span", tmk);

    check('no uncaught page errors', c.errors.length === 0, c.errors.slice(0, 5));
  } catch (e) {
    fail++; console.log('FAIL  harness: ' + (e.stack || e));
  } finally {
    await stop(b, c); srv.close();
    setTimeout(() => { try { fs.rmSync(b.dir, { recursive: true, force: true }); } catch (e) { /* locked on Windows */ } }, 500);
  }
  console.log('\n' + clock + ' (' + CLOCKS[clock] + '): ' + pass + ' passed, ' + fail + ' failed\n');
  return fail;
}
(async () => {
  const one = (process.argv.find((a) => a.startsWith('--clock=')) || '').slice(8), list = one ? [one] : Object.keys(CLOCKS); let bad = 0;
  for (const k of list) { console.log('---- browser clock: ' + k + ' ----'); bad += await suite(k); }
  setTimeout(() => process.exit(bad ? 1 : 0), 700);
})();
