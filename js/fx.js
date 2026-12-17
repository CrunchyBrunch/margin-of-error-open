/* Margin of Error — effects: creature idle life, particle bursts, audio-reactive oscilloscope backdrop. (Sound lives in audio.js.) */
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
    for (let k = 0; k < 1 && cs.length; k++) {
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
    layer.className = 'burst'; layer.style.left = (x + (G.scrollX || 0)) + 'px'; layer.style.top = (y + (G.scrollY || 0)) + 'px'; // page coords: sparks scroll with content
    let h = '';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = (o.spread || 70) * (0.55 + Math.random() * 0.6);
      const c = (o.colors || ['var(--amber)'])[i % (o.colors || ['x']).length];
      h += '<i style="--dx:' + (Math.cos(a) * d).toFixed(1) + 'px;--dy:' + (Math.sin(a) * d).toFixed(1) + 'px;--s:' + (0.6 + Math.random() * 0.9).toFixed(2) + ';background:' + c + ';animation-delay:' + Math.round(Math.random() * 60) + 'ms"></i>';
    }
    if (o.ring) h += '<b style="border-color:' + (o.colors || ['var(--amber)'])[0] + '"></b>';
    layer.innerHTML = h;
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 1100);
  };
  M.flash = function (cls) {
    if (!motionOn()) return;
    const f = document.createElement('div'); f.className = 'flash ' + (cls || '');
    document.body.appendChild(f); setTimeout(() => f.remove(), 700);
  };

  // ---------- Oscilloscope backdrop ----------
  // Power: it animates only while music is audible, nothing is being solved, the window has focus and motion is on.
  // Otherwise the last frame stays on screen and no timer runs at all. 20 fps cap.
  M.startScope = function (canvas) {
    const g = canvas.getContext('2d');
    let w, h, t = 0, timer = null, kick = 0, lvl = 0;
    const KICK = { win: 0.6, win3: 1.4, lose: 0.4, lose3: 1.6, spawn: 2.2, defeat: 2, start: 0.8, debrief: 0.9, gauntlet: 1, wound: 0.8, chip: 0.25, reveal: 0.3, boss: 2 };
    function active() {
      if (document.hidden || !motionOn() || (document.hasFocus && !document.hasFocus())) return false;
      if (kick > 0.03) return true;
      return !M.scopeCalm && !!(M.audio && M.audio.musicPlaying && M.audio.musicPlaying());
    }
    function wake() { if (!timer && active()) timer = setTimeout(loop, 0); }
    M.scopeWake = wake;
    M.scopeKick = function (name) { kick = Math.min(3, kick + (KICK[name] || 0)); wake(); };
    M.scopeRunning = () => !!timer;
    // The trace lives in the lower part of the screen: the canvas covers only the bottom 60 % and is drawn at half
    // resolution, then scaled up by CSS (it is a soft glow). That is ~1/7 of the pixels of a full-screen 1x canvas.
    const TOP = 0.4, RES = 0.5;
    function resize() {
      w = innerWidth; h = innerHeight;
      canvas.width = Math.ceil(w * RES); canvas.height = Math.ceil(h * (1 - TOP) * RES);
      canvas.style.width = w + 'px'; canvas.style.height = Math.ceil(h * (1 - TOP)) + 'px';
      g.setTransform(RES, 0, 0, RES, 0, -h * TOP * RES);
      draw();
    }
    function draw() {
      const raw = M.audio ? M.audio.level() : 0;
      lvl += (raw - lvl) * 0.25; kick *= 0.9;
      const gainA = 0.85 + Math.min(2.2, lvl * 16) + kick;
      const hue = document.body.style.getPropertyValue('--hue') || 172;
      g.clearRect(0, h * TOP, w, h * (1 - TOP));
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        const amp = h * (0.035 + k * 0.018) * gainA, y0 = h * (0.62 + k * 0.1), f = 0.008 + k * 0.0042;
        for (let x = 0; x <= w; x += 4) {
          const env = Math.exp(-Math.pow((x / w - 0.5 - 0.25 * Math.sin(t * 0.3 + k)) * 2.2, 2));
          const y = y0 + amp * env * Math.sin(x * f + t * (1.6 + k * 0.7)) * Math.cos(x * f * 0.31 - t * 0.5);
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.strokeStyle = 'hsla(' + hue + ',80%,60%,' + Math.min(0.42, (0.16 - k * 0.04) * (1 + kick * 0.5)) + ')';
        g.lineWidth = 2 - k * 0.5;
        g.stroke();
      }
    }
    function loop() {
      timer = null;
      if (!active()) return; // freeze on the last frame
      t += 0.015;
      draw();
      timer = setTimeout(loop, 50);
    }
    resize(); addEventListener('resize', resize);
    ['visibilitychange'].forEach((ev) => document.addEventListener(ev, wake));
    ['focus', 'pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, wake, { passive: true }));
    // Music can start or stop without an input event (scene change, settings): look again now and then.
    setInterval(wake, 2000);
  };
})(typeof window !== 'undefined' ? window : globalThis);
