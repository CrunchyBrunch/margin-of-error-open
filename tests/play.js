/* A first evening, from home to the stars, the way a stranger plays it: home → dive → doors → solve → bet → win → miss → nemesis → Warden → rise,
   and the nemesis again three hours later. Real mouse clicks and real keys on a fresh browser. The test only knows the answers.
   Run: node tests/play.js [--web] [--course=math220] [--size=1280x800] [--seed=3] [--shots=DIR] [--url=ADDRESS]
   Without --web it opens index.html as a file, the way a double-click does. Without a fast graphics card it plays the plain look. */
'use strict';
const { stop, fs, path, root, sleep, findBrowser, serve, launch, cdp, HELPERS } = require('./browser.js');
const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const web = process.argv.includes('--web'), course = arg('course', 'emch212'), [W, H] = arg('size', '1280x800').split('x').map(Number), shots = arg('shots', '');
let pass = 0, fail = 0, n = 0; const check = (name, ok, info) => { if (ok) { pass++; console.log('ok    ' + name); } else { fail++; console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info).slice(0, 700) : '')); } };

(async () => {
  const exe = findBrowser(); if (!exe) { console.log('SKIP  no Chrome/Edge/Chromium found (set CHROME_PATH)'); process.exit(0); }
  const srv = await serve(), b = await launch(exe, { gpu: true }), c = cdp(b.ws); await c.ready; const js = c.evalJs;
  await c.send('Runtime.enable'); await c.send('Page.enable'); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: '(() => { const R = Date; window.T = { off: 0 }; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + window.T.off); } static now() { return R.now() + window.T.off; } }; let a = ' + (+arg('seed', 3) * 7919) + '; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()' }); // the same dive every time
  // ---- hands: a mouse and a keyboard ----
  const spot = (q) => js(`const e = [...document.querySelectorAll(${JSON.stringify(q)})].find((x) => { const r = x.getBoundingClientRect(); return r.width && r.height && !x.disabled; }); if (!e) return null; let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise((f) => setTimeout(f, 60)); r = e.getBoundingClientRect(); } const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, hit: !!top && (top === e || e.contains(top) || top.contains(e)) };`);
  const click = async (q) => { const p = await spot(q); if (!p) throw new Error('nothing to click: ' + q); if (!p.hit) throw new Error('something covers ' + q); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }); await sleep(110); };
  const key = async (k, code) => { const v = { Enter: 13, Escape: 27 }[k] || k.charCodeAt(0); for (const type of ['keyDown', 'keyUp']) await c.send('Input.dispatchKeyEvent', { type, key: k, code: code || k, windowsVirtualKeyCode: v, text: type === 'keyDown' ? (k === 'Enter' ? '\r' : k.length === 1 ? k : undefined) : undefined }); await sleep(90); };
  const type = async (t) => { await c.send('Input.insertText', { text: t }); await sleep(30); };
  const shot = async (name) => { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, String(++n).padStart(2, '0') + '-' + name + '.jpg'), Buffer.from((await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data, 'base64')); };
  const settle = (ms) => js(`for (let i = 0; i < 160 && ((MOE.trip && MOE.trip.busy()) || (MOE.scene.ok && (MOE.scene.stage.tr || MOE.stage.busy()))); i++) await wait(40); await wait(${ms || 300}); return 1;`);
  const look = () => js(`const M = MOE, r = M.UI.run, t = document.querySelector('#app').innerText, w = document.documentElement; return { screen: M.UI.screen, ph: r && r.cur.phase, warden: !!(r && r.cur.spec.warden), sealed: !!(r && r.cur.spec.gauntlet), lamps: r && r.d && r.d.lamps, hp: r && r.d && r.d.warden && r.d.warden.hp, junk: (/undefined|NaN|\\[object|Infinity/.exec(t) || [''])[0], wide: w.scrollWidth - w.clientWidth };`);
  // Fill the boxes on screen. how: 'key', or { step, v }: the answer that a known mistake gives goes into its box, and nonsense into the others.
  async function solve(how) {
    const st = await js(`const how = ${JSON.stringify(how)}, off = how !== 'key'; return MOE.UI.run.cur.item.steps.map((s, i) => { const mine = off && how.step === i; return { kind: s.kind, unit: s.units && s.units.correct,
      v: mine ? how.v : s.kind === 'choice' ? (off ? (s.answer + 1) % s.options.length : s.answer) : s.kind === 'tf' ? (off ? !s.answer : s.answer) : off ? (s.kind === 'vec' ? s.answer.map(() => 77).join(', ') : s.kind === 'num' || s.kind === 'expr' ? '777' : T.key(s)) : T.key(s) }; });`);
    for (let i = 0; i < st.length; i++) { const s = st[i]; if (s.kind === 'choice' || s.kind === 'tf') { await click('.opt[data-step="' + i + '"][data-k="' + s.v + '"]'); if (s.kind === 'tf') { await click('[data-step="' + i + '"][data-f="reason"]'); await type('It follows from the definition.'); } continue; } if (!(await js(`return !!document.querySelector('[data-step="${i}"][data-f="value"]')`))) continue; await click('[data-step="' + i + '"][data-f="value"]'); await type(String(s.v).replace(/[<>]/g, '')); if (s.unit && await js(`return !!document.querySelector('.unit[data-step="${i}"]')`)) await click('.unit[data-step="' + i + '"][data-u="' + s.unit.replace(/"/g, '\\"') + '"]'); }
  }
  const watch = () => js(`for (let i = 0; i < 100 && document.body.classList.contains('hushed'); i++) await wait(40); return 1`); // after a bet the light runs for about a second. Then the verdict and the way on are there
  const mark = async () => { for (let i = 0; i < 3; i++) { const v = await look(); if (v.ph === 'self') { await js(`document.querySelectorAll('[data-act="tick"],[data-act="reasonok"]').forEach((x) => x.click()); return 1`); await click('[data-act="score"]'); } else if (v.ph === 'gmark') { await js(`document.querySelectorAll('[data-act="mtick"],[data-act="mreason"]').forEach((x) => x.click()); return 1`); await click('[data-act="gscore"]'); } else return; } };
  try {
    await c.send('Page.navigate', { url: arg('url', '') || (web ? 'http://127.0.0.1:' + srv.address().port + '/index.html' : 'file:///' + root.replace(/\\/g, '/') + '/index.html') });
    for (let i = 0; i < 80; i++) { await sleep(150); try { if (await js('return !!(window.MOE && MOE.UI && document.querySelector("#main .hero"))')) break; } catch (e) { /* loading */ } } await js(HELPERS + 'return 1');
    const gl = await js(`for (let i = 0; i < 200 && !MOE.scene.why && !(MOE.stage.ready() && [1,2,3,4,5,6,7].every((k) => MOE.stage.can(k))); i++) await wait(100); return MOE.scene.ok && MOE.stage.ok;`);
    // ---------- home ----------
    const h = await js(`return { bright: [...document.querySelectorAll('#main .btn.primary')].map((x) => x.innerText), txt: document.querySelector('.hero').innerText, coach: !!document.querySelector('.coach'), course: MOE.packs[MOE.uiKit.selCourse()].title }`); await sleep(500); await shot('home');
    check('home asks for one thing: Dive', h.bright.join() === 'Dive' && !h.coach && h.course === 'Dynamics', h);
    if (course !== 'emch212') { await click('.exam[data-id="' + course + '"]'); await sleep(300); await shot('home-' + course); }
    // ---------- down ----------
    await click('[data-act="len"][data-v="10"]');
    await click('[data-act="start"][data-mode="descent"]'); if (gl && shots) { await sleep(900); await shot('fall'); } await settle(700); let v = await look(); const lamps0 = v.lamps; await shot('doors');
    check('the fall ends at the doors', v.screen === 'run' && v.ph === 'map' && v.lamps >= 2 && (await js('return document.querySelectorAll(".door").length')) >= 2, v);
    // ---------- the dive ----------
    const seen = { win: 0, miss: 0, junk: [], wide: 0, rooms: {}, hp: [] }; let born = null, g = 0, last = null, had = {};
    for (; g < 170; g++) {
      v = await look(); if (v.screen !== 'run') break; if (v.junk) seen.junk.push(v.junk + '@' + v.ph); seen.wide = Math.max(seen.wide, v.wide);
      if (await js('return !!document.querySelector(".spawn")')) { await click('.spawn [data-act="closeov"]'); await sleep(260); continue; }
      if (v.ph === 'map') { await settle(80); const n0 = await js('return document.querySelectorAll(".door").length'); await click('.door:nth-of-type(' + (1 + (g % n0)) + ')').catch(() => click('.door')); await settle(120); continue; }
      if (v.ph === 'lens') { if (!had.lens) { had.lens = 1; await settle(500); await shot('lens'); } await click('.door[data-k]:not([data-k="steady"]):not([data-k="second"])'); continue; }
      if (v.ph === 'camp' || v.ph === 'dark') { if (!had.camp) { had.camp = 1; await settle(500); await shot(v.ph); } await click((await spot('.door:not([disabled])')) ? '.door:not([disabled])' : '#nextbtn'); await settle(100); continue; }
      if (v.ph === 'answer') {
        const room = await js('const r = MOE.UI.run; return r.d ? r.d.room || "path" : ""'); seen.rooms[v.warden ? 'warden' : room] = 1;
        if (v.warden && !had.warden) { had.warden = 1; await settle(700); await shot('warden'); check('the Warden is waiting at the bottom', v.hp > 0, v); }
        if (v.hp <= 1 && v.warden && !had.last) { had.last = 1; await settle(700); await shot('last-stand'); }
        const trap = await js(`const M = MOE, it = M.UI.run.cur.item; for (let i = 0; i < it.steps.length; i++) { const s = it.steps[i]; if (s.na || s.showIf) continue; for (const t of s.traps || []) { if (t.value == null || !/^(num|expr|vec|choice)$/.test(s.kind)) continue; const v = s.kind === 'choice' ? t.value : Array.isArray(t.value) ? t.value.join(', ') : String(+(+t.value).toPrecision(5)), r = M.gradeStep(s, s.kind === 'choice' ? { choice: v } : { value: v, unit: s.units && s.units.correct }); if (!r.correct && r.trap) return { step: i, v }; } } return null;`), wrong = !v.warden && !v.sealed && seen.miss < 1 && trap; if (!v.warden && !v.sealed && trap) seen.offers = 1;
        await solve(wrong ? trap : 'key'); if (!had.solve) { had.solve = 1; await sleep(500); await shot('solve'); } await sleep(60);
        const bet = wrong ? 3 : 1 + (g % 3); if (seen.win % 2) { await js('if (document.activeElement) document.activeElement.blur(); return 1'); await key(String(bet), 'Digit' + bet); } else await click('.betbtn[data-c="' + bet + '"]'); await mark(); await watch();
        v = await look(); if (v.screen !== 'run') break;
        if (v.ph === 'fb') { const o = await js('const o = MOE.UI.run.cur.outcome; return { ok: o.ok, credit: o.credit, h: document.querySelector(".verdict h2").innerText }'); if (o.ok) { seen.win++; if (seen.win === 1) { await sleep(1300); await shot('right'); check('a right answer says so, and no lamp goes out', v.lamps === lamps0 - (had.cost || 0), o); } } else { seen.miss++; last = o; if (wrong) { await sleep(1300); await shot('miss'); had.after = v.lamps; had.cost = o.credit < 0.5 ? 1 : 0; had.graph = await js('return !!MOE.UI.run.cur.item.graph'); born = await js('const t = document.querySelector("#main").innerText, m = /nemesis is born[^\\n]*\\n?[^\\n]*/i.exec(t); return m && m[0]'); } } if (v.warden || had.warden) seen.hp.push(v.hp); }
        continue;
      }
      if (v.ph === 'fb' || v.ph === 'gfb') {
        const rl = await js('const r = MOE.UI.run.cur.relit; return r && r.opts && document.querySelector(".rlb") ? r.opts.findIndex((o) => o.ok) : -1'); if (rl >= 0 && !had.relit) { await shot('dark-line'); await click('.rlb[data-i="' + rl + '"]'); had.relit = 1; await sleep(700); await shot('line-lit'); }
        if (seen.miss && !had.said) { had.said = 1; check(had.cost ? 'a miss puts out one lamp' : 'an answer that is half right costs no lamp', had.after === lamps0 - had.cost, had); }
        await click('#nextbtn'); await settle(60); continue;
      }
      if (v.ph === 'self' || v.ph === 'gmark') { await mark(); await watch(); continue; }
      throw new Error('stuck at ' + v.ph);
    }
    if (!seen.offers && +arg('again', 0) < 3) { console.log('      no known slip was on offer on this dive: another evening'); await stop(b, c); srv.close(); process.exit(require('child_process').spawnSync(process.execPath, [__filename, ...process.argv.slice(2).filter((x) => !/^--(seed|again)=/.test(x)), '--seed=' + (+arg('seed', 3) + 1), '--again=' + (+arg('again', 0) + 1)], { stdio: 'inherit' }).status); }
    check('solve, bet, win', seen.win >= 5, seen); check('the mistake is known by name and becomes a nemesis', seen.miss === 1 && !!born, { seen, born }); console.log('      ' + String(born || '').replace(/\s+/g, ' ').slice(0, 200)); if (had.graph) check('the dark line can be lit again', had.relit === 1, had);
    // ---------- up ----------
    if (gl && shots) { await sleep(700); await shot('rise'); } for (let i = 0; i < 90 && (await js('return !MOE.UI.debrief || MOE.UI.debrief.playing || MOE.UI.debrief.beat < 3')); i++) await sleep(100); await sleep(900); await shot('stars');
    const e = await js(`const D = MOE.UI.debrief; return { screen: MOE.UI.screen, end: D && D.run.d.end, txt: document.querySelector('.dend') && document.querySelector('.dend').innerText, stars: document.querySelector('.stars-n') && document.querySelector('.stars-n').innerText, xp: D && D.ledger.total, saved: JSON.parse(localStorage.getItem('margin-of-error.v1')).runs.length }`);
    check('the way on stays in the course you chose', (await js('const b = document.querySelector(".nextup .btn.primary"); return b && (b.dataset.id || b.dataset.course)')) === course, await js('return document.querySelector(".nextup") && document.querySelector(".nextup").innerText'));
    check('the Warden falls, and you come up under the stars', e.screen === 'debrief' && e.end === 'won' && /^1 star/.test(e.stars) && e.xp > 0 && e.saved === 1, e);
    // ---------- three hours later ----------
    await js(`T.off += 3.2 * 3600e3; return 1`); await c.send('Page.reload'); for (let i = 0; i < 60; i++) { await sleep(150); try { if (await js('return !!(window.MOE && MOE.UI && document.querySelector("#main .hero"))')) break; } catch (x) { /* loading */ } } await js(HELPERS + 'T.off = 3.2 * 3600e3; MOE.render(); return 1'); await sleep(1200); await shot('home-later');
    const nk = await js(`const n = Object.values(MOE.state().nemeses)[0]; return n && { key: n.key, hp: n.hp, due: MOE.dueNemeses(n.course).length, name: MOE.getMisc(n.course, n.id).name }`); check('three hours later the nemesis is due', nk && nk.due === 1, nk);
    await click('.sky .actions .btn.primary'); await settle(300); let met = null;
    for (g = 0; g < 60 && !met; g++) { v = await look(); if (v.screen !== 'run') break; if (await js('return !!document.querySelector(".spawn")')) { await click('.spawn [data-act="closeov"]'); await sleep(260); continue; }
      if (v.ph === 'map') { const to = await js('const d = MOE.UI.run.d, l = MOE.descent.open(d), way = (r, c) => { const x = d.map[r] && d.map[r][c]; return !!x && (x.kind === "den" || x.to.some((y) => way(r + 1, y))); }; const o = l.find((x) => way(d.at + 1, x.col)); return (o || l[0]).col'); await click('.door[data-c="' + to + '"]'); await settle(100); continue; } // the map shows where the den is if (v.ph === 'lens') { await click('.door[data-k]:not([data-k="steady"]):not([data-k="second"])'); continue; } if (v.ph === 'camp' || v.ph === 'dark') { await click((await spot('.door:not([disabled])')) ? '.door:not([disabled])' : '#nextbtn'); continue; }
      if (v.ph === 'answer') { const am = await js('return MOE.UI.run.cur.spec.nemesis || ""'); if (am === nk.key) { await js('for (let i = 0; i < 40 && document.querySelector(".bossin"); i++) await wait(80); return 1'); await settle(700); await shot('it-is-back'); } await solve('key'); await click('.betbtn[data-c="2"]'); await mark(); await watch(); const hurt = await js(`return MOE.state().nemeses[${JSON.stringify(nk.key)}].hp`) < nk.hp; if (am === nk.key || hurt) { await sleep(900); await shot('wounded'); met = await js(`return { hp: MOE.state().nemeses[${JSON.stringify(nk.key)}].hp, how: ${JSON.stringify(am === nk.key ? 'in its den' : 'hidden in a normal problem')}, name: document.querySelector('#main').innerText.includes(${JSON.stringify(nk.name)}) }`); } continue; }
      if (v.ph === 'fb' || v.ph === 'gfb') { await click('#nextbtn'); await settle(60); continue; } await mark(); await watch(); }
    // It waits in its den. A normal problem on the way may carry the same mistake: then it is hit there, and the den is empty.
    check('it comes back in a new problem, and a right answer hurts it', met && met.hp === nk.hp - 1 && met.name, met || await js('const r = MOE.UI.run || (MOE.UI.debrief && MOE.UI.debrief.run); return r && { at: r.d.at, end: r.d.end, faced: r.facedNemeses, map: r.d.map.map((x) => x.map((y) => y.kind + (y.done ? "*" : "") + ">" + y.to.join("+")).join(" ")) }'));
    check('no word on any screen is broken, and nothing hangs over the edge', !seen.junk.length && seen.wide <= 0, seen); check('no uncaught errors', !c.errors.length, c.errors);
  } catch (x) { await shot('stuck').catch(() => {}); check('harness: ' + (x.stack || x), false); }
  console.log('\n' + course + (arg('url', '') ? ', at ' + arg('url') + ', ' : web ? ', from a server, ' : ', as a file, ') + W + ' × ' + H + ': ' + pass + ' passed, ' + fail + ' failed'); await stop(b, c); srv.close(); process.exit(fail ? 1 : 0);
})();
