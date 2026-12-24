/* On a real graphics card: the rooms of a dive (js/stage.js, js/scene.js). The other suites run without one, on the plain look.
   Run: node tests/stage.js       SKIP if this computer has no fast WebGL.
   It checks that the picture matches the page, keeps out of the way of the text and costs nothing while you solve. It cannot check that it is beautiful. */
'use strict';
const { stop, sleep, findBrowser, serve, launch, cdp, HELPERS } = require('./browser.js');
let pass = 0, fail = 0; const check = (name, ok, info) => { if (ok) { pass++; console.log('ok    ' + name); } else { fail++; console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info).slice(0, 900) : '')); } };

(async () => {
  const exe = findBrowser(); if (!exe) { console.log('No Chrome/Edge found; set CHROME_PATH.'); process.exit(2); }
  const srv = await serve(), b = await launch(exe, { gpu: true }), c = cdp(b.ws); await c.ready;
  const size = async (w, h) => { await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(350); };
  const move = (x, y) => c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x), y: Math.round(y) });
  try {
    await c.send('Page.enable'); await c.send('Runtime.enable'); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }); await size(1280, 800);
    await c.send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/' }); for (let i = 0; i < 80; i++) { await sleep(150); try { if (await c.evalJs(`return !!(window.MOE && MOE.packs && MOE.packs.emch212 && document.querySelector('#main'))`)) break; } catch (e) { /* still loading */ } }
    await c.evalJs(HELPERS + `
      T.dive = async (o) => { MOE.UI.startForTest('emch212', 'descent', Object.assign({ seed: 77, current: 'still' }, o)); await wait(60); };
      T.room = async (kc, seed) => { const M = MOE; if (M.UI.run.cur.phase === 'map') { document.querySelector('.door').click(); await wait(60); } const cur = M.UI.run.cur; cur.item = M.makeItem(kc, seed); cur.inputs = cur.item.steps.map(() => ({})); cur.plan = true; M.render(); await wait(40); };
      T.boss = async (missed) => { await T.dive({ n: 9 }); const r = MOE.UI.run, d = r.d; d.at = d.map.length - 2; d.col = 0; d.missed = missed || ['emch212.proj_level']; r.cur = { phase: 'map', item: null, spec: {}, inputs: [], ms: 0, rev: 0 }; MOE.render(); };
      T.calm = async () => { for (let i = 0; i < 60 && (MOE.scene.stage.tr || MOE.stage.busy()); i++) await wait(50); await wait(500); };
      const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      // How well a text reads on the picture behind it: its own colour against the brightest twentieth of the pixels under its box.
      T.reads = (el) => { MOE.scene.redraw(); const cv = document.querySelector('#scene'), gl = cv.getContext('webgl'), k = cv.width / parseFloat(cv.style.width), off = cv.classList.contains('abs') ? scrollY : 0, r = el.getBoundingClientRect(), w = Math.max(1, Math.floor(r.width * k)), h = Math.max(1, Math.floor(r.height * k)), px = new Uint8Array(4 * w * h);
        gl.readPixels(Math.floor(r.left * k), cv.height - Math.floor((r.bottom + off) * k), w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); const a = []; for (let i = 0; i < px.length; i += 4) a.push(L(px[i], px[i + 1], px[i + 2])); a.sort((x, y) => x - y);
        const m = getComputedStyle(el).color.match(/[\\d.]+/g).map(Number), t = L(m[0], m[1], m[2]), bg = a[Math.floor(a.length * 0.95)]; return +((Math.max(t, bg) + 0.05) / (Math.min(t, bg) + 0.05)).toFixed(2); };
      T.worst = (q) => { let o = null; document.querySelectorAll(q).forEach((e) => { const r = e.getBoundingClientRect(); if (!r.width || !e.innerText || !e.innerText.trim() || r.top < 0 || r.bottom > innerHeight) return; const v = T.reads(e); if (!o || v < o[0]) o = [v, e.innerText.trim().slice(0, 40)]; }); return o; };
      return 1`);
    const ok = await c.evalJs(`await T.fresh('emch212', 'none'); for (let i = 0; i < 500 && !MOE.scene.why && !MOE.stage.ready(); i++) await wait(50); await wait(300); return { ok: MOE.scene.ok && MOE.stage.ok, why: MOE.scene.why || '' };`);
    if (!ok.ok) { console.log('SKIP  no fast graphics card here (' + ok.why + ')'); await stop(b, c); srv.close(); process.exit(0); }

    // ---- the picture and the page agree ----
    for (const [w, h] of [[863, 820], [1280, 800], [1920, 1000]]) {
      await size(w, h); await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.calm(); return 1`);
      const d = await c.evalJs(`const s = MOE.stage.room(), names = [...document.querySelectorAll('.door .dr-t')].map((e) => e.getBoundingClientRect()); return { kind: s.kind, off: s.doors.map((q, i) => [Math.round(q[0] - names[i].left - names[i].width / 2), Math.round(names[i].top - q[1])]), plinth: Math.max(...names.map((r) => r.bottom)) - s.fl, fits: document.documentElement.scrollHeight <= innerHeight + 1, wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth };`);
      check(w + ' px: every carved door stands over its own name, and the page fits', d.kind === 1 && d.off.every(([x, y]) => Math.abs(x) <= 2 && y >= -2 && y <= 4) && d.plinth <= 0 && d.fits && d.wide, d);
      const seen = []; for (const i of [0, 1, 2]) { const p = await c.evalJs(`const r = document.querySelectorAll('.door .dr-t')[${i}].getBoundingClientRect(); return [r.left + r.width / 2, r.top + 30]`); await move(p[0], p[1]); await sleep(900); seen.push(await c.evalJs(`return T.worst('.door .dr-t > *')`)); }
      check(w + ' px: the names of the doors read at 4.5 to 1 with the lantern right on them', seen.every((x) => x[0] >= 4.5), seen);
      const hd = await c.evalJs(`return [T.worst('.dive2-main > h2'), T.worst('.dive2-main > .dim')]`); check(w + ' px: the line over the doors reads too', hd[0][0] >= 3 && hd[1][0] >= 4.5, hd);
      await c.evalJs(`await T.room('emch212.proj_level', 5); await T.calm(); return 1`); const sl = [];
      for (const k of [0, 1, 2, 3]) sl.push(await c.evalJs(`if (${k}) { document.querySelector('.betbtn[data-c="${k}"]').click(); await wait(1100); } return T.worst('.enc .prompt, .enc .meta b, .enc .plan *, .enc .sl, .enc .unit:not(.on), .enc .odds, .enc .betrule, .enc .kicker')`));
      check(w + ' px: everything on the slate reads at 4.5 to 1, with every light', sl.every((x) => x[0] >= 4.5), sl);
    }

    // ---- the other pages, with the lantern on the words ----
    await size(863, 820); const pg = {};
    for (const s of ['courses', 'map', 'beasts', 'stats', 'help']) {
      await c.evalJs(`await T.fresh('emch212', 'none'); for (const m of Object.keys(MOE.packs.emch212.misconceptions).slice(0, 4)) MOE.spawnOrFeedNemesis('emch212', m, 'emch212.const_a', 'x'); MOE.uiKit.go('${s}'); await T.calm(); return 1`); pg[s] = [99, ''];
      const spots = await c.evalJs(`return [...document.querySelectorAll('#main p, #main .muted, #main .kicker, #main h1, #main h2, #main h3, #main .bc-meta')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.top > 60 && r.bottom < innerHeight && !e.closest('.card, .tree-scroll'); }).slice(0, 6).map((e) => { const r = e.getBoundingClientRect(); return [r.left + Math.min(r.width / 2, 200), r.top + r.height / 2]; })`);
      for (const [x, y] of spots) { await move(x, y); await sleep(650); const w = await c.evalJs(`const e = document.elementFromPoint(${x}, ${y}); const q = e && e.closest('p, .muted, .kicker, h1, h2, h3, .bc-meta'); return q ? [T.reads(q), q.innerText.trim().slice(0, 40)] : null`); if (w && w[0] < pg[s][0]) pg[s] = w; }
    }
    check('words on bare rock read at 4.5 to 1 on every other page, with the lantern on them', Object.values(pg).every((x) => x[0] >= 4.5), pg);

    // ---- still while you solve ----
    await size(1280, 800);
    const st = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.room('emch212.proj_level', 5); await wait(2200); const S = MOE.stage, d0 = S.draw; let n = 0; S.draw = (o) => { n++; return d0(o); }; document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(1800); /* a touch wakes the flame everywhere else */ const idle = n; const i = document.querySelector('#in0'); i.focus(); for (const v of ['1', '1.', '1.2']) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); await wait(120); } const typing = n; S.draw = d0; return { idle, typing, running: MOE.scene.running(), warm: document.querySelectorAll('.warm').length };`);
    check('while you solve no frame is drawn, and typing draws none', st.idle === 0 && st.typing === 0 && !st.running && st.warm === 0, st);

    // ---- the game never waits for the picture ----
    const wk = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.calm(); const was = MOE.stage.room().kind; document.querySelector('.door').click(); const now = { phase: MOE.UI.run.cur.phase, page: !!document.querySelector('.enc .prompt'), room: MOE.stage.room().kind, walk: document.body.classList.contains('walking') }; await T.calm(); return { was, now, then: MOE.stage.room().kind, tr: !!MOE.scene.stage.tr, seen: getComputedStyle(document.querySelector('.enc')).opacity };`);
    check('a door opens at once: the problem is there while the picture still walks', wk.was === 1 && wk.now.phase === 'answer' && wk.now.page && wk.now.room === 1 && wk.now.walk && wk.then === 0 && !wk.tr && wk.seen === '1', wk);
    const hu = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); document.querySelector('.door').click(); await wait(30); await T.room('emch212.proj_level', 5); await T.answer(2); document.querySelector('#nextbtn').click(); await wait(30); const p = MOE.UI.run.cur.phase; await T.calm(); return { p, kind: MOE.stage.room().kind, want: document.querySelector('.door') ? 1 : 0, tr: !!MOE.scene.stage.tr };`);
    check('hurry through three screens, and the picture ends in the right room', hu.kind === hu.want && !hu.tr, hu);

    // ---- who stands there ----
    const f = await c.evalJs(`await T.fresh('emch212', 'none'); await T.boss(); await T.calm(); const g = () => { const x = MOE.scene.stage.cur.fig; return x && { key: x.key, act: x.act && x.act.k, crack: +x.now.crack.toFixed(2), robe: +x.now.robe.toFixed(2), lid: +x.now.lid.toFixed(2), ready: x.f.ready, eyes: x.f.eyes.length }; }; const out = { kind: MOE.stage.room().kind, lair: g() };
      document.querySelector('.door').click(); await T.calm(); await wait(600); out.fight = g(); out.same = MOE.stage.room().kind; await T.answer(3); await wait(30); out.hit = g(); await wait(2200); out.hurt = g(); document.querySelector('#nextbtn').click(); await wait(300); await T.answer(3, true); out.lean = T.corrupted ? g().act : 'skip'; await wait(1800); MOE.UI.run.d.warden.hp = 0.5; MOE.UI.run.d.end = null; document.querySelector('#nextbtn').click(); await wait(300); await T.answer(3); await wait(30); out.fall = g(); await wait(2600); out.down = g(); return out;`);
    check('the Warden stands at the bottom, and the fight is in the same room', f.kind === 2 && f.same === 2 && f.lair && f.lair.ready && f.lair.eyes >= 1 && f.fight.key === f.lair.key && f.fight.crack === 0, f);
    check('each hit cracks his mask further, a miss makes him lean in, and the last hit fells him', f.hit.act === 'hit' && f.hurt.crack > 0.2 && f.hurt.crack < f.fall.crack && f.down.crack === 1 && /lean|skip/.test(f.lean) && f.fall.act === 'fall' && f.down.robe === 0 && f.down.lid === 0, f);
    const am = await c.evalJs(`await T.fresh('emch212', 'none'); const key = T.nem('emch212', Object.keys(MOE.packs.emch212.misconceptions)[0], 'emch212.const_a', 5); await T.dive(); const r = MOE.UI.run, n = r.d.map[0][1]; n.kind = 'den'; n.nem = key; n.kc = MOE.lairKcs(MOE.state().nemeses[key])[0]; MOE.render(); document.querySelector('.door.k-den').click(); await T.calm(); const x = MOE.scene.stage.cur.fig; return { key, fig: x && x.key, card: document.querySelectorAll('.bossin').length, bar: document.querySelector('.bossbar').innerText };`);
    check('an ambush is the nemesis itself, behind the slate, and no card covers the problem', am.fig === am.key && am.card === 0 && /Ambush/i.test(am.bar), am);

    // ---- it holds ----
    const pq = await c.evalJs(`const S = MOE.stage, ids = Object.keys(MOE.packs.math220.misconceptions).slice(0, 14).map((i) => 'math220:' + i), one = (k) => Promise.race([new Promise((r) => S.portrait(k, 0, 'full', (u) => r(String(u).slice(0, 10)))), wait(9000).then(() => 'late')]); const I = window.Image; window.Image = class extends I { set src(v) { setTimeout(() => { super.src = v; }, 220); } get src() { return super.src; } }; setTimeout(() => { window.Image = I; }, 120); S.figure('math220:proj_norm', 0); // a slow picture, asked for by a room first, then by the page while it loads
      const a = await one('math220:proj_norm'), all = await Promise.all(ids.map(one)); return { a, late: all.filter((x) => x === 'late').length };`);
    check('a mask that a room and a page want at once reaches both, and fourteen more follow', /^data:image/.test(pq.a) && pq.late === 0, pq);
    const sc = await c.evalJs(`await T.fresh('emch212', 'none'); await T.dive(); await T.room('emch212.proj_level', 5); await T.answer(3, true); await wait(1500); scrollTo(0, 60); await wait(120); const e = document.querySelector('.enc').getBoundingClientRect(), s = MOE.scene.stage.cur.slabNow; const r = { top: Math.round(s[1] - e.top), left: Math.round(s[0] - e.left), y: scrollY }; scrollTo(0, 0); return r;`);
    check('the slate moves with the page', Math.abs(sc.top) <= 1 && Math.abs(sc.left) <= 1, sc);
    const lost = await c.evalJs(`const lum = () => { MOE.scene.redraw(); const cv = document.querySelector('#scene'), gl = cv.getContext('webgl'), p = new Uint8Array(4 * 200 * 40); gl.readPixels(20, 10, 200, 40, gl.RGBA, gl.UNSIGNED_BYTE, p); return p.reduce((a, v, i) => a + (i % 4 < 3 ? v : 0), 0) / 24000; }; await T.fresh('emch212', 'none'); await T.dive(); await T.calm(); const a = lum(), x = document.querySelector('#scene').getContext('webgl').getExtension('WEBGL_lose_context'); x.loseContext(); await wait(250); const plain = document.body.classList.contains('noscene'); x.restoreContext(); await wait(900); return { a: +a.toFixed(1), plain, b: +lum().toFixed(1), back: !document.body.classList.contains('noscene') };`);
    check('if the graphics card drops out, the plain look takes over and the room comes back', lost.plain && lost.back && lost.b > lost.a * 0.5 && lost.b > 1, lost);
    const mo = await c.evalJs(`await T.fresh('emch212', 'none'); MOE.state().settings.motion = false; await T.dive(); const a = { kind: MOE.stage.room().kind, run: MOE.scene.running(), tr: !!MOE.scene.stage.tr }; document.querySelector('.door').click(); await wait(20); return { a, kind: MOE.stage.room().kind, run: MOE.scene.running(), walk: document.body.classList.contains('walking') };`);
    check('with motion off every room simply stands there', mo.a.kind === 1 && !mo.a.run && !mo.a.tr && mo.kind === 0 && !mo.run && !mo.walk, mo);
    const fr = await c.evalJs(`await T.fresh('emch212', 'none'); await T.boss(); await T.calm(); const cv = document.querySelector('#scene'), gl = cv.getContext('webgl'), p = new Uint8Array(4), t = []; for (let i = 0; i < 40; i++) { const a = performance.now(); MOE.scene.redraw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { size: cv.width + 'x' + cv.height, median: +t[20].toFixed(2), slow: +t[37].toFixed(2) };`);
    check('a frame of the largest room takes under 16 ms here (' + fr.median + ' ms at ' + fr.size + ')', fr.median < 16, fr);
    check('no errors on the page', c.errors.length === 0, c.errors.slice(0, 5));
  } catch (e) { fail++; console.log('FAIL  harness: ' + e.message.slice(0, 900)); }
  await stop(b, c); srv.close(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
