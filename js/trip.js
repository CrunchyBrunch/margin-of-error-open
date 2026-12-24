/* Margin of Error — the trip between the campus and the rooms. Down: the rope runs and you fall past your own levels to the first doors.
   Up: you rise past them again, what this dive raised lights as you pass, and you come out under the stars.

   The game never waits for it. The page, the run and the save have changed before the trip starts; it only covers the page for a moment.
   Any key or click ends it and does nothing else. It is shorter the second time. Without a graphics card or with motion off there is no trip.

   The rock is drawn by js/scene.js (SC.travel). The things of the page that you can see from outside (hoist, lantern, campus, stars) are copies that
   move with the same view. Units: css pixels of the page at rest, y down. */
(function (G) {
  'use strict';
  const M = G.MOE, SC = M.scene, T = (M.trip = {});
  const $ = (q) => document.querySelector(q), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mix = (a, b, k) => a + (b - a) * k, sat = (k) => Math.max(0, Math.min(1, k)), soft = (k) => { k = sat(k); return k * k * (3 - 2 * k); };
  // Starts from rest, then runs at an even speed, so that a name can be read as it passes. Played backwards it comes to rest.
  const run = (k, a) => (k < a ? (k * k) / (a * (2 - a)) : (2 * k - a) / (2 - a));
  let now = null; const been = { down: 0, up: 0 };
  T.busy = () => !!now;

  // ---------- copies of what stands on the hill ----------
  function copy(sel, cls) {
    const e = $(sel); if (!e) return ''; const r = e.getBoundingClientRect(), n = e.cloneNode(true); n.removeAttribute('id'); if (cls) n.classList.add(cls); n.querySelectorAll('.born').forEach((x) => x.remove());
    n.setAttribute('style', 'position:absolute;margin:0;transform:none;right:auto;bottom:auto;left:' + (r.left + scrollX) + 'px;top:' + (r.top + scrollY) + 'px;width:' + r.width + 'px;height:' + r.height + 'px'); return n.outerHTML;
  }
  const hill = () => copy('.stars') + copy('.campus') + copy('.lantern', 'tp-hoist') + '<i class="tp-rope"></i>' + copy('.lantern', 'tp-lamp');
  function mount(html, cls) {
    const e = document.createElement('div'); e.id = 'trip'; e.className = 'athome ' + (cls || ''); e.setAttribute('aria-hidden', 'true'); e.inert = true; e.innerHTML = html;
    e.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); e.querySelectorAll('[data-act]').forEach((x) => x.removeAttribute('data-act')); document.body.appendChild(e); document.body.classList.add('tripping'); return e;
  }
  // The levels as they pass: the name on the left wall, one lamp for each skill on the right.
  function signs(ls, g, H, from) {
    return ls.map((l, i) => { const n = l.skills.length, two = n > 9, step = Math.min(34, (H * 0.8) / Math.max(1, two ? Math.ceil(n / 2) : n)); return '<div class="tp-lv" data-i="' + i + '" style="top:' + (g.gy + i * H) + 'px"><b style="right:calc(100vw - ' + (g.sx - g.sw - 14) + 'px);top:' + (H * 0.42).toFixed(0) + 'px">' + esc(l.name) + '<span>' + l.txt + '</span></b><span class="st-lamps" style="left:' + (g.sx + g.sw + 15) + 'px">' + l.skills.map((s, k) => '<i class="' + (from[s.id] || s.st) + '" data-kc="' + esc(s.id) + '" style="top:' + (H * 0.12 + (two ? k >> 1 : k) * step).toFixed(0) + 'px;left:' + (two && k % 2 ? 24 : 0) + 'px"></i>').join('') + '</span></div>'; }).join('');
  }
  // How far it goes: every level gets the same share, and even one level is a drop.
  const depths = (n) => { const total = Math.max(1000, Math.min(2300, n * 440)); return { total, H: total / n }; };

  // ---------- any key or click ends it ----------
  function guard(on) {
    const f = on ? addEventListener : removeEventListener; ['keydown', 'pointerdown'].forEach((e) => f(e, skip, true)); if (on) addEventListener('wheel', still, { capture: true, passive: false }); else removeEventListener('wheel', still, { capture: true });
  }
  const still = (e) => e.preventDefault();
  function skip(e) {
    if (e && e.type === 'keydown' && /^(Shift|Control|Alt|Meta|Tab|CapsLock)$/.test(e.key)) return; if (e) { e.preventDefault(); e.stopImmediatePropagation(); }
    if (e && e.type === 'pointerdown') { const eat = (c) => { c.preventDefault(); c.stopImmediatePropagation(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 500); } // the click that belongs to this press must not open a door you have not seen
    if (now) now.skipped = true; SC.arrive();
  }
  T.skip = () => skip(null);
  function go(o) { now = o; guard(true); let n = null; SC.travel(o.ms, o.view, () => { n = now; now = null; guard(false); document.body.classList.remove('tripping'); }, () => { const e = o.el; e.classList.add('gone'); setTimeout(() => e.remove(), o.fade); o.done(!!(n && n.skipped)); }); }

  // Put everything where the view says it is.
  function place(o, z, x, y, lampY, sway) {
    o.world.style.transform = 'scale(' + z.toFixed(4) + ') translate(' + (-x).toFixed(2) + 'px,' + (-y).toFixed(2) + 'px)'; o.lamp.style.transform = 'translateY(' + (lampY - o.y0).toFixed(1) + 'px) rotate(' + sway.toFixed(2) + 'deg)'; o.rope.style.height = Math.max(0, lampY - o.y0 + 24) + 'px';
  }
  function parts(el, g) { const o = { el, world: el.querySelector('.tp-world'), lamp: el.querySelector('.tp-lamp'), rope: el.querySelector('.tp-rope'), dark: el.querySelector('.tp-dark'), y0: g.L[1] }; o.rope.style.left = g.sx - 1 + 'px'; o.rope.style.top = g.L[1] - 80 + 'px'; return o; }
  const near = (w) => Math.max(1.8, Math.min(2.5, w / 560));

  // ---------- down ----------
  // Look at home before the page changes. Returns what the fall needs, or null if there will be none.
  T.look = function () {
    if (!SC.can() || !$('.world') || !$('.lantern') || now) return null; const g = SC.geo(); if (!g) return null;
    const page = $('#app').cloneNode(true); page.querySelectorAll('.stars, .campus, .lantern, .st-shaft .creature').forEach((x) => x.remove());
    SC.away = true; return { g, top: scrollY, h: innerHeight, w: innerWidth, page: page.innerHTML, hill: hill() };
  };
  T.forget = () => { if (!now) SC.away = false; };
  T.down = function (look, course, topic, land) {
    const { g, w, h, top } = look, ls = M.descent.layers(course, topic), n = ls.length, D = depths(n), zm = near(w), quick = been.down++ > 0, ms = quick ? 1500 : 2300;
    const el = mount('<div class="tp-page" style="top:' + -top + 'px">' + look.page + '</div><div class="tp-world">' + look.hill + signs(ls, g, D.H, {}) + '</div><div class="tp-dark"></div>', 'tp-down'), o = parts(el, g), lv = [...el.querySelectorAll('.tp-lv')];
    const start = g.bands.map((b) => b[0]), y0 = o.y0, far = g.gy + D.total - 240 - y0, off0 = top + h / 2 - y0; let py = null;
    M.sfx('drop', ms / 1000);
    go({ el, fade: 260, ms, done: () => { if (land) land(); }, view(k) {
      const u = run(sat((k - 0.09) / 0.91), 0.34), lampY = y0 + far * u - 7 * Math.sin(Math.PI * sat(k / 0.13)), s = soft(k / 0.36), z = mix(1, zm, s), cy = lampY + mix(off0, (0.07 * h) / z, s), cx = mix(w / 2, g.sx, s), x = cx - w / 2 / z, y = cy - h / 2 / z, sway = 3.4 * Math.sin(k * 11) * s, v = py == null ? 0 : Math.abs(y - py); py = y;
      const at = (i) => mix(start[i] == null ? g.gy + 86 * i + 900 : start[i], g.gy + i * D.H, s), bands = ls.map((l, i) => [i ? at(i) : g.gy - 40, l.lit]); lv.forEach((e, i) => { e.style.transform = 'translateY(' + (at(i) - (g.gy + i * D.H)).toFixed(1) + 'px)'; e.style.opacity = soft((k - 0.1) / 0.16).toFixed(2); });
      place(o, z, x, y, lampY, sway); o.dark.style.opacity = soft((k - 0.86) / 0.14).toFixed(3);
      return { g: Object.assign({}, g, { bands: bands.concat(start.slice(n).map((b, i) => [mix(b, g.gy + D.total + 400 + i * 200, s), g.bands[n + i][1]])), x: mix(g.x, -900, s), sw: g.sw, sy: mix(g.sy, g.gy + D.total + 90, s) }), L: [g.L[0] + sway * 1.1, lampY, mix(g.L[2], 270, s), g.L[3] * (1 + 0.16 * Math.sin(k * 40) * s)], a: g.a, blur: Math.min(46, v * 0.7), H: mix(g.sy + 700, g.gy + D.total + 1500, s), Z: [x, y, z, -y * 0.3 * s] };
    } });
  };

  // ---------- up ----------
  // o: { course, topic, depth, ups: [{ kc, from, to }], won, dark, done }. The page of the night campus is already there, under the trip.
  T.can = () => SC.can() && !now;
  T.up = function (o) {
    const g = SC.geo(); if (!g || !$('.lantern')) { SC.away = false; o.done(true); return; }
    $('#main').classList.remove('enter'); // the page at rest, not on its way in
    const w = innerWidth, h = innerHeight, all = M.descent.layers(o.course, o.topic), n = all.length, D = depths(n), zm = near(w), quick = been.up++ > 0, ms = quick ? 1600 : 2500, from = {}; o.ups.forEach((x) => { from[x.kc] = x.from; });
    const el = mount('<div class="tp-world">' + hill() + signs(all, g, D.H, from) + '</div><div class="tp-dark"></div>', 'tp-up'), p = parts(el, g), y0 = p.y0, lv = [...el.querySelectorAll('.tp-lv')], lamps = o.ups.map((x) => ({ x, e: el.querySelector('.tp-lv i[data-kc="' + x.kc + '"]') })).filter((q) => q.e).map((q) => Object.assign(q, { y: g.gy + D.H * +q.e.closest('.tp-lv').dataset.i + parseFloat(q.e.style.top) }));
    const low = Math.max(g.gy + D.total * Math.max(0.3, o.depth) - 120, ...lamps.map((q) => q.y + 90)), far = Math.min(low, g.gy + D.total - 60) - y0; let py = null, lit = 0;
    M.sfx('climb', ms / 1000);
    go({ el, fade: 420, ms, done: o.done, view(k) {
      const u = 1 - run(1 - k, 0.52), lampY = y0 + far * (1 - u), s = 1 - soft((k - 0.56) / 0.40), z = mix(1, zm, s), cy = lampY + mix(h / 2 - y0, (-0.05 * h) / z, s), cx = mix(w / 2, g.sx, s), x = cx - w / 2 / z, y = cy - h / 2 / z, sway = 2.6 * Math.sin(k * 9) * s, v = py == null ? 0 : Math.abs(y - py); py = y;
      lamps.forEach((q) => { if (!q.on && lampY < q.y + 24) { q.on = true; q.e.className = q.x.to + ' lights'; if (lit < 9) M.sfx('line', lit); lit++; } });
      lv.forEach((e) => { e.style.opacity = soft(s * 2).toFixed(2); }); place(p, z, x, y, lampY, sway); p.dark.style.opacity = (1 - soft(k / 0.14)).toFixed(3); const glow = o.dark ? mix(0.22, 1, soft((k - 0.7) / 0.3)) : 1; p.lamp.style.opacity = o.dark ? mix(0.45, 1, soft((k - 0.7) / 0.3)).toFixed(2) : 1;
      return { g: Object.assign({}, g, { bands: all.map((l, i) => [i ? g.gy + i * D.H : g.gy - 40, i ? l.lit : mix(g.bands[0][1], l.lit, s)]), x: mix(g.x, -900, s), sy: mix(g.sy, g.gy + D.total + 90, soft(s * 3)) }), L: [g.L[0] + sway * 1.1, lampY, mix(g.L[2], o.won ? 330 : 260, s), g.L[3] * glow * (1 + 0.1 * Math.sin(k * 40) * s)], a: g.a, blur: Math.min(46, v * 0.7), H: mix(g.sy + 700, g.gy + D.total + 1500, soft(s * 3)), Z: [x, y, z, -y * 0.3 * s] };
    } });
  };
})(typeof window !== 'undefined' ? window : globalThis);
