/* Files from outside must stay data. Run: node tests/security.js            (about a minute, in a real browser)
                                              node tests/security.js --quick    (parts that need no browser)
   1. The page: its policy, its library, and no file that starts an AI agent or a script by itself.
   2. A save, a course and a unit with an attack in every field, one field at a time, drawn on every screen.
   3. The policy alone: with the cleaner off the attack reaches the page, and still nothing runs.
   All material here is invented. */
'use strict';
const { execFileSync } = require('child_process'), crypto = require('crypto');
const { fs, path, root, sleep, findBrowser, launch, cdp, stop, HELPERS } = require('./browser.js');
let pass = 0, fail = 0, BAD = []; const check = (name, ok, info) => { if (ok) { pass++; console.log('ok    ' + name); } else { fail++; console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info).slice(0, 900) : '')); } };
const text = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

// ---------- 1. the page ----------
{
  const html = text('index.html'), csp = (/http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html) || [, ''])[1], rule = Object.fromEntries(csp.split(';').map((x) => x.trim().split(/\s+/)).map(([k, ...v]) => [k, v.join(' ')]));
  // The page holds one small script: the note for a game opened from inside a zip. The policy knows it by its hash, so a changed or added one does not run.
  const own = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]), inline = 'sha256-' + crypto.createHash('sha256').update(own[0] || '').digest('base64');
  check('the policy allows only the game\'s own scripts and no other site. The small script in the page is ' + inline + '', rule['default-src'] === "'none'" && rule['script-src'] === "'self' '" + inline + "'" && rule['connect-src'] === "'self'" && rule['frame-src'] === "'self'" && rule['base-uri'] === "'none'" && rule['form-action'] === "'none'" && !/https?:|\*|unsafe-eval/.test(csp), rule);
  check('the policy stands before the first file that the page loads', html.indexOf('Content-Security-Policy') > 0 && html.indexOf('Content-Security-Policy') < html.search(/<(link|script)\b/));
  check('one script inside the page, the others are the game\'s own files', own.length === 1 && !/<script(?!>|[^>]*\bsrc="js\/)/.test(html) && !/\son\w+=/.test(html));
  // The two files are the published pdfjs-dist 6.5.438, wrapped by tools/pdfjs.js. After an update: undo the wrapper, compare with npm, then write the new numbers here.
  const sha = (f) => crypto.createHash('sha256').update(text(f)).digest('hex');
  check('the PDF reader is the one that was checked', sha('vendor/pdfjs/pdf.js') === 'fb958b5841ce56cdc5a1f5c509cf5605190877647cfaae7258939cfc0f8d3db3' && sha('vendor/pdfjs/pdf.worker.js') === 'f88156b64e0e8e174b18bfdc1dbd3b3de5bcf21befbab352a656ab2bcd441e90', [sha('vendor/pdfjs/pdf.js'), sha('vendor/pdfjs/pdf.worker.js')]);
  let files = []; try { files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n'); } catch (e) { /* no git: nothing is tracked */ }
  const auto = files.filter((f) => /^(\.claude\/(settings|hooks)|\.gemini\/|\.cursor\/|\.vscode\/|\.mcp\.json|\.github\/.*\.(js|sh|ps1)$|package\.json|\.husky\/)/.test(f)); check('no tracked file starts a command when an AI agent or an editor opens this folder', !auto.length, auto);
  const priv = files.filter((f) => /^(private\/|_moe\/|margin-of-error-save-|.*\.(zip|pdf|env|pem|key)$)/.test(f)); check('no private file is tracked', !priv.length, priv);
  const start = text('README.md') + text('docs/GUIDE.md'); check('the start command in the guide serves only this computer', /http\.server \d+ --bind 127\.0\.0\.1/.test(start) && !/http\.server \d+\b(?! --bind 127\.0\.0\.1)/.test(start));
}

// ---------- 2. the cleaner ----------
{
  const M = require('./load.js')(); let n = 0; const odd = [], walk = (o) => { if (typeof o === 'string') { n++; if (M.safeHtml(o) !== o) odd.push(o.slice(0, 120)); } else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
  for (const id of M.packOrder) for (const k of M.packs[id].kcs) for (let i = 0; i < 40; i++) walk(JSON.parse(JSON.stringify(M.makeItem(k.id, i + 1))));
  check('every real problem passes unchanged (' + n + ' texts)', !odd.length, odd.slice(0, 3));
  const same = ['<1,2,3>', '<f_x, f_y, f_z>', 'x < 3 and y > 2', 'a <= b', '<b>5</b> m<sup>2</sup>', '<p class="aside">See the sketch.</p>']; check('answers and plain signs stay as they are', same.every((s) => M.safeHtml(s) === s), same.filter((s) => M.safeHtml(s) !== s));
  const bad = ['<img src=x onerror=alert(1)>', '<IMG SRC=x>', '<script>alert(1)</script>', '<svg onload="alert(1)">', '<svg/onload=alert(1)>', '<b onclick="alert(1)">x</b>', '<a href="javascript:alert(1)">x</a>', '<iframe srcdoc="x">', '<style>*{}</style>', '<p style="background:url(//x)">', '<p style="position:fixed">', '<b\nonclick="x">', '<b class="a"onclick="x">', '<b class=\'a\'>', '<<b onclick="x">', '<!--><img src=x>-->', '<b class="x" <img src=x>', '<math><mi>', '<form action="x">', '<b', '<p data-act="reset">', '<img, src=x onerror=alert(1)>', '<b,><img src=x>'];
  BAD = bad.map((x) => [x, M.safeHtml(x)]);
}

const PAGE = HELPERS + `
const M = MOE, RUN = 'margin-of-error.run', C = 'emch212', X = window.X = { ran: new Set(), names: {}, id: 0, hits: new Set() };
const PAY = [(i) => '"><img src=x data-pwn="' + i + '" onerror="X.ran.add(' + i + ')">', (i) => '1" data-pwn="' + i + '" x="'];
const leaves = (o, p, out) => { if (o && typeof o === 'object') Object.keys(o).slice(0, Array.isArray(o) ? 2 : 60).forEach((k) => leaves(o[k], p.concat(k), out)); else out.push(p); return out; };
const see = () => document.querySelectorAll('[data-pwn]').forEach((e) => X.hits.add(X.names[e.dataset.pwn] || '?'));
const put = (o, p, v) => { const c = JSON.parse(JSON.stringify(o)); let x = c; p.slice(0, -1).forEach((k) => { x = x[k]; }); x[p[p.length - 1]] = v; return c; };
const show = (scs) => scs.forEach((s) => { try { M.uiKit.go(s); see(); } catch (e) { /* a broken save may stop a screen. It must not run code. */ } });
X.clear = () => { X.ran.clear(); X.hits.clear(); };
X.out = async () => { await wait(250); return { tried: X.id, hits: [...X.hits], ran: [...X.ran].map((i) => X.names[i]) }; };
X.make = async () => {
  await T.fresh(C); M.state().settings.sound = false; T.nem(C, Object.keys(M.packs[C].misconceptions)[0], M.packs[C].kcs[0].id, 5); M.recordAttempt('emch212.nt', { correct: true, surface: 's' }); M.recordBet(C, 'emch212.nt', 1, 1); const runs = X.runs = {};
  await T.drill('emch212.nt'); await T.answer(1, true); await wait(60); runs.drill = JSON.parse(JSON.stringify(M.UI.run));
  M.UI.run = null; localStorage.removeItem(RUN); M.uiKit.start(C, 'descent'); await wait(250); runs.descent = JSON.parse(JSON.stringify(M.UI.run));
  M.UI.run = null; localStorage.removeItem(RUN); X.base = JSON.parse(JSON.stringify(M.state())); return Object.keys(runs).length;
};
X.run = async (kind, only) => { for (const p of leaves(X.runs[kind], [], [])) { if (only && !only.includes(p.join('.'))) continue; for (const f of PAY) {
  const i = ++X.id; X.names[i] = kind + ' ' + p.join('.'); const s = JSON.parse(JSON.stringify(X.base)); s.waiting = { [C]: put(X.runs[kind], p, f(i)) }; s.settings.course = C;
  try { M.UI.run = null; localStorage.removeItem(RUN); M.importJSON(JSON.stringify(s)); M.UI.screen = 'home'; M.render(); see(); const r = document.querySelector('[data-act="resume"]'); if (r) { r.click(); see(); } } catch (e) { /* as above */ } document.querySelectorAll('.modal').forEach((x) => x.remove()); await wait(0); } } return X.out(); };
X.save = async () => { M.UI.run = null; localStorage.removeItem(RUN); for (const p of leaves(X.base, [], [])) for (const f of PAY) { const i = ++X.id; X.names[i] = 'save ' + p.join('.'); try { M.importJSON(JSON.stringify(put(X.base, p, f(i)))); } catch (e) { continue; } show(['home', 'stats', 'courses', 'map', 'nemeses']); if (i % 20 === 0) await wait(0); } return X.out(); };
X.course = async () => {
  M.importJSON(JSON.stringify(X.base)); const F = M.forge, day = Date.now() + 9e8, base = { id: 'zz101', code: 'ZZ 101', title: 'Invented', hue: 20, score: 80, syllabus: 'Exam 1', term: { name: 'Spring 2027', from: day - 9e9, to: day + 9e9 }, groups: [{ id: 'g', name: 'Exams', weight: 100 }], modules: [{ id: 'm', name: 'Week 1', order: 1, items: [{ title: 'Notes', type: 'File', file: 'd1', page: '' }] }],
    assess: [{ id: 'e1', title: 'Exam 1', at: day, kind: 'exam', group: 'g', points: 100, weight: 50, from: 'canvas', place: 'Hall', line: 'Exam 1' }], docs: [{ id: 'd1', name: 'notes.pdf', title: 'Notes', kind: 'pdf', status: 'ok', note: 'n', module: 'm', folder: '', n: 1, chars: 900 }], missing: [{ name: 'a.ppt', why: 'old', url: 'https://example.invalid/a' }], log: [{ t: day, m: 'came in' }], units: [{ unit: F.SAMPLE, state: {}, t: 1 }] };
  const draw = () => { show(['home']); M.courses.view.course = 'zz101'; M.courses.view.review = M.courses.view.arrive = null; show(['courses']); const u = M.shelf.recs.zz101 && M.shelf.recs.zz101.units[0]; if (u) { M.courses.view.review = { u: u.unit.unit.id, i: 0, seed: 1 }; M.render(); see(); M.courses.view.review = null; } return !!u; };
  M.shelf.restore([JSON.parse(JSON.stringify(base))]); const real = draw();
  for (const p of leaves(base, [], [])) for (const f of PAY) { const i = ++X.id; X.names[i] = 'course ' + p.join('.'); delete M.shelf.recs.zz101; try { M.shelf.restore([put(base, p, f(i))]); draw(); } catch (e) { /* refused */ } if (i % 20 === 0) await wait(0); }
  M.courses.view.course = null; await M.shelf.remove('zz101').catch(() => {}); return Object.assign(await X.out(), { real });
};`;

(async () => {
  if (process.argv.includes('--quick')) { check('no attack stays as it was (' + BAD.length + ' forms)', BAD.length > 20 && BAD.every(([x, h]) => x !== h), BAD.filter(([x, h]) => x === h)); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
  const exe = findBrowser(); if (!exe) { console.log('SKIP  no Chrome/Edge/Chromium found (set CHROME_PATH)'); process.exit(fail ? 1 : 0); }
  const open = async () => { const b = await launch(exe), c = cdp(b.ws); await c.ready; await c.send('Page.enable'); await c.send('Runtime.enable'); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }); await c.send('Page.navigate', { url: 'file:///' + root.replace(/\\/g, '/') + '/index.html' });
    for (let i = 0; i < 100; i++) { await sleep(100); try { if (await c.evalJs('return !!(window.MOE && MOE.UI && MOE.state() && document.querySelector("#main"))')) break; } catch (e) { /* loading */ } } await c.evalJs(PAGE + ' return 1'); const n = await c.evalJs('return X.make()'); if (n !== 2) throw new Error('no runs'); return { b, c }; };
  // Each part has a browser of its own, so they run side by side.
  const part = async (name, f) => { let w; try { w = await open(); await f(w.c); } catch (e) { check(name + ' (it stopped)', false, String(e.message).slice(0, 400)); } finally { if (w) await stop(w.b, w.c); } };
  const none = (name) => (o) => check(name + ': ' + o.tried + ' attacks, none reaches the page', o.tried > 60 && !o.hits.length && !o.ran.length, o);
  await Promise.all([
    part('a save with an open drill', async (c) => none('a save with an open drill')(await c.evalJs("return X.run('drill')"))),
    part('a save with an open dive', async (c) => none('a save with an open dive')(await c.evalJs("return X.run('descent')"))),
    part('the rest', async (c) => {
      none('the rest of a save')(await c.evalJs('return X.save()'));
      const k = await c.evalJs('X.clear(); X.id = 0; return X.course()'); check('a course file with a unit is drawn when it is clean', k.real, k); none('a course file')(k);
      // ---------- 3. the policy alone ----------
      const o = await c.evalJs("X.clear(); X.id = 0; const was = MOE.tame; MOE.tame = (x) => x; try { return await X.run('drill', ['cur.item.prompt', 'target', 'mode']); } finally { MOE.tame = was; }");
      check('with the cleaner off the attack does reach the page, so this test can see one', o.hits.length === 3, o); check('and the policy still stops it: nothing runs', !o.ran.length, o);
      // The browser itself says what is left of each attack: no tag that loads or runs, no attribute that acts. "<b,>" is a tag it does not know.
      const left = await c.evalJs('return ' + JSON.stringify(BAD) + '.filter(([, h]) => { const t = document.createElement("template"); t.innerHTML = h; return [...t.content.querySelectorAll("*")].some((e) => !/^(b|p|svg|\\w+,)$/i.test(e.tagName) || [...e.attributes].some((a) => a.name !== "class")); })');
      check('no attack keeps a tag or an attribute that can act (' + BAD.length + ' forms)', BAD.length > 20 && !left.length, left);
      const net = await c.evalJs("const seen = []; document.addEventListener('securitypolicyviolation', (e) => seen.push(e.effectiveDirective)); let sent = true; try { await fetch('https://example.invalid/'); } catch (e) { sent = false; } new Image().src = 'https://example.invalid/a.png'; const s = document.createElement('script'); s.src = 'https://example.invalid/a.js'; document.head.append(s); const i = document.createElement('script'); i.textContent = 'window.inlineRan = 1'; document.head.append(i); await wait(300); return { sent, seen, inline: !!window.inlineRan }");
      check('the page cannot reach another site, and an added script does not run', !net.sent && !net.inline && ['connect-src', 'img-src', 'script-src-elem'].every((d) => net.seen.includes(d)), net);
      const zip = await c.evalJs("const s = document.createElement('script'); s.src = 'js/not-there.js'; document.head.append(s); await wait(300); return document.querySelector('#app main').textContent.slice(0, 60)");
      check('the note for a game opened from inside a zip still shows', /^The rest of the game is missing/.test(zip), zip);
    }),
  ]);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
