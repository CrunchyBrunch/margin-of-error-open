/* Offline checks of the generated score. Run: node tests/music.js [--wav DIR] [--png DIR]
   Renders every course in every scene with an OfflineAudioContext in headless Chrome/Edge, then checks
   levels and arrangement rules that can be measured without ears:
   - no NaN, no clipping, peaks under the limiter ceiling, sensible loudness per scene;
   - while solving, the sound is steadier (less envelope fluctuation) and darker than between problems;
   - mock exams are near-silent; gauntlets are louder and brighter than normal solving.
   --wav writes 16-bit WAV files to listen to; --png writes spectrograms. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const WAV = arg('--wav'), PNG = arg('--png');
const SECONDS = +(arg('--sec') || 22);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  return c.find((p) => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } });
}
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}
async function launch(exe) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moe-music-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  const pf = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(pf); i++) await sleep(100);
  const port = fs.readFileSync(pf, 'utf8').split('\n')[0].trim();
  let pages = [];
  for (let i = 0; i < 50 && !pages.length; i++) { try { pages = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).filter((t) => t.type === 'page'); } catch (e) { /* retry */ } if (!pages.length) await sleep(100); }
  return { proc, dir, ws: pages[0].webSocketDebuggerUrl };
}
function cdp(url) {
  const ws = new WebSocket(url); let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); } };
  const send = (method, params) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ready = new Promise((r) => { ws.onopen = r; });
  const evalJs = async (expr) => { const r = await send('Runtime.evaluate', { expression: '(async () => { ' + expr + ' })()', awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text); return r.result.value; };
  return { ready, send, evalJs, close: () => ws.close() };
}

// Page side: render, measure, optionally encode WAV / draw a spectrogram.
const PAGE = `
window.MT = {};
MT.fft = (re, im) => { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } } };
MT.measure = (buf, skip) => {
  const sr = buf.sampleRate, L = buf.getChannelData(0), R = buf.getChannelData(1), s0 = Math.floor(sr * skip);
  let peak = 0, sum = 0, nan = 0, clip = 0; const n = L.length - s0;
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) { const l = L[i + s0], r = R[i + s0]; if (!isFinite(l) || !isFinite(r)) { nan++; continue; } const m = (l + r) / 2; mono[i] = m; const p = Math.max(Math.abs(l), Math.abs(r)); if (p > peak) peak = p; if (p > 0.999) clip++; sum += m * m; }
  const rms = Math.sqrt(sum / n);
  // envelope fluctuation: coefficient of variation of 50 ms RMS windows
  const w = Math.floor(sr * 0.05), env = [];
  for (let i = 0; i + w <= n; i += w) { let s = 0; for (let j = 0; j < w; j++) s += mono[i + j] * mono[i + j]; env.push(Math.sqrt(s / w)); }
  const em = env.reduce((a, b) => a + b, 0) / env.length, ev = Math.sqrt(env.reduce((a, b) => a + (b - em) * (b - em), 0) / env.length);
  // band energies and spectral centroid from 4096-point frames
  const N = 4096, bands = [0, 0, 0, 0, 0], edges = [150, 600, 2500, 8000]; let cNum = 0, cDen = 0;
  for (let f = 0; f + N <= n; f += N * 2) { const re = new Float32Array(N), im = new Float32Array(N); for (let i = 0; i < N; i++) re[i] = mono[f + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); MT.fft(re, im);
    for (let k = 1; k < N / 2; k++) { const hz = k * sr / N, p = re[k] * re[k] + im[k] * im[k]; let b = 0; while (b < 4 && hz >= edges[b]) b++; bands[b] += p; cNum += hz * p; cDen += p; } }
  const bt = bands.reduce((a, b) => a + b, 0) || 1;
  return { peak: +peak.toFixed(3), rmsDb: +(20 * Math.log10(rms + 1e-9)).toFixed(1), fluct: +(ev / (em || 1)).toFixed(3), centroid: Math.round(cNum / (cDen || 1)), bands: bands.map((b) => +(b / bt * 100).toFixed(1)), nan, clip };
};
MT.wav = (buf) => { const sr = buf.sampleRate, n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1), out = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  const u = new Uint8Array(out.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
MT.png = (buf) => { const sr = buf.sampleRate, d = buf.getChannelData(0), N = 2048, hop = 1024, cols = Math.floor((d.length - N) / hop), H = 256;
  const c = document.createElement('canvas'); c.width = cols; c.height = H; const g = c.getContext('2d'), img = g.createImageData(cols, H);
  for (let x = 0; x < cols; x++) { const re = new Float32Array(N), im = new Float32Array(N); for (let i = 0; i < N; i++) re[i] = d[x * hop + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); MT.fft(re, im);
    for (let y = 0; y < H; y++) { const hz = 40 * Math.pow(12000 / 40, y / H), k = Math.round(hz * N / sr), p = 10 * Math.log10(re[k] * re[k] + im[k] * im[k] + 1e-12), v = Math.max(0, Math.min(255, (p + 40) * 4)); const o = ((H - 1 - y) * cols + x) * 4; img.data[o] = v; img.data[o + 1] = v * 0.7; img.data[o + 2] = 255 - v * 0.6; img.data[o + 3] = 255; } }
  g.putImageData(img, 0, 0); return c.toDataURL('image/png').split(',')[1]; };
`;

(async () => {
  const exe = findBrowser();
  if (!exe) { console.log('SKIP  no Chrome/Edge found'); process.exit(0); }
  const srv = await serve(), b = await launch(exe), c = cdp(b.ws); await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.navigate', { url: 'http://127.0.0.1:' + srv.address().port + '/index.html' });
  for (let i = 0; i < 60; i++) { await sleep(100); try { if (await c.evalJs('return !!(window.MOE && window.MOE.audio && window.MOE.audio.renderOffline)')) break; } catch (e) { /* loading */ } }
  await c.evalJs(PAGE + ' return true;');
  let pass = 0, fail = 0;
  const check = (name, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL  ' + name + (info !== undefined ? '  — ' + JSON.stringify(info) : '')); } };
  const courses = ['emch212', 'math220', 'd_dorian', 'a_aeolian', 'e_lydian', 'g_dorian'].filter((c) => !arg('--course') || arg('--course').split(',').includes(c)); // --course emch212,math220 runs a part, so parts can run side by side
  const scenes = [['home'], ['solve'], ['solve', true], ['solve', true, 3], ['gauntlet', false, 0], ['gauntlet', false, 2], ['feedback'], ['debrief'], ['boss']];
  const out = {};
  for (const course of courses) {
    out[course] = {};
    for (const [scene, ambush, intensity] of scenes) {
      const key = scene + (ambush ? '+ambush' : '') + (intensity ? '+' + intensity : '');
      const r = await c.evalJs(`const buf = await window.MOE.audio.renderOffline({ course: '${course}', scene: '${scene}', ambush: ${!!ambush}, intensity: ${intensity || 0}, seconds: ${SECONDS} });
        const m = MT.measure(buf, 1.5); ${WAV ? 'm.wav = MT.wav(buf);' : ''} ${PNG ? 'm.png = MT.png(buf);' : ''} return m;`);
      if (WAV && r.wav) { fs.mkdirSync(WAV, { recursive: true }); fs.writeFileSync(path.join(WAV, course + '-' + key + '.wav'), Buffer.from(r.wav, 'base64')); delete r.wav; }
      if (PNG && r.png) { fs.mkdirSync(PNG, { recursive: true }); fs.writeFileSync(path.join(PNG, course + '-' + key + '.png'), Buffer.from(r.png, 'base64')); delete r.png; }
      out[course][key] = r;
      check(course + ' ' + key + ': finite, unclipped', r.nan === 0 && r.clip === 0 && r.peak < 0.99, r);
    }
    const o = out[course];
    check(course + ': home loudness −26…−13 dBFS', o.home.rmsDb > -26 && o.home.rmsDb < -13, o.home);
    check(course + ': solving is steadier than home (less envelope fluctuation)', o.solve.fluct < o.home.fluct, { solve: o.solve.fluct, home: o.home.fluct });
    const above = (r, b) => r.bands.slice(b).reduce((x, y) => x + y, 0);
    check(course + ': solving is darker than home (less energy above 600 Hz)', above(o.solve, 2) < above(o.home, 2), { solve: above(o.solve, 2), home: above(o.home, 2) });
    check(course + ': mock exam is near-silent (≥ 14 dB under home)', o.boss.rmsDb < o.home.rmsDb - 14, { boss: o.boss.rmsDb, home: o.home.rmsDb });
    check(course + ': the last stand is louder than the fight before it, and as steady as a pulse', o['solve+ambush+3'].rmsDb > o['solve+ambush'].rmsDb + 1 && o['solve+ambush+3'].rmsDb < o.home.rmsDb + 1.5, { last: o['solve+ambush+3'], before: o['solve+ambush'], home: o.home.rmsDb });
    check(course + ': gauntlet is louder and brighter than solving', o.gauntlet.rmsDb > o.solve.rmsDb + 2 && above(o.gauntlet, 3) > above(o.solve, 3), { g: o.gauntlet, s: o.solve });
    check(course + ': gauntlet builds (intensity 2 brighter than 0)', above(o['gauntlet+2'], 2) > above(o.gauntlet, 2), { g0: o.gauntlet.bands, g2: o['gauntlet+2'].bands });
  }
  if (out.emch212) { // the way down: the same music through more and more rock, and back
    const at = async (scene, depth, extra) => c.evalJs(`const buf = await window.MOE.audio.renderOffline(Object.assign({ course: 'emch212', scene: '${scene}', depth: ${depth}, seconds: ${SECONDS} }, ${JSON.stringify(extra || {})})); return MT.measure(buf, 1.5);`);
    const top = await at('shaft', 0), low = await at('shaft', 1), dark = await at('dark', 1), home = out.emch212.home; const high = (r) => r.bands.slice(2).reduce((x, y) => x + y, 0);
    [['shaft', top], ['shaft, deep', low], ['dark', dark]].forEach(([n, r]) => check(n + ': finite, unclipped', r.nan === 0 && r.clip === 0 && r.peak < 0.99, r));
    check('deep in the shaft the music is darker than at the top', high(low) < high(top) * 0.8, { top: high(top), low: high(low) }); check('the shaft is quieter than the surface', top.rmsDb < home.rmsDb, { shaft: top.rmsDb, home: home.rmsDb });
    check('with all lamps out there is almost nothing left', dark.rmsDb < home.rmsDb - 8, { dark: dark.rmsDb, home: home.rmsDb });
    // an effect sounds the same every time: a noise that started before its envelope used to click, at random. (Not "hold": it is nothing but soft noise, so no two are alike.)
    const fx = await c.evalJs(`const o = {}; for (const [n, a] of [['win3', 3], ['strike'], ['loom'], ['drop', 1.2], ['climb', 1.2], ['steps'], ['drop1'], ['spark']]) { o[n] = []; for (let i = 0; i < 8; i++) { const b = await window.MOE.audio.renderOffline({ course: 'emch212', scene: 'boss', seconds: 2, sfx: [[n, 0.5, a]] }), d = b.getChannelData(0); let m = 0; for (let k = Math.floor(0.45 * b.sampleRate); k < d.length; k++) m = Math.max(m, Math.abs(d[k])); o[n].push(+m.toFixed(3)); } } return o;`);
    check('effects do not click: eight renders of each differ by less than a quarter, and none is louder than 0.45', Object.entries(fx).every(([n, l]) => Math.max(...l) < 0.45 && (n === 'steps' || Math.min(...l) > Math.max(...l) * 0.75)), fx); // steps are bursts of noise, so no two are alike: for them only the ceiling counts
    out.emch212.shaft = top; out.emch212['shaft deep'] = low; out.emch212.dark = dark;
  }
  if (process.argv.includes('--table')) {
    console.log('course   scene            rmsDb  peak  fluct  centroid  bands(<150,<600,<2.5k,<8k,>8k %)');
    for (const cs of courses) for (const [k, r] of Object.entries(out[cs])) console.log(cs.padEnd(8), k.padEnd(16), String(r.rmsDb).padStart(6), String(r.peak).padStart(5), String(r.fluct).padStart(6), String(r.centroid).padStart(8), ' ', r.bands.join(' / '));
  }
  await Promise.race([c.send('Browser.close').catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); // killing the starter process leaves the real browser running on Windows
  c.close(); b.proc.kill(); srv.close();
  setTimeout(() => { try { fs.rmSync(b.dir, { recursive: true, force: true }); } catch (e) { /* locked */ } }, 500);
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  setTimeout(() => process.exit(fail ? 1 : 0), 700);
})();
