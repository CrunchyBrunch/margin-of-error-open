/* In a real browser: the light, the full-screen dive, the verdict you can read at once, and the way back in.
   Run: node tests/look.js       This browser has no graphics card, so it also proves that the plain fallback works.
   It checks that things are in reach and tell the truth. It cannot check that they look good. */
'use strict';
const { stop, fs, sleep, findBrowser, serve, launch, cdp, HELPERS } = require('./browser.js');
let pass = 0, fail = 0; const check = (name, ok, info) => { if (ok) { pass++; console.log('ok    ' + name); } else { fail++; console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info).slice(0, 900) : '')); } };

(async () => {
  const exe = findBrowser(); if (!exe) { console.log('No Chrome/Edge found; set CHROME_PATH.'); process.exit(2); }
  const srv = await serve(), b = await launch(exe), c = cdp(b.ws); await c.ready;
  const size = (w, h) => c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  try {
    await c.send('Page.enable'); await c.send('Runtime.enable'); await size(1280, 800);
    await c.send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/' }); for (let i = 0; i < 80; i++) { await sleep(150); try { if (await c.evalJs(`return !!(window.MOE && MOE.packs && MOE.packs.emch212 && document.querySelector('#main'))`)) break; } catch (e) { /* still loading */ } }
    await c.evalJs(HELPERS + `
      T.dive = async (o) => { MOE.UI.startForTest('emch212', 'descent', Object.assign({ seed: 77, current: 'still' }, o)); await wait(60); };
      // Put a known numeric problem in the open room, so each check meets the same screen.
      T.pose = async (kc, seed) => { document.querySelector('.door').click(); await wait(60); const cur = MOE.UI.run.cur; cur.item = MOE.makeItem(kc, seed); cur.inputs = cur.item.steps.map(() => ({})); cur.plan = false; MOE.render(); await wait(40); };
      T.seen = (q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; };
      return 1`);

    // ---- light ----
    const l0 = await c.evalJs(`await T.fresh('emch212', 'none'); return { ok: MOE.scene.ok, why: MOE.scene.why || '', plain: document.body.classList.contains('noscene') };`);
    check('without a graphics card the plain look takes over', l0.ok || (l0.plain && !!l0.why), l0);
    const li = await c.evalJs(`await T.dive(); await T.pose('emch212.proj_level', 5); const lamp = () => +getComputedStyle(document.documentElement).getPropertyValue('--lamp'); await wait(700); const out = [lamp()]; // the glow from the doors fades first
      for (const k of [1, 2, 3]) { document.querySelector('.betbtn[data-c="' + k + '"]').click(); await wait(700); out.push(lamp()); } return out;`);
    check('the light grows with the bet', li[0] < li[1] && li[1] < li[2] && li[2] < li[3], li);

    // ---- home ----
    const hm = await c.evalJs(`await T.fresh('emch212', 'none'); const lead = document.querySelector('.lead'); return { primary: lead.querySelectorAll('.btn.primary').length, more: !lead.querySelector('details.more').open, modes: [...lead.querySelectorAll('details.more [data-mode]')].map((x) => x.dataset.mode), lair: document.querySelectorAll('.stratum.lair .st-shaft .creature').length, stars: document.querySelectorAll('.stars > *').length };`);
    check('home has one main button, and the other modes wait behind one line', hm.primary === 1 && hm.more && ['check', 'boss', 'run'].every((m) => hm.modes.includes(m)), hm);
    check('the Warden stands in the level it guards', hm.lair === 1, hm);
    const ln = await c.evalJs(`const go = async (v) => { document.querySelector('[data-act="len"][data-v="' + v + '"]').click(); await wait(30); document.querySelector('.actions [data-mode="descent"]').click(); await wait(80); const n = MOE.UI.run.d.map.length; MOE.UI.run = null; localStorage.removeItem('margin-of-error.run'); MOE.uiKit.go('home'); await wait(30); return n; }; return { short: await go(10), full: await go(25), kept: MOE.state().settings.sessionMin };`);
    check('a short dive is less than half as deep as a full one', ln.short * 2 < ln.full && ln.short >= 4 && ln.kept === 25, ln);

    // ---- a dive fills the screen, and leaving it loses nothing ----
    const im = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); const bars = document.querySelectorAll('.top').length, focus = document.activeElement.className;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true })); await wait(80); const cur = MOE.UI.run.cur, seed = cur.item && cur.item.seed;
      document.querySelector('.hud [data-act="go"][data-to="home"]').click(); await wait(60); const home = MOE.UI.screen, back = document.querySelector('[data-act="resume"]'); back.click(); await wait(80);
      return { bars, home, same: !!seed && MOE.UI.run.cur.item.seed === seed, screen: MOE.UI.screen };`);
    check('a dive hides the site menu; key 1 opens the first door', im.bars === 0 && im.same, im);
    check('the pause button keeps the dive, and Resume returns to the same problem', im.home === 'home' && im.same && im.screen === 'run', im);

    // ---- a problem ----
    const pb = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); const st = document.querySelector('.stuck'), out = { on: document.querySelectorAll('.betbtn.on').length, focus: document.activeElement.matches('.betbtn'), closed: !st.open, opts: [...st.querySelectorAll('[data-act]')].map((x) => x.dataset.act) };
      st.open = true; st.querySelector('[data-act="hint"]').click(); await wait(60); out.stays = document.querySelector('.stuck').open; out.helped = MOE.UI.run.cur.assisted; return out;`);
    check('no bet looks chosen before you choose one', pb.on === 0 && !pb.focus, pb);
    check('help sits behind "Stuck?" and stays open once used', pb.closed && pb.opts.join() === 'hint,blank,giveup' && pb.stays && pb.helped, pb);

    await size(863, 820);
    const fit = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); const out = { ask: T.seen('.prompt'), bet: T.seen('.betbtn[data-c="3"]') }; document.querySelector('.betbtn[data-c="2"]').click(); await wait(40); const b = document.querySelector('[data-act="submit"]'); out.go = b.offsetParent !== null && T.seen('[data-act="submit"]'); return out;`);
    check('863 px: the question, the bet and (after an early bet) Submit are in view together', fit.ask && fit.bet && fit.go, fit);

    // ---- one move: the bet hands the answer in ----
    const one = await c.evalJs(`const type = (i, v) => { const e = document.querySelector('#in' + i); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, key = (k) => (document.activeElement || document).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), cur = () => MOE.UI.run.cur, shown = (q) => { const e = document.querySelector(q); return !!e && e.offsetParent !== null; };
      await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); const out = { submit0: shown('[data-act="submit"]'), selects: [...document.querySelectorAll('.enc select')].filter((x) => x.offsetParent).length, h0: document.querySelector('#enc').offsetHeight };
      const st = cur().item.steps, val = st.map((s) => String(+s.answer.toPrecision(4))); type(0, val[0] + ' ' + st[0].units.correct); out.chip = document.querySelector('.unit.on[data-step="0"]').dataset.u; key('Enter'); await wait(30); out.box = document.querySelector('#in0').value; out.unit = cur().inputs[0].unit; out.at1 = document.activeElement.id;
      type(1, val[1]); out.h1 = document.querySelector('#enc').offsetHeight; key('Enter'); await wait(30); out.toChips = document.activeElement.className; const goal = document.querySelector('.unit[data-step="1"][data-u="' + st[1].units.correct + '"]'); for (let k = 0; k < 6 && document.activeElement !== goal; k++) key('ArrowRight'); document.activeElement.click(); await wait(30); out.at2 = document.activeElement.id; out.asleep = !document.querySelector('.bet.ready');
      type(2, val[2]); document.querySelector('.unit[data-step="2"][data-u="' + st[2].units.correct + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); await wait(30); out.locked = !!cur().lock; out.awake = !!document.querySelector('.bet.ready'); out.phase = cur().phase; document.querySelector('.betbtn[data-c="3"]').click(); await wait(80); out.after = cur().phase; out.ok = cur().outcome && cur().outcome.ok; out.chips = cur().chips; return out;`);
    check('with every box filled the flames wake up, and one click on a bet hands the answer in', one.asleep && one.awake && one.phase === 'answer' && one.after === 'fb' && one.ok && one.chips === 3 && !one.submit0 && !one.locked, one);
    check('a unit can be typed after the number, or picked by click or by arrow keys; Enter leads on', one.chip === 's' && one.box === '2.573' && one.unit === 's' && one.at1 === 'in1' && /unit/.test(one.toChips) && one.at2 === 'in2' && one.selects === 0, one);
    check('nothing moves while you type a number', one.h0 === one.h1, one);
    const early = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); const cur = () => MOE.UI.run.cur; document.querySelector('.betbtn[data-c="1"]').click(); await wait(40); const waits = cur().phase, b = document.querySelector('[data-act="submit"]'), there = b.offsetParent !== null; T.fill(); await wait(30); const still = cur().phase; document.querySelector('[data-act="submit"]').click(); await wait(80); return { waits, there, still, end: cur().phase, chips: cur().chips };`);
    check('a bet chosen before the boxes are full only waits, and Submit appears', early.waits === 'answer' && early.there && early.still === 'answer' && early.end === 'fb' && early.chips === 1, early);
    const us = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); const box = () => document.querySelector('#in0'), out = {}; for (const v of ['0.5 1/s', '0.5 s', '.5m', '3 min', '5e-3s', '2*4 s', '12', '7 kg']) { const e = box(); document.querySelectorAll('.unit[data-step="0"].on').forEach(() => { MOE.UI.run.cur.inputs[0].unit = ''; }); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); await wait(10); out[v] = [e.value, MOE.UI.run.cur.inputs[0].unit || '']; } return out;`);
    check('typed units are read right, and an unknown one is left alone', JSON.stringify(us) === JSON.stringify({ '0.5 1/s': ['0.5', '1/s'], '0.5 s': ['0.5', 's'], '.5m': ['.5', 'm'], '3 min': ['3', 'min'], '5e-3s': ['5e-3', 's'], '2*4 s': ['2*4', 's'], '12': ['12', ''], '7 kg': ['7 kg', ''] }) || Object.entries({ '0.5 1/s': ['0.5', '1/s'], '0.5 s': ['0.5', 's'], '.5m': ['.5', 'm'], '3 min': ['3', 'min'], '5e-3s': ['5e-3', 's'], '2*4 s': ['2*4', 's'], '12': ['12', ''], '7 kg': ['7 kg', ''] }).every(([k, v]) => us[k][0] === v[0] && us[k][1] === v[1]), us);

    const caret = await c.evalJs(`const out = []; for (const seed of [77, 78, 79, 80, 81]) { await T.fresh('emch212', 'none'); await T.dive({ seed }); document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true })); await wait(90); const cur = MOE.UI.run.cur, k = cur.item && cur.item.steps[0].kind, box = !/^(choice|tf|text)$/.test(k); if (document.activeElement.id !== (box ? 'in0' : 'enc')) out.push([seed, k, document.activeElement.id]); } return out;`);
    check('entering a room puts the caret in the first box, or the focus on the choices', caret.length === 0, caret);

    // ---- home: opening a level moves nothing ----
    const lv = await c.evalJs(`const at = () => { const q = document.querySelector('.st-shaft .creature').getBoundingClientRect(), s = document.querySelector('.st-shaft.end').getBoundingClientRect(); return [q.top + scrollY, q.left, s.height, document.querySelectorAll('.stratum')[3].getBoundingClientRect().top + scrollY].map(Math.round).join(); }, out = [];
      await T.fresh('emch212', 'none'); await wait(600); const node = document.querySelector('.st-shaft .creature'); const base = at(); // a new student: the first level is the Warden's own
      for (const i of [0, 1, 4, 7]) { document.querySelectorAll('.st-row')[i].click(); await wait(20); const now = at(), b = document.querySelectorAll('.st-body'); if (now !== base || b.length !== 1 || !b[0].closest('.stratum').contains(document.querySelectorAll('.st-row')[i])) out.push([i, base, now, b.length]); await wait(400); if (at() !== base) out.push([i, 'later', at()]); const q = b[0].getBoundingClientRect(), sh = document.querySelector('.st-shaft').getBoundingClientRect(); if (q.top < 0 || q.bottom > innerHeight + 1 || q.right > sh.left) out.push([i, 'panel', Math.round(q.top), Math.round(q.bottom), Math.round(q.right)]); }
      const kept = document.querySelector('.st-shaft .creature') === node; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); const esc = document.querySelectorAll('.st-body').length; document.querySelectorAll('.st-row')[1].click(); document.querySelector('.sky-main').click(); return { out, kept, esc, away: document.querySelectorAll('.st-body').length };`);
    check('home: opening a level moves neither the Warden nor the ground, and the panel is in view beside the shaft', lv.out.length === 0 && lv.kept, lv);
    check('home: Esc or a click elsewhere closes the level', lv.esc === 0 && lv.away === 0, lv);
    const tx = await c.evalJs(`return ['S_T', '4a_aV', '[x]_B', 'p²_rms', 'L_A,total', 'a < b & c_d', 'plain'].map(MOE.tx).join(' | ')`);
    check('labels: subscripts are set small, and the text stays safe', tx === 'S<sub>T</sub> | 4a<sub>a</sub>V | [x]<sub>B</sub> | p²<sub>rms</sub> | L<sub>A,total</sub> | a &lt; b &amp; c<sub>d</sub> | plain', tx);
    const raw = await c.evalJs(`const bad = []; for (const [kc, n] of [['math220.eigen', 3], ['emch212.proj_height', 3], ['math220.gs', 2]]) { const id = kc.split('.')[0]; if (!MOE.getKC(kc)) continue; for (let s = 1; s <= n; s++) { await T.fresh(id, 'ahead'); MOE.UI.startForTest(id, 'drill', { kc, n: 5 }); const cur = MOE.UI.run.cur; cur.item = MOE.makeItem(kc, s * 7); cur.inputs = cur.item.steps.map(() => ({})); MOE.render(); await T.answer(1, true); await wait(700); const b = document.querySelector('[data-act="relight-show"]'); if (b) { b.click(); await wait(40); } const m = /\\S*\\p{L}_\\S+/u.exec(document.querySelector('#main').innerText); if (m) bad.push(kc + ': ' + m[0]); } } return bad;`);
    check('no raw underscore reaches the player', raw.length === 0, raw);
    const speed = await c.evalJs(`const out = {}; await T.fresh('emch212', 'none'); MOE.state().settings.motion = true; await T.dive(); await wait(300); let t = performance.now(); document.querySelector('.door').click(); while (document.getAnimations().some((a) => a.effect.target && a.effect.target.id === 'enc' && a.playState === 'running')) await wait(16); out.room = Math.round(performance.now() - t); const cur = MOE.UI.run.cur; cur.item = MOE.makeItem('emch212.proj_level', 5); cur.inputs = cur.item.steps.map(() => ({})); MOE.render(); T.fill(); await wait(20); document.querySelector('.betbtn[data-c="2"]').click(); out.lag = parseFloat(document.querySelector('.fb').style.getPropertyValue('--lag')) * 1000; t = performance.now(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); while (document.body.classList.contains('hushed') || +getComputedStyle(document.querySelector('.fb .verdict')).opacity < 1) await wait(5); out.key = Math.round(performance.now() - t); await wait(60); out.stay = MOE.UI.run.cur.phase; return out;`);
    check('it is quick: a room stands within half a second, and the sketch has run after a second and a quarter; one key brings the verdict at once', speed.room < 500 && speed.lag <= 1400 && speed.key < 120 && speed.stay === 'fb', speed);

    // ---- one way out, one map ----
    const ps = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); const key = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), vis = (q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent !== null).length; const out = { strip: vis('.hud .dstrip'), map: vis('.dmap'), closed: vis('[data-act="endrun"]') + vis('.hud [data-to="home"]') };
      key('Escape'); await wait(30); out.open = vis('.hud [data-act="endrun"]') + vis('.hud [data-to="home"]'); out.focus = document.activeElement.dataset.to; key('1'); await wait(30); out.held = !MOE.UI.run.cur.item; key('Escape'); await wait(30); out.shut = vis('[data-act="endrun"]'); key('1'); await wait(60); out.went = !!MOE.UI.run.cur.item; out.strip2 = vis('.hud .dstrip'); return out;`);
    check('Esc opens one pause menu with both ways out, holds the keys while it is open, and closes it again', ps.closed === 0 && ps.open === 2 && ps.focus === 'home' && ps.held && ps.shut === 0 && ps.went, ps);
    check('the path is drawn once: as the map between rooms, in the bar inside one', ps.strip === 0 && ps.map === 1 && ps.strip2 === 1, ps);

    // ---- the verdict ----
    for (const [w, h] of [[1280, 800], [863, 820]]) { // the second one is the window the player really uses
      await size(w, h);
      const v = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5);
        const seen = { dying: 0 }, mo = new MutationObserver(() => { if (document.querySelector('.lamps i.dying')) seen.dying = 1; }); mo.observe(document.body, { subtree: true, childList: true });
        await T.answer(3, true); mo.disconnect(); await wait(900); const fb = document.querySelector('.fb');
        const key = [...document.querySelectorAll('.stepres.num.bad, .versus')].map((x) => [!!x.querySelector('.you').textContent, !!x.querySelector('.ans').textContent]);
        return { go: T.seen('#nextbtn'), verdict: T.seen('.fb .verdict h2'), first: T.seen('.stepres.num.bad, .versus'), key, boxes: document.querySelectorAll('.steps .inp').length, dying: seen.dying, lamps: MOE.UI.run.d.lamps, strip: document.querySelector('.dstrip i').className, sol: document.querySelectorAll('.enc-s .rlb').length, text: fb.innerText.slice(0, 200) };`);
      check(w + ' px: after a miss the verdict, your line against the key and "Go on" are all in view', v.go && v.verdict && v.first && v.key.length === 3 && v.key.every((x) => x[0] && x[1]), v);
      check(w + ' px: one lamp dies on screen and the path marks the room', v.dying === 1 && v.lamps === 2 && /r0/.test(v.strip), v);
      check(w + ' px: the solution waits with one dark line, and nothing you typed is shown twice', v.sol >= 2 && v.boxes === 0, v);
    }

    // ---- a new nemesis, told inside the verdict ----
    const bn = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); document.querySelector('.door').click(); await wait(60); let it; for (let s = 1; !it && s < 400; s++) { const x = MOE.makeItem('emch212.proj_level', s); if (x.steps.length === 1 && x.steps[0].kind === 'choice' && (x.steps[0].traps || []).length) it = x; }
      const cur = MOE.UI.run.cur; cur.item = it; cur.inputs = [{}]; cur.plan = false; MOE.render(); await wait(40); document.querySelector('.opt[data-k="' + it.steps[0].traps[0].value + '"]').click(); await wait(30); document.querySelector('.betbtn[data-c="2"]').click(); await wait(1500);
      return { over: document.querySelectorAll('.spawn').length, born: !!document.querySelector('.fb .diag.born'), nem: Object.keys(MOE.state().nemeses).length, verdict: T.seen('.fb .verdict h2'), go: T.seen('#nextbtn'), right: document.querySelectorAll('.opt.right').length, wrong: document.querySelectorAll('.opt.wrong').length, twice: document.querySelectorAll('.versus').length, focus: document.activeElement.id };`);
    check('a new nemesis appears inside the verdict; nothing covers what you got wrong', bn.over === 0 && bn.born && bn.nem === 1 && bn.verdict && bn.go && bn.focus === 'nextbtn', bn);
    check('a missed choice shows its options once, right and wrong marked', bn.right === 1 && bn.wrong === 1 && bn.twice === 0, bn);
    const seq = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); MOE.UI.run.cur.plan = true; await T.answer(3, true); await wait(900); const n = (q) => document.querySelectorAll(q).length, a = { dark: n('.lines .dark'), tag: n('.errtag'), plan: n('.plancheck') }; document.querySelector('[data-act="relight-show"]').click(); await wait(60); return { a, b: { dark: n('.lines .dark'), tag: n('.errtag') + n('.trace'), plan: n('.plancheck') } };`);
    check('after a miss one thing at a time: first the dark line, then its name and your plan', seq.a.dark === 1 && !seq.a.tag && !seq.a.plan && !seq.b.dark && seq.b.tag > 0 && seq.b.plan === 1, seq);

    // ---- relight the line ----
    await size(1280, 800);
    const rl = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); const M = MOE, cur = () => M.UI.run.cur, out = {};
      document.querySelector('.betbtn[data-c="2"]').click(); await wait(40); // one slip: cosine for sine in the flight time
      T.fill(); { const e = document.querySelector('#in0'); e.value = String(+(2 * 22 * Math.cos(35 * Math.PI / 180) / 9.81).toPrecision(4)); e.dispatchEvent(new Event('input', { bubbles: true })); } await wait(30); document.querySelector('[data-act="submit"]').click(); await wait(1500);
      document.querySelectorAll('.spawn [data-act="closeov"]').forEach((b) => b.click()); await wait(60);
      const st = cur().relit; out.opts = st.opts.length; out.mine = st.opts.some((o) => /cos 35/.test(o.work) && !o.ok); out.ask = document.querySelector('.rl-q').textContent; out.focus = document.activeElement.id;
      out.leak = /This line uses sine|Fix:/.test(document.querySelector('#main').innerText); out.dark = M.audio.mood.glow; out.dim = document.querySelector('#nextbtn').classList.contains('primary');
      const no = st.opts.findIndex((o) => /cos 35/.test(o.work)); document.querySelector('.rlb[data-i="' + no + '"]').click(); await wait(60); out.says = document.querySelector('.rlb.no').innerText; out.open = !!document.querySelector('.rl-q');
      const saved = JSON.parse(localStorage.getItem('margin-of-error.run')); out.kept = saved.cur.relit.tried.length;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: String(1 + st.opts.findIndex((o) => o.ok)), bubbles: true })); await wait(80);
      out.lit = document.querySelectorAll('.lines .relit').length; out.after = document.querySelectorAll('.lines .after').length; out.xp = M.UI.run.xpLog.relit; out.light = M.audio.mood.glow; out.next = document.activeElement.id; out.how = M.UI.run.hist[0].relit; out.proof = M.state().kc['emch212.proj_level'].wins || 0; return out;`);
    check('relight: the line that broke is dark, and your own slip is one of the choices', rl.opts === 3 && rl.mine && /went dark/.test(rl.ask) && rl.focus === 'relight' && !rl.dim, rl);
    check('relight: nothing on the page gives the answer away first', !rl.leak, rl);
    check('relight: a wrong pick says what it does, and the line stays dark', /uses sine/.test(rl.says) && rl.open && rl.kept === 1, rl);
    check('relight: the right pick lights the line and the ones after it, and counts as practice, not as proof', rl.lit === 1 && rl.after === 2 && rl.xp === 1 && rl.how === 2 && rl.next === 'nextbtn' && rl.proof === 0, rl);
    check('the music closes on a miss and opens when the line is lit', rl.dark < 0 && rl.light > 0, rl);
    const rs = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.pose('emch212.proj_level', 5); document.querySelector('[data-act="blank"]').click(); await wait(80); const ask = document.querySelector('.rl-q').textContent, key = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      key('Enter'); await wait(40); const first = MOE.UI.run.cur.phase; key('Enter'); await wait(80); return { ask, first, then: MOE.UI.run.cur.phase };`);
    check('relight: a blank asks how it starts; one Enter points at it, the second goes on', /How does it start/.test(rs.ask) && rs.first === 'fb' && rs.then !== 'fb', rs);
    const md = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); const M = MOE, top = M.audio.mood, r = M.UI.run; r.d.at = 7; r.d.col = 0; r.d.lamps = 1; M.descent.next(r); M.render(); const low = M.audio.mood; M.uiKit.go('home'); return { top: [top.scene, top.depth], low: [low.scene, low.depth, low.lamps], home: [M.audio.mood.scene, M.audio.mood.depth] };`);
    check('the music goes down with you, thins with your lamps, and opens again at home', md.top[0] === 'shaft' && md.top[1] === 0 && md.low[1] > 0.6 && md.low[2] < 0.5 && md.home[0] === 'home' && md.home[1] === 0, md);

    // ---- the end ----
    await size(1280, 800);
    const en = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); const run = MOE.UI.run; await T.pose('emch212.proj_level', 5); const prompt = run.cur.item.prompt.replace(/<[^>]+>/g, ''), nums = run.cur.item.steps.map((s) => String(+s.answer.toPrecision(3)));
      await T.answer(3); document.querySelector('[data-act="next"]').click(); await wait(60); document.querySelector('[data-act="endrun"]').click(); await wait(60); document.querySelector('.modal [data-d="ok"]').click(); await wait(200);
      const txt = MOE.descent.shareText(MOE.UI.debrief.run); return { txt, leak: nums.filter((n) => txt.includes(n)), words: prompt.split(' ').slice(0, 5).join(' '), again: T.seen('.nextup [data-mode="descent"]'), share: !!document.querySelector('[data-act="share"]'), folded: !document.querySelector('.db-more').open, ahead: /The Warden of/.test((document.querySelector('.ahead') || {}).innerText || ''), terse: [...document.querySelectorAll('.lg-detail, .lg-tiles')].every((e) => e.offsetParent === null), row: new Set([...document.querySelectorAll('.dend .dstrip i')].map((e) => { const q = e.getBoundingClientRect(); return Math.round((q.top + q.bottom) / 6); })).size, starsBefore: MOE.state().runs.length };`);
    check('the end shows the way back in without scrolling, and folds the statistics', en.again && en.share && en.folded, en);
    check('the end names who waits next, draws the path in one row, and keeps the receipt short', en.ahead && en.terse && en.row === 1, en);
    check('the shared result names the course and the path, and no question or answer', /^Margin of Error, Dynamics\n/.test(en.txt) && /🟨/u.test(en.txt) && en.leak.length === 0 && !en.txt.includes(en.words) && !/undefined|NaN|\d%/.test(en.txt), en);
    const sr = await c.evalJs(`MOE.uiKit.go('home'); await wait(40); const a = document.querySelectorAll('.stars > *').length; MOE.state().runs.push({ t: Date.now() - 9e8, end: Date.now() - 9e8, course: 'emch212', mode: 'descent', n: 0, ok: 0, insight: 0, pts: 0, max: 0 }); MOE.render(); return { a, empty: document.querySelectorAll('.stars > *').length };`);
    check('one star for each session you played; an empty one gives none', sr.a === 1 && sr.empty === 1, sr);

    // ---- nothing hangs over the edge ----
    for (const w of [863, 1280, 1920]) {
      await sleep(1200); await size(w, 760); // let sparks from the last check burn out: they were cut to the old width
      const wide = await c.evalJs(`const out = [], see = async (n) => { await wait(50); const x = document.documentElement.scrollWidth; document.querySelectorAll('#main *').forEach((e) => { if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && /auto|scroll/.test(getComputedStyle(e).overflowX)) out.push(n + ' scrolls sideways: ' + e.className); }); if (x > innerWidth + 1) out.push(n + ' ' + x + ' ' + [...document.body.children].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.id || e.className).join()); };
        for (const t of ['none', 'ahead']) { await T.fresh('emch212', t); await see('home ' + t); } for (const s of ['courses', 'map', 'beasts', 'stats', 'help', 'brief']) { MOE.uiKit.go(s); await see(s); }
        await T.dive(); await see('doors'); await T.pose('emch212.proj_level', 5); await see('problem'); await T.answer(3, true); await see('miss');
        const r = MOE.UI.run; r.d.offer = { why: 'camp', l: ['oil', 'moth', 'fork'] }; r.cur = { phase: 'lens', item: null, spec: {}, inputs: [] }; MOE.render(); await see('lens'); r.d.offer = null; r.cur.phase = 'camp'; MOE.render(); await see('camp');
        r.d.at = r.d.map.length - 2; r.d.col = 0; r.cur.phase = 'map'; MOE.render(); await see('last door'); document.querySelector('.door').click(); await see('warden'); return out;`);
      check('every screen fits ' + w + ' px', wide.length === 0, wide);
    }
    check('no page errors', c.errors.length === 0, c.errors.slice(0, 4));
  } catch (e) { fail++; console.log('FAIL  harness: ' + (e.stack || e)); }
  finally { await stop(b, c); srv.close(); setTimeout(() => { try { fs.rmSync(b.dir, { recursive: true, force: true }); } catch (e) { /* locked on Windows */ } }, 500); }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); setTimeout(() => process.exit(fail ? 1 : 0), 700);
})();
