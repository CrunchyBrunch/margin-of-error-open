/* Margin of Error — effects: creature idle life, particle bursts. (Sound lives in audio.js, the lit rock behind everything in scene.js.) */
(function (G) {
  'use strict';
  const M = G.MOE;

  // Creatures are drawn by js/art.js (the art kit). Their idle life stays here with the other effects.

  // ---------- Creature idle life: one-shot actions on a slow timer (nothing loops, so a still page costs ~nothing) ----------
  const ACTS = { full: ['glare', 'look', 'look', 'lurch', 'snarl'], wounded: ['twitch', 'glare', 'look'] };
  let idleT = null, idleN = 0, lastInput = Date.now();
  // Creatures act only while you are here: the window has focus and you moved or typed in the last 45 s.
  ['pointermove', 'pointerdown', 'keydown', 'wheel'].forEach((ev) => G.addEventListener && G.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
  function act(el, name, ms) {
    if (!el || el.classList.contains('act-' + name)) return;
    el.classList.add('act-' + name);
    setTimeout(() => el.classList.remove('act-' + name), ms || 1700);
  }
  function inView(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }
  function idleTick() {
    if (document.hidden || !motionOn() || !document.hasFocus() || Date.now() - lastInput > 45000) return;
    idleN++;
    const cs = Array.from(document.querySelectorAll('svg.creature.st-full, svg.creature.st-wounded')).filter((el) => !el.closest('.peeker') && !el.getAttribute('class').includes('act-') && inView(el));
    for (let k = 0; k < 1 && cs.length && (cs.length > 2 || idleN % 4 === 0); k++) { // a lone creature that never rests costs power
      const el = cs.splice(Math.floor(Math.random() * cs.length), 1)[0];
      const list = ACTS[el.classList.contains('st-wounded') ? 'wounded' : 'full'];
      act(el, list[Math.floor(Math.random() * list.length)]);
    }
    if (idleN % 4 === 0) {
      const ps = Array.from(document.querySelectorAll('.peeker')).filter((p) => !p.closest('.exam-wrap:hover') && inView(p.closest('.exam-wrap') || p));
      const due = ps.filter((p) => p.classList.contains('due'));
      const p = (due.length && Math.random() < 0.6 ? due : ps)[Math.floor(Math.random() * (due.length && Math.random() < 0.6 ? due.length : ps.length))];
      if (p) { act(p, 'peek', 2700); const c = p.querySelector('svg.creature'); setTimeout(() => act(c, Math.random() < 0.5 ? 'look' : 'glare'), 700); }
    }
    if (idleN % 5 === 0) act(document.querySelector('.node.next'), 'pulse', 2600);
  }
  M.creatureIdle = function (on) {
    if (on && !idleT) idleT = setInterval(idleTick, 2200);
    else if (!on && idleT) { clearInterval(idleT); idleT = null; }
  };
  M.creatureIdleRunning = () => !!idleT;

  // ---------- Juice: particle bursts and screen flashes (DOM, short-lived, skipped when motion is off) ----------
  function motionOn() { const S = M.state && M.state(); return !(S && S.settings && S.settings.motion === false) && !(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  M.motionOn = motionOn;
  M.burst = function (x, y, o) {
    if (!motionOn()) return;
    o = o || {};
    const n = o.n || 14, layer = document.createElement('div');
    layer.className = 'burst'; // page coords: sparks scroll with content. The box is cut at the window's edge, so sparks never make the page wider
    const px = x + (G.scrollX || 0), py = y + (G.scrollY || 0), pad = (o.spread || 70) + 130, l = Math.max(0, px - pad), rt = Math.min(document.documentElement.clientWidth - 16, px + pad), tp = Math.max(0, py - pad);
    layer.style.cssText = 'left:' + l + 'px;top:' + tp + 'px;width:' + Math.max(0, rt - l) + 'px;height:' + (Math.min(document.documentElement.scrollHeight, py + pad) - tp) + 'px';
    let h = '<div style="left:' + (px - l) + 'px;top:' + (py - tp) + 'px">';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = (o.spread || 70) * (0.55 + Math.random() * 0.6);
      const c = (o.colors || ['var(--amber)'])[i % (o.colors || ['x']).length];
      h += '<i style="--dx:' + (Math.cos(a) * d).toFixed(1) + 'px;--dy:' + (Math.sin(a) * d).toFixed(1) + 'px;--s:' + (0.6 + Math.random() * 0.9).toFixed(2) + ';background:' + c + ';animation-delay:' + Math.round(Math.random() * 60) + 'ms"></i>';
    }
    if (o.ring) h += '<b style="border-color:' + (o.colors || ['var(--amber)'])[0] + '"></b>';
    layer.innerHTML = h + '</div>';
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 1100);
  };
  // What you won flies to where it is counted, as sparks of the lantern.
  M.motes = function (from, to, n) {
    if (!motionOn() || !from || !to) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.className = 'mote'; e.setAttribute('aria-hidden', 'true'); const x = a.left + a.width * (0.2 + 0.6 * Math.random()), y = a.top + a.height * (0.3 + 0.4 * Math.random());
      e.style.cssText = 'left:' + x.toFixed(0) + 'px;top:' + y.toFixed(0) + 'px;--dx:' + (b.left + b.width / 2 - x).toFixed(0) + 'px;--dy:' + (b.top + b.height / 2 - y).toFixed(0) + 'px;--bx:' + ((Math.random() - 0.7) * 90).toFixed(0) + 'px;--by:' + (20 + Math.random() * 60).toFixed(0) + 'px;animation-delay:' + i * 55 + 'ms'; document.body.appendChild(e); setTimeout(() => e.remove(), 1000 + i * 55); }
  };
  M.flash = function (cls) {
    if (!motionOn()) return;
    const f = document.createElement('div'); f.className = 'flash ' + (cls || '');
    document.body.appendChild(f); setTimeout(() => f.remove(), 700);
  };
})(typeof window !== 'undefined' ? window : globalThis);
