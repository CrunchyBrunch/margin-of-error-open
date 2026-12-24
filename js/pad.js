/* Margin of Error — controller support (Gamepad API, standard mapping).
   D-pad / left stick: move focus spatially (a glowing ring glides to it). A: press / open the keypad on an input.
   B: back / close / backspace. X or Start: the main action (bet confirmed, Submit, Next, Score). Y: formula sheet.
   LB / RB: lower / raise the bet (or switch tabs outside a run). LT / RT or right stick: scroll. Back/View: mute music.
   Text inputs open an on-screen keypad built for math answers. Wins, misses and nemeses rumble the controller.
   No dependencies; does nothing until a controller is pressed. */
(function (G) {
  'use strict';
  const M = G.MOE;
  const P = M.pad = { active: false, connected: false };
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]):not([type=hidden]):not([type=file]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  let raf = 0, prev = [], held = {}, ring = null, hint = null, kp = null;

  function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }
  const typable = (el) => el && ((el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|file)$/i.test(el.type)) || el.tagName === 'TEXTAREA');

  // ---------- activation ----------
  function setActive(on) {
    if (P.active === on) return;
    P.active = on;
    document.body.classList.toggle('pad', on);
    if (on) { ensureChrome(); syncFocus(); } else if (kp) closeKeypad();
  }
  addEventListener('gamepadconnected', () => { P.connected = true; if (!raf) raf = requestAnimationFrame(loop); toast('Controller connected · Ⓐ select · Ⓧ submit / next'); });
  addEventListener('gamepaddisconnected', () => { P.connected = pads().length > 0; if (!P.connected) setActive(false); });
  // Mouse use hands control back to the pointer; the next controller press takes it again.
  addEventListener('mousedown', (e) => { if (P.active && !e.target.closest('.keypad')) setActive(false); }, true);
  addEventListener('keydown', (e) => { if (P.active && !e.isTrusted) return; if (P.active && e.isTrusted && !kp) setActive(false); }, true);

  function pads() { try { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter((p) => p && p.connected); } catch (e) { return []; } }

  // ---------- polling ----------
  function loop(t) {
    raf = 0;
    const list = pads();
    if (!list.length) { prev = []; return; }
    const gp = list[0];
    const b = gp.buttons.map((x) => x.pressed || x.value > 0.55);
    const ax = gp.axes || [];
    // left stick as a d-pad
    const lx = ax[0] || 0, ly = ax[1] || 0;
    b[BTN.LEFT] = b[BTN.LEFT] || lx < -0.55; b[BTN.RIGHT] = b[BTN.RIGHT] || lx > 0.55;
    b[BTN.UP] = b[BTN.UP] || ly < -0.55; b[BTN.DOWN] = b[BTN.DOWN] || ly > 0.55;
    const any = b.some(Boolean) || Math.abs(ax[3] || 0) > 0.3;
    if (any && !P.active) setActive(true);
    if (P.active) {
      b.forEach((on, i) => {
        const was = prev[i];
        if (on && !was) { held[i] = t + 380; press(i); }
        else if (on && was && [BTN.UP, BTN.DOWN, BTN.LEFT, BTN.RIGHT, BTN.LT, BTN.RT].includes(i) && t >= held[i]) { held[i] = t + 95; press(i, true); }
      });
      const ry = ax[3] || 0;
      if (Math.abs(ry) > 0.2 && !kp) scrollBy(0, ry * Math.abs(ry) * 26);
      placeRing();
    }
    prev = b;
    raf = requestAnimationFrame(loop);
  }

  // ---------- spatial focus ----------
  function scopeRoot() { return $('.keypad') || $('.modal') || $('.spawn') || document; }
  function visible(el) {
    if (el.closest('[hidden]') || el.closest('.drawer:not(.open)')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0;
  }
  function candidates() {
    const root = scopeRoot();
    let list = $$(FOCUSABLE, root).filter(visible);
    // The idea checkboxes sit inside labels: move between labels, not tiny boxes.
    list = list.filter((el) => !(el.tagName === 'INPUT' && el.type === 'checkbox' && el.closest('label') && el.closest('label') !== el));
    return list.concat($$('label.idea input[type=checkbox], label.sw input[type=checkbox]', root).filter((el) => visible(el.closest('label'))).map((el) => el)).filter((v, i, a) => a.indexOf(v) === i);
  }
  const rectOf = (el) => (el.type === 'checkbox' && el.closest('label') ? el.closest('label') : el).getBoundingClientRect();
  function move(dir) {
    const cur = document.activeElement;
    const list = candidates();
    if (!cur || cur === document.body || !list.includes(cur)) { focusDefault(true); return; }
    const a = rectOf(cur), ac = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
    let best = null, bestScore = Infinity;
    list.forEach((el) => {
      if (el === cur) return;
      const r = rectOf(el), c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      let main, cross, overlap;
      if (dir === 'up' || dir === 'down') {
        main = dir === 'down' ? r.top - a.bottom + 1 : a.top - r.bottom + 1;
        if ((dir === 'down' ? c.y <= ac.y + 2 : c.y >= ac.y - 2)) return;
        overlap = Math.min(a.right, r.right) - Math.max(a.left, r.left);
        cross = overlap > 0 ? 0 : Math.abs(c.x - ac.x);
      } else {
        main = dir === 'right' ? r.left - a.right + 1 : a.left - r.right + 1;
        if ((dir === 'right' ? c.x <= ac.x + 2 : c.x >= ac.x - 2)) return;
        overlap = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top);
        cross = overlap > 0 ? 0 : Math.abs(c.y - ac.y) * 1.6;
      }
      const score = Math.max(0, main) + cross * 2 + (overlap > 0 ? 0 : 40);
      if (score < bestScore) { bestScore = score; best = el; }
    });
    if (best) { focusEl(best); M.sfx && M.sfx('ui'); }
    else if (!kp && (dir === 'up' || dir === 'down')) scrollBy({ top: (dir === 'down' ? 1 : -1) * innerHeight * 0.4, behavior: 'smooth' });
  }
  function focusEl(el) {
    if (!el) return;
    el.focus({ preventScroll: true });
    const r = rectOf(el);
    if (!kp && (r.top < 70 || r.bottom > innerHeight - 70)) (el.closest('label') || el).scrollIntoView({ block: 'center', behavior: M.motionOn && M.motionOn() ? 'smooth' : 'auto' });
  }
  // Where focus should land when a screen appears: the thing you most likely want next.
  // Re-renders replace the DOM; find the same control again by what it does.
  let lastSel = null;
  function selectorOf(el) {
    if (!el || el === document.body) return null;
    if (el.id) return '#' + CSS.escape(el.id);
    const at = ['data-act', 'data-step', 'data-k', 'data-c', 'data-to', 'data-id', 'data-mode', 'data-kc', 'data-f', 'data-v', 'data-s'].filter((k) => el.hasAttribute(k)).map((k) => '[' + k + '="' + CSS.escape(el.getAttribute(k)) + '"]').join('');
    return at ? el.tagName.toLowerCase() + at : null;
  }
  document.addEventListener('focusin', (e) => { if (!e.target.closest('.keypad')) lastSel = selectorOf(e.target); });
  function focusDefault(force) {
    if (!P.active) return;
    const a = document.activeElement;
    if (!force && a && a !== document.body && document.contains(a) && visible(a)) return;
    const root = scopeRoot();
    if (!force && lastSel && root === document) { const same = $$(lastSel).find(visible); if (same && !same.disabled) { focusEl(same); return; } }
    const pick = ['[data-act="closeov"]', '[data-d="ok"]', '.keypad .key', '#nextbtn', '.betbtn:not([disabled])', '.opt:not([disabled])', '.steps .inp:not([disabled])', '[data-act="score"]', '[data-act="mscore"]', '[data-act="resume"]', '[data-act="coach-go"]', '#main button']
      .map((s) => $$(s, root).find(visible)).find(Boolean) || candidates()[0];
    if (pick) focusEl(pick);
  }
  function syncFocus() { setTimeout(() => focusDefault(false), 70); }

  // ---------- actions ----------
  function click(sel) { const el = $$(sel).find(visible); if (el) { el.click(); return true; } return false; }
  function primary() {
    if (M.UI && M.UI.debrief && M.UI.debrief.playing && M.UI.debrief.skip) { M.UI.debrief.skip(); return; }
    if (M.uiKit.land && M.uiKit.land()) return; // the sketch still runs: this press only brings the verdict
    const order = ['.spawn [data-act="closeov"]', '.modal [data-d="ok"]', '[data-act="submit"]', '[data-act="score"]', '[data-act="mscore"]', '#nextbtn', '[data-act="gnext"]', '[data-act="resume"]', '[data-act="coach-go"]', '.hero .actions .btn.primary'];
    // Never bet for the player: X on a bet chip confirms it; anywhere else it just points at the chips.
    const cur0 = M.UI && M.UI.screen === 'run' && M.UI.run && M.UI.run.cur;
    if (cur0 && (cur0.phase === 'bet' || (cur0.phase === 'answer' && cur0.lock && !cur0.chips))) { const f = document.activeElement; if (f && f.matches('.betbtn')) f.click(); else focusEl($('.betbtn[data-c="1"]')); return; }
    if (cur0 && cur0.phase === 'answer' && !cur0.chips && !$('.spawn') && !$('.modal')) { M.uiKit.handIn(); return; } // no light yet: say what is missing, or wake the flames
    for (const s of order) if (click(s)) return;
  }
  function back() {
    if ($('.spawn')) return click('.spawn [data-act="closeov"]');
    if ($('.modal')) { const c = $('.modal [data-d="cancel"]'); if (c) c.click(); else $('.modal').remove(); return; }
    const d = $('#drawer.open'); if (d) { d.classList.remove('open'); M.sfx && M.sfx('drawer'); return; }
    if ($('#audiopop:not([hidden])')) return click('#soundbtn');
    const a = document.activeElement;
    if (a && a.closest('details[open]') && a.tagName !== 'SUMMARY') { const s = a.closest('details').querySelector('summary'); focusEl(s); return; }
    if (M.UI && !/^(run|home)$/.test(M.UI.screen)) click('.top nav [data-to="home"]');
  }
  function bump(delta) {
    const run = M.UI && M.UI.run;
    if (M.UI.screen === 'run' && run && run.cur && run.cur.phase === 'answer' && (run.cur.lock || $('#betbox.ready')) && !run.cur.chips) {
      // Locked in: LB/RB only move between chips; X confirms. A shoulder press never hands in an answer.
      const f = document.activeElement, at = f && f.matches('.betbtn') ? +f.dataset.c : delta > 0 ? 0 : 4;
      focusEl($('.betbtn[data-c="' + Math.max(1, Math.min(3, at + delta)) + '"]'));
      return;
    }
    if (M.UI.screen === 'run' && run && run.cur && (run.cur.phase === 'bet' || run.cur.phase === 'answer')) {
      const c = Math.max(1, Math.min(3, (run.cur.chips || (delta > 0 ? 0 : 2)) + delta));
      if (c !== run.cur.chips || run.cur.phase === 'bet') { const keep = document.activeElement; const wasInput = typable(keep) && keep.id; M.uiKit.bet(c); if (wasInput) setTimeout(() => { const el = document.getElementById(wasInput); if (el) focusEl(el); }, 40); }
      return;
    }
    if (M.UI.screen === 'run') return;
    const tabs = ['home', 'courses', 'map', 'beasts', 'stats'], i = Math.max(0, tabs.indexOf(M.UI.screen));
    click('.top nav [data-to="' + tabs[(i + delta + tabs.length) % tabs.length] + '"]');
  }
  function activate(el) {
    if (!el || el === document.body) return focusDefault(true);
    if (typable(el)) return openKeypad(el);
    if (el.tagName === 'SELECT') return cycleSelect(el, 1);
    if (el.type === 'range') return;
    el.click();
  }
  function cycleSelect(el, d) {
    const opts = Array.from(el.options), n = opts.length; if (!n) return;
    let i = el.selectedIndex;
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!opts[i].disabled) break; }
    el.selectedIndex = i;
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    M.sfx && M.sfx('ui');
  }
  function nudgeRange(el, d) { el.value = Math.max(+el.min || 0, Math.min(+el.max || 100, +el.value + d * 5)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }

  function press(i, repeat) {
    if (kp) return keypadPress(i, repeat);
    const a = document.activeElement;
    const dir = { [BTN.UP]: 'up', [BTN.DOWN]: 'down', [BTN.LEFT]: 'left', [BTN.RIGHT]: 'right' }[i];
    if (dir) {
      if (a && a.tagName === 'SELECT' && (dir === 'left' || dir === 'right')) return cycleSelect(a, dir === 'left' ? -1 : 1);
      if (a && a.type === 'range' && (dir === 'left' || dir === 'right')) return nudgeRange(a, dir === 'left' ? -1 : 1);
      return move(dir);
    }
    switch (i) {
      case BTN.A: return activate(a);
      case BTN.B: return back();
      case BTN.X: case BTN.START: return primary();
      case BTN.Y: return click('[data-act="sheet"]');
      case BTN.LB: return bump(-1);
      case BTN.RB: return bump(1);
      case BTN.LT: return scrollBy({ top: -innerHeight * 0.45, behavior: 'smooth' });
      case BTN.RT: return scrollBy({ top: innerHeight * 0.45, behavior: 'smooth' });
      case BTN.BACK: document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true })); return;
    }
  }

  // ---------- on-screen keypad for math answers ----------
  const PAGES = {
    num: [['7', '8', '9', '(', ')', '⌫'], ['4', '5', '6', '*', '/', '^'], ['1', '2', '3', '+', '-', 'e'], ['0', '.', ',', 'sqrt(', 'pi', '='], ['x', 'y', 'z', 't', '<', '>'], ['◀', '▶', 'space', 'ABC', 'Done']],
    abc: [['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'], ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '⌫'], ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'], ['◀', '▶', 'space', '123', 'On paper', 'Done']],
  };
  const LABEL = { 'sqrt(': '√', pi: 'π', space: '␣', '*': '×', '-': '−', '◀': '◀', '▶': '▶' };
  function openKeypad(input) {
    closeKeypad();
    // Prose (concept answers, reasons, dispute notes) starts on letters; math answers start on numbers.
    const prose = input.tagName === 'TEXTAREA' && !(input.id && document.getElementById('pv' + input.id.replace(/^in/, '')));
    kp = { input, pos: input.value.length, page: prose ? 'abc' : 'num' };
    const el = document.createElement('div'); el.className = 'keypad'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'On-screen keypad');
    document.body.appendChild(el); kp.el = el; document.body.classList.add('kp-open');
    el.addEventListener('mousedown', (e) => e.preventDefault());
    el.addEventListener('click', (e) => { const k = e.target.closest('.key'); if (k) typeKey(k.dataset.k); });
    { const r = input.getBoundingClientRect(); scrollBy(0, r.top - 120); } // keep the answer box above the keypad
    drawKeypad();
    M.sfx && M.sfx('drawer');
  }
  function drawKeypad(focusKey) {
    const v = kp.input.value, pv = kp.input.id ? document.getElementById('pv' + kp.input.id.replace(/^in/, '')) : null;
    kp.el.innerHTML = '<div class="kp-top"><div class="kp-show"><span>' + esc(v.slice(0, kp.pos)) + '</span><i class="kp-caret"></i><span>' + esc(v.slice(kp.pos)) + '</span></div><div class="kp-pv">' + esc(pv ? pv.textContent : '') + '</div></div>' +
      '<div class="kp-grid" style="--cols:' + PAGES[kp.page][0].length + '">' + PAGES[kp.page].map((row) => row.map((k) => '<button class="key' + (/^(Done|ABC|123|On paper)$/.test(k) ? ' fn' : '') + (k === 'Done' ? ' done' : '') + '" data-k="' + esc(k) + '">' + esc(LABEL[k] || k) + '</button>').join('')).join('') + '</div>' +
      '<div class="kp-help">Ⓐ type · Ⓑ delete · Ⓨ ' + (kp.page === 'num' ? 'letters' : 'numbers') + ' · LB/RB move cursor · Ⓧ done · Start submit</div>';
    const target = (focusKey && kp.el.querySelector('.key[data-k="' + CSS.escape(focusKey) + '"]')) || kp.el.querySelector('.key');
    target.focus({ preventScroll: true });
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function setVal(v, pos) {
    const inp = kp.input; inp.value = v; kp.pos = Math.max(0, Math.min(v.length, pos));
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const show = kp.el.querySelector('.kp-show'); if (show) show.innerHTML = '<span>' + esc(v.slice(0, kp.pos)) + '</span><i class="kp-caret"></i><span>' + esc(v.slice(kp.pos)) + '</span>';
    const pv = inp.id ? document.getElementById('pv' + inp.id.replace(/^in/, '')) : null; const kpv = kp.el.querySelector('.kp-pv'); if (kpv) kpv.textContent = pv ? pv.textContent : '';
  }
  function typeKey(k) {
    if (!kp) return;
    const v = kp.input.value, p = kp.pos;
    M.sfx && M.sfx('ui');
    switch (k) {
      case '⌫': if (p > 0) setVal(v.slice(0, p - 1) + v.slice(p), p - 1); return;
      case '◀': setVal(v, p - 1); return;
      case '▶': setVal(v, p + 1); return;
      case 'space': setVal(v.slice(0, p) + ' ' + v.slice(p), p + 1); return;
      case 'ABC': kp.page = 'abc'; drawKeypad('123'); return;
      case '123': kp.page = 'num'; drawKeypad('ABC'); return;
      case 'On paper': { const t = '(answered on paper)'; setVal(v ? v + ' ' + t : t, (v ? v.length + 1 : 0) + t.length); return; }
      case 'Done': return closeKeypad(true);
      default: setVal(v.slice(0, p) + k + v.slice(p), p + k.length);
    }
  }
  function closeKeypad(refocus) {
    if (!kp) return;
    const inp = kp.input; kp.el.remove(); kp = null; document.body.classList.remove('kp-open');
    if (refocus && inp && document.contains(inp)) { inp.focus({ preventScroll: true }); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* textarea types */ } }
  }
  function keypadPress(i) {
    const dir = { [BTN.UP]: 'up', [BTN.DOWN]: 'down', [BTN.LEFT]: 'left', [BTN.RIGHT]: 'right' }[i];
    if (dir) return move(dir);
    switch (i) {
      case BTN.A: { const a = document.activeElement; if (a && a.classList.contains('key')) typeKey(a.dataset.k); return; }
      case BTN.B: return typeKey('⌫');
      case BTN.X: return closeKeypad(true);
      case BTN.Y: { const was = kp.page; kp.page = was === 'num' ? 'abc' : 'num'; drawKeypad(); return; }
      case BTN.LB: return typeKey('◀');
      case BTN.RB: return typeKey('▶');
      case BTN.START: closeKeypad(true); return primary();
    }
  }

  // ---------- chrome: focus ring that glides, button legend ----------
  function ensureChrome() {
    if (!ring) { ring = document.createElement('div'); ring.id = 'padring'; ring.setAttribute('aria-hidden', 'true'); document.body.appendChild(ring); }
    if (!hint) { hint = document.createElement('div'); hint.id = 'padhint'; hint.setAttribute('aria-hidden', 'true'); hint.innerHTML = '<span><b class="g">✚</b>move</span><span><b class="g a">A</b>select</span><span><b class="g b">B</b>back</span><span><b class="g x">X</b>submit / next</span><span><b class="g y">Y</b>sheet</span><span><b class="g s">LB RB</b>bet</span>'; document.body.appendChild(hint); }
  }
  function placeRing() {
    if (!ring) return;
    const a = document.activeElement;
    if (!a || a === document.body || !document.contains(a)) { ring.style.opacity = 0; return; }
    const r = rectOf(a);
    ring.style.opacity = 1;
    ring.style.transform = 'translate(' + (r.left - 4) + 'px,' + (r.top - 4) + 'px)';
    ring.style.width = r.width + 8 + 'px'; ring.style.height = r.height + 8 + 'px';
  }
  // Re-pick a sensible focus whenever the app re-renders.
  new MutationObserver(() => { if (P.active) syncFocus(); }).observe(document.getElementById('app'), { childList: true });
  new MutationObserver(() => { if (P.active) syncFocus(); }).observe(document.body, { childList: true });

  // ---------- rumble: the controller feels the result ----------
  const RUMBLE = { win: [70, 0.1, 0.35], win3: [160, 0.45, 0.8], lose: [90, 0.25, 0.1], lose3: [260, 0.9, 0.4], spawn: [420, 1, 0.5], defeat: [320, 0.6, 1], rankup: [260, 0.5, 0.9], chip: [28, 0, 0.35], nope: [60, 0.4, 0], gsweep: [300, 0.5, 1], feat: [180, 0.3, 0.8], wound: [140, 0.6, 0.3] };
  function rumble(name) {
    const r = RUMBLE[name]; if (!r || !P.active) return;
    const gp = pads()[0], act = gp && gp.vibrationActuator;
    if (act && act.playEffect) act.playEffect(act.type || 'dual-rumble', { startDelay: 0, duration: r[0], strongMagnitude: r[1], weakMagnitude: r[2] }).catch(() => {});
  }
  P.rumble = rumble;
  document.addEventListener('focusin', () => { if (P.active) requestAnimationFrame(placeRing); });
  addEventListener('scroll', () => { if (P.active) placeRing(); }, { passive: true });
  if (M.sfx) { const orig = M.sfx; M.sfx = function (name, arg) { const out = orig.apply(this, arguments); try { rumble(name); } catch (e) { /* no rumble */ } return out; }; }
  // Test hook: drive the controller logic without hardware.
  P._press = (name) => { setActive(true); press(BTN[name]); };
  P._keypad = () => kp;
})(typeof window !== 'undefined' ? window : globalThis);
