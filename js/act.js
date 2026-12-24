/* Margin of Error — the sketch runs. A problem stands on the slate as a chalk drawing. When you hand in, the drawing moves.

   One rule: the physics is never wrong, only your number is.
   - You were asked for something that comes OUT (how far, how fast): your number is planted as a flag. Then the world runs, and you see
     whether it stops at your flag.
   - You were asked for something that goes IN (launch speed, bank angle; `cause: 1`): the world runs with your number, and you see
     what it does.
   Until the run ends nothing says right or wrong: no colour, no word. So the moment after a bet is a real one.

   Why: students who only watch a demonstration learn about as much as those who never saw it. Those who say first what will happen
   learn more (Crouch and others, 2004). A bet is exactly that.

   It never helps early: before you hand in, a scene gets only the numbers that the question gives (`given` below), so the drawing cannot
   hold anything of the answer. tests/act.js checks that.

   A problem names its scene in data (docs/UNIT-FORMAT.md): act: { scene: 'track', x: 'v0*tau - a*tau^2/2', T: 't', D: 'd' }. Every value is a
   formula over the names of the problem; tau is the time that runs. A name or formula that does not work is simply left out.

   Power: nothing is drawn while you solve, after the chalk has been put on (half a second). */
(function (G) {
  'use strict';
  const M = G.MOE, A = (M.act = {});
  const RAD = Math.PI / 180, TAU = 2 * Math.PI;
  const sat = (v) => Math.max(0, Math.min(1, v)), mix = (a, b, k) => a + (b - a) * k, soft = (v) => { v = sat(v); return v * v * (3 - 2 * v); }, ok = Number.isFinite, or = (v, d) => (ok(v) ? v : d), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- the numbers: what is given, what is true, what you said ----------
  const ev = (f, env) => { if (typeof f === 'number') return f; if (f == null) return undefined; try { const v = M.formula.eval(String(f), env); return ok(v) ? v : undefined; } catch (e) { return undefined; } };
  // Your number in the unit of the key: 46 cm is not 46 m.
  A.number = function (step, inp) {
    if (!step || step.kind !== 'num' || !inp || inp.value == null || inp.value === '') return null;
    const v = M.tryEval(String(inp.value).replace(/,/g, '').replace(/x\s*10\^/gi, '*10^')); if (v == null || !ok(v)) return null;
    if (!step.units || !inp.unit || inp.unit === step.units.correct || !M.forge) return v;
    const a = M.forge.unit(inp.unit), b = M.forge.unit(step.units.correct); return a && b && a.d.every((x, i) => Math.abs(x - b.d[i]) < 1e-9) ? (v * a.f) / b.f : v;
  };
  A.envs = function (item, inputs) {
    const g = item.graph, given = {}, real = {}, yours = {}, mine = {}; if (!g) return null;
    Object.entries(g.given).forEach(([k, q]) => { given[k] = real[k] = yours[k] = q[0]; });
    g.ans.forEach((id, i) => { if (id) mine[id] = A.number(item.steps[i], inputs && inputs[i]); });
    g.lines.forEach(([id, f]) => { real[id] = ev(f, real); yours[id] = mine[id] != null ? mine[id] : ev(f, yours); });
    return { given, real, yours, mine };
  };

  // ---------- chalk ----------
  const INK = { chalk: [236, 229, 214], amber: [255, 181, 71], red: [255, 107, 130], blue: [150, 186, 226] }, tiles = {};
  function chalk(c, name) { // the grain of the slate shows through every stroke
    const id = INK[name] ? name : 'chalk'; if (!tiles[id]) {
      const N = 96, t = document.createElement('canvas'); t.width = t.height = N; const x = t.getContext('2d'), im = x.createImageData(N, N), r = M.makeRng(77), low = Array.from({ length: 145 }, () => r.next());
      for (let i = 0; i < N * N; i++) { const px = i % N, py = (i / N) | 0, u = (px / N) * 12, v = (py / N) * 12, a = u | 0, b = v | 0, q = (m, n) => low[((n % 12) * 12 + (m % 12)) % 144], fx = u - a, fy = v - b, l = mix(mix(q(a, b), q(a + 1, b), fx), mix(q(a, b + 1), q(a + 1, b + 1), fx), fy), g = r.next(); im.data.set([INK[id][0], INK[id][1], INK[id][2], 255 * clamp(0.62 + 0.5 * l + (g - 0.5) * 0.55 - (g < 0.07 ? 0.6 : 0), 0.1, 1)], i * 4); }
      x.putImageData(im, 0, 0); tiles[id] = t;
    }
    return c.createPattern(tiles[id], 'repeat');
  }
  // A pen for one frame. While p.left is a number, only that much chalk is on the slate yet.
  function pen(c, w, h) {
    const wob = (x, y) => [0.55 * Math.sin(x * 0.083 + y * 0.031) + 0.35 * Math.sin(x * 0.21 + 1.7), 0.55 * Math.sin(y * 0.077 + x * 0.043 + 2) + 0.35 * Math.sin(y * 0.19 + x * 0.11)], face = getComputedStyle(document.documentElement).getPropertyValue('--f-serif') || 'Georgia, serif';
    const p = { c, w, h, left: null, len: 0, tone: 'chalk', fade: 1 };
    p.with = (tone, f, a) => { const t = p.tone, o = p.fade; if (tone) p.tone = tone; if (a != null) p.fade = o * a; f(); p.tone = t; p.fade = o; };
    const spend = (l) => { p.len += l; if (p.left == null) return 1; const k = sat(p.left / Math.max(1, l)); p.left -= l; return k; };
    p.path = (pts, o) => { // o: w line width, a alpha, dash, close, fill, smooth (no wobble)
      o = o || {}; let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); const k = spend(l + 14); if (k <= 0) return; let go = l * k;
      c.beginPath(); const at = (q) => { const d = o.smooth ? [0, 0] : wob(q[0], q[1]); return [q[0] + d[0], q[1] + d[1]]; }; c.moveTo(...at(pts[0]));
      for (let i = 1; i < pts.length && go > 0; i++) { const a = pts[i - 1], b = pts[i], s = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(s / 9)), e = Math.min(1, go / (s || 1)); for (let j = 1; j <= n; j++) { const f = Math.min(e, j / n); c.lineTo(...at([mix(a[0], b[0], f), mix(a[1], b[1], f)])); if (f >= e) break; } go -= s; }
      if (o.close && k >= 1) c.closePath(); c.globalAlpha = p.fade * (o.a == null ? 1 : o.a);
      if (o.fill && k >= 1) { c.fillStyle = o.fill === 'slate' ? '#0d0e11' : chalk(c, p.tone); const al = c.globalAlpha; if (o.fill !== 'slate') c.globalAlpha = al * (o.fa || 0.16); else c.globalAlpha = p.fade; c.fill(); c.globalAlpha = al; }
      if (o.w !== 0) { c.lineWidth = o.w || 2; c.lineJoin = c.lineCap = 'round'; c.setLineDash(o.dash || []); c.strokeStyle = chalk(c, p.tone); c.stroke(); c.setLineDash([]); } c.globalAlpha = 1;
    };
    p.line = (x1, y1, x2, y2, o) => p.path([[x1, y1], [x2, y2]], o);
    p.arc = (x, y, r, a, b, o) => { const n = Math.max(6, Math.ceil(Math.abs(b - a) * Math.max(2.4, r / 7))), q = []; for (let i = 0; i <= n; i++) { const t = mix(a, b, i / n); q.push([x + r * Math.cos(t), y + ((o && o.ry) || r) * Math.sin(t)]); } p.path(q, o); };
    p.disk = (x, y, r, o) => p.arc(x, y, r, 0, TAU, Object.assign({ fill: 'slate', close: 1 }, o));
    p.box = (x, y, bw, bh, o) => p.path([[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh], [x, y]], Object.assign({ fill: 'slate', close: 1 }, o));
    p.arrow = (x, y, dx, dy, o) => { const l = Math.hypot(dx, dy); if (l < 3) return; const a = Math.atan2(dy, dx), h2 = Math.min(10, l * 0.5), ex = x + dx, ey = y + dy; o = Object.assign({ w: 2.4 }, o); p.line(x, y, ex, ey, o); p.path([[ex - h2 * Math.cos(a - 0.45), ey - h2 * Math.sin(a - 0.45)], [ex, ey], [ex - h2 * Math.cos(a + 0.45), ey - h2 * Math.sin(a + 0.45)]], Object.assign({}, o, { dash: null })); };
    p.text = (s, x, y, o) => { if (!s) return; o = o || {}; const k = spend(24); if (k <= 0) return; c.font = 'italic ' + (o.s || 17) + 'px ' + face; c.textAlign = o.al || 'center'; c.textBaseline = 'middle'; c.globalAlpha = p.fade * (o.a == null ? 1 : o.a) * k; const seg = String(s).split(/_([A-Za-z0-9]+)/), big = c.font, sml = 'italic ' + Math.round((o.s || 17) * 0.72) + 'px ' + face, size = (q, i) => { c.font = i % 2 ? sml : big; return c.measureText(q).width + (i % 2 ? 1 : 0); }, ws = seg.map(size), m = ws.reduce((a, b) => a + b, 0), l = c.textAlign === 'center' ? x - m / 2 : c.textAlign === 'right' ? x - m : x; let at = p.free ? l : clamp(l, 3, Math.max(3, w - m - 3)); c.textAlign = 'left'; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#0d0e11'; const run = (f) => { let q = at; seg.forEach((t, i) => { c.font = i % 2 ? sml : big; if (t) f(t, q, y + (i % 2 ? (o.s || 17) * 0.24 : 0)); q += ws[i]; }); }; if (!o.bare) run((t, q, r) => c.strokeText(t, q, r)); c.fillStyle = 'rgb(' + INK[p.tone] + ')'; run((t, q, r) => c.fillText(t, q, r)); c.globalAlpha = 1; };
    p.ground = (x1, x2, y) => { p.line(x1, y, x2, y, { w: 2.2 }); for (let x = Math.ceil((x1 + 4) / 13) * 13; x < x2 - 6; x += 13) p.line(x + 6, y + 3, x, y + 9, { w: 1.1, a: 0.38 }); };
    // Your number went in and the thing runs out of the picture: the eye follows it. back: where the mark was that it should have reached.
    p.follow = (dx, dy, f) => { c.save(); c.translate(-dx, dy); p.free = dx > 0; f(); p.free = false; c.restore(); };
    p.behind = (x, y, s) => { if (x > 12) return; p.arrow(44, y, -26, 0, { w: 2.2 }); p.text(s, 52, y, { al: 'left', s: 15 }); };
    p.span = (x1, x2, y, s, o) => { p.line(x1, y - 5, x1, y + 5, { w: 1.4, a: 0.7 }); p.line(x2, y - 5, x2, y + 5, { w: 1.4, a: 0.7 }); p.line(x1, y, x2, y, { w: 1.2, a: 0.5 }); p.text(s, (x1 + x2) / 2, y, o); };
    p.rise = (x, y1, y2, s, o) => { p.line(x - 5, y1, x + 5, y1, { w: 1.4, a: 0.7 }); p.line(x - 5, y2, x + 5, y2, { w: 1.4, a: 0.7 }); p.line(x, y1, x, y2, { w: 1.2, a: 0.5 }); p.text(s, x, (y1 + y2) / 2, o); };
    p.at = (x, y, rot, f, z) => { c.save(); c.translate(x, y); if (rot) c.rotate(rot); if (z) c.scale(z, z); f(); c.restore(); };
    p.glow = (x, y, r, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgb(255 190 92 / ' + 0.5 * a + ')'); g.addColorStop(0.35, 'rgb(255 160 60 / ' + 0.17 * a + ')'); g.addColorStop(1, 'rgb(255 150 50 / 0)'); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.globalCompositeOperation = 'source-over'; };
    p.body = (kind, roll) => BODY[kind] ? BODY[kind](p, roll || 0) : BODY.crate(p, 0); // stands on (0, 0), faces right
    return p;
  }
  const wheel = (p, x, r, roll) => { p.disk(x, -r, r, { w: 2 }); p.line(x, -r, x + (r - 1.5) * Math.cos(roll), -r + (r - 1.5) * Math.sin(roll), { w: 1.4, a: 0.8 }); };
  const BODY = {
    crate(p) { p.box(-15, -27, 30, 26, { w: 2.2 }); p.line(-15, -27, 15, -1, { w: 1.2, a: 0.5 }); p.line(15, -27, -15, -1, { w: 1.2, a: 0.5 }); },
    car(p, r) { p.path([[-29, -8], [-29, -16], [-19, -18], [-11, -28], [8, -28], [17, -18], [29, -15], [30, -8], [-29, -8]], { w: 2.2, fill: 'slate', close: 1 }); p.path([[-14, -18], [-8, -25], [-1, -25], [-1, -18], [-14, -18]], { w: 1.2, a: 0.6 }); p.path([[3, -18], [3, -25], [7, -25], [13, -18], [3, -18]], { w: 1.2, a: 0.6 }); wheel(p, -17, 7, r); wheel(p, 17, 7, r); },
    police(p, r) { BODY.car(p, r); p.with('blue', () => p.box(-5, -33, 8, 4, { w: 1.6, fill: 1, fa: 0.9 })); },
    train(p, r) { p.path([[-38, -8], [-38, -30], [20, -30], [36, -18], [38, -8], [-38, -8]], { w: 2.2, fill: 'slate', close: 1 }); for (let x = -31; x < 14; x += 13) p.box(x, -25, 8, 8, { w: 1.2, a: 0.6 }); [-26, -8, 10, 26].forEach((x) => wheel(p, x, 5, r)); },
    sled(p) { p.path([[-26, -4], [20, -4], [29, -12]], { w: 2.4 }); p.line(-16, -4, -16, -13, { w: 1.8 }); p.line(12, -4, 12, -13, { w: 1.8 }); p.box(-22, -19, 40, 6, { w: 2 }); },
    cart(p, r) { p.box(-20, -25, 40, 14, { w: 2.2 }); wheel(p, -12, 6, r); wheel(p, 12, 6, r); },
    boat(p) { p.path([[-28, -12], [26, -12], [17, 0], [-21, 0], [-28, -12]], { w: 2.2, fill: 'slate', close: 1 }); p.box(-12, -23, 17, 11, { w: 1.8 }); },
    ball(p, r) { p.disk(0, -6, 6, { w: 2, fill: 1, fa: 0.85 }); if (r) p.line(0, -6, 4 * Math.cos(r), -6 + 4 * Math.sin(r), { w: 1 }); },
    top(p) { p.path([[-15, -8], [12, -8], [17, -4], [17, 4], [12, 8], [-15, 8], [-15, -8]], { w: 2, fill: 'slate', close: 1 }); p.path([[4, -6], [8, -4], [8, 4], [4, 6]], { w: 1.4, a: 0.7 }); p.line(-9, -5, -9, 5, { w: 1.4, a: 0.7 }); }, // a car from above
    hull(p) { p.path([[-15, -6], [6, -7], [18, 0], [6, 7], [-15, 6], [-15, -6]], { w: 2, fill: 'slate', close: 1 }); p.box(-10, -3.5, 9, 7, { w: 1.3 }); }, // a boat from above
    plane(p) { p.path([[-18, 0], [16, 0]], { w: 4 }); p.path([[3, 0], [-8, -15]], { w: 2.6 }); p.path([[3, 0], [-8, 15]], { w: 2.6 }); p.path([[-15, 0], [-20, -6]], { w: 2 }); p.path([[-15, 0], [-20, 6]], { w: 2 }); },
  };

  // ---------- the scenes ----------
  // A scene draws one moment. p is the pen, s knows the numbers:
  //   s.k      0 to 1, how far the run is. s.still: before you hand in
  //   s.v(q)   the value that the world uses (yours where your number goes in), s.real(q) the true one, s.you(q) what you said
  //   s.r(q)   your value as a part of the true one: 1 is right
  //   s.tag(q, sign)  what the drawing may say about q: "v₀ = 22 m/s" if the question gives it, "v₀ = ?" if it asks for it
  //   s.flag, s.vec   your number in the drawing: a flag on the ground, or a dashed arrow beside the true one
  const SCENES = {
    projectile(p, s) {
      const { w, h, k } = p, gy = h - 28, hp = s.has('h') ? h * 0.38 : 0, x0 = hp ? 58 : 30, y0 = gy - hp, tn = Math.tan(clamp(or(s.given('th'), 0), 0, 80) * RAD); let L = (w - 14 - x0) * (s.asked('R') || s.cause ? 0.74 : 0.86);
      const peak = (l) => (hp ? (tn * l) ** 2 / (4 * (tn * l + hp)) : (tn * l) / 4); while (peak(L) > y0 - 16 && L > 60) L -= 4; const top = peak(L);
      const run = (R, H) => { const l = L * R, a = hp ? tn * l : 4 * top * H; return (u) => [x0 + l * u, y0 - a * u + (a + hp) * u * u]; };
      const f = run(or(s.cause ? s.v('R') / s.real('R') : 1, 1), or(s.cause ? s.v('H') / s.real('H') : 1, 1)), q = f(s.still ? 0 : k), dx = s.cause && !s.still ? Math.max(0, q[0] - w * 0.8) : 0, dy = s.cause && !s.still ? Math.max(0, 22 - q[1]) : 0;
      p.follow(dx, dy, () => {
      p.ground(8 + dx, w - 8 + dx, gy); if (hp) { p.path([[8, y0], [x0 - 8, y0], [x0 - 8, gy]], { w: 2.2 }); for (let y = y0 + 12; y < gy - 4; y += 13) p.line(x0 - 9, y, x0 - 17, y + 7, { w: 1.1, a: 0.38 }); p.rise(x0 + 13, y0 + 2, gy - 2, s.tag('h', 'h'), { al: 'left' }); }
      const f0 = run(1, 1), dots = []; for (let i = 0; i <= 26; i++) dots.push(f0(i / 26)); if (s.still) p.path(dots, { w: 1.5, a: 0.42, dash: [2, 8], smooth: 1 });
      const post = x0 + L; if (s.given('S') != null) { p.line(post, gy, post, gy - 26, { w: 2 }); p.path([[post, gy - 26], [post + 15, gy - 21], [post, gy - 16]], { w: 1.8, fill: 1, fa: 0.3 }); } p.span(x0, post, gy + 17, s.tag(s.has('S') ? 'S' : 'R', 'R'));
      if (s.still) { const a = Math.atan(tn); p.arrow(x0, y0 - 6, 54 * Math.cos(a), -54 * Math.sin(a), { w: 2.8 }); p.text(s.tag('v0', 'v₀'), x0 + 66 * Math.cos(a) + 4, y0 - 6 - 62 * Math.sin(a), { al: tn > 1.4 ? 'left' : 'left' }); if (tn > 0) { p.arc(x0, y0 - 2, 34, 0, -a, { w: 1.3, a: 0.7 }); p.text(s.tag('th', 'θ', 1), x0 + 40 + 8 * tn, y0 - 13, { al: 'left', s: 15 }); } }
      if (s.still) { p.at(x0, y0, 0, () => p.body('ball')); return; }
      const tr = []; for (let i = 0; i <= 40 * k; i++) tr.push(f(i / 40)); tr.push(f(k)); s.trail(tr.map(([x, y]) => [x, y - 6]));
      if (!s.cause) { s.flag(x0 + L * s.r('R'), gy, 'R'); if (s.asked('H')) { const y = y0 - 6 - top * s.r('H'), t = s.tint('H'); p.with(t, () => { p.line(x0 + L / 2 - 26, y, x0 + L / 2 + 26, y, { w: 2, dash: [6, 5] }); p.text(s.word('H', 'your height'), x0 + L / 2, y < 24 ? y + 13 : y - 11, { s: 15 }); }); } }
      p.at(q[0], q[1], 0, () => p.body('ball')); }); if (dx) p.behind(x0 + L - dx, gy - 26, s.tag('S', 'R')); s.end(q[0] - dx, q[1] + dy);
    },
    track(p, s) { // along a line: x(tau) for the body, x2 for a second one, D: where it ends, V: how fast it is then
      const { w, h, k } = p, big = clamp(h / 136, 1.15, 1.6), gy = h - 40, x0 = 30 + 18 * big, L = s.asked('D') || s.cause ? (w - 20 - x0) * 0.7 : w - 60 - 30 * big - x0, T = s.v('T'), Tr = s.real('T'), end = s.real('x', Tr), X = (t, q) => x0 + L * or(s.v(q || 'x', t) / end, 0), wet = s.spec.body === 'boat', roll = (x) => (x - x0) / 7, t = s.still ? 0 : T * k, x = s.still ? x0 : X(t), cam = s.cause && !s.still ? Math.max(0, x - w * 0.76) : 0;
      p.follow(cam, 0, () => {
      if (wet) for (let i = 0; i < 3; i++) { const q = []; for (let x = 8; x <= w - 8; x += 7) q.push([x, gy + 2 + i * 8 + 2 * Math.sin(x * 0.09 + i * 2)]); p.path(q, { w: i ? 1.1 : 2, a: i ? 0.35 : 0.9, smooth: 1 }); } else p.ground(8 + cam, w - 8 + cam, gy);
      const len = s.metres('D') || s.given('D') != null, sg = s.tag(s.asked('D') ? 'D' : s.given('S') != null ? 'S' : 'D', 'd'); if (len) p.span(x0, x0 + L, gy + 24, sg); else if (sg && !s.still) p.text('', 0, 0);
      if (s.given('D') != null || s.given('S') != null) { const x = x0 + L; p.line(x, gy, x, gy - 34, { w: 2 }); p.path([[x, gy - 34], [x + 15, gy - 29], [x, gy - 24]], { w: 1.8, fill: 1, fa: 0.3 }); if (!len) p.span(x0, x, gy + 24, s.tag('S', 's')); }
      if (!s.still && s.has('from')) { const a = X(Math.min(t, or(s.v('from'), 0))); if (x > a + 3) { p.line(a - 17, gy - 2, x - 17, gy - 2, { w: 3.4, a: 0.42 }); p.line(a + 17, gy - 2, x + 17, gy - 2, { w: 3.4, a: 0.42 }); } }
      if (s.done && s.cause && !s.lit && !s.allRight) p.with('red', () => p.line(x0 + L, gy - 5, x, gy - 5, { w: 3, dash: [7, 6] })); // the metres too many, or too few
      if (s.has('x2')) p.at((s.still ? x0 : X(t, 'x2')) + 6, gy - 9 * big, 0, () => p.with(null, () => p.body(s.spec.body2 || 'car', roll(X(t, 'x2'))), 0.6), big * 0.92);
      s.flag(x0 + L * s.r('D'), gy, 'D'); p.at(x, gy, 0, () => p.body(s.spec.body || 'car', roll(x)), big); const hi = ({ train: 34, crate: 30, sled: 22 }[s.spec.body] || (s.spec.body2 ? 42 : 32)) * big + 8;
      if (s.still) { const v = s.tag('v0', 'v₀'); if (v) { p.arrow(x0 - 18, gy - hi - 4, 50, 0); p.text(v, x0 + 42, gy - hi - 5, { al: 'left' }); } if (s.given('P') != null) { const a = or(s.given('th'), 0) * RAD; const px = x0 + 16 * big, py = gy - 15 * big; p.arrow(px, py, 62 * Math.cos(a), -62 * Math.sin(a)); p.text(s.tag('P', 'P'), px + 70 * Math.cos(a), py - 70 * Math.sin(a), { al: 'left' }); if (a) { p.line(px, py, px + 56, py, { w: 1.2, a: 0.4, dash: [4, 5] }); p.text(s.tag('th', 'θ', 1), px + 64, py, { al: 'left', s: 15 }); } } const n = s.note(); if (n) p.text(n, w - 14, 18, { al: 'right', s: 16, a: 0.86 }); }
      else { if (s.has('V')) s.vec(clamp(x - 8, 20, w - 120), gy - hi - 4, 1, 0, 'V', 52); s.end(x - cam, gy); if (!s.cause && x > w - 6) s.off(gy - 34, 'D'); }
      }); if (cam) p.behind(x0 + L - cam, gy - 34, s.tag('S', 'd'));
    },
    curve(p, s) { // a road from above
      const { w, h, k } = p, R = Math.min(w * 0.46, h * 1.15), cx = w / 2, cy = 34 + R, a0 = -Math.PI / 2 - Math.min(1.05, Math.asin(Math.min(0.98, (w * 0.46) / (R + 20)))), a1 = -Math.PI - a0, on = (a, r) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
      p.arc(cx, cy, R + 19, a0, a1, { w: 2.2 }); p.arc(cx, cy, R - 19, a0, a1, { w: 2.2 }); p.arc(cx, cy, R, a0, a1, { w: 1.2, a: 0.4, dash: [10, 12] });
      const pr = on(-Math.PI / 2 + 0.42, R - 19); p.line(cx, h - 6, pr[0], pr[1], { w: 1.2, a: 0.5, dash: [4, 5] }); p.text(s.tag('rho', 'ρ'), mix(cx, pr[0], 0.42) + 12, mix(h - 6, pr[1], 0.42), { al: 'left' });
      const over = s.cause && !s.still ? or((s.v('v') / s.real('v')) ** 2 - 1, 0) : 0, off = Math.abs(over) < 0.03 ? 0 : over > 0 ? Math.min(3, over) * 150 * Math.max(0, k - 0.34) ** 1.6 + 20 * soft((k - 0.2) * 4) : clamp(over, -1, 0) * 13 * soft(k * 3), pace = s.cause && over < 0 ? Math.max(0.35, Math.sqrt(1 + over)) : 1;
      const at = s.vectors ? 0.5 : 0.86, a = mix(a0 + 0.1, a1 - 0.02, s.still ? 0.06 : 0.06 + (at - 0.06) * k * pace), q = on(a, R + off);
      if (!s.still) { const tr = []; for (let i = 0; i <= 24; i++) { const kk = (k * i) / 24, o2 = off > 0 ? Math.min(3, over) * 150 * Math.max(0, kk - 0.34) ** 1.6 + 20 * soft((kk - 0.2) * 4) : off; tr.push(on(mix(a0 + 0.1, a1 - 0.02, 0.06 + (at - 0.06) * kk * pace), R + o2)); } s.trail(tr); }
      p.at(q[0], q[1], a + Math.PI / 2 - (off > 22 ? Math.min(0.9, (off - 20) / 70) : 0), () => p.body('top'));
      if (s.still) { const v = s.tag('v', 'v'); p.text(v, q[0] + 26, q[1] - 26, { al: 'left' }); const n = s.note(); if (n) p.text(n, w - 12, h - 16, { al: 'right', s: 16, a: 0.86 }); } else if (s.has('an')) { const c = Math.cos(a), d = Math.sin(a), m = Math.max(s.real('an'), s.real('at'), 0.01), u = Math.min(66, h * 0.4) / m; s.vec(q[0], q[1], -c, -d, 'an', u * s.real('an'), 'aₙ'); s.vec(q[0], q[1], -d, c, 'at', u * s.real('at'), 'aₜ'); const ax = -c * s.real('an') - d * s.real('at'), ay = -d * s.real('an') + c * s.real('at'), l = Math.hypot(ax, ay); s.vec(q[0], q[1], ax / l, ay / l, 'a', u * l, 'a'); }
      s.end(q[0], q[1]);
    },
    polar(p, s) { // an arm that turns, with something that moves along it
      const { w, h, k } = p, far = s.spec.body === 'plane', x0 = w * 0.17, y0 = h - 22, a = -(far ? 0.36 : 0.24) - (s.still ? 0 : 0.24 * k), r = Math.min(w * 0.56, h * 1.25) * (0.62 + (s.still ? 0 : 0.24 * k)), c = Math.cos(a), d = Math.sin(a), x = x0 + r * c, y = y0 + r * d;
      if (far) { p.ground(8, w * 0.5, y0 + 6); p.path([[x0 - 12, y0 + 5], [x0, y0 - 6], [x0 + 12, y0 + 5]], { w: 2 }); p.arc(x0 + 6 * c, y0 - 8 + 6 * d, 13, a - 2.1, a - 4.18, { w: 2.2 }); p.line(x0, y0 - 6, x, y, { w: 1.3, a: 0.5, dash: [5, 6] }); } else { p.line(x0 - 24, y0 + 8, x0 + 24, y0 + 8, { w: 2 }); p.path([[x0 - 12, y0 + 8], [x0, y0], [x0 + 12, y0 + 8]], { w: 2 }); p.line(x0, y0, x0 + Math.min(w * 0.74, h * 1.25) * c, y0 + Math.min(w * 0.74, h * 1.25) * d, { w: 5, a: 0.55 }); p.disk(x0, y0, 5); }
      p.arc(x0, y0, 44, 0, a, { w: 1.3, a: 0.6 }); p.text(s.tag('w', far ? 'θ̇' : 'θ̇'), x0 + 52, y0 - 12, { al: 'left', s: 15 }); p.text(s.tag('r', 'r'), x0 + r * 0.5 * c - 8, y0 + r * 0.5 * d - 16, { al: 'right' });
      p.at(x, y, far ? a - 0.9 : a, () => (far ? p.body('plane') : p.box(-13, -11, 26, 22)));
      if (s.still) { const t = s.tag('rd', 'ṙ'); if (t) { p.arrow(x + 20 * c, y + 20 * d, 40 * c, 40 * d); p.text(t, x + 72 * c, y + 72 * d, { al: 'left' }); } }
      else { const L = (s.spec.arrows || []).map((q) => [q, or(s.real(q[0]), 0)]), m = Math.max(...L.map((q) => Math.abs(q[1])), 1e-9), u = (h * (far ? 0.27 : 0.33)) / m; L.forEach(([q, v]) => { const dir = q[1] === 'r' ? [c, d] : q[1] === 't' ? [d, -c] : null; if (dir) s.vec(x, y, dir[0], dir[1], q[0], u * v, q[2]); else { const rr = or(s.real(L[0][0][0]), 0), tt = or(s.real(L[1][0][0]), 0), l = Math.hypot(rr, tt) || 1; s.vec(x, y, (rr * c + tt * d) / l, (rr * d - tt * c) / l, q[0], u * v, q[2]); } }); }
      s.end(x, y);
    },
    ships(p, s) {
      const { w, h, k } = p, th = or(s.given('th'), 40) * RAD, va = s.given('va'), vb = s.given('vb'), u = Math.min(w * 0.36, h * 0.5) / Math.max(va, vb), q = s.still ? 0 : k, ax = 40 + va * u * q, ay = 46, bx = w * 0.40 + vb * Math.cos(th) * u * q, by = h - 24 - vb * Math.sin(th) * u * q;
      for (let y = 22; y < h - 6; y += 34) { const l = []; for (let x = 8; x <= w - 8; x += 9) l.push([x, y + 1.6 * Math.sin(x * 0.07 + y)]); p.path(l, { w: 1, a: 0.16, smooth: 1 }); }
      if (!s.still) { s.trail([[40, ay], [ax, ay]]); s.trail([[w * 0.40, h - 24], [bx, by]]); }
      p.at(ax, ay, 0, () => p.body('hull')); p.at(bx, by, -th, () => p.body('hull')); p.text('A', ax - 26, ay, { s: 16 }); p.text('B', bx - 24 * Math.cos(th), by + 24 * Math.sin(th) + 4, { s: 16 });
      if (s.still) { p.arrow(ax + 22, ay, va * u * 0.55, 0); p.text(s.tag('va', 'v'), ax + 30 + va * u * 0.55, ay, { al: 'left' }); p.arrow(bx + 20 * Math.cos(th), by - 20 * Math.sin(th), vb * u * 0.55 * Math.cos(th), -vb * u * 0.55 * Math.sin(th)); p.text(s.tag('vb', 'v'), bx + (34 + vb * u * 0.55) * Math.cos(th), by - (34 + vb * u * 0.55) * Math.sin(th), { al: 'left' }); p.line(bx, by, bx + 96, by, { w: 1.1, a: 0.4, dash: [4, 5] }); p.text(s.tag('th', 'θ', 1), bx + 60, by - 11, { s: 15, al: 'left' }); }
      else { const dx = vb * Math.cos(th) - va, dy = -vb * Math.sin(th), l = Math.hypot(dx, dy) || 1; s.vec(bx, by, dx / l, dy / l, 'v', u * l * 0.8, 'B from A'); } s.end(bx, by);
    },
    river(p, s) {
      const { w, h, k } = p, y1 = h - 20, y0 = 28, x0 = w * 0.56, span = y1 - y0, vr = s.given('vr'), vb = s.given('vb'), th = s.still ? 0 : clamp(or(s.v('th'), 0), -89, 89) * RAD, dx = ((vr - vb * Math.sin(th)) / Math.max(0.05, vb * Math.cos(th))) * span, y = mix(y1, y0, s.still ? 0 : k), x = x0 + dx * (s.still ? 0 : k);
      [y0 - 6, y1 + 6].forEach((yy, j) => { p.line(8, yy, w - 8, yy, { w: 2.2 }); for (let q = 14; q < w - 10; q += 13) p.line(q + 5, yy + (j ? 3 : -3), q, yy + (j ? 9 : -9), { w: 1.1, a: 0.35 }); });
      for (let i = 0; i < 7; i++) { const yy = y0 + 12 + (i * (span - 22)) / 6, xx = ((i * 127 + 40 + (s.still ? 0 : k * 90)) % (w - 90)) + 20; p.path([[xx, yy], [xx + 10, yy - 2], [xx + 22, yy + 1], [xx + 36, yy]], { w: 1.2, a: 0.34, smooth: 1 }); }
      p.line(x0, y0 - 6, x0, y0 - 24, { w: 2.2 }); p.path([[x0, y0 - 24], [x0 + 13, y0 - 19], [x0, y0 - 14]], { w: 1.8, fill: 1, fa: 0.35 }); p.line(x0, y1 - 14, x0, y0, { w: 1.3, a: 0.34, dash: [3, 8] });
      if (s.still) { p.arrow(26, h * 0.42, 60, 0); p.text(s.tag('vr', 'v'), 34, h * 0.42 - 15, { al: 'left' }); p.rise(w - 26, y0 - 3, y1 + 3, s.tag('w', 'w'), { al: 'right' }); p.text('θ = ?', x0 - 22, y1 - 24, { al: 'right' }); p.text(s.tag('vb', 'v'), x0 + 24, y1 - 8, { al: 'left' }); } else s.trail([[x0, y1], [x, y]]);
      p.at(clamp(x, 14, w - 14), y - (s.still ? 0 : 0), -Math.PI / 2 - th, () => p.body('hull')); if (x > w - 16 || x < 16) s.off(y0 + 40, 'th', x < 16); s.end(x, y);
    },
    incline(p, s) { // sliding, rolling or driving on a slope
      const { w, h, k } = p, A0 = clamp(or(s.given('th'), 25), 6, 55) * RAD, gy = h - 22, wide = Math.min(w - 76, (h - 62) / Math.tan(A0)), x0 = Math.max(s.has('h') ? 12 : 22, (w - wide) / 2 - (s.has('h') ? 40 : 10)), up = !!s.spec.up, len = wide / Math.cos(A0), P0 = s.spec.even ? 0.34 : up ? 0.16 : 0.84, go = s.spec.even ? 0.5 : 0.58, on = (f, n) => [x0 + f * len * Math.cos(A0) - (n || 0) * Math.sin(A0), gy - f * len * Math.sin(A0) - (n || 0) * Math.cos(A0)], kk = s.spec.even ? k : k * k, f = P0 + (up ? 1 : -1) * go * (s.still ? 0 : kk), q = on(f);
      p.path([[x0, gy], [x0 + wide, gy], on(1), [x0, gy]], { w: 2.2, close: 1, fill: 'slate' }); for (let i = 0.06; i < 0.97; i += 13 / len) { const a = on(i, -3), b = on(i - 0.012, -10); p.line(a[0], a[1], b[0], b[1], { w: 1.1, a: 0.34 }); }
      if (s.given('th') != null) { p.arc(x0, gy, 46, 0, -A0, { w: 1.3, a: 0.7 }); p.text(s.tag('th', 'θ', 1), x0 + 56, gy - 13, { al: 'left', s: 16 }); } if (s.has('h')) p.rise(x0 + wide + 16, gy, on(1)[1], s.tag('h', 'h'), { al: 'left' });
      if (s.asked('a')) { const g = P0 + (up ? 1 : -1) * go * s.r('a'); s.post(g, on, A0, 'a'); }
      p.at(q[0], q[1], -A0, () => { const b = s.spec.body || 'crate'; if (b === 'cylinder') { const R = 17, r = ((up ? 1 : -1) * (f - P0) * len) / R * (up ? 1 : -1); p.disk(0, -R, R, { w: 2.2 }); p.line(0, -R, R * 0.86 * Math.cos(r), -R + R * 0.86 * Math.sin(r), { w: 1.6 }); p.disk(0, -R, 2.4); } else p.body(b, (f * len) / 7); if (s.has('P') && s.still) p.arrow(17, -15, 56, 0); });
      if (s.still) { if (s.has('P')) { const b = on(f + 100 / len, 24); p.text(s.tag('P', 'P'), b[0], b[1], { al: 'right' }); } const n = s.note(); if (n) p.text(n, up || A0 < 0.5 ? 14 : w - 12, 20, { al: up || A0 < 0.5 ? 'left' : 'right', s: 16, a: 0.86 }); } s.end(q[0], q[1]);
    },
    pulley(p, s) {
      const { w, h, k } = p, kind = s.spec.kind, m = s.still ? 0 : 46 * k * k, box = (x, y, sz, t, tg, al) => { p.box(x - sz / 2, y, sz, sz * 0.9); p.text(t, x, y + sz * 0.45, { s: 16, bare: 1 }); if (s.still) p.text(tg, x + (al === 'right' ? -1 : 1) * (sz / 2 + 10), y + sz * 0.45, { al: al || 'left' }); }, turn = (x, y, r, a) => { p.disk(x, y, r, { w: 2.2 }); [0, 2.09, 4.18].forEach((o) => p.line(x, y, x + (r - 3) * Math.cos(a + o), y + (r - 3) * Math.sin(a + o), { w: 1.3, a: 0.6 })); p.disk(x, y, 3); };
      if (kind === 'table') { const ty = h * 0.40, ex = w * 0.58, bx = ex + 34, ax = ex - 170 + m, by = h * 0.44 + m; p.line(20, ty, ex, ty, { w: 2.4 }); p.line(ex, ty, ex, h - 12, { w: 2.4 }); for (let x = 28; x < ex - 4; x += 13) p.line(x + 6, ty + 3, x, ty + 9, { w: 1.1, a: 0.34 }); turn(ex + 17, ty - 14, 17, m / 17); p.line(ax + 17, ty - 31, ex + 17, ty - 31, { w: 1.6 }); p.line(bx, ty - 14, bx, by, { w: 1.6 }); box(ax, ty - 33, 36, 'A', '', 'right'); box(bx, by, 32, 'B', s.tag('mb', 'm')); if (s.still) { p.text(s.tag('ma', 'm'), ax, ty - 48); p.text(s.tag('mu', 'μ'), ax - 6, ty + 24, { s: 16, al: 'left' }); } s.tick(bx + 24, h * 0.44, 46, 'a', 32); s.end(bx, by + 30); return; }
      const cx = w * 0.46, r = kind === 'drum' ? Math.min(44, h * 0.23) : 25, cy = 16 + r, half = r; p.line(cx - 60, 8, cx + 60, 8, { w: 2.4 }); for (let x = cx - 54; x < cx + 60; x += 13) p.line(x, 6, x + 6, 0, { w: 1.1, a: 0.34 }); p.line(cx, 8, cx, cy, { w: 2 }); turn(cx, cy, r, m / r);
      const yb = cy + (kind === 'drum' ? 30 : h * 0.12) + m; p.line(cx + half, cy, cx + half, yb, { w: 1.6 }); box(cx + half, yb, kind === 'drum' ? 32 : 36, 'B', s.tag('mb', 'm')); if (kind !== 'drum') { const ya = cy + h * 0.40 - m; p.line(cx - half, cy, cx - half, ya, { w: 1.6 }); box(cx - half, ya, 32, 'A', s.tag('ma', 'm'), 'right'); } else if (s.still) { p.text(s.tag('m', 'm'), cx - r - 12, cy - 9, { al: 'right' }); p.text(s.tag('r', 'r'), cx - r - 12, cy + 14, { al: 'right' }); }
      s.tick(cx + half + 28, yb - m, 46, 'a', 34); s.end(cx + half, yb + 30);
    },
    bank(p, s) { // a road from behind, tilted by your angle
      const { w, h, k } = p, gy = h - 18, d = 13 * RAD, t = s.still ? d : clamp(or(s.v('th'), 0), -20, 80) * RAD, a = mix(d, t, s.still ? 0 : soft(k / 0.36)), real = or(s.real('th'), 13), e = s.still ? 0 : (s.v('th') - real) / real, slip = Math.abs(e) < 0.03 ? 0 : clamp(e, -1, 1) * 150 * Math.max(0, (k - 0.4) / 0.6) ** 1.7, len = Math.min(w * 0.62, 320), x0 = w * 0.20, on = (f, n) => [x0 + f * Math.cos(a) - n * Math.sin(a), gy - f * Math.sin(a) - n * Math.cos(a)], f = clamp(len * 0.52 - slip, 10, len + 34), q = on(f, 0);
      p.line(12, gy, w - 12, gy, { w: 1.6, a: 0.5, dash: [6, 7] }); p.path([[x0, gy], on(len, 0)], { w: 3 }); for (let i = 10; i < len; i += 14) { const u = on(i, -3), v = on(i - 5, -10); p.line(u[0], u[1], v[0], v[1], { w: 1.1, a: 0.34 }); }
      p.with(s.tint('th'), () => { p.arc(x0, gy, 60, 0, -a, { w: s.done ? 2.4 : 1.4, a: 0.85 }); p.text(s.still ? 'θ = ?' : s.word('th', 'your θ') || 'θ', x0 + 70, gy - 12 - 14 * a, { al: 'left' }); }); p.at(q[0], q[1], -a + (f > len ? 0.35 : 0), () => { p.box(-19, -20, 38, 14); p.path([[-14, -20], [-9, -31], [9, -31], [14, -20]], { w: 2, fill: 'slate' }); p.box(-17, -6, 8, 6, { w: 1.6 }); p.box(9, -6, 8, 6, { w: 1.6 }); });
      if (s.still) { p.text(s.tag('v', 'v'), 16, 22, { al: 'left' }); p.text(s.tag('rho', 'ρ'), 16, 46, { al: 'left' }); } s.end(q[0], q[1]);
    },
    crest(p, s) {
      const { w, h, k } = p, R = Math.max(w * 0.62, 210), cx = w / 2, cy = h * 0.50 + R, a0 = -Math.PI / 2 - 0.62, a = mix(a0, -Math.PI / 2, s.still ? 0.08 : 0.08 + 0.92 * (1 - (1 - k) ** 1.5)), x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
      p.arc(cx, cy, R, -Math.PI / 2 - 0.78, -Math.PI / 2 + 0.78, { w: 2.4 }); for (let i = -0.72; i < 0.76; i += 13 / R) { const c = Math.cos(-Math.PI / 2 + i), d = Math.sin(-Math.PI / 2 + i); p.line(cx + (R - 3) * c, cy + (R - 3) * d, cx + (R - 10) * c - 5, cy + (R - 10) * d, { w: 1.1, a: 0.34 }); } p.line(cx, cy - R + 10, cx, h - 4, { w: 1.2, a: 0.45, dash: [4, 5] }); p.text(s.tag('rho', 'ρ'), cx + 12, h - 26, { al: 'left' });
      p.at(x, y, a + Math.PI / 2, () => p.body('car', (a - a0) * R / 7), 1.25); if (!s.still) s.vec(x, y - 38, 0, -1, 'N', Math.min(46, h * 0.26) * clamp(s.real('N') / (s.given('m') * 9.81), 0, 1.4), 'N'); if (s.still) { p.text(s.tag('v', 'v'), 16, 20, { al: 'left' }); p.text(s.tag('m', 'm'), 16, 44, { al: 'left' }); } s.end(x, y);
    },
    spring(p, s) {
      const { w, h, k } = p, up = !!s.spec.upright, W = up ? h - 26 : w - 60, rest = up ? Math.min(92, h * 0.42) : 128, x1 = W, touch = x1 - rest, full = rest * 0.42, hit = 0.46, x0 = up ? 34 : 56, sq = s.still ? 0 : full * Math.sin((clamp((k - hit) / (1 - hit), 0, 1) * Math.PI) / 2), x = s.still ? x0 : k < hit ? mix(x0, touch, up ? (k / hit) ** 2 : k / hit) : touch + sq;
      p.at(up ? w * 0.46 : 0, up ? 0 : h - 42, up ? Math.PI / 2 : 0, () => { // the upright one is the same drawing, turned
        const y = up ? 0 : -18, end = Math.max(touch, k >= hit && !s.still ? x : touch), n = 9, q = [[end, y]]; if (!up) p.ground(10, w - 10, 2); p.line(x1, up ? -46 : -46, x1, up ? 46 : 2, { w: 3 }); for (let i = 1; i < n * 2; i++) q.push([mix(end + 4, x1 - 4, i / (n * 2)), y + (i % 2 ? -11 : 11)]); q.push([x1, y]); p.path(q, { w: 2 }); p.line(end, y - 14, end, y + 14, { w: 3 });
        if (up) { p.box(x - 30, -17, 30, 34); } else p.at(x - 16, 0, 0, () => p.body('crate')); if (!s.still) { p.line(touch, up ? 26 : 8, touch, up ? 44 : 22, { w: 1.4, a: 0.6 }); } });
      const bx = up ? w * 0.46 : 0; if (s.still) { if (up) { p.rise(bx + 40, x0, touch, s.tag('h', 'h'), { al: 'left' }); p.text(s.tag('k', 'k'), bx + 30, W - 34, { al: 'left' }); p.text(s.tag('m', 'm'), bx - 34, x0 - 14, { al: 'right' }); } else { p.arrow(x0 + 6, h - 60, 50, 0); p.text(s.tag('v', 'v'), x0 + 64, h - 62, { al: 'left' }); p.text(s.tag('k', 'k'), x1 - rest / 2, h - 92); p.text(s.tag('m', 'm'), x0 - 14, h - 88, { al: 'left' }); } }
      else { const f = touch + full * s.r('x'), t = s.tint('x'); p.with(t, () => { if (up) { const y = clamp(f, 8, h - 6); p.line(bx - 74, y, bx - 22, y, { w: 2.4 }); p.text(s.word('x', 'your mark'), bx - 82, y, { al: 'right', s: 15 }); } else { const xx = clamp(f, 8, w - 10); p.line(xx, h - 40, xx, h - 14, { w: 2.6 }); p.text(s.word('x', 'your mark'), xx, h - 7, { s: 15 }); } }); } s.end(up ? bx : x, up ? x : h - 50);
    },
    coaster(p, s) {
      const { w, h, k } = p, gy = h - 18, h1 = s.given('h1'), h2 = s.given('h2'), u = (gy - 46) / h1, y1 = gy - h1 * u, y2 = gy - h2 * u, f = (t) => [mix(34, w - 60, t), mix(y1, y2, soft(t * 1.08)) + 16 * Math.sin(t * Math.PI * 1.0) * (t < 1 ? t : 0)], q = []; for (let i = 0; i <= 40; i++) q.push(f(i / 40)); p.ground(8, w - 8, gy); p.path(q, { w: 2.8 }); for (let i = 3; i < 40; i += 5) p.line(q[i][0], q[i][1] + 3, q[i][0], gy, { w: 1.2, a: 0.32 });
      const t = s.still ? 0.03 : 0.03 + 0.93 * (0.35 * k + 0.65 * k * k), a = f(t), b = f(t + 0.01), an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (!s.still) s.trail(q.slice(0, Math.ceil(t * 40)).map(([x, y]) => [x, y - 12]).concat([[a[0], a[1] - 12]])); p.at(a[0], a[1], an, () => p.body('cart', a[0] / 6));
      if (s.still) { p.arrow(a[0] + 24, a[1] - 18, 40, 0); p.text(s.tag('v1', 'v₁'), a[0] + 72, a[1] - 18, { al: 'left' }); p.rise(20, y1 + 6, gy - 2, '', {}); p.text(s.tag('h1', 'h₁'), 28, (y1 + gy) / 2 + 12, { al: 'left' }); p.rise(w - 34, y2 + 6, gy - 2, '', {}); p.text(s.tag('h2', 'h₂'), w - 44, Math.min(gy - 14, (y2 + gy) / 2 + 6), { al: 'right' }); } else s.vec(clamp(a[0] - 40, 20, w - 130), a[1] - 40, 1, 0, 'V', 56, 'v₂'); s.end(a[0], a[1]);
    },
    swing(p, s) { // a ball on a string or a rod on a pin: 0 is level, 90 straight down
      const { w, h, k } = p, rod = s.spec.kind === 'rod', x0 = w * 0.44, y0 = rod ? 34 : 14, L = Math.min(h - (rod ? 56 : 52), w * 0.42), from = rod ? 0 : 90 - or(s.given('th'), 50), to = rod && s.asked('al') ? 52 : 90, a = mix(from, to, s.still ? 0 : rod && s.asked('al') ? k * k : 1 - Math.cos((k * Math.PI) / 2)) * RAD, x = x0 + L * Math.cos(a), y = y0 + L * Math.sin(a);
      p.line(x0 - 34, y0 - 6, x0 + 34, y0 - 6, { w: 2.4 }); for (let q = x0 - 30; q < x0 + 34; q += 12) p.line(q, y0 - 8, q + 5, y0 - 13, { w: 1.1, a: 0.34 });
      if (!s.still) s.trail(Array.from({ length: 21 }, (_, i) => { const b = mix(from * RAD, a, i / 20); return [x0 + L * Math.cos(b), y0 + L * Math.sin(b)]; })); if (!rod) p.line(x0, y0, x0, y0 + L + 10, { w: 1.1, a: 0.35, dash: [4, 6] });
      if (rod && s.asked('al')) { const b = (52 * s.r('al')) * RAD, bb = clamp(b, -0.4, 2.9), t = s.tint('al'); if (!s.still) p.with(t, () => { p.line(x0 + (L - 16) * Math.cos(bb), y0 + (L - 16) * Math.sin(bb), x0 + (L + 14) * Math.cos(bb), y0 + (L + 14) * Math.sin(bb), { w: 2.8 }); p.text(s.word('al', 'your mark'), x0 + (L + 26) * Math.cos(bb), y0 + (L + 22) * Math.sin(bb), { s: 15, al: Math.cos(bb) > 0.3 ? 'left' : 'center' }); }); }
      if (rod) { p.line(x0, y0, x, y, { w: 8, a: 0.95 }); p.disk(x0, y0, 5); } else { p.line(x0, y0, x, y, { w: 1.8 }); p.disk(x, y, 11, { w: 2.2, fill: 1, fa: 0.6 }); }
      if (s.still) { p.text(s.tag('L', 'L'), x0 + L * 0.5 * Math.cos(a) + (rod ? 0 : 14), y0 + L * 0.5 * Math.sin(a) + (rod ? 18 : -4), { al: rod ? 'center' : 'left' }); p.text(s.tag('m', 'm'), x + (rod ? 12 : 18), y + (rod ? 0 : 2), { al: 'left' }); if (!rod) p.text(s.tag('th', 'θ', 1), x0 - 8, y0 + 46, { s: 16, al: 'right' }); } else if (s.has('V')) s.vec(x, y, rod ? -1 : -1, 0, 'V', 60, rod ? 'ω' : 'v'); s.end(x, y);
    },
    lift(p, s) {
      const { w, h, k } = p, x = w * 0.42, y = mix(h - 62, 40, s.still ? 0.12 : 0.12 + 0.8 * k); [-34, 34].forEach((d) => p.line(x + d, 6, x + d, h - 8, { w: 2 })); p.line(x - 60, h - 8, x + 60, h - 8, { w: 2.2 }); p.disk(x, 16, 9); p.line(x, 24, x, y, { w: 1.8 }); p.box(x - 24, y, 48, 46); p.line(x, y, x, y + 46, { w: 1.2, a: 0.5 });
      if (s.still) { p.text(s.tag('m', 'm'), x + 46, y + 24, { al: 'left' }); p.arrow(x - 48, y + 40, 0, -46); p.text(s.tag('v', 'v'), x - 58, y + 18, { al: 'right' }); } s.end(x, y);
    },
    wall(p, s) {
      const { w, h, k } = p, gy = h - 24, xw = w - 74, hit = 0.46, y = gy - 44, v1 = s.given('v1'), v2 = s.given('v2'), x = s.still ? 54 : k < hit ? mix(54, xw - 9, k / hit) : mix(xw - 9, xw - 9 - (xw - 63) * (v2 / v1) * 0.9, (k - hit) / (1 - hit)), sq = s.still ? 0 : Math.exp(-(((k - hit) / 0.03) ** 2)) * 0.45;
      p.ground(8, w - 8, gy); p.box(xw, 14, 22, gy - 14, { w: 2.4 }); for (let q = 26; q < gy; q += 22) p.line(xw, q, xw + 22, q, { w: 1.1, a: 0.4 }); if (!s.still) s.trail(k < hit ? [[54, y], [x, y]] : [[xw - 9, y], [x, y]]); p.c.save(); p.c.translate(x, y); p.c.scale(1 - sq, 1 + sq * 0.6); p.disk(0, 0, 10, { w: 2.2, fill: 1, fa: 0.6 }); p.c.restore();
      if (s.still) { p.arrow(70, y - 20, 58, 0); p.text(s.tag('v1', 'v₁'), 136, y - 20, { al: 'left' }); p.arrow(xw - 24, y + 22, (-58 * v2) / v1, 0); p.text(s.tag('v2', 'v₂'), xw - 34 - (58 * v2) / v1, y + 22, { al: 'right' }); p.text(s.tag('m', 'm'), 54, y + 26); } else if (k > hit) s.vec(xw - 6, 34, -1, 0, 'J', Math.min(150, w * 0.32), 'impulse'); s.end(x, y);
    },
    collide(p, s) { // A comes from the left. After the hit both go on with their true speeds; your speeds are flags
      const { w, h, k } = p, gy = h - 38, xm = w * 0.40, hit = 0.4, car = s.spec.body === 'car', r = car ? 30 : 17, va = s.given('va'), vb = or(s.given('vb0'), 0), q = s.still ? 0 : k, A1 = s.real('va2'), B1 = s.real('vb2'), u = (w - 40 - xm - 2 * r) / Math.max(Math.abs(A1), Math.abs(B1), 0.3 * va), pre = Math.min(xm - r - 34, w * 0.3) / va, xa = q < hit ? xm - r - va * pre * (1 - q / hit) : xm - r + ((A1 * u) * (q - hit)) / (1 - hit), xb = q < hit ? xm + r + vb * pre * (1 - q / hit) : xm + r + ((B1 * u) * (q - hit)) / (1 - hit), one = s.spec.stick;
      p.ground(8, w - 8, gy); if (!s.still) { s.flag((one ? xm : xm - r) + u * s.you('va2'), gy, 'va2', one ? '' : 'A'); if (!one) s.flag(xm + r + u * s.you('vb2'), gy, 'vb2', 'B'); }
      const put = (x, t, dir, a) => p.at(x, gy, 0, () => { if (car) { p.c.scale(dir, 1); p.body('car', (x / 7) * dir); } else { p.disk(0, -17, 17, { w: 2.2 }); p.text(t, 0, -17, { s: 16, bare: 1 }); } }); put(xa, 'A', 1); put(xb, 'B', -1); const ty = car ? gy - 42 : gy - 30; if (car) { p.text('A', xa, ty, { s: 16 }); p.text('B', xb, ty, { s: 16 }); }
      if (s.still) { p.arrow(xa - 14, ty - 20, 50, 0); p.text(s.tag('va', 'v'), xa + 44, ty - 21, { al: 'left' }); p.text(s.tag('ma', 'm'), xa, gy + 22); p.text(s.tag('mb', 'm'), xb, gy + 22); if (vb) { p.arrow(xb + 30, ty - 20, (-50 * vb) / va - 8, 0); p.text(s.tag('vb0', 'v'), xb + 40, ty - 21, { al: 'left' }); } else p.text('at rest', xb + 26, gy - 18, { s: 15, al: 'left', a: 0.8 }); } s.end(Math.max(xa, xb), gy);
    },
    spin(p, s) { // a disk, a fan, or a second disk that drops on the first
      const { w, h, k } = p, kind = s.spec.kind, cx = w * 0.44, cy = h * 0.5, R = Math.min(h * 0.40, 86), q = s.still ? 0 : k;
      if (kind === 'clutch') { const ry = R * 0.30, y1 = h - 48, y2 = mix(34, y1 - 24, soft(q / 0.36)), w1 = 15, r = clamp(or(s.real('w') / s.given('w1'), 0.5), 0, 1), a = w1 * Math.min(q, 0.36) + w1 * r * Math.max(0, q - 0.36), b = w1 * r * Math.max(0, q - 0.36), disk = (y, an, t) => { p.path([[cx - R, y], [cx - R, y + 16]], { w: 2.2 }); p.path([[cx + R, y], [cx + R, y + 16]], { w: 2.2 }); p.arc(cx, y + 16, R, 0, Math.PI, { ry, w: 2.2 }); p.arc(cx, y, R, 0, TAU, { ry, w: 2.2, fill: 'slate', close: 1 }); for (let i = 0; i < 3; i++) p.line(cx, y, cx + R * 0.94 * Math.cos(an + i * 2.09), y + ry * 0.94 * Math.sin(an + i * 2.09), { w: 1.6, a: i ? 0.4 : 1 }); if (s.still) p.text(t, cx + R + 14, y + 8, { al: 'left' }); }; p.line(cx, 8, cx, h - 8, { w: 2, a: 0.6 }); disk(y1, a, s.tag('i1', 'I₁')); disk(y2, b, s.tag('i2', 'I₂')); if (s.still) { p.text(s.tag('w1', 'ω₁'), cx - R - 12, y1 + 8, { al: 'right' }); p.text('at rest', cx - R - 12, y2 + 8, { al: 'right', s: 15, a: 0.8 }); } s.end(cx, y1); return; }
      const fan = kind === 'fan', a = fan ? 26 * (2 * q - q * q) : 2 * q + 3.9 * q * q; p.disk(cx, cy, R, { w: 2.2 }); if (fan) for (let i = 0; i < 4; i++) p.at(cx, cy, a + (i * Math.PI) / 2, () => p.path([[8, -4], [R * 0.86, -15], [R * 0.9, 6], [8, 4]], { w: 2, fill: 1, fa: 0.2, close: 1 })); const x = cx + R * 0.8 * Math.cos(a - 0.5), y = cy + R * 0.8 * Math.sin(a - 0.5);
      if (!fan) { p.line(cx, cy, x, y, { w: 1.8 }); if (!s.still) { const tr = []; for (let i = 0; i <= 16; i++) { const b = a - 0.5 - (Math.min(a, 1.9) * (16 - i)) / 16; tr.push([cx + R * 0.8 * Math.cos(b), cy + R * 0.8 * Math.sin(b)]); } s.trail(tr); } p.disk(x, y, 5, { fill: 1, fa: 0.9 }); } p.disk(cx, cy, 6);
      if (s.still) { p.arc(cx, cy, R + 13, -1.25, -0.35, { w: 2 }); p.arrow(cx + (R + 13) * Math.cos(-0.36), cy + (R + 13) * Math.sin(-0.36), 3, 8, { w: 2 }); p.text(s.tag('w0', 'ω₀'), cx + R + 26, cy - R * 0.5, { al: 'left' }); if (!fan) { p.text(s.tag('r', 'r'), cx + R + 22, cy + 4, { al: 'left' }); p.text(s.tag('al', 'α'), cx + R + 22, cy + 30, { al: 'left' }); } else p.text(s.tag('t', 't'), cx + R + 22, cy + 18, { al: 'left' }); } else if (s.has('v')) { const b = a - 0.5; s.vec(x, y, -Math.sin(b), Math.cos(b), 'v', 58, 'v'); } s.end(cx, cy);
    },
    roll(p, s) { // a wheel that rolls, and the path of one point of its rim
      const { w, h, k } = p, gy = h - 18, R = Math.min(h * 0.27, 50), x0 = R + 22, D = Math.min(w - 2 * R - 110, 5.2 * R), x = x0 + D * (s.still ? 0 : k), y = gy - R, a = (x - x0) / R, top = s.spec.point !== 'front', b0 = (top ? -Math.PI / 2 : 0) - D / R, on = (xx) => [xx + R * Math.cos(b0 + (xx - x0) / R), y + R * Math.sin(b0 + (xx - x0) / R)]; p.ground(8, w - 8, gy);
      if (!s.still) { const tr = []; for (let i = 0; i <= 44; i++) tr.push(on(mix(x0, x, i / 44))); s.trail(tr); } p.disk(x, y, R, { w: 2.6 }); for (let i = 0; i < 3; i++) p.line(x, y, x + R * Math.cos(b0 + a + i * 2.094), y + R * Math.sin(b0 + a + i * 2.094), { w: 1.4, a: 0.5 }); p.disk(x, y, 4); const q = on(x); p.disk(q[0], q[1], 5, { fill: 1, fa: 0.9 });
      if (s.still) { p.line(x, y, x + R * 0.7, y - R * 0.7, { w: 1.6 }); p.text(s.tag('r', 'r'), x + R + 16, y - R * 0.62, { al: 'left' }); const v = s.tag('vg', 'v'); if (s.given('vg') != null) { p.arrow(x, y, R + 44, 0); p.text(v, x + R + 54, y, { al: 'left' }); } else p.text(s.tag('w', 'ω'), x + R + 16, y + 6, { al: 'left' }); }
      else { s.vec(x, y, 1, 0, 'vg', 52, 'centre'); if (top) s.vec(q[0], q[1], 1, 0, 'v', 104, 'top'); else s.vec(q[0], q[1], Math.SQRT1_2, Math.SQRT1_2, 'v', 52 * Math.SQRT2 * 0.8, 'front'); } s.end(x, gy);
    },
    ladder(p, s) {
      const { w, h, k } = p, gy = h - 24, xw = w * 0.26, th = clamp(or(s.given('th'), 60), 12, 82) * RAD, L = Math.min((gy - 14) / Math.sin(Math.min(1.5, th + 0.2)), w * 0.56), a = s.still ? th : th + 0.2 * (1 - k), fx = xw + L * Math.cos(a), ty = gy - L * Math.sin(a);
      p.ground(8, w - 8, gy); p.line(xw, 8, xw, gy, { w: 2.4 }); for (let y = 16; y < gy; y += 13) p.line(xw - 3, y, xw - 9, y + 6, { w: 1.1, a: 0.34 }); const nx = 10 * Math.sin(a), ny = -10 * Math.cos(a); p.line(fx, gy - 1, xw + 2, ty, { w: 2.2 }); p.line(fx + nx, gy + ny, xw + 2 + nx, ty + ny, { w: 2.2 }); for (let i = 0.06; i < 0.97; i += 0.105) { const x = mix(fx, xw + 2, i), y = mix(gy, ty, i); p.line(x, y, x + nx, y + ny, { w: 1.6, a: 0.8 }); }
      if (s.still) { p.arc(fx, gy, 34, Math.PI, Math.PI + th, { w: 1.3, a: 0.7 }); p.text(s.tag('th', 'θ', 1), fx - 40, gy - 12, { al: 'right', s: 15 }); p.arrow(fx + 8, gy - 12, 50, 0); p.text(s.tag('vb', 'v'), fx + 66, gy - 12, { al: 'left' }); p.text(s.tag('L', 'L'), mix(fx, xw, 0.5) + 16, mix(gy, ty, 0.5) - 10, { al: 'left' }); } else { const u = 54 / Math.max(s.given('vb'), s.real('va')); s.vec(fx + 8, gy - 12, 1, 0, 'vb', u * s.given('vb'), ''); s.vec(xw + 8, ty, 0, 1, 'va', u * s.real('va'), 'top'); } s.end(fx, gy);
    },
  };
  A.SCENES = Object.keys(SCENES);
  A.low = (a) => /^(track|collide|bank)$/.test(a.scene) || (a.scene === 'spring' && !a.upright); // these need no height
  A.knows = (a) => !!a && typeof a === 'object' && Object.prototype.hasOwnProperty.call(SCENES, a.scene);
  // What a problem's data may say. Text from a drafted unit goes on a canvas as plain, short text, never into the page.
  A.clean = function (a) { if (!A.knows(a)) return undefined; const o = {}; Object.entries(a).slice(0, 24).forEach(([k, v]) => { if (typeof v === 'number' || typeof v === 'boolean') o[k] = v; else if (typeof v === 'string') o[k] = v.slice(0, 300); else if (Array.isArray(v)) o[k] = v.slice(0, 6).map((x) => (Array.isArray(x) ? x.slice(0, 3).map((y) => String(y).slice(0, 40)) : String(x).slice(0, 40))); }); return o; };

  // ---------- the numbers as a scene sees them ----------
  function view(item, inputs, results, k, mode) { // mode: still, you, lit
    const done = k >= 1, e = A.envs(item, inputs), a = item.act, g = item.graph, still = mode === 'still', lit = mode === 'lit', cause = !!a.cause, V = still ? e.given : cause && !lit ? e.yours : e.real, idx = (q) => (a[q] == null ? -1 : g.ans.indexOf(a[q]));
    const q = (env) => (n, tau) => (a[n] == null ? undefined : ev(a[n], tau == null ? env : Object.assign({}, env, { tau }))), s = { k, still, cause, spec: a, v: q(V), given: q(e.given), end() {} };
    s.real = still ? s.given : q(e.real); s.you = still ? s.given : lit ? q(e.real) : q(e.yours); s.has = (n) => a[n] != null; s.asked = (n) => idx(n) >= 0;
    s.r = (n) => { const y = s.you(n), t = s.real(n); return ok(y) && ok(t) && Math.abs(t) > 1e-12 ? clamp(y / t, -40, 40) : 1; };
    s.vectors = a.an != null; s.metres = (n) => { const i = idx(n), u = i >= 0 && item.steps[i].units; return !!u && /^(m|km|ft|cm|mm)$/.test(u.correct); };
    const unit = (u) => (!u ? '' : /^(deg|°)$/.test(u) ? '°' : '\u2009' + (M.forge ? M.forge.pretty(u) : u)), num = (v) => M.showValue(+(+v).toPrecision(5), true), nm = (x) => String(x).slice(0, 14).replace(/^(\S{1,2}) (\w+)$/, '$1_$2'); // "m A" is written with a small A
    s.tag = (n, sign, bare) => { const id = a[n]; if (id == null) return ''; const o = g.given[id]; if (o) return bare && !/^(deg|°)$/.test(o[2] || '') ? num(o[0]) + unit(o[2]) : (bare ? '' : nm(o[1] || sign) + ' = ') + num(o[0]) + unit(o[2]); return idx(n) >= 0 ? sign + ' = ' + (s.done && ok(s.real(n)) ? num(+s.real(n).toPrecision(3)) + unit((item.steps[idx(n)].units || {}).correct) : '?') : ''; };
    s.note = () => (a.note || []).map((id) => { const o = g.given[id]; return o ? nm(o[1]) + ' = ' + num(o[0]) + unit(o[2]) : ''; }).filter(Boolean).join('   ');
    s.done = done; const right = (n) => { const i = idx(n), r = i >= 0 && results && results[i]; return !!(r && r.correct); };
    s.tint = (n) => (lit ? 'amber' : !done ? 'chalk' : (idx(n) < 0 ? s.allRight : right(n)) ? 'amber' : 'red'); s.word = (n, w) => (lit || (done && right(n)) ? '' : w); s.done = done; s.lit = lit; s.right = right; return s;
  }
  // Your number in the drawing. These are the same in every scene, so you learn to read them once.
  function marks(p, s) {
    const w = p.w;
    s.trail = (q) => { if (q.length < 2) return; const t = s.done ? (s.lit || s.allRight ? 'amber' : s.cause ? 'red' : 'chalk') : 'chalk'; /* the way your own number took */ p.with(t, () => { p.path(q, { w: 5, a: 0.13, smooth: 1 }); p.path(q, { w: 2, a: 0.75, dash: [1, 6], smooth: 1 }); }); };
    s.flag = (x, y, n, t) => { if (s.still || !s.asked(n)) return; if (!(x > 6 && x < w - 8)) { s.off(y - 58, n, x <= 6, t); return; } p.with(s.tint(n), () => { p.line(x, y + 1, x, y - 52, { w: 2.4 }); p.path([[x, y - 52], [x + 20, y - 45], [x, y - 38], [x, y - 52]], { w: 2, fill: 1, fa: s.tint(n) === 'chalk' ? 0.25 : 0.75, close: 1 }); p.text((s.word(n, 'you') + (t ? ' ' + t : '')).trim(), x + 5, y - 64, { s: 15 }); }); };
    s.off = (y, n, left, t) => { if (s.still) return; const v = s.you(n), x = left ? 16 : w - 16; if (s.asked(n) && !ok(v)) return; p.with(s.tint(n), () => { p.arrow(x + (left ? 26 : -26), y, left ? -24 : 24, 0, { w: 2.6 }); p.text((s.asked(n) ? s.word(n, 'you') : 'yours') + (t ? ' ' + t : ''), x + (left ? 44 : -44), y, { al: left ? 'left' : 'right', s: 15 }); }); }; // your flag stands far outside the picture
    s.vec = (x, y, dx, dy, n, len, t) => { const k = soft((s.k - 0.72) / 0.28); if (!k || !ok(len)) return; const l = len * k; p.with(null, () => p.arrow(x, y, dx * l, dy * l, { w: 2.8 })); const at = Math.max(len, 0) + 15; let lx = x + dx * at, ly = y + dy * at; if (s.asked(n)) { const m = clamp(len * s.r(n), -2.3 * Math.abs(len) - 30, 2.3 * Math.abs(len) + 30) * k, ox = dy * 9, oy = -dx * 9; p.with(s.tint(n), () => { p.arrow(x + ox, y + oy, dx * m, dy * m, { w: 2.6, dash: [6, 5] }); }); if (Math.abs(m) > Math.abs(l)) { lx = x + dx * (m + 15 * Math.sign(m)); ly = y + dy * (m + 15 * Math.sign(m)); } } if (t) p.text(t, lx + (dx > 0.4 ? 2 : 0), ly, { al: dx > 0.4 ? 'left' : dx < -0.4 ? 'right' : 'center', s: 15, a: k }); };
    s.tick = (x, y, d, n, below) => { if (s.still || !s.asked(n)) return; const yy = clamp(y + below + d * s.r(n), 6, p.h - 5); p.with(s.tint(n), () => { p.line(x - 6, yy, x + 24, yy, { w: 2.6 }); p.text(s.word(n, 'you'), x + 31, yy, { al: 'left', s: 15 }); }); };
    s.post = (f, on, a, n) => { if (s.still) return; const c = clamp(f, 0.01, 1.04), q = on(c, 0), r = on(c, 50); p.with(s.tint(n), () => { p.line(q[0], q[1], r[0], r[1], { w: 2.4 }); const u = on(c + 0.0, 38), v = [r[0] + 19 * Math.cos(a) - 4 * Math.sin(a) * 0, r[1] - 19 * Math.sin(a) + 7]; p.path([r, v, u, r], { w: 2, fill: 1, fa: s.tint(n) === 'chalk' ? 0.25 : 0.75, close: 1 }); p.text(s.word(n, 'you'), r[0], r[1] - 12, { s: 15 }); }); };
  }

  // ---------- on the page ----------
  const at = (cur) => cur && cur.item && cur.item.act && cur.item.graph; let now = null; // the run on screen: { cur, t, ms, mode, done }
  const motion = () => M.motionOn && M.motionOn();
  const host = () => document.querySelector('.enc .act');
  // Every number has to be readable, else there is nothing to run.
  function runs(cur) { if (!at(cur) || !cur.outcome || cur.outcome.revealed) return false; const e = A.envs(cur.item, cur.inputs); return !!e && cur.item.graph.ans.every((id) => !id || e.mine[id] != null); }
  A.runs = runs;
  function frame(cv, cur, k, mode, draw) { // draw: how much of the chalk is on the slate yet, or null
    const r = cv.parentNode, w = Math.round(r.clientWidth), h = Math.round(r.clientHeight); if (!w || !h) return null; const d = Math.min(2, G.devicePixelRatio || 1); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); const p = pen(c, w, h), s = view(cur.item, cur.inputs, cur.results, k, mode); p.k = k; let end = null; s.end = (x, y) => { end = { x: clamp(x, 0, w), y: clamp(y, 0, h) }; }; s.allRight = !!(cur.outcome && cur.outcome.ok);
    marks(p, s); if (draw != null) { p.left = 1e9; SCENES[cur.item.act.scene](p, s); const all = p.len; c.clearRect(0, 0, w, h); p.len = 0; p.left = all * draw; }
    end = null; SCENES[cur.item.act.scene](p, s); return end;
  }
  function shown(cur) { return cur.actEnd || (cur.outcome && runs(cur) ? 'you' : 'still'); }
  // After each render: put the drawing on the slate, in the state the problem is in.
  A.mount = function (cur) {
    const el = host(); if (!el || !at(cur)) { if (!now || now.cur !== cur) stop(); return; } let cv = el.querySelector('canvas'); if (!cv) { cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); el.appendChild(cv); } el.classList.add('on');
    try {
      if (now && now.cur === cur) { now.cv = cv; step(performance.now(), true); return; }
      const m = shown(cur), first = m === 'still' && !cur.actSeen; cur.actSeen = true; if (first && motion() && !document.hidden) { now = { cur, cv, t: performance.now() + 130, ms: 620, mode: 'chalk' }; go(); } else { stop(); frame(cv, cur, m === 'still' ? 0 : 1, m, null); }
      if (m !== 'still' && !el.querySelector('.again')) { const b = document.createElement('button'); b.className = 'again'; b.type = 'button'; b.dataset.act = 'again'; b.title = 'Run it again'; b.setAttribute('aria-label', 'Run the sketch again'); b.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; el.appendChild(b); }
    } catch (e) { console.error(e); el.classList.remove('on'); stop(); } // a drawing must never stop the game: the plain sketch comes back
  };
  let raf = 0; const go = () => { if (!raf) raf = requestAnimationFrame((t) => { raf = 0; step(t); }); };
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; now = null; }
  function step(t, once) {
    const n = now; if (!n) return; if (!n.cv.isConnected) { if (!once) { const el = host(), c = el && el.querySelector('canvas'); if (!c) { stop(); return; } n.cv = c; } else return; }
    const k = clamp((t - n.t) / n.ms, 0, 1); if (n.mode === 'chalk') { frame(n.cv, n.cur, 0, 'still', 1 - (1 - k) ** 1.7); if (k >= 1) { stop(); return; } } else { frame(n.cv, n.cur, k * 0.9999, n.mode, null); if (k >= 1) { finish(); return; } } go();
  }
  function finish() {
    const n = now; stop(); if (!n || n.mode === 'chalk') return; n.cur.actEnd = n.mode; const e = frame(n.cv, n.cur, 1, n.mode, null);
    const r = n.cv.getBoundingClientRect(), good = n.mode === 'lit' || (n.cur.outcome && n.cur.outcome.ok), p = e && r.width ? { x: r.left + e.x, y: r.top + e.y } : null; if (n.done) n.done(p, good);
  }
  // Run it. mode: 'you' with your numbers, 'lit' with the right ones. done(point on the page where it ends, right?).
  A.run = function (cur, mode, ms, done) {
    const el = host(), cv = el && el.querySelector('canvas'); if (!cv || !runs(cur)) return false; stop();
    if (!motion() || document.hidden) { cur.actEnd = mode; frame(cv, cur, 1, mode, null); return false; }
    now = { cur, cv, t: performance.now(), ms, mode, done }; go(); return true;
  };
  A.hurry = () => { if (now && now.mode !== 'chalk') finish(); else if (now) { const n = now; stop(); frame(n.cv, n.cur, 0, 'still', null); } };
  A.running = () => !!now; A.MS = 1250;
  A.frame = frame; // for tests and docs/acts.html
  if (G.addEventListener && G.document) addEventListener('resize', () => { const c = M.UI && M.UI.run && M.UI.run.cur; if (c && at(c) && host() && !now) A.mount(c); });

  // ---------- the margin: every number you hand in, on one brass rule ----------
  // Your number is a notch. The light runs along the rule and stops at the truth. The bright part of the notch is what still counts as right.
  A.margin = function (step, inp) {
    const y = A.number(step, inp), t = step && step.answer; if (y == null || typeof t !== 'number' || !ok(t)) return null; const tol = (step.tol && step.tol.rel) || 0.01, u = step.units && step.units.correct, db = step.db || u === 'dB' || u === 'dBA'; let you = 60, to, zero = 5, tw;
    if (db) { you = 50; to = 50 + (t - y) * 3; zero = 0; tw = Math.max(1.4, ((step.tol && step.tol.abs) || 0.5) * 6); } else if (Math.abs(y) < 1e-12) { you = zero; to = Math.abs(t) < 1e-12 ? zero : 72; tw = 1.4; } else { const r = t / y; if (r < 0) { zero = 50; you = 86; } to = zero + (you - zero) * r; tw = Math.max(1.4, 2 * tol * (you - zero)); }
    const over = to > 100, r = Math.abs(t) > 1e-12 ? y / t : null, x = (v) => String(+(+v).toPrecision(2)), say = db ? (Math.abs(y - t) < 0.05 ? '' : x(Math.abs(y - t)) + ' dB too ' + (y > t ? 'high' : 'low')) : r == null ? '' : r < 0 ? (Math.abs(r + 1) < 0.03 ? 'the sign is flipped' : 'the wrong sign') : r >= 1.95 ? x(r) + '× too big' : r <= 0.513 ? (r < 1e-9 ? 'zero' : x(1 / r) + '× too small') : Math.abs(r - 1) < 0.0005 ? '' : (Math.abs(r - 1) * 100 < 10 ? +(Math.abs(r - 1) * 100).toFixed(1) : Math.round(Math.abs(r - 1) * 100)) + ' % too ' + (r > 1 ? 'big' : 'small');
    return { you, to: clamp(to, 0.6, 100), zero, tw, over, say };
  };
  A.rule = function (step, inp, right) {
    const m = A.margin(step, inp); if (!m) return ''; const a = Math.min(m.zero, m.to), b = Math.abs(m.to - m.zero), f = (v) => v.toFixed(2);
    return '<div class="rule ' + (right ? 'r-in' : 'r-out') + (m.over ? ' r-over' : '') + (m.to < m.zero ? ' r-back' : '') + '" aria-hidden="true"><i class="r-tol" style="left:' + f(m.you - m.tw / 2) + '%;width:' + f(m.tw) + '%"></i><i class="r-run" style="left:' + f(a) + '%;width:' + f(Math.max(0.6, b)) + '%"></i><i class="r-you" style="left:' + f(m.you) + '%"></i></div>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
