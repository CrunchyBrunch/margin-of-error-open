/* A real browser for the tests: a small static server, headless Chrome or Edge over the DevTools protocol, and helpers that
   answer problems like a student. No dependencies. Used by every test that needs a page. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const c = [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  return c.find((p) => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } });
}

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function launch(exe, o) { // o.gpu: use the real graphics card, for tests/stage.js
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moe-test-'));
  // Files the game saves during a test stay in the test's own folder. Without this they landed in your Downloads.
  const files = path.join(dir, 'downloads'); fs.mkdirSync(path.join(dir, 'Default'), { recursive: true }); fs.mkdirSync(files);
  fs.writeFileSync(path.join(dir, 'Default', 'Preferences'), JSON.stringify({ download: { default_directory: files, directory_upgrade: true, prompt_for_download: false }, savefile: { default_directory: files } }));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', ...(o && o.gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : ['--disable-gpu']), '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  let port = ''; for (let i = 0; i < 50 && !port; i++) { try { port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim(); } catch (e) { /* the browser is still writing it */ } if (!port) await sleep(60); }
  let pages = [];
  for (let i = 0; i < 50 && !pages.length; i++) { try { pages = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).filter((t) => t.type === 'page'); } catch (e) { /* retry */ } if (!pages.length) await sleep(100); }
  return { proc, dir, files, ws: pages[0].webSocketDebuggerUrl };
}

function cdp(url) {
  const ws = new WebSocket(url);
  let id = 0; const wait = new Map(); const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value || a.description).join(' '));
  };
  const send = (method, params) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ready = new Promise((r) => { ws.onopen = r; });
  async function evalJs(expr) {
    const r = await send('Runtime.evaluate', { expression: '(async () => { ' + expr + ' })()', awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('page: ' + (r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text));
    return r.result.value;
  }
  return { ready, send, evalJs, errors, close: () => ws.close() };
}

// Page-side helpers: answer the current item with its key (or a wrong value), like a student would.
const HELPERS = `
window.T = window.T || {};
const $ = window.$ = (s) => document.querySelector(s);
const wait = window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
T.key = (st) => { switch (st.kind) {
  case 'num': return st.db ? String(Math.round(st.answer)) : String(+st.answer.toPrecision(4));
  case 'expr': case 'eqn': return String(st.answer);
  case 'vec': return '<' + st.answer.join(',') + '>';
  case 'mat': return st.answer.map((r) => r.join(' ')).join('\\n');
  case 'set': return st.answer.join(',') || 'none';
  case 'pts': case 'basis': return st.answer.map((p) => '(' + p.join(',') + ')').join(',') || 'none';
  case 'solves': return '<' + st.particular.join(',') + '>';
  case 'word': return st.answer;
  case 'text': return 'A full sentence answer that names the key idea.'; } };
// Linear algebra has an exam ahead, or behind, or none. Relative to the clock, so a check never depends on the calendar.
T.term = (kind) => { const at = { ahead: 92, over: -158 }[kind], p = window.MOE.packs.math220; if (at) p.exam = new Date(Date.now() + at * 3600e3).toISOString(); else delete p.exam; };
// The sketch and the rule run for about a second before the verdict (js/act.js). A key brings it forward, like an impatient player. T.wait = true watches it.
T.land = async () => { if (!document.body.classList.contains('hushed')) return; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true, cancelable: true })); await wait(30); };
T.answer = async (chips, wrong) => {
  const M = window.MOE, cur = M.UI.run.cur;
  if (cur.inputs.some((x) => x.value || x.choice != null)) { cur.inputs = cur.inputs.map(() => ({})); M.render(); } // given back by a lens: with full boxes the bet alone would hand it in
  $('.betbtn[data-c="' + chips + '"]').click(); await wait(40);
  cur.item.steps.forEach((st, i) => {
    const el = document.querySelector('[data-step="' + i + '"][data-f="value"]');
    if (el) { el.value = wrong && st.kind === 'num' ? String(st.answer * 7 + 13) : T.key(st); el.dispatchEvent(new Event('input', { bubbles: true })); }
    const u = document.querySelector('select[data-step="' + i + '"]'); if (u && st.units) { u.value = st.units.correct; u.dispatchEvent(new Event('change', { bubbles: true })); }
    if (st.kind === 'choice') document.querySelector('.opt[data-step="' + i + '"][data-k="' + (wrong ? (st.answer + 1) % st.options.length : st.answer) + '"]').click();
    if (st.kind === 'tf') { document.querySelector('.opt[data-step="' + i + '"][data-k="' + (wrong ? !st.answer : st.answer) + '"]').click(); const r = document.querySelector('[data-step="' + i + '"][data-f="reason"]'); r.value = 'by the definition'; r.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  await wait(40); $('[data-act="submit"]').click(); await wait(80);
  if (M.UI.run && M.UI.run.cur.phase === 'gmark' && !T.holdMarking) { document.querySelectorAll('[data-act="mtick"],[data-act="mreason"]').forEach((c) => c.click()); $('[data-act="gscore"]').click(); await wait(80); }
  if (M.UI.run && M.UI.run.cur.phase === 'self') { document.querySelectorAll('[data-act="tick"],[data-act="reasonok"]').forEach((c) => c.click()); $('[data-act="score"]').click(); await wait(80); }
  document.querySelectorAll('.spawn [data-act="closeov"]').forEach((b) => b.click());
  if (!T.wait) await T.land();
  T.corrupted = !!wrong && cur.item.steps.some((st) => ['num', 'choice', 'tf'].includes(st.kind));
  return cur.item.kc;
};
// A nemesis whose last encounter was hoursAgo (due once 3 h have passed since).
T.nem = (course, misc, kc, hoursAgo) => { const M = window.MOE; const n = M.spawnOrFeedNemesis(course, misc, kc, 'default').nemesis; n.last = n.born = Date.now() - hoursAgo * 3600e3; n.due = n.last + 3 * 3600e3; M.save(); return n.key; };
T.drill = async (kc) => { const b = document.createElement('button'); b.dataset.act = 'drill'; b.dataset.kc = kc; document.body.appendChild(b); b.click(); b.remove(); await wait(120); };
// Fill every step with its key, or with the answer a named error produces where one exists.
T.fill = (trapId) => {
  const cur = window.MOE.UI.run.cur;
  cur.item.steps.forEach((st, i) => {
    const t = trapId && (st.traps || []).find((x) => x.id === trapId);
    const el = document.querySelector('[data-step="' + i + '"][data-f="value"]');
    if (el) { el.value = t ? String(t.value) : T.key(st); el.dispatchEvent(new Event('input', { bubbles: true })); }
    const u = document.querySelector('select[data-step="' + i + '"]'); if (u && st.units) { u.value = st.units.correct; u.dispatchEvent(new Event('change', { bubbles: true })); }
    if (st.kind === 'choice') document.querySelector('.opt[data-step="' + i + '"][data-k="' + (t ? t.value : st.answer) + '"]').click();
  });
};
// ---- Lessons: do what a learner does, through the buttons on the page ----
T.dv = (act, k) => { const e = [...document.querySelectorAll('[data-act="dv-' + act + '"]')].find((x) => !x.disabled && (k == null || x.dataset.k === String(k) || x.dataset.id === k)); if (!e) throw new Error('no dv-' + act + ' at ' + document.querySelector('.dv-head').innerText); e.click(); };
T.dcur = (id) => window.MOE.state().dives[id];
T.open = (id) => { const b = document.createElement('button'); b.dataset.act = 'dv-open'; b.dataset.id = id; document.querySelector('#app').appendChild(b); b.click(); };
T.put = (steps) => steps.forEach((st, i) => { if (st.na) return; if (st.kind === 'choice') { document.querySelector('.dv .opt[data-step="' + i + '"][data-k="' + st.answer + '"]').click(); return; } const el = document.querySelector('.dv [data-step="' + i + '"][data-f="value"]'); el.value = T.key(st).replace(/[<>]/g, ''); el.dispatchEvent(new Event('input', { bubbles: true })); });
// Goes on until the lesson reaches the depth named in stop. Returns every depth it passed.
T.walk = async (id, stop) => {
  const M = window.MOE, seen = []; 
  for (let g = 0; g < 160; g++) {
    const d = T.dcur(id), c = d.cur; if (seen[seen.length - 1] !== d.beat) seen.push(d.beat); if (d.beat === stop) return seen;
    if (d.beat === 'cold') { if (c.phase === 'fb') T.dv('next'); else T.dv('blank'); }
    else if (d.beat === 'light') { const t = M.LESSONS[id].light[c.i]; if (c.phase === 'done') T.dv('next'); else if (t.goal === 'shape') T.dv('shape', t.answer); else if (t.never) { for (let i = 0; i < 4; i++) document.querySelectorAll('[data-act="dv-step"][data-v="1"]').forEach((b, k) => document.querySelectorAll('[data-act="dv-step"][data-v="' + (i < 2 ? 1 : -1) + '"]')[k].click()); T.dv('never'); } else T.dv('show'); }
    else if (d.beat === 'word') T.dv('next');
    else if (d.beat === 'worked') { const q = document.querySelector('[data-act="dv-why"]:not(:disabled)'); if (q) T.dv('why', M.LESSONS[id].ask.answer); else T.dv('next'); }
    else if (d.beat === 'fade') { if (!document.querySelector('.dv-ask')) T.dv('next'); else { T.put([M.lessonChain(M.lessonProblem(id, c.seed, c.n ? null : { shape: [3, 3, [0, 1]] })).lines[c.at].ask]); T.dv('submit'); } }
    else if (d.beat === 'alone') { if (c.phase === 'fb') T.dv('next'); else { T.put(M.lessonItem(M.lessonProblem(id, c.seed)).steps); T.dv('submit'); } }
    else if (d.beat === 'depths') { const x = M.lessonDepths(id, c.seed, c.want === 'valid' ? { valid: true } : c.want === 'any' ? {} : { prefer: c.want }); if (c.phase === 'fb') T.dv('next'); else if (c.phase === 'repair') { T.put([M.lessonRepair(x).ask]); T.dv('submit'); } else T.dv('pick', x.bad); }
    else if (d.beat === 'return') { if (c.phase === 'fb') T.dv('next'); else { T.put(M.lessonReturn(id, c.i, c.seed).steps); T.dv('submit'); } }
    else return seen;
    await wait(5);
  }
  return seen.concat('STUCK');
};
T.fresh = async (course, term) => { T.term(term || 'ahead'); localStorage.clear(); const M = window.MOE; M.resetAll(); M.UI.run = null; M.UI.screen = 'home'; M.state().settings.sound = false; M.state().settings.course = course; M.render(); await wait(50); };
`;

// Ask the browser to close itself. On Windows the process we started hands over to another one, so killing it left the real
// browser running, hidden, after every test.
async function stop(b, c) { await Promise.race([c.send('Browser.close').catch(() => {}), sleep(3000)]); c.close(); b.proc.kill(); }

module.exports = { stop, fs, path, root, sleep, findBrowser, serve, launch, cdp, HELPERS };
