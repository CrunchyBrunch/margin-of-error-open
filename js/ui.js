/* Margin of Error — UI: screens, encounter flow, feedback, nemeses, debrief. */
(function (G) {
  'use strict';
  const M = G.MOE;
  const { esc, fmtDur, HOUR } = M;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const UI = { screen: 'home', run: null, modal: null };
  M.UI = UI;
  const RUN_KEY = 'margin-of-error.run';
  const SWEEP_INS = 30;

  // ---------- helpers ----------
  const S = () => M.state();
  const pack = (id) => M.packs[id];
  function selCourse() {
    const s = S().settings.course;
    if (s && M.packs[s] && !(UI.screen === 'home' && M.away(s))) return s; // a course that is put away hands home to the next one
    const n = M.nextExam();
    return n ? n.id : M.packOrder.find((id) => !M.away(id)) || M.packOrder[0];
  }
  function setHue(course) { const p = pack(course); document.body.style.setProperty('--hue', p ? p.hue : 172); }
  // The big countdown counts in the unit that still moves: days, then hours, then hours and minutes, then minutes.
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function countdown(course, now) {
    const ms = M.examTime(course) - (now || Date.now());
    if (ms === Infinity) return { none: true, txt: 'no date', big: 'No exam date', unit: 'yet' };
    if (ms <= 0) { const live = -ms < 3 * HOUR; return { past: true, live, txt: live ? 'now' : 'done', big: live ? 'Now' : 'Done', unit: live ? 'good luck' : '' }; }
    const mins = Math.ceil(ms / 60000), h = Math.floor(mins / 60), m = mins % 60;
    if (mins < 60) return { big: mins + '', unit: mins === 1 ? 'minute' : 'minutes', txt: fmtDur(ms), soon: true };
    if (h < 3) return { big: h + '', unit: (h === 1 ? 'hour' : 'hours') + (m ? ' ' + m + ' min' : ''), txt: fmtDur(ms), soon: true };
    if (h < 48) return { big: h + '', unit: 'hours', txt: fmtDur(ms) };
    return { big: Math.floor(h / 24) + '', unit: 'days ' + (h % 24) + 'h', txt: fmtDur(ms) };
  }
  function examLabel(course) {
    const e = M.examNow(course); if (!e) return 'No exam date yet';
    const d = new Date(e.at);
    return (M.examsOf(course).length > 1 ? esc(e.name) + ' · ' : '') + d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  // Two arcs: how much of the exam is measured (dim) and how much of it you have shown (bright). The number is what you
  // score on the measured part, so an untouched topic never reads as a failed one.
  function ring(r, hue) {
    const R = 18, C = 2 * Math.PI * R, arc = (cls, f) => '<circle class="' + cls + '" cx="22" cy="22" r="' + R + '" stroke-dasharray="' + (C * Math.max(0, Math.min(1, f))).toFixed(1) + ' ' + C.toFixed(1) + '"/>';
    return '<svg class="ring" viewBox="0 0 44 44" style="--h:' + hue + '"><circle class="bg" cx="22" cy="22" r="' + R + '"/>' + (r && r.known != null ? arc('cov', r.coverage) + arc('fg', r.mean) : '') + '<text x="22" y="26" text-anchor="middle">' + (r && r.known != null ? Math.round(r.known * 100) : '–') + '</text></svg>';
  }
  const pc = (x) => Math.round(x * 100);
  // The menu of courses on Skills and on the brief: the ones that are on, then the ones you put away.
  const courseMenu = (c) => { const o = (id) => '<option value="' + id + '" ' + (id === c ? 'selected' : '') + '>' + pack(id).code + '</option>', on = M.packOrder.filter((id) => !M.away(id)), off = M.packOrder.filter((id) => M.away(id)); return '<select class="sel" data-act="course-sel" aria-label="Course">' + on.map(o).join('') + (off.length ? '<optgroup label="Put away">' + off.map(o).join('') + '</optgroup>' : '') + '</select>'; };
  // Readiness in words, one form everywhere.
  function readyTxt(r) {
    if (r.known == null) return 'Not measured yet';
    return r.enough ? 'Estimate ' + pc(r.lo) + '–' + pc(r.hi) + '%' : 'Too little measured to estimate';
  }
  const tfl = (step, v) => (step.yn ? (v ? 'Yes' : 'No') : v ? 'True' : 'False');
  const beasts = (n) => n + ' nemes' + (n === 1 ? 'is' : 'es');
  function toast(msg, ms, undo) {
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); t.textContent = msg; document.body.appendChild(t);
    if (undo) { $$('.toast.undo').forEach((x) => { if (x !== t) x.remove(); }); t.classList.add('undo'); const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { t.remove(); undo(); }; t.appendChild(b); }
    const out = () => { if (undo && t.matches(':hover, :focus-within')) setTimeout(out, 1500); else t.remove(); }; setTimeout(out, ms || 2200);
  }
  // Progressive disclosure: an explanation shows in full for its first `limit` encounters, then the short form.
  // Counted once per item (or per screen visit), so re-renders do not use it up.
  function tip(key, limit, ctx) {
    const st = S(); st.tips = st.tips || {};
    const where = ctx || (UI.run ? UI.run.started + ':' + UI.run.index : UI.screen + ':' + (UI.visit || 0));
    const mark = key + '@' + where;
    UI.tipMarks = UI.tipMarks || {};
    if (!(mark in UI.tipMarks)) { UI.tipMarks[mark] = (st.tips[key] || 0) < (limit || 2); st.tips[key] = (st.tips[key] || 0) + 1; }
    return UI.tipMarks[mark];
  }
  M.tip = tip;
  function floatText(txt, cls, el) {
    const r = (el || $('.fb .verdict') || $('.enc') || document.body).getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'float ' + cls; f.textContent = txt;
    f.style.left = Math.min(innerWidth - 120, r.left + r.width / 2 - 40) + 'px'; f.style.top = Math.max(70, Math.min(innerHeight - 80, r.top)) + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
  }
  // What you won flies from the verdict to the Insight counter. A loss does not fly: it is only counted.
  function flyDelta(txt, cls) {
    const from = $('.fb .verdict .delta'), to = $('#ins');
    if (!from || !to || !M.motionOn()) return floatText(txt, cls);
    if (/pos/.test(cls)) M.motes(from, to, Math.min(9, 3 + Math.round(parseFloat(txt.replace('+', '')) / 6)));
  }
  // In-page dialog (prompt/confirm are blocked in sandboxed frames)
  function dialog(o) {
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      el.innerHTML = '<div class="card pad"><h3 style="margin-bottom:8px">' + esc(o.title) + '</h3>' + (o.body ? '<div class="dim" style="font-size:14px;margin-bottom:10px">' + o.body + '</div>' : '') +
        (o.input === 'date' ? '<input class="inp" type="datetime-local" aria-label="' + esc(o.title) + '" value="' + esc(o.value || '') + '">' : o.input ? '<textarea class="inp" rows="' + (o.rows || 3) + '" placeholder="' + esc(o.placeholder || '') + '" style="width:100%">' + esc(o.value || '') + '</textarea>' : '') +
        '<div class="foot"><button class="btn ' + (o.danger ? 'danger' : 'primary') + '" data-d="ok">' + esc(o.ok || 'OK') + '</button>' + (o.cancel === false ? '' : '<button class="btn ghost" data-d="cancel">' + esc(o.cancel || 'Cancel') + '</button>') + '</div></div>';
      document.body.appendChild(el);
      const ta = el.querySelector('textarea, input'); (ta || el.querySelector('[data-d=ok]')).focus();
      const done = (v) => { el.remove(); resolve(v); };
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) done(b.dataset.d === 'ok' ? (ta ? ta.value : true) : null); else if (e.target === el) done(null); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); e.stopPropagation(); });
    });
  }
  M.dialog = dialog;
  const ICON = {
    sound: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  };

  // ---------- shell ----------
  function shell(content) {
    const nav = [['home', 'Home'], ['courses', 'Courses'], ['map', 'Skills'], ['beasts', 'Nemeses'], ['stats', 'Stats']];
    if (UI.screen === 'run' && UI.run) return '<main id="main">' + content + '</main>'; // a run fills the screen; its own bar has the way out
    const on = (k) => (UI.screen === k || (k === 'home' && /^(run|debrief|brief|help|dive|term)$/.test(UI.screen)) ? 'on' : '');
    return '<header class="top"><button class="brand" data-act="go" data-to="home" aria-label="Margin of Error, home">' + MARK + '<b>Margin of Error</b></button>' + rankChip() +
      '<nav>' + nav.map(([k, l]) => '<button class="' + on(k) + '" data-act="go" data-to="' + k + '">' + l + '</button>').join('') + '</nav>' +
      soundCtl() + M.book.button() + '</header>' +
      '<main id="main">' + content + '</main>';
  }
  // The mark: a lantern whose flame is the plus-minus sign.
  const MARK = '<svg viewBox="0 0 44 60" aria-hidden="true"><path d="M15 14A7 7 0 0 1 29 14" fill="none" stroke="#c98d38" stroke-width="3"/><path d="M9 22L15 14H29L35 22Z" fill="#c98d38"/><path d="M11 24H33L38 50H6Z" fill="#2b1d08" stroke="#c98d38" stroke-width="2.6" stroke-linejoin="round"/><path d="M5 51H39V56H5Z" fill="#c98d38"/><path d="M22 28.500V39M16.700 33.700H27.300M16.700 44H27.300" stroke="#ffe2ab" stroke-width="3.4" stroke-linecap="round"/></svg>';
  const soundCtl = () => '<div class="audiowrap"><button class="iconbtn" id="soundbtn" data-act="audio-menu" aria-label="Sound settings" aria-expanded="' + !!UI.audioOpen + '" title="Sound (M mutes music)">' + soundIcon() + '</button>' + audioPanel() + '</div>';
  // The bar of a run: a way out that keeps everything, what you need to know, and the sound button.
  const hudBar = (cls, inner) => '<div class="hud ' + cls + '"><div class="audiowrap pausewrap"><button class="iconbtn" id="soundbtn" data-act="audio-menu" aria-label="Pause menu" aria-expanded="' + !!UI.audioOpen + '" title="Pause (Esc)"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M8.500 5.500v13M15.500 5.500v13"/></svg></button>' + audioPanel() + '</div>' + inner + '</div>';
  // Two ways out, side by side, each with what it does. Leaving keeps your place; ending pays out.
  function pausePanel() {
    const run = UI.run, dive = run.mode === 'descent', exam = run.mode === 'boss', what = dive ? 'dive' : exam ? 'exam' : MODE_NAME[run.mode] || 'run', o = (attrs, t, d) => '<button class="stk" ' + attrs + '><b>' + t + '</b><span>' + d + '</span></button>';
    return '<div class="pause-o">' + o('data-act="go" data-to="home"', 'Go home', exam ? 'The clock keeps running' : 'Your place is kept') + o('data-act="endrun"', exam ? 'Hand in' : dive ? 'Surface' : 'End the ' + what, exam ? 'Then you see your results' : 'Ends the ' + what + '. You keep what you earned') + '</div>' + audioControls() + '<p class="muted"><span class="kbd">Esc</span> back to the ' + (dive || exam ? what : 'problem') + ' · <span class="kbd">M</span> mutes music</p>';
  }
  const inRun = () => UI.screen === 'run' && !!UI.run;
  function rankChip() {
    const P = M.progress, pr = P.ensure(), d = UI.debrief;
    const r = P.rankOf(UI.screen === 'debrief' && d && d.ledger && (d.fresh || d.playing) ? d.ledger.before : pr.xp); // don't spoil a promotion mid-payout
    return '<button class="rankchip" data-act="go" data-to="stats" title="' + esc('Rank ' + r.n + ' · ' + r.title + ' · ' + pr.xp + ' XP' + (r.next ? ' · ' + r.toNext + ' XP to ' + r.nextTitle : '')) + '" aria-label="' + esc('Rank ' + r.n + ', ' + r.title + '. Open progress.') + '"><span class="rk-n">' + r.n + '</span><span class="rk-t">' + esc(r.title) + '</span><span class="rk-mini"><i style="width:' + Math.round(r.pct * 100) + '%"></i></span></button>';
  }
  function soundIcon() { const st = S().settings; return st.sound ? ICON.sound : ICON.mute; }
  function audioControls() {
    const st = S().settings;
    const sl = (k, v, label, dis) => '<input type="range" min="0" max="100" step="1" value="' + Math.round(v * 100) + '" style="--v:' + Math.round(v * 100) + '%" data-act="vol" data-k="' + k + '" aria-label="' + label + ' volume" ' + (dis ? 'disabled' : '') + '>';
    return '<label class="sw"><input type="checkbox" data-act="set" data-k="sound" ' + (st.sound ? 'checked' : '') + '><span>Sound</span></label>' +
      '<div class="vol"><label class="sw"><input type="checkbox" data-act="set" data-k="music" ' + (st.music ? 'checked' : '') + ' ' + (st.sound ? '' : 'disabled') + '><span>Music</span></label>' + sl('musicVol', st.musicVol, 'Music', !st.sound || !st.music) + '</div>' +
      '<div class="vol"><span class="sw"><span>Effects</span></span>' + sl('sfxVol', st.sfxVol, 'Effects', !st.sound) + '</div>' +
      '<div class="vol"><label class="sw" for="leadsel"><span>Theme voice</span></label><select class="sel" id="leadsel" data-act="lead" ' + (st.sound && st.music ? '' : 'disabled') + '>' + M.progress.LEADS.map((l) => {
        const u = M.progress.UNLOCKS.find((x) => x.id === l.id), ok = M.progress.unlocked(l.id);
        return '<option value="' + l.id + '" ' + (ok ? '' : 'disabled ') + (M.progress.lead() === l.id ? 'selected' : '') + '>' + esc(l.name) + (ok ? '' : ' · ' + M.progress.RANKS[u.rank][1]) + '</option>';
      }).join('') + '</select></div>';
  }
  function audioPanel() {
    if (inRun()) return '<div class="audiopop card" id="audiopop" role="group" aria-label="Pause menu" ' + (UI.audioOpen ? '' : 'hidden') + '>' + pausePanel() + '</div>';
    return '<div class="audiopop card" id="audiopop" role="group" aria-label="Sound settings" ' + (UI.audioOpen ? '' : 'hidden') + '>' + audioControls() +
      '<p class="muted">The melody rests while you solve. Rank up for new voices. <span class="kbd">M</span> mutes music.</p></div>';
  }
  function syncAudioUI() {
    $$('.audiopop, .audioset').forEach((el) => { el.innerHTML = el.classList.contains('audiopop') ? audioPanel().replace(/^<div[^>]*>|<\/div>$/g, '') : audioControls(); });
    const b = $('#soundbtn'); if (b && !inRun()) b.innerHTML = soundIcon();
  }
  function enterKey() {
    if (UI.screen === 'run' && UI.run) return 'run:' + UI.run.started + ':' + UI.run.index + ':' + (UI.run.cur && UI.run.cur.phase === 'gfb' ? 'g' : '') + (UI.run.d && !UI.run.cur.item ? UI.run.cur.phase : ''); // the doors and the room behind one are two screens
    if (UI.screen === 'dive') return 'dive:' + M.dive.key();
    if (UI.screen === 'debrief') return 'debrief:' + (UI.debrief ? UI.debrief.summary.end : '');
    return UI.screen === 'courses' ? 'courses' : UI.screen + ':' + selCourse();
  }
  function render() {
    const app = $('#app');
    let html;
    switch (UI.screen) {
      case 'run': html = renderRun(); break;
      case 'debrief': html = renderDebrief(); break;
      case 'map': html = renderMap(); break;
      case 'beasts': html = renderBeasts(); break;
      case 'stats': html = renderStats(); break;
      case 'help': html = renderHelp(); break;
      case 'brief': html = renderBrief(); break;
      case 'dive': html = M.dive.render(); break;
      case 'courses': html = M.courses.render(); break;
      case 'term': html = renderTermHome(Date.now()); break;
      default: html = renderHome();
    }
    const key = enterKey(), entering = key !== UI.lastKey;
    UI.lastKey = key;
    app.innerHTML = shell(html);
    afterRender(entering);
  }
  M.render = render;
  // No render: the ground, the shaft and the Warden stay exactly where they are.
  function openLevel(t) {
    UI.stratum = t; setTimeout(() => M.dress(document), 0);
    $$('.stratum').forEach((s) => { const b = $('.st-row', s), on = b.dataset.t === t, old = $('.st-body', s); s.classList.toggle('open', on); b.setAttribute('aria-expanded', on); if (old && !on) old.remove(); if (on && !old) { s.insertAdjacentHTML('beforeend', M.descent.level(selCourse(), t)); const p = s.lastElementChild; if (p.getBoundingClientRect().bottom > innerHeight) p.scrollIntoView({ block: 'nearest', behavior: M.motionOn() ? 'smooth' : 'auto' }); } });
  }
  // The browser's Back button goes back one screen. Out of a run it goes home, and your place is kept.
  const at = () => UI.screen + (UI.screen === 'courses' && M.courses.view.course ? ':' + M.courses.view.course : '');
  function track() { const k = at(); if (k === UI.at) return; const first = UI.at == null; UI.at = k; try { history[first ? 'replaceState' : 'pushState']({ moe: k }, ''); } catch (e) { /* a page without a history */ } }
  function onBack(e) {
    let k = e.state && e.state.moe; if (!k) return; document.querySelectorAll('.modal, .spawn').forEach((x) => x.remove()); UI.audioOpen = false;
    if ((k === 'run' && (UI.screen === 'run' || !UI.run)) || (k === 'debrief' && !UI.debrief)) k = 'home';
    const [s, c] = k.split(':'); if (s === 'courses') { M.courses.view.course = c && M.shelf.rec(c) ? c : null; M.courses.view.review = null; } UI.at = k; go(s);
  }
  function go(screen) { UI.stratum = null; if (screen !== 'run') UI.pendingEntrance = null; UI.screen = screen; UI.visit = (UI.visit || 0) + 1; render(); scrollTo({ top: 0 }); }

  // What the lesson screen (dive.js) shares with this file: the same answer boxes, keys and messages.
  M.uiKit = { go, toast, dialog: (o) => dialog(o), selCourse: () => selCourse(), start: (c, m, o) => safeStart(c, m, o), stepInput: (...a) => stepInput(...a), fmtAns: (s) => fmtAns(s), setHue, hasRun: () => !!loadSavedRun(), handIn: () => submit(), land: () => { if (!plan) return false; hurry(null); return true; }, bet: (c) => placeBet(c, true), tick: () => tickClock(), waits: (id) => !!S().waiting[id] };
  // The answer boxes on screen belong to a run or to a lesson.
  const liveBox = () => (UI.screen === 'dive' ? M.dive.box() : UI.run && UI.run.cur);

  // ---------- COACH: which course and which mode, right now ----------
  const MODE_NAME = { run: 'run', descent: 'dive', boss: 'mock exam', drill: 'drill', purge: 'last call', check: 'check' };
  const runMins = (id) => { const s = M.sessionPlan(id); return s.n + ' problems · ~' + s.mins + ' min'; };
  const stake = (id) => { const e = M.examNow(id); return e && e.weight ? e.weight : pack(id).stakes || (e ? 0.2 : 0.1); }; // share of the course grade, or a middle guess
  function lastMock(course) { const r = S().runs.filter((x) => x.course === course && x.mode === 'boss'); return r.length ? r[r.length - 1].end : 0; }
  // One recommendation for the whole app: the home coach and the debrief both read this list.
  // After a long run on a course, switch course for 45 min (interleaving) unless its exam is under 24 h away.
  const REST_MS = 45 * 60000;
  function resting(id, now) { const r = S().rest; return !!(r && r.course === id && now < r.until && (M.examTime(id) - now) / HOUR >= 24); }
  function coachPlan(now) {
    const plan = coachPlanAll(now), rested = plan.filter((x) => !resting(x.id, now));
    return rested.length ? rested : plan; // with one exam left, keep recommending it
  }
  function coachPlanAll(now) {
    const list = M.packOrder.map((id) => {
      const status = M.courseStatus(id, now);
      if (M.away(id, now) || status === 'live') return null;
      const open = status === 'open', undated = !open && M.examTime(id) === Infinity, h = open ? Infinity : undated ? 21 * 24 : (M.examTime(id) - now) / HOUR; // no date yet: plan as if it were three weeks away. open: its exams are over and it is still on, low urgency
      const r = M.courseReadiness(id, now);
      if (undated && !r.coverage && !(M.shelf && M.shelf.recs[id]) && !S().runs.some((x) => x.course === id)) return null; // built in and never opened: an offer, not a duty
      const due = M.dueNemeses(id, now).length, active = M.activeNemeses(id).length;
      const urgency = open ? 0.01 : h < 20 ? 3 : h < 44 ? 1.6 : 1 / (1 + (h - 44) / 48);
      const score = stake(id) * (0.25 + (1 - r.mean)) * urgency + 0.04 * due;
      let mode = 'descent', why = [];
      if (open) why.push('no exam ahead');
      else if (h < 20) why.push('exam in ' + fmtDur(h * HOUR));
      else if (h < 44) why.push('exam ' + (h < 30 ? 'tomorrow' : 'in under 2 days'));
      if (!open && stake(id) >= 0.25) why.push(Math.round(stake(id) * 100) + '% of the grade');
      if (r.coverage < 0.5) why.push(r.coverage === 0 ? 'not measured yet' : pc(1 - r.coverage) + '% of the exam not measured');
      else why.push('you score ' + pc(r.known) + '% on what is measured');
      if (due) why.push(beasts(due) + ' due');
      if (r.coverage < 0.25 && h > 72 && !undated && !pack(id).made) mode = 'check'; // find out what you know before practising it
      if (h < 30 && r.coverage >= 0.6 && now - lastMock(id) > 10 * HOUR) mode = 'boss';
      else if (h < 14 && active >= 2) mode = 'purge';
      return { id, h, r, due, active, score, mode, why };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
    return list;
  }
  function renderCoach(now) {
    const plan = coachPlan(now);
    if (!plan.length) return '';
    const top = plan[0], alt = plan[1];
    const hr = new Date(now).getHours();
    const soon = plan.filter((x) => x.h < 14).sort((a, b) => a.h - b.h)[0];
    let note = '';
    if (soon && (hr >= 23 || hr < 6)) note = '<div class="coach-note">🌙 ' + pack(soon.id).code + ' starts in ' + fmtDur(soon.h * HOUR) + '. Sleep now protects what you practised today: memories consolidate overnight, and a tired brain makes the slips your nemeses feed on. One short run, then bed.</div>';
    else if (soon && soon.h < 3) note = '<div class="coach-note">⏱ ' + pack(soon.id).code + ' starts in ' + fmtDur(soon.h * HOUR) + '. Read your brief, warm up with a few easy wins, then stop. No new topics now.</div>';
    return '<section class="card coach" style="--h:' + pack(top.id).hue + '" aria-label="Coach"><div class="coach-main"><div class="coach-pick"><span class="muted">Coach: </span><b>' + pack(top.id).code + ' ' + MODE_NAME[top.mode] + '</b><span class="muted"> ' + esc(top.why.join(', ')) + (alt ? '. Then ' + pack(alt.id).code : '') + '.</span></div></div>' +
      '<div class="coach-act"><button class="btn primary" data-act="coach-go" data-id="' + top.id + '" data-mode="' + top.mode + '">Start</button></div>' + note + '</section>';
  }

  // ---------- PROGRESS: rank strip (home) and the full progress section (stats) ----------
  function renderProgStrip() {
    const P = M.progress, pr = P.ensure(), r = P.rankOf(pr.xp), nu = P.nextUnlock(pr.xp);
    const feats = Object.keys(pr.feats).length;
    let h = '<section class="card progstrip" aria-label="Rank"><button class="ps-rank" data-act="go" data-to="stats"><span class="rk-n">' + r.n + '</span><span><b>' + esc(r.title) + '</b><span class="muted"> · ' + pr.xp.toLocaleString() + ' XP</span></span></button>' +
      '<div class="ps-mid"><div class="rk-bar"><i style="width:' + (r.pct * 100).toFixed(1) + '%"></i></div><div class="muted ps-sub">' + r.toNext.toLocaleString() + ' XP to <b>' + esc(r.nextTitle) + '</b>' + (nu ? ' · next unlock <b>♪ ' + esc(nu.name) + '</b>' : '') + '</div></div>' +
      '<div class="ps-feats" title="Total level: the sum of your course levels"><b>' + P.totalLevel() + '</b><span class="muted"> total lv · ' + feats + '/' + P.FEATS.length + ' feats</span></div></section>';
    return h + creditNote();
  }
  function creditNote() {
    const P = M.progress, pr = P.ensure(); let h = '';
    if (pr.credited >= 50 && !pr.creditSeen) h += '<div class="card credit"><div><b>Your study so far counts.</b> <span class="dim">' + pr.credited.toLocaleString() + ' XP credited from your record: every correct answer, levelled skill and nemesis you have already beaten. You start at <b>' + esc(P.rankOf(pr.credited).title) + '</b>.</span></div><button class="btn small" data-act="credit-ok">Nice</button></div>';
    return h;
  }
  function renderProgress() {
    const P = M.progress, pr = P.ensure(), r = P.rankOf(pr.xp);
    let h = '<div class="section-h"><h3>Rank &amp; feats</h3><span class="spacer"></span><span class="muted" style="font-size:13px">' + pr.xp.toLocaleString() + ' XP</span></div>';
    const rungs = Array.from({ length: Math.max(P.RANKS.length + 2, r.i + 3) }, (_, i) => P.rankAt(i));
    const rung = ([xp, t], i) => {
      const u = P.UNLOCKS.filter((x) => x.rank === i);
      return '<div class="rung ' + (i < r.i ? 'past' : i === r.i ? 'now' : '') + '"><span class="rk-n">' + (i + 1) + '</span><span class="rg-t">' + esc(t) + '</span><span class="muted rg-x">' + xp.toLocaleString() + '</span>' + u.map((x) => '<span class="rg-u" title="' + esc(x.desc) + '">♪ ' + esc(x.name) + '</span>').join('') + '</div>';
    }, nu = P.nextUnlock(pr.xp);
    h += '<div class="card pad ladder-card"><div class="rk-now"><span class="rk-n">' + r.n + '</span><div class="grow"><b>' + esc(r.title) + '</b><div class="rk-bar"><i style="width:' + (r.pct * 100).toFixed(1) + '%"></i></div><span class="muted">' + (r.next ? r.toNext.toLocaleString() + ' XP to ' + esc(r.nextTitle) : 'Top rank') + (nu ? ' · next unlock: ♪ ' + esc(nu.name) + ' at ' + esc(P.rankAt(nu.rank)[1]) : '') + '</span></div></div>' +
      '<details class="ladder-all"><summary>All ranks, and what earns XP</summary><div class="ladder">' + rungs.map(rung).join('') + '</div>' +
      '<p class="muted" style="font-size:12.5px;margin:10px 0 0">XP comes only from evidence of learning: correct answers (+' + P.XP.correct + '), spaced recall after ≥ 3 h (+' + P.XP.delayed + '), a new surface (+' + P.XP.novel + '), a skill reaching a new level for the first time (tried +' + P.TILE_XP[1] + ', shaky +' + P.TILE_XP[2] + ', solid +' + P.TILE_XP[3] + ', proven +' + P.TILE_XP[4] + '), nemeses wounded (+' + P.XP.wound + ') and defeated (+' + P.XP.defeat + '), a well-calibrated run (+' + P.XP.calib + '), feats (+' + P.XP.feat + '). Bet size never changes XP, so honest bets stay the best strategy. Nothing is ever taken away. Ranks have no cap: after Emeritus come Laureate I, II, III and on.</p></details></div>';
    h += '<div class="section-h"><h3>Course levels</h3><span class="spacer"></span><span class="muted" style="font-size:13px">Total level <b>' + P.totalLevel() + '</b></span></div><div class="clevels">' + M.packOrder.map((id) => { const L = P.courseLevel(id); return '<div class="card clv" style="--h:' + pack(id).hue + '"><div class="row"><b>' + pack(id).code + '</b><span class="spacer"></span><span class="lv">Lv ' + L.L + '</span></div><div class="rk-bar"><i style="width:' + (L.pct * 100).toFixed(1) + '%"></i></div><div class="muted" style="font-size:12px">' + P.courseXp(id).toLocaleString() + ' XP · ' + L.toNext.toLocaleString() + ' to Lv ' + (L.L + 1) + '</div></div>'; }).join('') + '</div><p class="muted" style="font-size:12.5px;margin-top:6px">Each course levels on the XP you earn in it, with no cap. Your total level is the sum, so it keeps rising as you study more courses.</p>';
    h += '<div class="feats">' + P.featsEarned().map((f) => '<div class="card feat ' + (f.earned ? 'got' : '') + '"><span class="f-star" aria-hidden="true">★</span><div><b>' + esc(f.name) + '</b><div class="muted">' + esc(f.desc) + '</div>' + (f.earned ? '<div class="f-when">' + new Date(f.earned).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + '</div>' : '') + '</div></div>').join('') + '</div>';
    return h;
  }
  // ---------- BRIEF: printable pre-exam review built from YOUR errors ----------
  function renderBrief() {
    const c = selCourse(); setHue(c);
    const p = pack(c), now = Date.now();
    const st = S();
    const nem = Object.values(st.nemeses).filter((n) => n.course === c);
    const active = nem.filter((n) => n.status !== 'defeated').sort((a, b) => b.captures - a.captures);
    const beaten = nem.filter((n) => n.status === 'defeated');
    const weak = p.kcs.map((k) => ({ k, m: M.mastery(k.id, now), s: st.kc[k.id], t: M.tileState(k.id, now) }))
      .filter((x) => x.t !== 'proven').sort((a, b) => (b.k.weight * (1 - b.m)) - (a.k.weight * (1 - a.m))).slice(0, 8);
    const bets = st.bets.filter((b) => b.course === c);
    const cal = M.calibrationTable(bets);
    const cd = countdown(c, now);
    const principle = (kcId) => { try { for (let s = 1; s < 6; s++) { const it = M.makeItem(kcId, s * 101); if (it.triage) return it.triage.a; } } catch (e) { /* ignore */ } return ''; };
    let h = '<div class="row noprint"><div><div class="kicker">Pre-exam brief</div><h2 style="margin-top:4px">' + p.code + ' · ' + esc(p.title) + '</h2></div><span class="spacer"></span>' +
      courseMenu(c) +
      '<button class="btn small" data-act="print">Print</button></div>';
    h += '<div class="printonly"><h2>' + p.code + ' pre-exam brief</h2></div>';
    h += '<p class="dim" style="font-size:14px">' + esc(examLabel(c)) + (cd.past ? '' : ' · in ' + cd.txt) + '. ' + esc(p.format) + '</p>';
    h += '<div class="section-h"><h3>Errors you actually made</h3>' + (active.some((n) => !M.retired(n, now)) ? '<span class="spacer"></span><button class="btn small noprint" data-act="start" data-mode="purge">Last call: face all ' + active.length + '</button>' : '') + '</div>';
    if (!nem.length) h += '<div class="empty">No recorded errors yet. Play a run first: this list is built from your own mistakes.</div>';
    else h += '<div class="brief-list">' + active.concat(beaten).map((n) => { const m = M.getMisc(n.course, n.id) || { name: n.id, tell: '', fix: '' }; return '<div class="brief-item ' + (n.status === 'defeated' ? 'done' : '') + '"><div class="row"><b>' + esc(m.name) + '</b><span class="spacer"></span><span class="chip ' + (n.status === 'defeated' ? '' : 'nem') + '">' + (n.status === 'defeated' ? 'defeated' : 'caught you ×' + n.captures) + '</span></div><div class="dim" style="font-size:13.5px">' + esc(m.tell) + '</div><div style="font-size:13.5px;margin-top:3px"><b>Fix:</b> ' + esc(m.fix) + '</div></div>'; }).join('') + '</div>';
    h += '<div class="section-h"><h3>Weakest, weighted by exam value</h3></div><div class="brief-list">' + weak.map((x) => {
      const pr = principle(x.k.id);
      return '<div class="brief-item"><div class="row"><b>' + esc(x.k.name) + '</b><span class="spacer"></span><span class="chip">' + M.progress.STATE[x.t] + '</span><button class="btn small ghost noprint" data-act="drill" data-kc="' + x.k.id + '">Drill</button></div>' + (pr ? '<div class="dim" style="font-size:13.5px">' + esc(pr) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
    const c3 = cal[2], c1 = cal[0];
    const calTxt = bets.length < 8 ? 'Not enough bets yet to judge your confidence.' :
      c3.n >= 3 && c3.acc < 0.8 ? 'Your “Certain” answers earned ' + Math.round(c3.acc * 100) + '% of the credit. On the exam, re-check the answers you feel surest about: that is where your points leak.' :
      c1.n >= 4 && c1.acc > 0.8 ? 'Your hunches earned ' + Math.round(c1.acc * 100) + '% of the credit. Trust your first method and keep moving.' : 'Your confidence tracks your accuracy. Use it to triage: do sure items first, return to hunches.';
    const tags = st.unknownErrors.filter((e) => e.tag && (e.course === c || (e.kc || '').split('.')[0] === c));
    if (tags.length >= 3) {
      const cnt = {}; tags.forEach((e) => { cnt[e.tag] = (cnt[e.tag] || 0) + 1; });
      const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
      const ADV = { slip: 'Most of your unexplained misses are arithmetic slips. On the exam, redo each final calculation once, in a different order.', formula: 'Most of your unexplained misses are method choices. Before calculating, write the principle in one line (the triage habit).', units: 'Most of your unexplained misses are units. Carry units through every line and convert once, at the start.', misread: 'Most of your unexplained misses are misreads. Underline what is asked and the given values before you start.', blank: 'Most of your unexplained misses are gaps in knowledge. Drill the weakest skills below rather than taking more mocks.' };
      h += '<div class="section-h"><h3>How your other errors happen</h3></div><div class="card pad"><p class="dim" style="font-size:14px;margin:0 0 6px">' + esc(ADV[top[0][0]]) + '</p><p class="muted" style="font-size:12.5px;margin:0">' + top.map(([k, n]) => esc(ERR_TAGS.find((x) => x[0] === k)[1]) + ' ' + n).join(' · ') + '</p></div>';
    }
    h += '<div class="section-h"><h3>Your confidence</h3></div><div class="card pad"><p class="dim" style="font-size:14px;margin:0">' + esc(calTxt) + '</p></div>';
    if (p.sheet) h += '<details class="sol card pad" style="margin-top:14px"><summary>Formula sheet (as provided on the exam)</summary>' + p.sheet + '</details>';
    return h;
  }

  // ---------- HOME ----------
  // Exams that have started, with the estimate sealed at that moment and the real score once you enter it.
  // The app is named for this gap, so it shows its own.
  function marginRows(now) {
    const st = S(), P = st.predictions || {};
    return M.packOrder.filter((id) => M.examTime(id) <= now && P[id] && !P[id].none).sort((a, b) => M.examTime(a) - M.examTime(b)).map((id) => {
      const p = P[id], score = (st.actual || {})[id], mid = (x) => pc((x.lo + x.hi) / 2);
      const usable = p.model && !(p.model === 2 && !p.enough);
      return { id, p, score: score == null ? null : score, usable, gap: score != null && usable ? Math.abs(score - mid(p)) : null, gapNew: score != null && p.rebuilt && p.rebuilt.enough ? Math.abs(score - mid(p.rebuilt)) : null };
    });
  }
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  function marginTable(rows) {
    const band = (r, cls, t) => '<i class="mg-band ' + cls + '" style="left:' + pc(r.lo) + '%;width:' + Math.max(1, pc(r.hi) - pc(r.lo)) + '%" title="' + esc(t) + '"></i>';
    return '<div class="mg-rows">' + rows.map((x) => {
      const p = x.p, q = pack(x.id), v1 = p.model === 1, nw = p.rebuilt && p.rebuilt.enough ? p.rebuilt : null;
      const said = p.unknown ? 'You practised after this exam, so the old number is lost' : !x.usable ? 'Too little measured to estimate' : (v1 ? 'Version 1 said ' : 'Sealed: ') + pc(p.lo) + '–' + pc(p.hi) + '%';
      const off = [x.gap != null ? (v1 ? 'version 1 off by ' : 'off by ') + Math.round(x.gap) : '', x.gapNew != null ? 'new model off by ' + Math.round(x.gapNew) : ''].filter(Boolean).join(' · ');
      return '<div class="mg-row" style="--h:' + q.hue + '"><div class="mg-name"><b>' + q.code + '</b><span class="muted">' + esc(said) + (nw ? ' · rebuilt ' + pc(nw.lo) + '–' + pc(nw.hi) + '%' : '') + '</span></div>' +
        '<div class="mg-track" role="img" aria-label="' + esc(q.code + '. ' + said + (nw ? '. The new model, rebuilt from the same answers: ' + pc(nw.lo) + ' to ' + pc(nw.hi) + '%' : '') + (x.score != null ? '. Your score: ' + x.score + '%' : '. No score entered yet')) + '">' +
        (x.usable ? band(p, v1 ? 'old' : 'now', said) : '') + (nw ? band(nw, 'now', 'This version, rebuilt from the answers you had given before the exam') : '') +
        (x.score != null ? '<i class="mg-you" style="left:' + Math.min(100, x.score) + '%"></i>' : '') + '</div>' +
        '<div class="mg-in"><label class="sr" for="act-' + x.id + '">' + q.code + ' real score in percent</label><input class="inp" id="act-' + x.id + '" data-act="actual" data-id="' + x.id + '" inputmode="decimal" placeholder="score" value="' + (x.score != null ? x.score : '') + '"><span>%</span></div>' +
        (off ? '<div class="mg-off">' + esc(off) + '</div>' : '') + '</div>';
    }).join('') + '<div class="mg-axis" aria-hidden="true"><span>0</span><span>50</span><span>100</span></div></div>';
  }
  function marginKey(rows) {
    return '<div class="mg-key muted">' + (rows.some((x) => x.p.model === 1) ? '<span><i class="mg-k old"></i>What version 1 told you</span>' : '') + (rows.some((x) => x.p.rebuilt || x.p.model === 2) ? '<span><i class="mg-k now"></i>' + (rows.some((x) => x.p.rebuilt) ? 'New model, same answers' : 'Sealed at exam time') + '</span>' : '') + '<span><i class="mg-k you"></i>Your real score</span></div>';
  }
  function renderTermHome(now) {
    const st = S(), rows = marginRows(now), scored = rows.filter((x) => x.score != null);
    // Two models are compared only on exams where both gave an estimate. Otherwise each is reported alone.
    const both = scored.filter((x) => x.gap != null && x.gapNew != null), sealed = scored.filter((x) => x.gap != null), rebuilt = scored.filter((x) => x.gapNew != null);
    const g1 = avg((both.length ? both : sealed).map((x) => x.gap)), g2 = both.length ? avg(both.map((x) => x.gapNew)) : sealed.length ? null : avg(rebuilt.map((x) => x.gapNew));
    const best = [g1, g2].filter((x) => x != null), saved = loadSavedRun(), nCmp = both.length || sealed.length || rebuilt.length, v1 = rows.some((x) => x.p.model === 1);
    document.body.style.setProperty('--hue', 38);
    const resume = saved ? '<button class="btn primary" data-act="resume">Resume ' + pack(saved.course).code + ' ' + (MODE_NAME[saved.mode] || saved.mode) + ' · ' + Math.min(saved.index + 1, saved.target) + '/' + saved.target + '</button>' : '';
    const quiet = M.allAway(now), over = M.termOver(now); let h = quiet ? renderProgStrip() : '';
    if (rows.length) {
      h += '<section class="card mg"><div class="mg-head"><div><div class="kicker">' + (over ? 'Every exam is done' : 'Exams behind you') + '</div><h1>' + (best.length ? 'Margin of error: <span class="mg-num">±' + Math.round(g1 != null ? g1 : g2) + '</span>' : 'What was the margin?') + '</h1>' +
        '<p class="dim">' + (best.length ? (g1 != null ? 'On ' + plural(nCmp, 'exam') + ', ' + (v1 ? 'version 1' : 'the estimate') + ' missed your real score by ' + Math.round(g1) + ' points on average.' : '') + (g2 != null ? (g1 != null ? ' The new model, given the same answers, misses by ' + Math.round(g2) + '.' : 'The new model, rebuilt from your answers, misses by ' + Math.round(g2) + ' points on ' + plural(nCmp, 'exam') + '.') + (nCmp < 5 ? ' That is too few exams to call a winner.' : '') : '')
          : 'This app put a number on each exam before you sat it. Type in your real scores and it will tell you how wrong it was.') + '</p></div>' + (resume ? '<div class="mg-act">' + resume + '</div>' : '') + '</div>' + marginTable(rows) + marginKey(rows) + '</section>';
    } else if (quiet) {
      h += '<section class="card mg"><div class="kicker">' + (over ? 'Every exam is done' : 'Every course is put away') + '</div><h1>' + (over ? 'No exam ahead' : 'All quiet') + '</h1><p class="dim">' + (over ? 'Find out what you still know, or bring a course back and dive.' : 'Bring a course back when you want to dive. It kept everything.') + ' Until then nothing hunts you.</p>' + (resume ? '<div class="mg-act">' + resume + '</div>' : '') + '</section>';
    }
    if (M.diveDue(now).length) h += M.dive.card(now); // only someone who finished a lesson sees its one-week check
    // the wall: what you beat, and what retired with the term
    const all = Object.values(st.nemeses), won = all.filter((n) => n.status === 'defeated').sort((a, b) => (b.defeatedAt || 0) - (a.defeatedAt || 0)), ret = M.retiredNemeses(null, now);
    if (all.length) {
      const hang = (n) => { const m = M.getMisc(n.course, n.id) || { name: n.id }; return '<button class="hang ' + (n.status === 'defeated' ? 'won' : 'ret') + (n.sealed ? ' sealed' : '') + '" style="--h:' + pack(n.course).hue + '" data-act="beast" data-key="' + esc(n.key) + '" title="' + esc(m.name) + '"><span class="peg" aria-hidden="true"></span>' + M.creature(n.key, 64, { state: M.creatureState(n) }) + '<span class="hg-n">' + esc(m.name.replace(/ · .*/, '')) + '</span>' + (/ · /.test(m.name) ? '<span class="hg-k">' + esc(m.name.replace(/^.*? · /, '')) + '</span>' : '') + '<span class="hg-c">' + pack(n.course).code + '</span></button>'; };
      h += '<div class="section-h"><h3>The wall</h3><span class="muted">' + won.length + ' beaten' + (ret.length ? ' · ' + ret.length + ' at rest' : '') + '</span><span class="spacer"></span><button class="btn small ghost" data-act="go" data-to="beasts">All nemeses</button></div>' +
        '<div class="card wall">' + (won.length ? '<div class="wall-row">' + won.map(hang).join('') + '</div>' : '<p class="muted">No masks yet. Beating a nemesis twice, a night apart, hangs its mask here.</p>') +
        (ret.length ? '<details class="wall-ret"><summary>At rest · ' + ret.length + '</summary><p class="muted">Their courses are put away, so they stopped hunting you. Bring a course back to finish them.</p><div class="wall-row">' + ret.map(hang).join('') + '</div></details>' : '') + '</div>';
    }
    // the courses that are put away: what is left of them in your head, and the way back
    h += '<div class="section-h"><h3>What you kept</h3><span class="muted">memory fades on a curve; one check resets it</span></div><div class="kept">' + M.packOrder.filter((id) => M.away(id, now)).sort((a, b) => M.examTime(a) - M.examTime(b) || 0).map((id) => {
      const q = pack(id), tried = q.kcs.some((k) => M.measured(k.id)), ms = q.kcs.filter((k) => M.measured(k.id) && S().kc[k.id].wins);
      const R = ms.length ? avg(ms.map((k) => M.recall(k.id, now))) : 0, pv = q.kcs.filter((k) => M.tileState(k.id, now) === 'proven').length;
      return '<div class="card kept-c" style="--h:' + q.hue + '"><div class="kc-top"><b>' + q.code + '</b><span class="muted">' + esc(q.title) + '</span><span class="spacer"></span><span class="lvchip">Lv ' + M.progress.courseLevel(id).L + '</span></div>' +
        '<div class="kc-bar" aria-hidden="true"><i style="width:' + pc(R) + '%"></i></div><div class="muted kc-sub">' + (ms.length ? pc(R) + '% chance you still remember a skill you solved · ' + pv + ' of ' + q.kcs.length + ' proven' : tried ? 'Tried, but no problem solved yet' : 'Not measured') + '</div>' +
        '<div class="row kc-act"><button class="btn small" data-act="away" data-id="' + id + '">Bring back</button><button class="btn small ghost" data-act="start" data-mode="check" data-course="' + id + '">' + (ms.length ? 'Check what you kept' : 'Check what you know') + '</button></div></div>';
    }).join('') + '</div>';
    return h;
  }

  function renderHome() {
    { const t = Date.now(); M.freezePredictions(t); tidyRun(t); if (M.allAway(t)) return renderTermHome(t); }
    const c = selCourse(); setHue(c);
    const p = pack(c), now = Date.now();
    const cd = countdown(c, now);
    const rd = M.courseReadiness(c, now);
    // Only the courses that are on. The others wait on the Courses screen.
    const byDate = (a, b) => { const x = M.examTime(a), y = M.examTime(b); return x === y ? 0 : x - y; }, order = M.packOrder.filter((id) => !M.away(id, now)).sort(byDate);
    // One course needs no switcher: the title already names it.
    const rail = order.length < 2 ? '' : order.map((id, i) => {
      const q = pack(id), r = M.courseReadiness(id, now), d = countdown(id, now);
      const nd = M.dueNemeses(id, now).length, na = M.activeNemeses(id);
      const lv = M.progress.courseLevel(id).L;
      return '<div class="exam-wrap" style="--z:' + (i + 1) + '">' + peekers(id, na, now) + '<button class="exam ' + (id === c ? 'sel' : '') + '" aria-pressed="' + (id === c) + '" style="--h:' + q.hue + '" data-act="course" data-id="' + id + '" aria-label="' + esc(q.code + ', ' + q.title + ', course level ' + lv + (na.length ? ', ' + na.length + ' nemes' + (na.length > 1 ? 'es' : 'is') + (nd ? ', ' + nd + ' due' : '') : '')) + '">' + ring(r, q.hue) +
        '<div><div class="name">' + q.code + (nd ? ' <span class="chip nem">' + nd + ' due</span>' : '') + '</div><div class="sub">' + esc(q.title) + '</div></div>' +
        '<div class="when"><b>' + (d.none ? esc(q.title) : d.past && !d.live ? 'no exam' : d.txt) + '</b>' + (d.none ? '' : new Date(M.examTime(id)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + '</div></button></div>';
    }).join('');
    const saved = waiting()[c] || loadSavedRun(), nudge = M.courses && M.courses.nudge(c), dep = (S().depths || {})[c], len = S().settings.sessionMin <= 12 ? 10 : 25;
    const cta = saved ? '<button class="btn primary" data-act="resume" data-course="' + saved.course + '">Resume ' + (saved.course === c ? 'your' : pack(saved.course).code) + ' ' + (MODE_NAME[saved.mode] || saved.mode) + ', ' + (saved.d ? M.descent.depthTxt(saved.d).toLowerCase() : Math.min(saved.index + 1, saved.target) + ' of ' + saved.target) + '</button>' : '<button class="btn primary" data-act="start" data-mode="descent" data-course="' + c + '">Dive</button>';
    const pickLen = saved ? '' : diveRows(c, 10) === diveRows(c, 25) ? '<span class="muted">' + diveMins(c, 25) + '</span>' : '<div class="seg len" role="group" aria-label="Length of a dive">' + [[10, 'Short'], [25, 'Full']].map(([m, l]) => '<button class="' + (len === m ? 'on' : '') + '" data-act="len" data-v="' + m + '" aria-pressed="' + (len === m) + '">' + l + '<span>' + diveMins(c, m) + '</span></button>').join('') + '</div>';
    const plan = coachPlan(now); // with one course the big button already is the advice
    const facts = [readyTxt(rd), dep && dep.wins ? plural(dep.wins, 'Warden') + ' beaten' : ''].filter(Boolean);
    return (plan.length > 1 || plan.some((x) => x.h < 14 || !/^(descent|run)$/.test(x.mode)) ? renderCoach(now) : '') + (rail ? '<div class="exam-rail' + (order.length > 6 ? ' many' : '') + '">' + rail + '</div>' : '') + '<section class="hero"><div class="lead sky">' + stars() + '<div class="sky-main">' +
      '<h1' + (p.title.length > 14 ? ' class="long"' : '') + '>' + p.code + '<span class="serif">' + esc(p.title) + '</span></h1>' +
      (cd.none ? '<p class="dim nodate">No exam date yet. ' + examLink(c, 'Add one') + (p.made ? ' or drop your course files here.' : ' and the sky will count down to it.') + '</p>' : cd.past && !cd.live ? '<p class="dim nodate">No exam ahead. ' + (p.exams ? esc(p.exams[p.exams.length - 1].name) : 'The final') + ' was on ' + new Date(M.examTime(c)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + '.' + (p.made ? '' : ' ' + examLink(c, 'Set the next one')) + '</p>' : '<div class="countdown' + (cd.soon ? ' soon' : '') + '" data-course="' + c + '"><span class="big">' + cd.big + '</span><span class="unit">' + cd.unit + '</span></div><p class="dim whenline">' + (cd.live ? 'Exam in progress. ' : '') + examLabel(c) + (p.place ? ' · ' + esc(p.place) : '') + (p.made ? '' : ' · ' + examLink(c, 'Change')) + '</p>') +
      '<div class="actions">' + cta + (saved && saved.course !== c ? '<button class="btn" data-act="start" data-mode="descent" data-course="' + c + '">New ' + p.code + ' dive</button>' : '') + pickLen + '</div>' + (S().runs.length ? M.descent.tonight(c) : '<p class="story">What you have not learned yet lives down there, in the dark. Bring a light.</p>') +
      '<p class="facts muted">' + facts.join(' · ') + '</p>' +
      '<details class="more"><summary>Other ways to practise</summary><div>' + (rd.left ? '<button class="btn small ghost" data-act="start" data-mode="check">Check what you know (' + rd.left + ' left)</button>' : '') + '<button class="btn small ghost" data-act="start" data-mode="boss">Mock exam</button><button class="btn small ghost" data-act="start" data-mode="run">Straight run</button><button class="btn small ghost" data-act="pick-drill">Pick a drill</button><button class="btn small ghost" data-act="go" data-to="brief">Pre-exam brief</button>' + '</div></details>' +
      (nudge ? '<button class="nudge" data-act="cx-' + (nudge.act === 'refolder' ? 'refolder' : 'open" data-go="courses') + '" data-id="' + c + '">' + esc(nudge.t) + '</button>' : '') + (M.safe.due(now) ? '<button class="nudge safe" data-act="copy-out">Your progress lives only in this browser. Save a copy</button>' : '') + '</div>' + campus() + LANTERN + '</div></section>' + M.descent.world(c, UI.stratum) + evidenceBar(c, rd, now) +
      (S().runs.length >= 3 ? '' : '<section class="how"><h3>How a dive works</h3><ol>' +
      '<li><b>Solve on paper.</b> ' + esc(p.format) + '</li>' +
      '<li><b>Set your light.</b> Say how sure you are. The honest bet earns the most.</li>' +
      '<li><b>Keep your lamps lit.</b> A miss puts one out. The Warden at the bottom is made of what you missed.</li></ol></section>') +
      creditNote() + (UI.installPrompt ? '<div class="rail-more"><button class="btn small ghost" data-act="install" title="Its own window, works offline, no browser tabs">Install app</button></div>' : '');
  }
  // A course with files has a page for its exams. A course made by hand asks for the date right here.
  const examLink = (c, txt) => '<button class="linkbtn" data-act="' + (pack(c).made ? 'cx-open" data-go="courses' : 'exam-date') + '" data-id="' + c + '">' + txt + '</button>';
  // How deep a dive of m minutes goes at your pace, and the minutes that depth takes. The count of problems per row of the map
  // comes from the simulated dives in tests/descent.js, for a student who is right three times in four.
  const diveRows = (c, m) => Math.max(3, Math.min(10, M.sessionPlan(c, m).n - 5));
  function diveMins(c, m) { return '~' + Math.max(5, Math.round((2.9 + 1.28 * diveRows(c, m)) * (M.sessionPlan(c, m).per || 25 / 15) / 5) * 5) + ' min'; }
  // One star for each session you finished. They never go out: a record, not a streak.
  function stars(fresh) { // fresh: the last one is new and lights in front of you
    const rs = S().runs.filter((x) => x.n > 0), show = rs.slice(-240), born = (x) => (fresh && x === rs[rs.length - 1] ? ' born' : '');
    // over the lantern, clear of the words on the left
    return '<svg class="stars" aria-hidden="true">' + (fresh ? '<defs><radialGradient id="starglow"><stop offset="0" stop-color="#fff3d6" stop-opacity=".9"/><stop offset=".3" stop-color="#ffb547" stop-opacity=".45"/><stop offset="1" stop-color="#ff8f1f" stop-opacity="0"/></radialGradient></defs>' : '') + show.map((x) => { const h = M.hashStr('star' + x.t), at = (56 + (h % 1000) * 0.042).toFixed(1) + '%', up = (21 + Math.pow(((h >>> 10) % 1000) / 1000, 1.35) * 48).toFixed(1) + '%'; return x.won || born(x) ? '<svg class="star' + born(x) + (x.won ? ' gold' : '') + '" x="' + at + '" y="' + up + '" overflow="visible">' + (born(x) ? '<circle r="30"/>' : '') + '<path class="' + (x.won ? 'won' : 'plain') + '" d="M0 -8L1.2 -1.2L8 0L1.2 1.2L0 8L-1.2 1.2L-8 0L-1.2 -1.2Z"/></svg>' : '<circle cx="' + at + '" cy="' + up + '" r="' + (0.9 + ((h >>> 20) % 9) / 10).toFixed(1) + '" opacity="' + (0.5 + ((h >>> 5) % 50) / 100).toFixed(2) + '"/>'; }).join('') + '</svg><span class="stars-n" title="One star for each session you finish. They never go out.">' + (rs.length ? '<b' + (fresh ? ' data-from="' + (rs.length - 1) + '"' : '') + '>' + (fresh ? rs.length - 1 : rs.length) + '</b> star' + ((fresh ? rs.length - 1 : rs.length) === 1 ? '' : 's') : 'Finish a dive to light the first star') + '</span>';
  }
  // A hoist over the shaft with your lantern on it. The light itself is drawn by js/scene.js.
  // The campus on the hill. The tower clock is lit from the start; each rank after that lights one more window.
  const CAMPUS = 'M0 150V138C14 128 22 132 30 126C34 118 44 118 48 124V104L72 90L96 104V122C104 116 112 120 116 124V90H156L180 74L204 90H244V126C252 118 262 122 268 126V100H274V94H342V100H348V128C354 122 366 128 372 138V150ZM170 82V44H190V82ZM166 46V40H194V46ZM169 41V26H191V41ZM166 27C168 16 175 13 179 11L180 0L181 11C185 13 192 16 194 27Z';
  function campus(rank) {
    const n = rank || M.progress.rankOf(M.progress.ensure().xp).n, W = [[163, 98], [197, 98], [146, 98], [214, 98], [180, 98], [129, 98], [231, 98], [163, 116], [197, 116], [146, 116], [214, 116], [180, 116], [129, 116], [231, 116], [62, 112], [80, 112], [290, 108], [308, 108], [62, 126], [80, 126], [290, 124], [308, 124], [326, 108], [326, 124]];
    return '<svg class="campus" viewBox="0 0 372 150" aria-hidden="true"><path class="cp-f" d="M-70 150C-60 134 -44 138 -36 128C-28 116 -14 124 -8 116C2 104 16 116 24 110C34 102 40 112 52 108L84 112L108 96L118 100V84L124 70L130 84V100L150 104L246 100V88L256 78L266 88V102L300 92L352 96C360 106 372 100 382 112C392 122 404 118 412 150Z"/><path class="cp-l" d="' + CAMPUS + '"/><path class="cp-b" d="' + CAMPUS + '"/><path class="cp-d" d="M116 93H156M204 93H244M48 107L72 93.500L96 107M274 97.500H342M164 91L180 78L196 91M166 48H194M170 112V124M175.500 112V124M184.500 112V124M190 112V124M166 111H194"/><circle class="cp-c on" cx="180" cy="55" r="5"/><path class="cp-w' + (n > 1 ? ' on' : '') + '" d="M175 41V33A5 5 0 0 1 185 33V41Z"/>' + W.map(([x, y], i) => '<rect class="cp-w' + (i < n - 2 ? ' on' : '') + '" x="' + (x - 2.5) + '" y="' + y + '" width="5" height="8" rx="1"/>').join('') + '</svg>';
  }
  // The exam is dawn: the sky starts to turn three days before it.
  function dawnOf(c) { const h = (M.examTime(c) - Date.now()) / HOUR; return h === Infinity ? 0 : h <= 0 ? 1 : Math.pow(Math.max(0, 1 - h / 72), 1.5); }
  const LANTERN = '<div class="lantern"><svg viewBox="0 0 200 190" aria-hidden="true"><path class="ln-p" d="M24 190V20M12 26H132M24 62L62 26"/><path class="ln-e" d="M28 24H130M28.500 64L64 31"/><path class="ln-r" d="M120 28V48"/><path class="ln-g" d="M108 66H132L137 112H103Z"/><path class="ln-f" d="M120 74C126 83 129 88 129 95A9 9 0 0 1 111 95C111 88 114 83 120 74Z"/><path class="ln-b" style="fill:none" d="M108 66H132L137 112H103ZM120 66V74"/><path class="ln-b" d="M106 66L112 50H128L134 66ZM100 112H140V120H100ZM114 50A6 6 0 0 1 126 50"/></svg></div>';
  // The whole exam as one bar: shown, shaky, and not measured. "Not practised" is drawn as unknown, never as failed.
  function evidenceBar(c, rd, now) {
    const ks = pack(c).kcs.filter((k) => !k.disabled), W = ks.reduce((s, k) => s + k.weight, 0), sh = { good: 0, weak: 0, none: 0 }, n = { good: 0, weak: 0, none: 0 };
    ks.forEach((k) => { const t = M.tileState(k.id, now), b = t === 'fog' ? 'none' : t === 'proven' || t === 'solid' ? 'good' : 'weak'; sh[b] += k.weight / W; n[b]++; });
    const part = (b, l) => (sh[b] ? '<i class="ev-' + b + '" style="flex:' + sh[b].toFixed(4) + '" title="' + plural(n[b], 'skill') + ' ' + l + '"></i>' : '');
    return '<div class="evbar" role="img" aria-label="' + esc(n.good + ' skills held, ' + n.weak + ' shaky, ' + n.none + ' not measured') + '">' + part('good', 'held') + part('weak', 'shaky') + part('none', 'not measured') + '</div>' +
      '<div class="evkey muted"><span><i class="ev-good"></i>Held ' + n.good + '</span><span><i class="ev-weak"></i>Shaky ' + n.weak + '</span><span><i class="ev-none"></i>Not measured ' + n.none + '</span></div>';
  }

  // ---------- RUN state ----------
  function saveRun() { if (M.passive) return; try { if (UI.run) localStorage.setItem(RUN_KEY, JSON.stringify(UI.run)); else localStorage.removeItem(RUN_KEY); } catch (e) { /* ignore */ } }
  function loadSavedRun() { try { const r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); return r && r.v === 1 && M.packs[r.course] ? r : null; } catch (e) { return null; } } // a dive in a course that was removed has no rooms any more

  // A run comes back from storage as plain data. Rebuild its items so every grading rule works as before the reload.
  function wake(run) {
    if (!run) return run;
    if (run.cur && run.cur.item) run.cur.item = M.rehydrate(run.cur.item);
    (run.sealed || []).forEach((c) => { c.item = M.rehydrate(c.item); });
    const g = run.gauntlet;
    if (g && !g.sealed) { // saved by version 1, mid-gauntlet: pay what was held and go on without it
      if (g.held && !g.settled) run.insight += g.res.reduce((s, x) => s + x.delta, 0);
      if (run.cur.phase !== 'gfb') { run.gauntlet = null; run.queue = run.queue.filter((x) => !x.gauntlet); if (run.cur.spec) run.cur.spec.gauntlet = false; } else g.sealed = [];
    } else if (g) g.sealed.forEach((c) => { c.item = M.rehydrate(c.item); });
    return run;
  }
  UI.wakeForTest = wake;
  function startRun(course, mode, opts) {
    opts = opts || {};
    // A saved run may hold answers that are sealed but not yet scored. Never overwrite them without asking.
    const old = !opts.force && !UI.run && loadSavedRun(), held = old ? ((old.gauntlet && old.gauntlet.sealed) || []).length + (old.mode === 'boss' && !old.marking ? (old.sealed || []).length : 0) : 0;
    if (held) { dialog({ title: 'Drop your unfinished ' + (MODE_NAME[old.mode] || old.mode) + '?', body: plural(held, 'answer') + ' you handed in there are sealed and not scored yet. Resume it to score them.', ok: 'Start the new one', cancel: 'Keep it', danger: true }).then((v) => { if (v) startRun(course, mode, Object.assign({}, opts, { force: true })); }); return; }
    const p = pack(course);
    const run = { v: 1, course, mode, started: Date.now(), index: 0, insight: 0, recent: [], cats: [], facedNemeses: [], hist: [], queue: [], cur: null, events: [], before: {} };
    p.kcs.forEach((k) => { run.before[k.id] = M.mastery(k.id); });
    if (mode === 'descent') M.descent.begin(run, opts);
    else if (mode === 'drill') { run.target = opts.n || 5; run.filterKc = opts.kc; run.filterTopic = opts.topic; }
    else if (mode === 'boss') {
      run.target = p.boss ? p.boss.n : 10;
      run.limitMs = (p.boss ? p.boss.min : 30) * 60000;
      run.queue = bossQueue(p);
      run.target = run.queue.length;
    } else if (mode === 'purge') {
      run.queue = M.activeNemeses(course).sort(() => Math.random() - 0.5).map((n) => {
        const kcs = M.lairKcs(n);
        return { kc: kcs[Math.floor(Math.random() * kcs.length)] || n.kc, nemesis: n.key, armed: n.id };
      }).filter((x) => p.kcIndex[x.kc]);
      if (!run.queue.length) { toast('No active nemeses in ' + p.code + '.'); return; }
      run.target = run.queue.length;
    } else if (mode === 'check') {
      // Placement or retention check: one problem per skill. Unmeasured skills first (heaviest first), then the ones you
      // are most likely to have forgotten. No ambush, no gauntlet, no repeats.
      const now = Date.now(), ks = p.kcs.filter((k) => !k.disabled);
      const fresh = ks.filter((k) => !M.measured(k.id)).sort((a, b) => b.weight - a.weight), old = ks.filter((k) => M.measured(k.id)).sort((a, b) => (M.recall(a.id, now) - M.recall(b.id, now)) || (b.weight - a.weight));
      const list = M.away(course, now) && old.length ? old.concat(fresh) : fresh.length ? fresh : old;
      run.queue = list.slice(0, Math.min(12, M.sessionPlan(course).n)).map((k) => ({ kc: k.id }));
      run.target = run.queue.length;
    } else { run.target = M.sessionPlan(course).n; }
    UI.run = run; UI.pendingEntrance = null;
    if (mode === 'descent') { if (run.d.offer) M.descent.next(run); saveRun(); } else nextEncounter();
    UI.screen = 'run'; render(); scrollTo({ top: 0 });
  }
  UI.startForTest = (c, m, o) => startRun(c, m, o); // e2e hooks
  UI.nextEncounterForTest = () => nextEncounter();
  // From the campus a dive starts with the fall (js/trip.js). The run is there at once; the trip only covers the page for a moment.
  function leaveCampus(course, mode) {
    const look = mode === 'descent' && M.trip.look(); startRun(course, mode);
    if (look && UI.screen === 'run' && UI.run && UI.run.d) { const m = $('#main'); M.trip.down(look, course, UI.run.d.topic, () => { if (m && m.isConnected) { m.classList.remove('enter'); void m.offsetWidth; m.classList.add('enter'); } focusFirst(); }); } else M.trip.forget();
  }
  function safeStart(course, mode, opts) {
    try { startRun(course, mode, opts); } catch (e) { M.trip.forget(); logCrash(e.message, 'startRun ' + mode, e.stack); toast('Could not start that ' + (MODE_NAME[mode] || mode) + '. It is in the error log (Stats).'); }
  }
  function bossQueue(p) {
    // blueprint-weighted selection without feedback: the blueprint is a share of points, not of items
    const want = M.mockCounts(p);
    const q = [];
    Object.entries(want).forEach(([cat, k]) => {
      // Weighted sampling without replacement: heavily tested topics show up as often as on the real exam.
      let pool = p.kcs.filter((x) => (x.cat || 'S') === cat && !x.disabled);
      for (let i = 0; i < k && pool.length; i++) {
        let r = Math.random() * pool.reduce((s, x) => s + x.weight, 0), j = 0;
        while (j < pool.length - 1 && (r -= pool[j].weight) > 0) j++;
        q.push({ kc: pool[j].id });
        pool = pool.filter((_, t) => t !== j);
        if (!pool.length) pool = p.kcs.filter((x) => (x.cat || 'S') === cat && !x.disabled);
      }
    });
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    return q;
  }

  function nextEncounter() {
    const run = UI.run, p = pack(run.course);
    if (run.mode === 'descent' && !run.queue.length && M.descent.next(run) !== 'problem') { saveRun(); return; } // between rooms: the map
    let spec = null;
    const later = run.later || [];
    const dueLater = later.findIndex((x) => x.at <= run.index || run.target - run.index <= later.length);
    if (run.queue.length) spec = run.queue.shift();
    else if (run.mode === 'run' && p.gauntlets && p.gauntlets.length && (run.index === Math.round(run.target / 3) || (run.target >= 13 && run.index === Math.round(run.target * 0.73))) && run.target >= 8 && !run.gauntlet && run.target - run.index >= 3) {
      const gnt = p.gauntlets[Math.floor(Math.random() * p.gauntlets.length)];
      const kcs = gnt.kcs.slice().sort(() => Math.random() - 0.5).slice(0, 3).filter((id) => M.getKC(id));
      run.gauntlet = { name: gnt.name, n: kcs.length, sealed: [], res: [] };
      run.gauntletIntro = true;
      kcs.slice(1).forEach((kc) => run.queue.push({ kc, gauntlet: true }));
      spec = { kc: kcs[0], gauntlet: true };
    } else if (dueLater >= 0) spec = later.splice(dueLater, 1)[0];
    else if (run.mode === 'drill' && run.filterTopic) spec = M.pickNext(run.course, { recent: run.recent, cats: run.cats, index: run.index, noAmbush: true, filter: (k) => k.topic === run.filterTopic });
    else if (run.mode === 'drill') spec = { kc: run.filterKc };
    else spec = M.pickNext(run.course, { recent: run.recent, cats: run.cats, facedNemeses: run.facedNemeses, index: run.index, ambushes: run.ambushes || 0, lastAmbushAt: run.lastAmbushAt, checked: run.checked });
    if (spec.quiet) run.checked = true;
    // fresh question: not one you saw recently, and a different kind of problem than earlier in this run where possible
    const surf = {}; run.hist.concat(run.gauntlet ? run.gauntlet.res : []).forEach((x) => { if (x.kc === spec.kc) surf[x.surface] = (surf[x.surface] || 0) + 1; });
    { const n = spec.nemesis && M.state().nemeses[spec.nemesis]; if (n && n.hp === 1) [n.surface].concat((n.wounds || []).map((w) => w.surface)).forEach((s) => { surf[s] = (surf[s] || 0) + 3; }); } // a finishing blow needs a new disguise
    const item = spec.hard ? M.hardItem(spec.kc) : M.freshItem(spec.kc, { armed: spec.armed }, { surfaces: surf });
    // never announce an enemy that cannot strike on this problem
    if (spec.armed && !/^tag:/.test(spec.armed) && !M.itemTraps(item).has(spec.armed)) { spec = Object.assign({}, spec); delete spec.nemesis; delete spec.armed; delete spec.quiet; }
    M.noteSeen(item);
    const st = M.state().kc[spec.kc];
    const showTriage = !!item.triage && run.mode !== 'boss' && !spec.gauntlet && (item.cat === 'L' || !st || st.n < 2 || Math.random() < 0.35);
    run.cur = { item, spec, phase: 'answer', plan: showTriage, chips: spec.redeem ? spec.redeem.chips : 0, inputs: item.steps.map(() => ({})), triage: null, assisted: false, t0: Date.now(), ms: 0, rev: 0 };
    if (spec.nemesis) {
      run.facedNemeses.push(spec.nemesis);
      if (run.mode !== 'purge') { run.ambushes = (run.ambushes || 0) + 1; run.lastAmbushAt = run.index; }
      run.bossIntro = true;
    }
    saveRun();
  }

  // ---------- RUN render ----------
  // Right answers in a row, outside gauntlets.
  function streakOf(run) { let k = 0; if (run.mode !== 'boss') for (let i = run.hist.length - 1; i >= 0; i--) { const h = run.hist[i]; if (h.gauntlet) continue; if (h.ok) k++; else break; } return k; }
  const streakChip = (k) => (k >= 3 ? '<span class="streak' + (UI.lastStreak !== k ? ' pop' : '') + '" role="img" aria-label="' + k + ' right in a row" title="' + k + ' right in a row">' + FLAME + k + '</span>' : '');
  // Three lights for one act: a stub of candle, a hand lantern, a great lamp. The one you light hands your answer in.
  const FL = (x, y, k) => '<path class="lp-f" transform="translate(' + x + ' ' + y + ') scale(' + k + ')" d="M0 -17C6 -9 9 -4 9 1.500A9 9 0 0 1 -9 1.500C-9 -2 -7 -5 -5 -8C-4 -5.500 -2.500 -5.500 -2 -7C-1.500 -10 -2 -13 0 -17Z"/><path class="lp-h" transform="translate(' + x + ' ' + (y + 3.4 * k) + ') scale(' + 0.52 * k + ')" d="M0 -17C6 -9 9 -4 9 1.500A9 9 0 0 1 -9 1.500C-9 -4 -6 -9 0 -17Z"/>';
  const LAMP = { 1: '<path class="lp-m" d="M20 78C20 84 26 87 40 87S60 84 60 78Z"/><path class="lp-e" d="M18 77H62"/><path class="lp-w" d="M33 77V62C33 59 36 60 37 59C39 57 43 57 44 60C45 62 47 61 47 64V77Z"/><path class="lp-k" d="M40 59V54"/>' + FL(40, 50, 0.62),
    2: '<path class="lp-r" d="M25 38C25 14 55 14 55 38"/><path class="lp-g" d="M27 44H53L57 78H23Z"/>' + FL(40, 68, 1) + '<path class="lp-m" d="M24 43L31 34H49L56 43ZM20 78H60V86H20Z"/><path class="lp-b" d="M27 44L23 78M53 44L57 78M40 78V73"/><path class="lp-e" d="M24 43H56M20 78H60"/>',
    3: '<path class="lp-r" d="M40 2A5 5 0 1 0 40 12A5 5 0 1 0 40 2"/><path class="lp-g" d="M20 30H60L66 78H14Z"/>' + FL(40, 64, 1.62) + '<path class="lp-m" d="M15 30L28 14H52L65 30ZM10 78H70V87H10Z"/><path class="lp-b" d="M20 30L14 78M60 30L66 78M40 78V73"/><path class="lp-e" d="M15 30H65M10 78H70M30 14H50"/>' };
  const lampArt = (c) => '<svg class="lamp-a l' + c + '" viewBox="0 0 80 90" aria-hidden="true">' + LAMP[c] + '</svg>';
  const FLAME = '<svg class="flame" viewBox="0 0 16 20" aria-hidden="true"><path d="M8 0C13 6 15 9 15 13A7 7 0 0 1 1 13C1 10 3 8 4 6C5 8 6 8 6.5 7C7 5 6.500 3 8 0Z"/></svg>';
  function descentHud(run) {
    const same = UI.hud && UI.hud.started === run.started, p = pack(run.course), k = streakOf(run), chip = streakChip(k); UI.lastStreak = k;
    return hudBar('dhud', (run.cur.item || run.cur.phase === 'gfb' ? M.descent.strip(run.d) : '') + M.descent.hud(run) + chip + '<span class="spacer"></span><div class="insight"><small>Insight</small><span id="ins" data-to="' + Math.round(run.insight) + '">' + Math.round(same ? UI.hud.ins : run.insight) + '</span></div>' + (p.sheet ? '<button class="btn small" data-act="sheet" title="Formula sheet (F)">Sheet</button>' : '') + M.book.button(run.d));
  }
  function renderRun() {
    const run = UI.run; if (!run) return renderHome();
    const p = pack(run.course); setHue(run.course);
    if (run.cur && run.cur.phase === 'gmark') return hudBar('', '<b class="hd-t">Gauntlet, all ' + run.gauntlet.sealed.length + ' handed in</b><span class="spacer"></span>') + renderGauntletMarking();
    if (run.marking) return hudBar('', '<b class="hd-t">Mock exam, ' + (run.sealed || []).length + ' of ' + run.target + ' handed in</b><span class="spacer"></span>') + renderMarking();
    if (run.mode === 'descent' && !run.cur.item && run.cur.phase !== 'gfb') return descentHud(run) + M.descent.render(run);
    const cur = run.cur, it = cur.item;
    if (cur.phase === 'triage') { cur.phase = 'bet'; cur.plan = true; cur.triage = null; } // runs saved by an older version
    const kc = M.getKC(it.kc);
    const elapsed = Date.now() - run.started;
    const pct = Math.min(100, (run.index / run.target) * 100);
    const same = UI.hud && UI.hud.started === run.started;
    const shownPct = same ? UI.hud.pct : pct, shownIns = same ? UI.hud.ins : run.insight;
    const nem = cur.spec.nemesis && M.state().nemeses[cur.spec.nemesis];
    const nemMisc = nem && M.getMisc(nem.course, nem.id);
    const streak = streakOf(run);
    const sign = run.d && !nem && !cur.spec.warden && (cur.spec.hard && run.d.room === 'vault' ? ['Vault', 'A harder version', 'Solve it for a lens'] : cur.spec.redeem || cur.spec.retry ? ['Echo', 'You missed this before', cur.spec.redeem ? 'Win back ' + Math.round(cur.spec.redeem.refund) + ' Insight' : 'New numbers this time'] : null);
    let html = run.mode === 'descent' ? descentHud(run) : hudBar('', '<b class="hd-t">' + (run.mode === 'boss' ? 'Mock exam' : run.mode === 'drill' ? 'Drill' : run.mode === 'purge' ? 'Last call' : run.mode === 'check' ? 'Check' : 'Run') + ' ' + Math.min(run.index + 1, run.target) + '/' + run.target + '</b>' +
      '<div class="prog"><i id="progbar" style="width:' + shownPct + '%" data-to="' + pct + '"></i></div><span class="timer' + (run.limitMs && run.limitMs - elapsed < 5 * 60000 ? ' warn' : '') + '" id="timer">' + (run.limitMs ? fmtClock(run.limitMs - elapsed) : fmtClock(elapsed)) + '</span>' +
      (run.mode === 'boss' ? '<div class="insight" title="Bets are sealed until the end"><small>Sealed</small><span>' + (run.sealed || []).length + '</span></div>' : '<div class="insight"' + (insBest(run) != null ? ' title="Your best ' + p.code + ' pace over a run this long: ' + insBest(run) + ' Insight"' : '') + '><small>Insight' + (insBest(run) != null ? ', to beat ' + insBest(run) : '') + '</small><span id="ins" data-to="' + Math.round(run.insight) + '">' + Math.round(shownIns) + '</span></div>') + streakChip(streak) + (p.sheet ? '<button class="btn small" data-act="sheet" title="Formula sheet (F)">Sheet</button>' : ''));
    UI.lastStreak = streak;
    const inG = !!(run.gauntlet && cur.spec.gauntlet && cur.phase !== 'gfb');
    if (run.gauntlet && (cur.spec.gauntlet || cur.phase === 'gfb')) {
      const handed = cur.phase === 'gfb' ? run.gauntlet.res.length : run.gauntlet.sealed.length;
      html += '<div class="gauntlet-banner"><b>Gauntlet · ' + esc(run.gauntlet.name) + '</b>' + (tip('gauntlet', 2, run.started + ':g' + (run.index - handed)) ? '<span class="muted" style="font-size:13px">Three look-alikes. No feedback until all three are in.</span>' : '') + '<span class="spacer"></span><span class="pips">' + Array.from({ length: run.gauntlet.n }, (_, i) => '<i class="' + (i < handed ? 'f' : '') + (i === handed - 1 ? ' new' : '') + '"></i>').join('') + '</span></div>';
    }
    if (cur.phase === 'gfb') return html + renderGauntletFeedback();
    // The ambush header is its own row above both columns. Inside the scrolling problem column it was clipped.
    html += '<article class="enc split ' + (cur.phase === 'fb' ? 'isfb ' + (cur.outcome && cur.outcome.credit < 0.5 ? 'lossw ' : '') : '') + (nem ? 'ambush' : cur.spec.warden ? 'ambush wfight' : '') + '" id="enc" tabindex="-1">' + (nem ? bossBar(nem, nemMisc, cur) : cur.spec.warden ? M.descent.wardenBar(run, cur) : sign ? '<div class="roombar"><div class="bb-main"><div class="bb-k">' + sign[0] + '</div><div class="bb-name">' + sign[1] + '</div></div><div class="bb-side"><div class="bb-stakes">' + sign[2] + '</div></div></div>' : '') + '<div class="enc-q">';
    html += '<div class="meta"><b>' + esc(kc.name) + '</b>' +
      (sign ? '' : (cur.spec.redeem ? '<span class="chip amber">Win back ' + Math.round(cur.spec.redeem.refund) + '</span>' : '') +
      (cur.spec.retry ? '<span class="chip amber">Second look</span>' : '') + (cur.spec.hard ? '<span class="chip amber">Harder version</span>' : '')) +
      (cur.spec.match ? '<span class="chip amber">Your last match</span>' : '') + (it.source ? '<span class="chip ok" title="Written from this page of your material">' + esc(it.source) + '</span>' : '') + '</div>';
    html += '<div class="prompt">' + M.txHtml(it.prompt).replace('<span class="gap"></span>', () => gapHtml(cur)) + '</div>';
    if (cur.plan && it.triage && cur.triage !== 'shown-hint' && run.mode !== 'boss' && (cur.phase === 'bet' || cur.phase === 'answer')) html += '<div class="plan"><span class="muted">First, on paper</span><b>' + M.tx(it.triage.q) + '</b></div>';
    html += '</div><div class="enc-a">';
    // The principle stays hidden until the answer is in (it would hand over the method). A paid hint can show it early.
    if (it.triage && cur.triage === 'shown-hint' && cur.phase !== 'fb') html += '<div class="triage"><div class="q">Hint · ' + M.tx(it.triage.q) + '</div><div class="a">' + M.tx(it.triage.a) + '</div></div>';
    if (cur.hintLines && cur.hintLines.length && cur.phase !== 'fb') html += lineList(it, { only: cur.hintLines, hide: true });
    if (cur.phase === 'bet') html += renderBet(cur); // runs saved by an older version (bet before answer)
    if (cur.phase === 'answer' || cur.phase === 'self') html += renderSteps(cur) + renderBet(cur);
    // after hand-in, everything you answered shows once, inside the verdict
    if (cur.phase === 'answer') {
      html += '<div class="foot"><button class="btn primary' + (cur.chips ? '' : ' idle') + '" data-act="submit">' + (run.mode === 'boss' || inG ? 'Hand in' : 'Submit') + ' <span class="kbd">' + (it.steps.some((s) => s.kind === 'text') ? 'Ctrl+Enter' : 'Enter') + '</span></button>' +
        (M.descent.canFork(run, cur) ? '<button class="btn small" data-act="fork" title="Hear which numbers are right. Counts as help.">Strike the fork</button>' : '') + (run.mode === 'boss' ? '' : inG ? '<button class="btn small ghost" data-act="giveup">Leave blank</button>' : stuckMenu(cur)) + '</div>';
    }
    if (cur.phase === 'self') html += renderSelfMark(cur);
    if (cur.phase === 'fb') html += renderFeedback(cur);
    html += '</div>' + (cur.phase === 'fb' && cur.outcome ? '<div class="enc-s">' + renderSolution(cur) + '</div>' : '') + '</article>';
    if (p.sheet) html += '<div class="drawer" id="drawer"><div class="grab"></div>' + M.txHtml(p.sheet) + '<div class="row" style="margin-top:12px"><button class="btn small" data-act="sheet">Close</button></div></div>';
    return html;
  }
  // The dark place in a line of your notes. What you write or pick stands in it at once; the verdict lights it.
  function gapText(cur) { const s = cur.item.steps[0], v = cur.inputs[0] || {}; return s.kind === 'word' ? esc(v.value || '') : v.choice != null ? s.options[v.choice] : ''; }
  function gapHtml(cur) { const s = cur.item.steps[0]; return cur.phase === 'fb' && UI.hush !== cur ? '<span class="gap lit">' + (s.kind === 'word' ? esc(s.answer) : s.options[s.answer]) + '</span>' : '<span class="gap" id="gap">' + gapText(cur) + '</span>'; }
  // Help sits behind one button, so the problem has one obvious next step. It stays open once you have used it.
  function stuckMenu(cur) {
    const o = (act, t, d) => '<button class="stk" data-act="' + act + '"><b>' + t + '</b><span>' + d + '</span></button>';
    return '<details class="stuck"' + (cur.assisted ? ' open' : '') + '><summary class="btn small ghost">Stuck?</summary><div class="stuck-m">' + (canHint(cur) ? o('hint', cur.assisted ? 'Next hint' : 'Hint', cur.assisted ? 'One line further' : 'One line of the method. A right answer still pays, but proves less') : '') + o('blank', 'I drew a blank', 'No penalty. See how it is done; it comes back after a night') + o('giveup', 'Show solution', 'End this problem here') + (cur.item.note ? o('leaveout', 'Bad question', 'Take it out for good. It costs nothing') : '') + '</div></details>';
  }
  // ---------- step graphs on screen: hints for the stuck line, the walk-through, and Trace ----------
  // The next line worth showing: the first one the player has not answered right yet.
  function stuckLine(cur) {
    const g = cur.item.graph; if (!g) return null;
    const ids = M.graphLines(g).filter((l) => !l.echo).map((l) => l.id), shown = cur.hintLines || [];
    const right = new Set(); cur.item.steps.forEach((s, i) => { if (g.ans[i] && (cur.inputs[i] || {}).value && M.gradeStep(s, Object.assign({}, cur.inputs[i], { unit: s.units && s.units.correct })).correct) right.add(g.ans[i]); });
    let from = 0; ids.forEach((id, i) => { if (right.has(id)) from = i + 1; });
    return ids.slice(from).find((id) => !shown.includes(id)) || null;
  }
  const hasLines = (it) => !!it.graph && M.graphLines(it.graph).some((l) => !l.echo);
  const isWord = (cur) => cur.item.steps[0] && cur.item.steps[0].kind === 'word';
  const canHint = (cur) => (cur.item.triage && !cur.triage) || (isWord(cur) && !cur.assisted) || !!stuckLine(cur);
  // The solution as lines with real numbers. o.only: just these. o.hide: keep each result back (a hint is not an answer).
  function lineList(it, o) {
    o = o || {};
    return '<ol class="lines' + (o.hide ? ' hints' : '') + '">' + M.graphLines(it.graph).filter((l) => !o.only || o.only.includes(l.id)).map((l) => '<li class="' + (o.bad === l.id ? 'bad' : '') + '"><b>' + M.tx(l.label) + '</b><span class="lw">' + l.work + (o.hide ? ' = ?' : ' = <strong>' + l.shown + '</strong>') + '</span>' + (l.why ? '<span class="ly">' + M.tx(l.why) + '</span>' : '') + '</li>').join('') + '</ol>';
  }
  // Trace: the slips that lead to exactly this wrong number. A question, not a verdict.
  function renderTrace(cur) {
    const t = cur.trace; if (!t || !t.hyps.length) return '';
    const it = cur.item, one = t.hyps.length === 1, sure = t.p >= M.TRACE_SURE, a = cur.traceAns;
    let h = '<section class="trace" aria-label="Trace"><div class="tr-h"><span class="kicker">Trace</span><b>' + (a == null ? (sure ? 'Your number has a likely cause' : 'One possible cause') : a >= 0 ? 'Found it' : 'Not this time') + '</b></div>';
    if (a == null) {
      h += '<p>' + (one ? 'One slip on <b>' + esc(t.hyps[0].label) + '</b> gives exactly what you typed:' : 'Each of these gives exactly what you typed. Which one did you do?') + '</p><div class="tr-l">' + t.hyps.map((x, i) => '<div class="tr-i"><div><b>' + esc(x.say) + '</b><div class="tr-w"><span>yours</span>' + x.yours + '</div><div class="tr-w key"><span>key</span>' + x.key + '</div></div><button class="btn small" data-act="trace" data-v="' + i + '">That’s it</button></div>').join('') + '</div><button class="btn small ghost" data-act="trace" data-v="-1">' + (one ? 'No, I did something else' : 'None of these') + '</button>';
    } else if (a >= 0) {
      const x = t.hyps[a]; h += '<p><b>' + esc(x.say) + '</b></p><div class="tr-w"><span>yours</span>' + x.yours + '</div><div class="tr-w key"><span>key</span>' + x.key + '</div>' + (cur.tagNem ? '' : '<p class="muted">' + (M.away(it.course) ? 'This course is put away, so nothing will hunt you.' : 'If the same slip shows up on another problem, it gets a name and starts to hunt you.') + '</p>');
    } else h += '<p class="muted">Noted. The guess was wrong, and that counts against Trace, not against you.</p>';
    return h + '</section>';
  }
  // Runs differ in length now, so the score to beat is your best average per problem times the length of this run.
  function insBest(run) { const b = run.mode === 'run' && S().insBest && S().insBest[run.course]; return b ? Math.round((b.v / (b.n || 15)) * run.target) : null; }
  function fmtClock(ms) { const neg = ms < 0; ms = Math.abs(ms); const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000); return (neg ? '−' : '') + m + ':' + String(s).padStart(2, '0'); }

  // The ambush header: who you are fighting, its HP, and what is at stake (separate from your bet).
  function bossBar(n, m, cur) {
    const name = m ? m.name : n.id, out = cur.outcome, hit = out && (out.hits || []).find((x) => x.key === n.key);
    const win = n.hp <= 1 ? M.BOUNTY.defeat : M.BOUNTY.wound, canSteal = !/^tag:/.test(n.id); // a named nemesis has no trap answer
    const early = n.due > Date.now() && !out; // hit too recently: a win now would only be parried
    const pips = Array.from({ length: n.maxHp }, (_, i) => '<i class="' + (i < n.hp ? '' : 'x') + (hit && i === n.hp ? ' break' : '') + '"></i>').join('');
    const stakes = out ? (hit ? '<b class="tag-up">Hit · +' + hit.bounty + '</b>' : out.stolen ? '<b class="tag-down">It struck · ' + M.BOUNTY.steal + '</b>' : out.revealed ? '<span class="muted">It slipped away</span>' : out.ok ? '' : '<span class="muted">It got away</span>')
      : early ? '<span class="muted">Practice round · it can be hit again in ' + fmtDur(n.due - Date.now()) + '</span>'
      : !canSteal ? '<span class="tag-up">Beat it +' + win + '</span>'
      : tip('stakes', 2) ? '<span class="tag-up">Beat it +' + win + '</span> <span class="muted">·</span> <span class="tag-down">Fall for it ' + M.BOUNTY.steal + '</span>' : '<span class="tag-up">+' + win + '</span><span class="muted"> / </span><span class="tag-down">' + M.BOUNTY.steal + '</span>';
    return '<div class="bossbar" role="group" aria-label="' + esc('Ambush: ' + name + ', ' + n.hp + ' of ' + n.maxHp + ' HP. ' + (early ? 'Practice round: too soon after its last hit to count.' : 'Beat it for ' + win + ' Insight' + (canSteal ? '; fall for its error and it steals ' + Math.abs(M.BOUNTY.steal) : '') + '.')) + '"><span class="fig-spot">' + M.creature(n.key, 48, { state: M.creatureState(n) }) + '</span>' +
      '<div class="bb-main"><div class="bb-k">Ambush</div><div class="bb-name">' + esc(name) + '</div></div><div class="bb-side"><div class="hp bb-hp" aria-hidden="true">' + pips + '</div><div class="bb-stakes">' + stakes + '</div></div></div>';
  }
  // Answer first, then light your lantern: with every box filled, the bet hands the answer in (certainty is given with the
  // answer, as in certainty-based marking). A bet chosen before the boxes are full only waits, and Submit appears.
  const betKick = (cur, go) => (cur.phase !== 'bet' && cur.phase !== 'answer' ? 'Your light' : go && !cur.chips ? '<span class="lockcall">Light it to hand in</span>' + (cur.lock ? ' <span class="muted">· 1 · 2 · 3</span>' : '') : 'How sure are you?');
  function renderBet(cur) {
    const locked = cur.phase !== 'bet' && cur.phase !== 'answer';
    const lock = !locked && cur.lock && !cur.chips, go = !locked && !cur.chips && (lock || ready(cur)), kick = betKick(cur, go);
    return '<div class="bet' + (lock ? ' lock' : '') + (go ? ' ready' : '') + (locked ? ' done' : '') + '" id="betbox" tabindex="-1" role="group" aria-label="Confidence bet"><div class="kicker">' + kick + '</div><div class="chips">' +
      [1, 2, 3].map((c) => { const C = M.CHIPS[c]; return '<button class="betbtn ' + (cur.chips === c ? 'on' + (cur.betAnim ? ' pop' : '') : '') + '" data-act="bet" data-c="' + c + '" ' + (locked ? 'disabled' : '') + ' aria-pressed="' + (cur.chips === c) + '" title="' + esc(C.name + ': you expect ' + C.rule + '. Partial credit counts.') + '"><span class="stack s' + c + '">' + lampArt(c) + '</span><span class="lbl">' + C.name + '</span><span class="odds">+' + C.win + ' / ' + (C.lose ? '−' + Math.abs(C.lose) : '0') + '</span></button>'; }).join('') +
      '</div>' + (!locked && !cur.chips && tip('betrule', 3) ? '<div class="betrule muted"><b>Sure</b> pays from two thirds right, <b>Certain</b> from four fifths.</div>' : '') + '</div>';
  }
  // How this run's bets at the chosen level are landing, so every bet teaches something about your confidence.
  function calibLine(cur, r) {
    if (r.revealed || !cur.chips || UI.run.mode === 'boss') return '';
    const C = M.CHIPS[cur.chips], hs = UI.run.hist.filter((h) => h.chips === cur.chips && !h.revealed && !h.skipped);
    if (hs.length < 3) return ''; // one or two bets say nothing about you
    const acc = hs.reduce((s, h) => s + (h.credit != null ? h.credit : h.ok ? 1 : 0), 0) / hs.length;
    const verdict = hs.length < 3 ? '' : acc > C.hi + 0.05 ? ' <b class="tag-up">bet higher</b>' : acc < C.lo - 0.05 ? ' <b class="tag-down">overconfident</b>' : ' <b class="tag-up">on target</b>';
    if (!tip('calline', 3)) return '<div class="calline muted">' + C.name + ' · ' + Math.round(acc * 100) + '% over ' + hs.length + verdict + '</div>';
    return '<div class="calline muted">' + C.name + ' bets this run: ' + Math.round(acc * 100) + '% earned over ' + hs.length + ' (honest ' + C.name + ' lands ' + Math.round(C.lo * 100) + '–' + Math.round(C.hi * 100) + '%).' + verdict + '</div>';
  }

  function stepInput(step, i, inp, cur) {
    if (!cur.results && !M.stepOpen(cur.item.steps, cur.inputs, i)) return ''; // "if so" parts open from your own verdict
    if (cur.results && cur.results[i] && (cur.results[i].skip || cur.results[i].missed)) return '';
    const done = cur.phase !== 'answer';
    const dis = done ? 'disabled' : '';
    const res = cur.results && cur.results[i];
    const ring = !res && cur.rings && cur.rings.find((x) => x.i === i);
    const cls = res ? (res.correct ? 'ok' : 'bad') : ring ? (ring.ok ? 'ok' : 'bad') : '';
    const label = step.label ? '<label class="sl" for="in' + i + '">' + M.tx(step.label) + '</label>' : '';
    // The select holds the value (saves, tests and the grader read it); the chips are what you see and press.
    const us = step.units ? shuffleStable(step.units.options, cur.item.seed + i) : [], uAt = Math.max(0, us.indexOf(inp.unit));
    const unitSel = step.units ? '<select class="usel" data-step="' + i + '" data-f="unit" ' + dis + ' tabindex="-1" aria-hidden="true"><option value=""></option>' + us.map((u) => '<option ' + (inp.unit === u ? 'selected' : '') + '>' + esc(u) + '</option>').join('') + '</select><span class="units" role="radiogroup" aria-label="Units' + (step.label ? ' of ' + esc(step.label) : '') + '">' + us.map((u, k) => '<button type="button" class="unit' + (inp.unit === u ? ' on' : '') + '" role="radio" aria-checked="' + (inp.unit === u) + '" tabindex="' + (k === uAt ? 0 : -1) + '" data-act="unit" data-step="' + i + '" data-u="' + esc(u) + '" ' + dis + '>' + (u === NONE ? 'no unit' : esc(u)) + '</button>').join('') + '</span>' : '';
    switch (step.kind) {
      case 'eqn':
        return '<div class="step">' + label + '<input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(step.placeholder || 'e.g. 2x - y + 3z = 7') + '" autocomplete="off" autocapitalize="off" spellcheck="false" ' + dis + '><div class="preview" id="pv' + i + '"></div></div>';
      case 'num': case 'expr': {
        const ph = step.kind === 'num' ? (step.db ? 'whole dB, e.g. 80' : Number.isInteger(step.answer) && step.tol && step.tol.abs >= 0.5 ? 'whole number' : cur.item.steps.findIndex((x) => x.kind === 'num') === i ? 'e.g. 5/2' : '') : (step.placeholder || (step.vars && step.vars.length ? 'expression in ' + step.vars.join(', ') : 'exact, e.g. 3/4, sqrt(2)/2, pi/3'));
        return '<div class="step"><div class="lrow">' + label + '<div class="preview" id="pv' + i + '"></div></div><div class="inrow' + (step.units ? ' field' : '') + '"><input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(ph) + '" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="' + (step.kind === 'num' ? 'decimal' : 'text') + '" ' + dis + '>' + unitSel + '</div></div>';
      }
      case 'basis': case 'solves':
        return '<div class="step">' + label + '<input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(step.placeholder || (step.kind === 'basis' ? '(1, 0, 2), (0, 1, -1)   or  none' : '(1, -2, 0)')) + '" autocomplete="off" spellcheck="false" ' + dis + '><div class="preview" id="pv' + i + '"></div></div>';
      case 'vec': case 'set': case 'pts':
        return '<div class="step">' + label + '<input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(step.placeholder || (step.kind === 'vec' ? '<1, -2, 3>' : step.kind === 'set' ? '-1, 2, 5' : '(0,0), (1,-2)')) + '" autocomplete="off" spellcheck="false" ' + dis + '><div class="preview" id="pv' + i + '"></div></div>';
      case 'mat':
        return '<div class="step">' + label + '<textarea class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" rows="3" placeholder="one row per line, e.g.&#10;1 0 2&#10;0 1 -1" spellcheck="false" ' + dis + ' style="font-family:var(--f-mono)">' + esc(inp.value || '') + '</textarea><div class="preview" id="pv' + i + '"></div></div>';
      case 'word':
        return '<div class="step">' + label + (cur.assisted && !done ? '<div class="firsts mono" aria-label="First letters">' + esc(M.notes.hint(step)) + '</div>' : '') + '<input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + (tip('word', 2) ? 'write it as your notes do' : '') + '" autocomplete="off" autocapitalize="off" spellcheck="false" ' + dis + '></div>';
      case 'choice':
        return '<div class="step">' + label + '<div class="opts' + (step.options.every((o) => String(o).replace(/<[^>]+>/g, '').length <= 14) ? ' compact' : '') + '">' + step.options.map((o, k) => {
          let c = inp.choice === k ? 'on' : '';
          if (res) { if (k === step.answer) c = 'right'; else if (inp.choice === k) c = 'wrong'; }
          return '<button class="opt ' + c + '" data-act="choose" data-step="' + i + '" data-k="' + k + '" ' + dis + '><span class="k">' + 'ABCDEFGH'[k] + '</span>' + o + '</button>';
        }).join('') + '</div></div>';
      case 'tf': {
        const b = (v, l) => { let c = inp.choice === v ? 'on' : ''; if (res) { if (v === step.answer) c = 'right'; else if (inp.choice === v) c = 'wrong'; } return '<button class="opt ' + c + '" data-act="choose" data-step="' + i + '" data-k="' + v + '" ' + dis + '>' + l + '</button>'; };
        return '<div class="step">' + label + '<div class="tf">' + b(true, step.yn ? 'Yes' : 'True, always') + b(false, step.yn ? 'No' : 'False, not always') + '</div><textarea class="inp" data-step="' + i + '" data-f="reason" rows="2" placeholder="One-line reason or counterexample" ' + dis + '>' + esc(inp.reason || '') + '</textarea></div>';
      }
      case 'text':
        return '<div class="step">' + label + '<textarea class="inp" id="in' + i + '" data-step="' + i + '" data-f="value" rows="5" placeholder="Answer like on the exam: 2–4 sentences, key terms, a sketch description if needed." ' + dis + '>' + esc(inp.value || '') + '</textarea></div>';
    }
    return '';
  }
  function shuffleStable(arr, seed) { const r = M.makeRng((seed >>> 0) + 7); return r.shuffle(arr); }
  function renderSteps(cur) {
    if (cur.phase === 'bet') return '';
    const h = cur.item.steps.map((s, i) => stepInput(s, i, cur.inputs[i], cur)).join('');
    return h ? '<div class="steps">' + h + '</div>' : '';
  }
  function renderSelfMark(cur) {
    // text steps: tick ideas; tf steps: confirm reason
    let h = '<div class="fb"><div class="kicker">Mark yourself honestly. The game checks your wording</div>';
    cur.item.steps.forEach((s, i) => {
      const inp = cur.inputs[i];
      if (s.kind === 'text') {
        const need = s.need || Math.max(1, Math.ceil(s.ideas.length * 0.6));
        h += '<div class="needline muted">Full credit: any <b>' + need + ' of ' + s.ideas.length + '</b> ideas.</div><div class="ideas">' + s.ideas.map((idea, k) => {
          const mention = M.ideaMentioned(inp.value, idea);
          const ticked = inp.ticks && inp.ticks[k];
          const flag = ticked && mention === false ? '<span class="flag">⚠ Your answer doesn’t use the expected wording. Sure you covered it?</span>' : '';
          return '<label class="idea ' + (mention ? 'has' : '') + '"><input type="checkbox" data-act="tick" data-step="' + i + '" data-k="' + k + '" ' + (ticked ? 'checked' : '') + '><span>' + esc(idea.text) + flag + '</span></label>';
        }).join('') + '</div><div class="model">' + esc(s.model) + '</div>';
      }
      if (s.kind === 'tf') {
        h += '<div class="model"><b>Reason key:</b> ' + s.reason + '</div><label class="idea"><input type="checkbox" data-act="reasonok" data-step="' + i + '" ' + (inp.reasonOk ? 'checked' : '') + '><span>My reason makes the same point (or gives a valid counterexample).</span></label>';
      }
    });
    h += '<div class="foot"><button class="btn primary" data-act="score">Score it <span class="kbd">Enter</span></button></div></div>';
    return h;
  }

  const NONE = '(dimensionless)', unitTxt = (u) => (u && u !== NONE ? ' ' + u : '');
  function fmtAns(step) {
    switch (step.kind) {
      case 'num': return (step.db ? Math.round(step.answer) : Number.isInteger(step.answer) && Math.abs(step.answer) < 1e5 ? step.answer : M.sig(step.answer, 3)) + (step.units ? unitTxt(step.units.correct) : '');
      case 'expr': return step.display || String(step.answer);
      case 'eqn': return step.display || String(step.answer);
      case 'vec': return step.display || '⟨' + step.answer.map((x) => M.trimNum(x, 4)).join(', ') + '⟩' + (step.parallel ? ' (any nonzero multiple)' : '');
      case 'mat': return step.display || step.answer.map((r) => '[' + r.map((x) => M.trimNum(x, 4)).join(' ') + ']').join(' ');
      case 'basis': return step.display || (step.answer.length ? step.answer.map((v) => '(' + v.map((x) => M.trimNum(x, 4)).join(', ') + ')').join(', ') : 'none') + ' (any basis of the same space)';
      case 'solves': return step.display || 'any vector with Ax = b';
      case 'set': return step.display || (step.answer.length ? step.answer.map((x) => M.trimNum(x, 4)).join(', ') : 'none');
      case 'pts': return step.display || (step.answer.length ? step.answer.map((p) => '(' + p.map((x) => M.trimNum(x, 4)).join(', ') + ')').join(', ') : 'none');
      case 'choice': return step.options[step.answer];
      case 'word': return esc(step.answer) + (step.also && step.also.length ? ' (' + esc(step.also[0]) + ')' : '');
      case 'tf': return tfl(step, step.answer);
      case 'text': return '';
    }
    return '';
  }
  // The key as shown in a review. A part that does not apply has no key.
  const keyTxt = (s) => (s.na ? '' : fmtAns(s));

  // A nemesis hit in feedback: the HP pip that broke, and the bounty. Hidden = it was lurking in a normal problem.
  function hitCard(h) {
    const n = M.state().nemeses[h.key]; if (!n) return '';
    const pips = Array.from({ length: h.maxHp }, (_, i) => '<i class="' + (i < h.hp ? '' : 'x') + (i === h.hp && h.event === 'wound' ? ' break' : '') + '"></i>').join('');
    const title = h.event === 'seal' ? 'Sealed for good' : h.event === 'defeat' ? (h.hidden ? 'Hidden ambush · slain' : 'Slain') : h.hidden ? 'Hidden ambush' : 'Direct hit';
    const line = h.event === 'seal' ? h.name + ' came back a week later, unannounced. You did not make its error.' : h.hidden ? (tip('hidden', 2) ? h.name + ' was lurking in this problem: its error was one of the wrong answers here. You dodged it.' : h.name + ' was lurking here. Dodged.') : h.name;
    return '<div class="hit' + (h.hidden ? ' hidden-amb' : '') + '">' + M.creature(h.key, 50, { state: h.event === 'wound' ? 'wounded' : 'dead' }) + '<div class="hit-main"><div class="t">' + title + '</div><div class="x">' + line + '</div></div><div class="hit-side"><div class="hp" aria-label="HP ' + h.hp + ' of ' + h.maxHp + '">' + pips + '</div><span class="chip amber">+' + h.bounty + '</span></div></div>';
  }
  function renderFeedback(cur) {
    const r = cur.outcome; if (!r) return '';
    const it = cur.item;
    const partial = !r.ok && !r.revealed && r.credit > 0;
    const dark = M.relight.open(cur.relit); // a line waits to be relit: nothing on this side may give it away
    let h = '<div class="fb ' + (r.ok ? 'win' : partial && r.credit >= 0.5 ? 'part' : 'loss') + (r.revealed ? ' told' : '') + (cur.fbSeen ? ' still' : '') + '" role="status" aria-live="polite" style="' + beatCss(cur.beat) + '"><div class="verdict"><h2>' + (r.blank ? 'A blank is honest' : r.revealed ? 'Revealed' : r.ok ? (cur.chips === 3 ? 'Called it' : cur.chips === 1 && !cur.assisted ? 'You knew it' : 'Correct') : partial ? 'Partial, ' + Math.round(r.credit * 100) + '%' : cur.chips === 3 ? 'Confident miss' : cur.chips === 1 ? 'Honest miss' : 'Not quite') + '</h2>' +
      '<span class="delta ' + (r.delta >= 0 ? 'pos' : 'neg') + '">' + (r.delta >= 0 ? '+' : '') + Math.round(r.delta) + '</span>' +
      (r.refund ? '<span class="chip amber">+' + Math.round(r.refund) + ' redeemed</span>' : '') +
      (r.bounty > 0 ? '<span class="chip amber">+' + r.bounty + ' bounty</span>' : r.bounty < 0 ? '<span class="chip nem">' + r.bounty + ' stolen</span>' : '') +
      '<span class="spacer"></span><span class="pts muted">' + (cur.chips && !r.revealed ? '<span class="stack s' + cur.chips + '">' + FLAME + '</span>' + M.CHIPS[cur.chips].name + ' · ' : '') + +r.pts.toFixed(1) + ' of ' + it.points + ' points</span></div>' + evLine(r) + (partial && cur.chips >= 2 && tip('partialbet', 3) ? '<div class="calline muted">' + M.CHIPS[cur.chips].name + ' at ' + Math.round(r.credit * 100) + '% of the credit pays ' + (r.delta >= 0 ? '+' : '') + Math.round(r.delta) + '. Full marks pay +' + M.CHIPS[cur.chips].win + ', no marks −' + Math.abs(M.CHIPS[cur.chips].lose) + '.</div>' : '') + calibLine(cur, r);
    // per-step: your answer against the key
    h += '<div class="steprows">' + it.steps.map((s, i) => {
      const res = cur.results[i]; if (!res || res.skip) return '';
      const rub = res.correct && s.kind !== 'text' ? '<span class="rb y">✓</span>' : res.parts.map((p) => '<span class="rb ' + (p.ok ? 'y' : p.minor || p.partial ? 'm' : 'n') + '">' + esc(p.name) + (p.ok ? ' ✓' : p.partial ? ' ½' : ' ✗') + '</span>').join('');
      const you = s.kind === 'choice' ? (cur.inputs[i].choice != null ? s.options[cur.inputs[i].choice] : '—') : s.kind === 'tf' ? (cur.inputs[i].choice == null ? '—' : tfl(s, cur.inputs[i].choice)) : s.kind === 'text' ? '' : esc(cur.inputs[i].value || '—') + esc(unitTxt(cur.inputs[i].unit));
      const notes = res.parts.filter((p) => p.note).map((p) => '<div class="muted" style="font-size:12.5px">' + esc(p.note) + '</div>').join('') + (res.note ? '<div class="muted" style="font-size:12.5px">' + esc(res.note) + '</div>' : '');
      const mg = !r.revealed && M.act.margin(s, cur.inputs[i]); // a number: your notch on the rule, and where the truth stops. Right and wrong have the same shape, so that nothing tells before the light stops
      if (mg) { const unit = res.parts.some((p) => /unit/i.test(p.name) && !p.ok); return '<div class="stepres num ' + (res.correct ? 'good' : 'bad') + '" style="--k:' + i + '"><div class="row"><b>' + M.tx(s.label || 'Answer') + '</b><span class="spacer"></span><span class="you">' + you + '</span><span class="mark">' + (res.correct ? '✓' : '✗') + '</span></div>' + M.act.rule(s, cur.inputs[i], res.correct) + '<div class="rnote">' + (res.correct ? '<span class="offby">' + (mg.say ? mg.say.replace(/ too (big|small|high|low)$/, ' off') : 'Dead on') + '</span>' : (res.parts.length > 1 ? '<span>' + rub + '</span>' : '') + '<span class="offby">' + (mg.say || (unit ? 'the wrong kind of unit' : '')) + '</span><span class="ans"><span>Key</span>' + fmtAns(s) + '</span>') + '</div>' + notes + '</div>'; }
      // A choice: the options stay where they were, yours is marked, and the light goes from one to the next until it stands on the right one.
      if (!r.revealed && (s.kind === 'choice' || s.kind === 'tf') && cur.inputs[i].choice != null) {
        const O = s.kind === 'tf' ? [true, false].map((v) => [v, esc(tfl(s, v))]) : s.options.map((o, k) => [k, o]), mine = cur.inputs[i].choice, short = O.every(([, o]) => String(o).replace(/<[^>]+>/g, '').length <= 14);
        return '<div class="stepres pick ' + (res.correct ? 'good' : 'bad') + '" style="--k:' + i + '">' + (s.label ? '<div class="row"><b>' + M.tx(s.label) + '</b></div>' : '') + '<div class="opts walk' + (short ? ' compact' : '') + '" data-t="' + O.findIndex(([v]) => v === s.answer) + '">' +
          O.map(([v, o], k) => '<div class="opt' + (v === mine ? ' mine' : '') + (v === s.answer ? ' right' : v === mine ? ' wrong' : '') + '">' + (s.kind === 'tf' ? '' : '<span class="k">' + 'ABCDEFGH'[k] + '</span>') + '<span>' + o + '</span>' + (v === mine ? '<span class="tag">you</span>' : '') + '</div>').join('') + '</div>' + (res.parts.length > 1 ? '<div class="rnote"><span>' + rub + '</span></div>' : '') + notes + '</div>';
      }
      return '<div class="stepres' + (res.correct ? ' good' : s.kind !== 'text' && String(you).replace(/<[^>]+>/g, '').length < 24 && String(fmtAns(s)).replace(/<[^>]+>/g, '').length < 24 ? ' tight' : '') + '" style="--k:' + i + '"><div class="row"><b>' + M.tx(s.label || 'Answer') + '</b><span class="spacer"></span>' + (res.correct && s.kind !== 'text' ? '<span class="you">' + you + '</span>' : '') + rub + '</div>' +
        ((s.kind === 'choice' && !res.correct && stepInput(Object.assign({}, s, { label: '' }), i, cur.inputs[i], cur)) || (s.kind !== 'text' && !res.correct ? '<div class="versus">' + (r.revealed ? '<div></div>' : '<div class="you"><span>You</span>' + you + '</div>') + '<div class="ans"><span>Key</span>' + fmtAns(s) + '</div></div>' : '')) + notes + '</div>';
    }).join('') + '</div>';
    // A wrong pick among your own notes: what the one you picked really says.
    { const s = it.steps[0], k = cur.inputs[0] && cur.inputs[0].choice, x = it.note && s.says && !r.ok && !r.revealed && k != null && s.says[k]; if (x) h += '<div class="says"><span class="muted">' + (it.surface === 'mean' ? 'That line is about <b>' + M.txHtml(esc(x.t)) + '</b>.' : /^(left|right)$/.test(it.surface) ? 'The one you picked belongs here' : 'What your notes say about <b>' + M.txHtml(esc(x.t)) + '</b>') + '</span>' + (it.surface === 'mean' ? '' : '<p class="quote">' + M.txHtml(esc(x.q)) + '</p>') + '</div>'; }
    // nemeses: hidden hits (direct hits show on the ambush bar), and the error that caught you
    (r.hits || []).filter((x) => x.hidden).forEach((x) => { h += hitCard(x); });
    if (r.trap) {
      const m = M.getMisc(it.course, r.trap.id);
      if (m) h += '<div class="diag' + (r.born ? ' born' : '') + '">' + M.creature(M.nemesisKey(it.course, r.trap.id), r.born ? 92 : 64, { state: 'full' }) + '<div>' + (r.born ? '<div class="k">' + (r.born === 'reborn' ? 'A nemesis returns' : 'A nemesis is born') + '</div>' : '') + '<div class="t">' + esc(m.name) + (r.stolen ? ' <span class="chip nem">' + M.BOUNTY.steal + ' · healed</span>' : '') + '</div>' + (dark ? '<div class="x">Your answer is exactly what this mistake gives. Find the line it broke.</div>' : '<div class="x">' + M.tx(m.tell) + '</div><div class="x fix">Fix: ' + M.tx(m.fix) + '</div>') + (r.born ? '<div class="x muted">Back in 3 hours, in a new disguise.</div>' : '') + '</div></div>';
    }
    if (!r.trap && !dark) h += renderTrace(cur);
    const born0 = cur.tagNem && cur.traceAns >= 0 && M.state().nemeses[cur.tagNem];
    if (born0) h += '<div class="tagborn">' + M.creature(born0.key, 34) + '<span><b>' + esc((M.getMisc(born0.course, born0.id) || {}).name || '') + '</b> <span class="muted">· the same slip twice. It hunts you in 3 h.</span></span></div>';
    if (!it.note && !dark && !r.trap && !r.ok && !r.revealed && !(cur.trace && cur.trace.hyps.length && cur.traceAns !== -1) && it.steps.some((s) => s.kind !== 'text')) {
      // Naming the error makes it a nemesis of this skill: it comes back after a gap with new numbers (a spaced retest).
      const tag = cur.errTag, born = cur.tagNem && M.state().nemeses[cur.tagNem];
      h += '<div class="errtag"><div class="muted" style="font-size:13px">' + (M.away(it.course) ? 'Not a known trap. What went wrong?' : tip('errtag', 2) ? 'Not a known trap. <b>Name it to hunt it:</b> it becomes a nemesis of this skill and returns after 3 h with new numbers.' : '<b>Name it to hunt it:</b>') + '</div><div class="row" role="group" aria-label="What went wrong">' +
        ERR_TAGS.map(([k, l]) => '<button class="btn small ' + (tag === k ? 'on' : 'ghost') + '" data-act="errtag" data-v="' + k + '" aria-pressed="' + (tag === k) + '">' + l + '</button>').join('') + '</div>' +
        (born ? '<div class="tagborn">' + M.creature(born.key, 34) + '<span><b>' + esc((M.getMisc(born.course, born.id) || {}).name || '') + '</b> <span class="muted">· hunts you in 3 h</span></span></div>' : cur.errTag && !cur.tagNem ? '<div class="muted" style="font-size:12.5px;margin-top:6px">Noted. This course is put away, so nothing will hunt you.</div>' : '') + '</div>';
    }
    if (!dark && it.triage && UI.run.mode !== 'boss') {
      const asked = cur.plan && cur.triage !== 'shown-hint';
      h += '<div class="triage plancheck"><div class="q">' + (cur.triage === 'hit' ? 'Plan ✓ · ' : cur.triage === 'miss' ? 'Plan ✗ · ' : asked ? 'Plan check · ' : 'Principle · ') + M.tx(it.triage.q) + '</div><div class="a">' + M.tx(it.triage.a) + '</div>' +
        (asked && !cur.triage ? '<div class="row" style="margin-top:10px" role="group" aria-label="Did your plan match?"><button class="btn small" data-act="triage-mark" data-v="1">My plan matched</button><button class="btn small ghost" data-act="triage-mark" data-v="0">It didn’t</button></div>' : '') +
        (cur.triage === 'miss' && tip('planmiss', 2) ? '<div class="muted" style="font-size:12.5px;margin-top:6px">Picking the method is half of a long problem. Next time, write this line before any numbers.</div>' : '') + '</div>';
    }
    if (r.hyper && UI.run.mode !== 'descent') h += '<div class="hyper">' + (tip('hyper', 2) ? '<b>You were certain.</b> That makes this the best moment to fix it. A new version returns in a few problems: solve it to win back ' + Math.round(r.hyper) + '.' : '<b>You were certain.</b> It returns in a few problems: win back ' + Math.round(r.hyper) + '.') + '</div>';
    else if (r.retry) h += '<p class="dim" style="font-size:13.5px">↻ ' + (tip('retry', 2) ? 'A new version returns in a few items. Getting it right after a gap is what makes the fix stick.' : 'Returns in a few items with new numbers.') + '</p>';
    if (r.blank) h += '<p class="dim blanknote">No points lost and nothing hunts you. ' + (M.lessonFor(it.kc) ? 'There is a lesson for this.' : hasLines(it) ? 'Walk through the solution line by line.' : 'Read the solution, then look away and say the first step out loud.') + ' It comes back after a night.</p>';
    { const L = M.lessonFor(it.kc); if (L && !r.ok) h += '<div class="teachme"><button class="btn small" data-act="dv-open" data-id="' + L.id + '">Teach me: ' + L.name + '</button><span class="muted">Your run waits here.</span></div>'; }
    if (r.rested) h += '<p class="dim">This skill now rests. You will see it once, in about a month.</p>';
    h += '<div class="foot"><button class="btn' + (dark ? '' : ' primary') + '" data-act="next" id="nextbtn">' + (UI.run.mode === 'descent' ? (UI.run.d.end ? 'Surface' : UI.run.d.warden ? 'Fight on' : 'Go on') : UI.run.index + 1 >= UI.run.target && !UI.run.queue.length ? 'Debrief' : 'Next') + ' <span class="kbd">Enter</span></button>' + (r.ok && !cur.assisted && !cur.spec.hard && !cur.spec.nemesis && UI.run.mode === 'run' ? '<button class="btn small ghost" data-act="tooeasy"' + (cur.tooEasy ? ' disabled' : '') + ' title="Next: one harder version. Solve it and this skill rests for a month, or until three days before the exam.">' + (cur.tooEasy ? 'A harder one is next' : 'Too easy') + '</button>' : '') + (it.note ? (undoFor(cur) || r.ok ? '<button class="linkbtn quiet" data-act="leaveout" title="Take it out for good. It costs you nothing">Bad question?</button>' : '') : '<button class="linkbtn quiet" data-act="dispute">Is the key wrong?</button>') + '</div></div>';
    return h;
  }

  // What the answer did to the run, as plain lines under the verdict.
  function evLine(r) { const l = (r.events || []).filter(Boolean); return l.length ? '<div class="evs">' + l.map((e) => '<span class="ev">' + e + '</span>').join(' ') + '</div>' : ''; }
  function renderSolution(cur) {
    const r = cur.outcome, it = cur.item;
    if (it.note && it.steps[0].kind !== 'num') return /^(mean)$/.test(it.surface) ? '<h3 class="sol-h">In your notes</h3>' + M.txHtml(it.solution) : ''; // the line itself is lit already
    if (cur.relit) return '<h3 class="sol-h">The solution</h3>' + M.relight.render(it, cur.relit) + (cur.relit.done ? '<details class="sol short"><summary>In exam form</summary>' + M.txHtml(it.solution) + '</details>' : '');
    return '<details class="sol" ' + (!r.ok || r.revealed ? 'open' : '') + '><summary>Worked solution</summary>' + (hasLines(it) && !r.ok ? lineList(it, { bad: cur.trace && it.graph.ans[cur.trace.step] }) + '<details class="short"><summary>In exam form</summary>' + M.txHtml(it.solution) + '</details>' : M.txHtml(it.solution)) + '</details>';
  }

  function renderGauntletFeedback() {
    const g = UI.run.gauntlet;
    const all = g.res.every((x) => x.ok);
    let h = '<article class="card enc"><div class="kicker">Gauntlet resolved</div><h2 style="margin:6px 0 12px">' + (all ? 'Clean sweep' : g.res.filter((x) => x.ok).length + ' of ' + g.res.length + ' confirmed') + '</h2>';
    g.res.forEach((x, i) => {
      h += '<div class="gres' + (x.ok ? ' ok' : '') + '"><div class="row"><b>' + (i + 1) + '. ' + esc(M.getKC(x.kc).name) + '</b><span class="spacer"></span><span class="delta ' + (x.delta >= 0 ? 'pos' : 'neg') + '" style="font-size:15px">' + (x.delta >= 0 ? '+' : '') + Math.round(x.delta) + '</span><span class="rb ' + (x.ok ? 'y' : 'n') + '">' + (x.ok ? '✓' : '✗') + '</span></div><div class="dim gprompt">' + x.prompt + '</div>' +
        // what you typed against the key, step by step: the point of reviewing a gauntlet
        (x.revealed ? '<div class="muted" style="font-size:13px">Left blank.</div>' : '') + (x.review || []).filter((r) => r.you || r.key).map((r) => '<div class="cmp ' + (r.ok ? 'y' : 'n') + '"><span class="cl">' + M.tx(r.label) + '</span><span class="cy">' + r.you + '</span>' + (r.ok ? '<span class="ck">✓</span>' : '<span class="ca">' + r.key + '</span>') + '</div>').join('') +
        (x.trap ? '<div class="muted" style="font-size:12.5px;color:#ff8fa3">Matched: ' + esc((M.getMisc(UI.run.course, x.trap) || {}).name || x.trap) + (x.stolen ? ' · ' + M.BOUNTY.steal + ' stolen' : '') + '</div>' : '') +
        (x.hits || []).filter((y) => y.hidden).map(hitCard).join('') +
        '<details class="sol" ' + (x.ok ? '' : 'open') + '><summary>Solution</summary>' + M.txHtml(x.solution) + '</details><div class="row" style="justify-content:flex-end"><button class="btn small ghost" data-act="dispute" data-g="' + i + '">Dispute</button></div></div>';
    });
    if (all) h += '<div class="hyper"><b>Sweep bonus +' + SWEEP_INS + '</b>' + (tip('sweep', 1) ? ' for telling three look-alikes apart, blind.' : '') + '</div>';
    h += '<div class="foot"><button class="btn primary" data-act="gnext" id="nextbtn">Continue <span class="kbd">Enter</span></button></div></article>';
    return h;
  }

  // Self-classified errors: naming the error is itself useful, and the brief turns the tally into exam advice.
  const ERR_TAGS = [['slip', 'Arithmetic slip'], ['formula', 'Wrong formula/method'], ['units', 'Units or conversion'], ['misread', 'Misread the question'], ['blank', 'Didn’t know how']];
  // A gauntlet is sealed like a mock exam: three answers in, no key, no marking, no score, no state change. Then you mark
  // your own written answers together, and everything is revealed at once.
  const selfMarked = (c) => !c.revealed && c.item.steps.some((st) => st.kind === 'text' || st.kind === 'tf');
  function sealGauntlet(revealed) {
    const run = UI.run, cur = run.cur, g = run.gauntlet;
    stopClock(cur);
    g.sealed.push({ item: cur.item, spec: cur.spec, chips: cur.chips || 1, inputs: cur.inputs, assisted: false, revealed: !!revealed, ms: cur.ms });
    M.sfx('pip', g.sealed.length - 1);
    if (g.sealed.length < g.n) { advanceIndex(); nextEncounter(); saveRun(); render(); scrollTo({ top: 0 }); focusFirst(); return; }
    closeGauntlet();
  }
  function closeGauntlet() {
    const run = UI.run;
    if (run.gauntlet.sealed.some(selfMarked)) { run.cur.phase = 'gmark'; saveRun(); render(); scrollTo({ top: 0 }); return; }
    revealGauntlet();
  }
  function revealGauntlet() {
    const run = UI.run, g = run.gauntlet, overlays = [];
    g.res = g.sealed.map((c) => {
      const r = gradeAndRecord(run, c, c.revealed);
      r.overlays.forEach((o) => overlays.push(o));
      return { kc: c.item.kc, seed: c.item.seed, surface: c.item.surface, inputs: c.inputs, ok: r.ok, revealed: c.revealed, delta: r.delta + r.refund, trap: r.trap && r.trap.id, prompt: c.item.prompt, solution: c.item.solution, review: r.review, hits: r.outcome.hits, stolen: r.outcome.stolen };
    });
    g.sealed = [];
    g.sweep = g.res.length >= g.n && g.res.every((x) => x.ok);
    if (g.sweep) { run.insight += SWEEP_INS; run.sweeps = (run.sweeps || 0) + 1; }
    if (run.mode === 'descent') M.descent.afterTrial(run, g);
    M.save();
    run.pendingOverlays = (run.pendingOverlays || []).concat(overlays);
    if (!g.early) advanceIndex();
    run.cur.phase = 'gfb'; run.gauntletReveal = true;
    saveRun(); render(); scrollTo({ top: 0 });
  }
  function renderGauntletMarking() {
    return '<article class="card enc"><div class="kicker">Gauntlet · self-marking</div><h2 style="margin:6px 0 8px">Mark your written answers</h2><p class="muted" style="font-size:13.5px;margin:0 0 12px">All answers are in. Tick only what you actually wrote. The score comes after this.</p>' +
      markList(UI.run.gauntlet.sealed) + '<div class="foot"><button class="btn primary" data-act="gscore" id="nextbtn">Score the gauntlet</button></div></article>';
  }
  // ---------- active time: screen time per problem, paused while the tab is hidden ----------
  // Paper work looks like idling to a computer, so a visible problem counts even without input, up to 20 minutes.
  const ITEM_CAP = 20 * 60000;
  let clockAt = 0;
  function tickClock() {
    const now = performance.now(), dt = clockAt ? now - clockAt : 0; clockAt = now;
    const c = UI.screen === 'run' && UI.run && UI.run.cur;
    if (!c || document.hidden || dt <= 0 || dt > 5000 || $('.bookwrap')) return; // a longer jump means the computer slept. While you read the journal the clock rests
    if (/^(answer|self|bet)$/.test(c.phase)) c.ms = Math.min(ITEM_CAP, (c.ms || 0) + dt);
    else if (c.phase === 'fb') c.rev = Math.min(ITEM_CAP, (c.rev || 0) + dt);
  }
  function stopClock(cur) { tickClock(); return cur.ms || 0; }

  // ---------- grading & resolution ----------
  function collectInputs() {
    const cur = liveBox();
    $$('[data-step][data-f]').forEach((el) => { const i = +el.dataset.step; cur.inputs[i][el.dataset.f] = el.value; });
  }
  // The first part that still needs something, or -1: then the bet hands the answer in.
  function gapOf(cur) {
    return cur.item.steps.findIndex((s, i) => {
      const inp = cur.inputs[i] || {}, v = (inp.value || '').trim();
      if (!M.stepOpen(cur.item.steps, cur.inputs, i)) return false;
      if (s.kind === 'choice') return inp.choice == null;
      if (s.kind === 'tf') return inp.choice == null || !(inp.reason || '').trim();
      if (s.kind === 'text') return v.length < 12;
      return !v || (s.kind === 'num' && !!s.units && !inp.unit && !splitUnit(s, v));
    });
  }
  const ready = (cur) => cur.phase === 'answer' && !!cur.item && gapOf(cur) < 0;
  const gapField = (i) => { const el = $('#in' + i); return el && el.value.trim() ? $('.unit[data-step="' + i + '"][tabindex="0"]') || el : el || $('.opt[data-step="' + i + '"]'); };
  // While you type: the flames wake up when nothing is missing any more. No render, so the caret stays where it is.
  function syncReady() {
    const cur = UI.screen === 'run' && UI.run && UI.run.cur, b = $('#betbox'); if (!cur || !b || cur.phase !== 'answer') return;
    const on = !cur.chips && ready(cur); if (on === b.classList.contains('ready')) return;
    b.classList.toggle('ready', on); if (!on) { cur.lock = false; b.classList.remove('lock'); } $('.kicker', b).innerHTML = betKick(cur, on);
  }
  // "2.57 s" typed in one go: the number and its unit. Only units on offer count, and the rest must read as a number.
  function splitUnit(step, txt) {
    if (!step.units || !/[^\d.,\s+-]/.test(txt)) return null;
    const n = (x) => String(x).replace(/[\s^°()]/g, '').replace(/²/g, '2').replace(/³/g, '3').replace(/[·⋅*]/g, '.').replace(/[µμ]/g, 'u'), list = step.units.options.slice().sort((a, b) => b.length - a.length);
    for (const f of [(x) => x, (x) => x.toLowerCase()]) for (const u of list) for (let k = 1; k < txt.length; k++) {
      const head = txt.slice(0, k), tail = txt.slice(k); if (/^\s/.test(tail) || f(n(tail)) !== f(n(u)) || (/^\d/.test(tail) && !/\s$/.test(head))) continue;
      if (M.tryEval(head.trim().replace(/,/g, '').replace(/x\s*10\^/gi, '*10^')) != null) return { value: head.trim(), unit: u };
    }
    return null;
  }
  function paintUnits(i, u) { const l = $$('.unit[data-step="' + i + '"]'); l.forEach((b, k) => { const on = b.dataset.u === u; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.tabIndex = on || (!u && !k) ? 0 : -1; }); }
  function setUnit(i, u) { const cur = liveBox(), e = $('select[data-step="' + i + '"]'); if (!cur || !cur.inputs[i]) return; cur.inputs[i].unit = u; if (e) e.value = u; paintUnits(i, u); syncReady(); saveRun(); }
  // Typed units move from the box to the chips.
  function takeUnits() {
    const cur = liveBox(); if (!cur || cur.phase !== 'answer') return;
    cur.item.steps.forEach((s, i) => { const el = $('#in' + i), x = el && s.kind === 'num' && splitUnit(s, el.value.trim()); if (!x) return; el.value = cur.inputs[i].value = x.value; setUnit(i, x.unit); el.dispatchEvent(new Event('input', { bubbles: true })); });
  }
  // soft: only choose, never hand in (the controller's shoulder buttons).
  function placeBet(c, soft) {
    const run = UI.run, cur = run.cur; if (cur.phase !== 'bet' && cur.phase !== 'answer') return;
    if (cur.phase === 'answer') { collectInputs(); takeUnits(); }
    const handIn = !soft && cur.phase === 'answer' && (cur.lock || ready(cur)), keep = document.activeElement && document.activeElement.id, first = cur.phase === 'bet';
    cur.chips = c; cur.betAnim = true; cur.lock = false; cur.phase = 'answer'; M.sfx('chip', c);
    const sparks = () => { const b = $('.betbtn[data-c="' + c + '"] .stack'); if (b) { const r = b.getBoundingClientRect(); M.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 3 + 2 * c, spread: 26 + 6 * c, colors: ['var(--amber)', '#ffe0a8'] }); } };
    if (handIn) { sparks(); submit(); return; } // bet and hand in, one move
    saveRun(); render(); sparks();
    const at = first ? $('#in0') || $('.opt') : keep && /^in\d+$/.test(keep) ? document.getElementById(keep) : !soft && cur.inputs.some((x) => (x.value || '').trim() || x.choice != null) ? gapField(gapOf(cur)) : null; // a light chosen early: on to what is missing
    if (at) at.focus({ preventScroll: true });
  }
  function submit() {
    const run = UI.run, cur = run.cur;
    collectInputs(); takeUnits();
    const open = (i) => M.stepOpen(cur.item.steps, cur.inputs, i), missing = gapOf(cur);
    if (missing >= 0) { M.sfx('nope'); const s = cur.item.steps[missing], el = gapField(missing); toast(s.kind === 'text' ? 'Write a real answer first (a sentence or two).' : s.kind === 'tf' ? 'Pick ' + tfl(s, true) + ' or ' + tfl(s, false) + ' and give a reason.' : s.units && (cur.inputs[missing].value || '').trim() ? 'Which unit? ' + (s.label || 'Your answer') + ' has none yet.' : 'Answer "' + (s.label || 'the question') + '" first.'); if (el) el.focus(); return; }
    // syntax check for math inputs
    for (let i = 0; i < cur.item.steps.length; i++) {
      const s = cur.item.steps[i];
      if (open(i) && ['expr', 'vec', 'mat', 'set', 'pts', 'num', 'eqn', 'basis', 'solves'].includes(s.kind)) {
        const r = M.gradeStep(s, cur.inputs[i]);
        if (r.parseError) { M.sfx('nope'); toast('Can’t read "' + (s.label || 'answer') + '": ' + r.note); const el = $('#in' + i); if (el) el.focus(); return; }
      }
    }
    // Sanity check, like re-reading on the exam: an impossible value (ᾱ or τ outside 0–1) gets one warning. Not in mock exams.
    if (run.mode !== 'boss' && !cur.rangeWarned) {
      const bad = cur.item.steps.findIndex((s, i) => { if (!s.range || !open(i)) return false; const v = M.tryEval(String(cur.inputs[i].value || '').replace(/,/g, '').replace(/x\s*10\^/gi, '*10^')); return v != null && (v < s.range[0] || v > s.range[1]); });
      if (bad >= 0) {
        cur.rangeWarned = true; saveRun(); M.sfx('nope');
        const s = cur.item.steps[bad];
        toast(s.label + ' = ' + cur.inputs[bad].value + ' is impossible: it must be between ' + s.range[0] + ' and ' + s.range[1] + '. Fix it, or press Submit again to hand it in.', 4200);
        const el = $('#in' + bad); if (el) el.focus();
        return;
      }
    }
    if (!cur.chips) { lockIn(); return; }
    { const m = M.descent.guard(run, cur); if (m) { saveRun(); M.sfx('nope'); render(); toast(m, 3600); const el = $('.steps .inp'); if (el) el.focus(); return; } }
    M.sfx('submit');
    if (run.mode === 'boss') { sealMock(); return; }
    if (cur.spec.gauntlet && run.gauntlet) { sealGauntlet(false); return; }
    if (cur.item.steps.some((s) => s.kind === 'text' || s.kind === 'tf')) {
      cur.item.steps.forEach((s, i) => { if (s.kind === 'text' && !cur.inputs[i].ticks) cur.inputs[i].ticks = s.ideas.map((idea) => false); });
      cur.phase = 'self'; saveRun(); render(); return;
    }
    resolve(false);
  }
  // Answer is in, no bet yet: the chips become the submit button. 1/2/3 (or a click) bets and submits in one move.
  function lockIn() {
    const cur = UI.run.cur;
    cur.lock = true; saveRun(); M.sfx('select', 2); render();
    const b = $('#betbox'); if (b) { b.focus({ preventScroll: true }); const r = b.getBoundingClientRect(); if (r.bottom > innerHeight - 20 || r.top < 70) b.scrollIntoView({ block: 'center', behavior: M.motionOn() ? 'smooth' : 'auto' }); }
  }
  // Enter in a box moves to the next empty box; Submit only when every box after this one has something in it.
  function nextEmptyField(from) {
    const all = $$('.steps [data-step][data-f]:not([disabled])').filter((el) => el.offsetParent !== null);
    const i = all.indexOf(from);
    if (i < 0) return null;
    return all.slice(i + 1).find((el) => !String(el.value || '').trim()) || null;
  }
  // What the student entered, as text, for review screens.
  function youText(s, inp) {
    if (s.kind === 'choice') return inp.choice != null ? s.options[inp.choice] : '—';
    if (s.kind === 'tf') return (inp.choice == null ? '—' : tfl(s, inp.choice)) + (inp.reason ? ' — ' + esc(inp.reason) : '');
    if (s.kind === 'text') return esc(inp.value || '—');
    return esc(inp.value || '—') + (inp.unit ? ' ' + esc(inp.unit) : '');
  }
  // Grade one item and apply every model update (mastery, bets, nemeses). Used by runs and by mock-exam scoring.
  function gradeAndRecord(run, cur, revealed) {
    const it = cur.item;
    const graded = revealed ? null : M.gradeItem(it, cur.inputs);
    cur.results = revealed ? it.steps.map((s) => ({ correct: false, parts: [], kind: s.kind, skip: !!s.na })) : graded.results;
    const ok = !revealed && graded.ok, credit = revealed ? 0 : graded.credit;
    const unaided = ok && !cur.assisted; // only a win without help hurts a nemesis or wins chips back
    const nStep = Math.max(1, cur.results.filter((r) => !r.skip).length);
    const pts = revealed ? 0 : cur.results.reduce((s, r) => {
      if (!r.parts.length || r.skip) return s;
      const minor = r.parts.some((p) => p.minor && !p.ok) ? 0.1 : 0;
      return s + Math.max(0, (r.credit || 0) * (it.points / nStep) - minor);
    }, 0);
    const trapRes = cur.results.find((r) => r.trap && M.getMisc(it.course, r.trap.id));
    const trap = trapRes ? trapRes.trap : null;
    const delta = revealed ? 0 : Math.round(M.payout(cur.chips, credit, cur.assisted));
    const refund = unaided && cur.spec.redeem ? cur.spec.redeem.refund : 0;
    const outcome = { ok, credit, revealed, delta, refund, pts, trap, events: [], hits: [], bounty: 0 };
    const ev = M.recordAttempt(it.kc, { correct: ok, credit, chips: cur.chips, assisted: cur.assisted, revealed, surface: it.surface, blank: !!cur.blank, hard: !!cur.spec.hard });
    outcome.blank = !!(revealed && cur.blank); outcome.rested = ev.rested;
    cur.trace = !ok && !revealed && !trap && run.mode !== 'boss' ? M.trace(it, cur.inputs, cur.results) : null;
    if (!revealed) M.recordBet(it.course, it.kc, cur.chips || 1, credit);
    if (ev.delayed && ok) outcome.events.push(tip('ev-delayed', 2) ? 'You kept it. A win after a gap counts the most.' : 'Kept after a gap ✓');
    if (ev.novel && ok) outcome.events.push(tip('ev-novel', 2) ? 'First time you solved this kind of problem.' : 'A new kind ✓');
    const overlays = [];
    if (!ok && trap && !revealed) {
      const r = M.spawnOrFeedNemesis(it.course, trap.id, it.kc, it.surface);
      if (r.event === 'retired') { /* finished course: the diagnosis below still names the error */ }
      else if (r.event === 'spawn' || r.event === 'reborn') { overlays.push({ kind: 'spawn', n: r.nemesis }); outcome.born = r.event; }
      else if (r.nemesis.key === cur.spec.nemesis) { outcome.stolen = { key: r.nemesis.key, name: M.getMisc(it.course, trap.id).name }; outcome.bounty += M.BOUNTY.steal; } // it ambushed you and won: it heals and steals
      else outcome.events.push('<b style="color:#ff8fa3">' + esc(M.getMisc(it.course, trap.id).name) + '</b> fed on the repeat: its HP is restored.');
    }
    if (ok && !unaided && cur.spec.nemesis) { outcome.helped = true; outcome.events.push('You used a hint, so ' + esc((M.getMisc(it.course, cur.spec.nemesis.slice(it.course.length + 1)) || {}).name || 'it') + ' took no damage. It will be back.'); }
    if (unaided) {
      const armedIds = M.itemTraps(it);
      Object.values(M.state().nemeses).filter((n) => n.course === it.course && n.status === 'defeated' && !n.sealed && (armedIds.has(n.id) || (/^tag:/.test(n.id) && n.kc === it.kc))).forEach((n) => {
        const r = !M.retired(n) && M.sealNemesis(n.key); if (!r) return;
        run.xpLog = run.xpLog || { wound: 0, defeat: 0, tag: 0 }; run.xpLog.seal = (run.xpLog.seal || 0) + 1;
        outcome.bounty += M.BOUNTY.seal;
        outcome.hits.push({ key: n.key, name: esc((M.getMisc(n.course, n.id) || {}).name || n.id), event: 'seal', hidden: true, hp: 0, maxHp: n.maxHp, bounty: M.BOUNTY.seal });
      });
      M.activeNemeses(it.course).forEach((n) => {
        const personal = /^tag:/.test(n.id) && n.kc === it.kc; // named by the player: any correct solve of its skill counts
        if (!armedIds.has(n.id) && !personal) return;
        const hidden = n.key !== cur.spec.nemesis; // not announced: the error was possible here, and you avoided it
        const r = M.woundNemesis(n.key, it.surface, hidden);
        if (!r) return;
        const name = esc((M.getMisc(n.course, n.id) || {}).name || n.id);
        if (r.event === 'defeat' || r.event === 'wound') {
          run.xpLog = run.xpLog || { wound: 0, defeat: 0, tag: 0 }; run.xpLog[r.event]++;
          const bounty = M.BOUNTY[r.event];
          outcome.bounty += bounty;
          outcome.hits.push({ key: n.key, name, event: r.event, hidden, hp: r.nemesis.hp, maxHp: r.nemesis.maxHp, bounty });
        }
        if (r.event === 'defeat') overlays.push({ kind: 'defeat', n: r.nemesis, bounty: M.BOUNTY.defeat });
        else if (r.event === 'wound' && !hidden) outcome.events.push(tip('ev-wound', 2) ? '<b style="color:var(--amber)">' + name + '</b> takes a hit (HP ' + r.nemesis.hp + '/' + r.nemesis.maxHp + '). Finish it on a different kind of problem after ' + fmtDur(r.nemesis.due - Date.now()) + '.' : '');
        else if (r.event === 'parry') outcome.events.push(name + ' parried: too soon to count. It returns in ' + fmtDur(r.wait) + '.');
        else if (r.event === 'parry-surface') outcome.events.push(name + ' needs a different kind of problem to finish. It will come back disguised.');
      });
    }
    if (!ok && cur.spec.nemesis && !outcome.stolen && !revealed) outcome.escaped = true;
    M.recordTime(it.course, it.kc, it.cat, revealed ? 0 : cur.ms, 0);
    run.insight += delta + refund + outcome.bounty;
    if (!ok && !revealed && !trap) {
      M.state().unknownErrors.push({ t: Date.now(), kc: it.kc, seed: it.seed, inputs: cur.inputs });
      if (M.state().unknownErrors.length > 300) M.state().unknownErrors.shift();
    }
    run.xpLog = run.xpLog || { wound: 0, defeat: 0, tag: 0 };
    const review = it.steps.map((s, i) => ({ label: s.label || 'Answer', you: s.kind === 'text' ? '' : youText(s, cur.inputs[i]), key: s.kind === 'text' ? '' : keyTxt(s), ok: !!(cur.results[i] && cur.results[i].correct), skip: !!(cur.results[i] && cur.results[i].skip) })).filter((r) => !r.skip);
    run.hist.push({ kc: it.kc, seed: it.seed, inputs: cur.inputs, cat: it.cat, ok, credit, chips: cur.chips, delta: delta + refund + outcome.bounty, bounty: outcome.bounty, pts, max: it.points, trap: trap && trap.id, revealed, ms: Math.round(cur.ms || 0), prompt: it.prompt, solution: it.solution, surface: it.surface, gauntlet: !!cur.spec.gauntlet, nemesis: cur.spec.nemesis, retry: !!(cur.spec.retry || cur.spec.redeem), review,
      assisted: !!cur.assisted, delayed: !!ev.delayed, novel: !!ev.novel, gapH: ev.gapH || 0, redeemed: !!(unaided && cur.spec.redeem) });
    run.recent.push(it.kc); run.cats.push(it.cat);
    return { outcome, overlays, delta: delta + outcome.bounty, refund, trap, ok, review };
  }

  function resolve(revealed) {
    const run = UI.run, cur = run.cur, it = cur.item;
    if (run.mode === 'boss') { sealMock(); return; } // mock exams are graded only at the end (also rescues a mock saved mid-self-mark by an older version)
    if (cur.spec.gauntlet && run.gauntlet) { sealGauntlet(revealed); return; }
    stopClock(cur);
    if (it.note) { const n = S().fromNotes = S().fromNotes || { asked: 0, bad: 0 }; n.asked++; UI.undo = { at: run.started + ':' + run.index, s: JSON.stringify(S()), run: JSON.stringify(run) }; }
    const g = gradeAndRecord(run, cur, revealed);
    const { outcome, refund, trap, ok } = g;
    const overlays = g.overlays.filter((o) => o.kind !== 'spawn'); // a birth is told inside the verdict: nothing may cover the line you got wrong
    // Get it wrong → it comes back later this run (successive relearning). Confident errors win chips back.
    if (run.mode === 'descent') M.descent.after(run, cur, outcome);
    if (!ok && !/^(drill|check|descent)$/.test(run.mode)) {
      run.later = run.later || [];
      if (!revealed && outcome.delta < 0 && (cur.chips === 3 || (cur.chips === 2 && trap))) {
        const refundAmt = Math.abs(outcome.delta) * 0.7; // the bet's loss only, not a nemesis's theft
        outcome.hyper = refundAmt;
        run.later.push({ kc: it.kc, redeem: { refund: refundAmt, chips: 0 }, at: run.index + 3 });
      } else if (!cur.spec.retry && !cur.spec.redeem) {
        outcome.retry = true;
        run.later.push({ kc: it.kc, retry: true, at: run.index + 4 });
      }
    }
    cur.outcome = outcome; cur.relit = M.relight.forMiss(cur);
    M.save();
    cur.phase = 'fb';
    saveRun();
    resolveFx(cur, outcome, overlays, revealed, ok, trap, refund);
  }
  // "Bad question": it leaves for good, and everything it did to you is undone: the lamp, the bet, the memory of the skill.
  const undoFor = (cur) => !!(UI.undo && UI.run && UI.undo.at === UI.run.started + ':' + UI.run.index);
  async function leaveOut() {
    const n = UI.run.cur.item.note, course = UI.run.course; if (UI.run.cur.phase === 'fb' && undoFor(UI.run.cur)) { M.importJSON(UI.undo.s); UI.run = wake(JSON.parse(UI.undo.run)); }
    UI.undo = null; const run = UI.run, st = S().fromNotes = S().fromNotes || { asked: 1, bad: 0 }; st.bad++; M.save();
    await M.shelf.setState(course, n.u, [n.k], 'off', true); toast('Taken out. It cost you nothing.', 2600); M.sfx('ui');
    if (!M.packs[course]) { UI.run = null; saveRun(); go('home'); return; }
    const has = (kc) => !!M.getKC(kc); run.queue = run.queue.filter((x) => has(x.kc)); run.later = (run.later || []).filter((x) => has(x.kc)); run.recent = run.recent.filter(has); run.hist = run.hist.filter((x) => has(x.kc));
    if (run.d) { M.descent.mend(run); if (run.cur.spec.match) M.descent.strike(run); if (M.descent.next(run) === 'end') { finishRun(); return; } if (run.queue.length) nextEncounter(); }
    else if ((run.mode === 'drill' && ((run.filterKc && !has(run.filterKc)) || (run.filterTopic && !M.packs[course].kcs.some((k) => k.topic === run.filterTopic)))) || (/^(check|purge)$/.test(run.mode) && !run.queue.length)) { if (run.hist.length) finishRun(); else { UI.run = null; saveRun(); go('home'); } return; } else nextEncounter();
    UI.lastKey = null; saveRun(); render(); scrollTo({ top: 0 }); focusFirst();
  }
  // ---------- mock exam: sealed answers, graded only after pencils-down ----------
  function sealMock() {
    const run = UI.run, cur = run.cur;
    run.sealed = run.sealed || [];
    run.sealed.push({ item: cur.item, spec: cur.spec, chips: cur.chips || 1, inputs: cur.inputs, assisted: false, ms: stopClock(cur) });
    advanceIndex();
    if (run.index >= run.target) { startMarking('done'); return; }
    nextEncounter(); saveRun(); render(); scrollTo({ top: 0 }); focusFirst();
  }
  function startMarking(why) {
    const run = UI.run; if (!run || run.mode !== 'boss' || run.marking) return;
    run.sealed = run.sealed || [];
    // Anything not handed in scores zero, like a real exam.
    const left = [];
    if (run.cur && run.cur.phase !== 'mark' && run.sealed.length < run.target) left.push(run.cur.item);
    run.queue.forEach((sp) => { try { left.push(M.makeItem(sp.kc)); } catch (e) { /* ignore */ } });
    run.queue = [];
    M.weighMock(pack(run.course), run.sealed.map((c) => c.item).concat(left)); // points follow the exam's blueprint, 100 in all
    run.unanswered = left.map((it) => ({ kc: it.kc, cat: it.cat, points: it.points, prompt: it.prompt, solution: it.solution }));
    run.marking = why || 'done';
    run.cur = { phase: 'mark', item: null, spec: {}, inputs: [] };
    const needsMarking = run.sealed.some((c) => c.item.steps.some((st) => st.kind === 'text' || st.kind === 'tf'));
    if (!needsMarking) { scoreMock(); return; }
    saveRun(); UI.screen = 'run'; render(); scrollTo({ top: 0 });
    if (why === 'time') { M.sfx('chime'); toast('Time. Pencils down.', 2400); }
  }
  function ideaList(s, inp, attrs) {
    return '<div class="ideas">' + s.ideas.map((idea, k) => {
      const mention = M.ideaMentioned(inp.value, idea);
      const ticked = inp.ticks && inp.ticks[k];
      const flag = ticked && mention === false ? '<span class="flag">⚠ Your answer doesn’t use the expected wording. Sure you covered it?</span>' : '';
      return '<label class="idea ' + (mention ? 'has' : '') + '"><input type="checkbox" ' + attrs + ' data-step="' + s._i + '" data-k="' + k + '" ' + (ticked ? 'checked' : '') + '><span>' + esc(idea.text) + flag + '</span></label>';
    }).join('') + '</div>';
  }
  // Every sealed written answer with its key ideas. Used by mock exams and gauntlets.
  const sealedNow = () => (UI.run.marking ? UI.run.sealed : UI.run.gauntlet.sealed);
  function markList(list) {
    let h = '';
    list.forEach((c, si) => {
      if (!selfMarked(c)) return;
      h += '<div class="stepres"><div class="dim" style="font-size:14px;margin-bottom:6px"><b>' + (si + 1) + '.</b> ' + c.item.prompt + '</div>';
      c.item.steps.forEach((st, i) => {
        const inp = c.inputs[i] || (c.inputs[i] = {});
        if (st.kind === 'text') {
          if (!inp.ticks) inp.ticks = st.ideas.map(() => false);
          h += '<div class="you">You wrote: ' + esc(inp.value || '—') + '</div><div class="needline muted">Full credit: any <b>' + (st.need || Math.max(1, Math.ceil(st.ideas.length * 0.6))) + ' of ' + st.ideas.length + '</b> ideas.</div>' + ideaList(Object.assign({ _i: i }, st), inp, 'data-act="mtick" data-s="' + si + '"') + '<div class="model">' + esc(st.model) + '</div>';
        } else if (st.kind === 'tf') {
          h += '<div class="you">You: ' + youText(st, inp) + '</div><div class="model"><b>Key: ' + tfl(st, st.answer) + '.</b> ' + st.reason + '</div><label class="idea"><input type="checkbox" data-act="mreason" data-s="' + si + '" data-step="' + i + '" ' + (inp.reasonOk ? 'checked' : '') + '><span>My reason makes the same point (or gives a valid counterexample).</span></label>';
        }
      });
      h += '</div>';
    });
    return h;
  }
  function renderMarking() {
    const run = UI.run;
    let h = '<article class="card enc"><div class="kicker">' + (run.marking === 'time' ? 'Time is up' : 'Pencils down') + ' · self-marking</div><h2 style="margin:6px 0 8px">Mark your written answers</h2>' +
      '<p class="muted" style="font-size:13.5px;margin:0 0 12px">Numbers are graded automatically. For each written answer, tick only the ideas you actually wrote. A ⚠ appears when your wording does not back a tick. Nothing is scored until you press Score exam.</p>';
    h += markList(run.sealed);
    h += '<div class="foot"><button class="btn primary" data-act="mscore">Score exam</button></div></article>';
    return h;
  }
  function scoreMock() {
    const run = UI.run;
    (run.sealed || []).forEach((c) => gradeAndRecord(run, { item: c.item, spec: c.spec || {}, chips: c.chips, inputs: c.inputs, assisted: false, ms: c.ms }, false));
    (run.unanswered || []).forEach((u) => run.hist.push({ kc: u.kc, cat: u.cat, ok: false, chips: 0, delta: 0, pts: 0, max: u.points, revealed: true, skipped: true, prompt: u.prompt, solution: u.solution, review: [] }));
    M.save();
    finishRun();
  }

  // What a reveal has planned. One key or click brings it all forward to now, and does nothing else (js/act.js: the sketch that runs).
  let plan = null;
  function later(ms, f) { const p = plan, x = { ms, f }; x.id = setTimeout(() => { x.f = null; f(); }, ms); if (p) p.l.push(x); }
  function hurry(e) {
    const p = plan; if (!p) return; if (!UI.run || UI.run.cur !== p.cur) { endPlan(); return; } /* you are somewhere else by now: this key is not ours */ if (e) { if (e.type === 'keydown' && /^(Shift|Control|Alt|Meta|Tab|CapsLock)$/.test(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; }
    const gone = performance.now() - p.t, cut = Math.max(0, p.lag - gone); endPlan(); M.act.hurry(); const fb = $('.fb'); if (fb) { fb.style.setProperty('--lag', '0s'); fb.style.setProperty('--off', '0s'); fb.style.setProperty('--step', '0s'); fb.classList.add('hurried'); }
    p.l.forEach((x) => { if (!x.f) return; clearTimeout(x.id); setTimeout(x.f, Math.max(0, x.ms - gone - cut)); });
  }
  // The wait between the bet and the verdict belongs to the sketch and the rule. Everything else that knows the result (points, lamps, the Warden's
  // strength, the solution, the light in the room, the music) stays as it was until then.
  let olds = null;
  function hush(keep, tall) { // keep: the bar and the Warden's sign from before the answer. tall: the slate keeps its size too, a longer one would tell
    const enc = $('#enc'); if (enc && tall) enc.style.height = tall + 'px';
    document.body.classList.add('hushed'); olds = keep.map(([sel, old]) => { const now = $(sel); if (!now || !old) return null; const c = old.cloneNode(true); c.inert = true; c.setAttribute('aria-hidden', 'true'); c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); now.parentNode.insertBefore(c, now); now.style.display = 'none'; return [now, c]; }).filter(Boolean);
  }
  function unhush() {
    const old = olds; olds = null; (old || []).forEach(([now, c]) => { c.remove(); now.style.display = ''; }); if (!document.body.classList.contains('hushed')) return; const cur = UI.hush; UI.hush = null; const enc = $('#enc'); if (enc) enc.style.height = ''; const b = document.body; const rows = $('.steprows'), was = rows && rows.getBoundingClientRect().top; b.classList.remove('hushed'); b.classList.add('unhushed'); if (rows && M.motionOn()) { const d = was - rows.getBoundingClientRect().top; if (Math.abs(d) > 1) rows.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2, .8, .2, 1)' }); } setTimeout(() => b.classList.remove('unhushed'), 400);
    if (cur && UI.run && UI.run.cur === cur) {
      const g = $('.prompt .gap'); if (g) g.outerHTML = gapHtml(cur); // your word stood in the line until now
      const lag = cur.beat && cur.beat.lag; if (lag) cur.beat.lag = 0; cur.fbSeen = false; updateMood(); cur.fbSeen = true; if (lag) cur.beat.lag = lag; fbFocus(); }
  }
  function endPlan() { plan = null; unhush(); ['keydown', 'pointerdown'].forEach((e) => removeEventListener(e, hurry, true)); }

  // The reveal: each step resolves in turn (rising pips on the beat), then the verdict lands with its payout.
  // One clock for what you see and what you hear: while music plays, the lines resolve on its 16th notes and the verdict, the
  // chord and the ring of light land together on the grid. Without music the steps are 110 ms.
  function beat(n, least) { // least: how long the sketch or the rule needs before the verdict
    if (!M.motionOn()) return { on: false, off: 0, step: 0, lag: 0 };
    const A = M.audio, on = !!(A && A.musicPlaying && A.musicPlaying()), g = on ? A.gridMs(1) : 110, step = n * g <= 480 ? g : n * g <= 960 ? g / 2 : g / 4, off = (on ? A.untilGrid(1) : 0), more = Math.max(0, (least || 0) - off - n * step), wait = off + (on && more ? Math.ceil(more / g) * g : more);
    return { on, off: wait, step, lag: wait + n * step };
  }
  const beatCss = (b) => '--lag:' + ((b ? b.lag : 0) / 1000).toFixed(3) + 's;--off:' + ((b ? b.off : 0) / 1000).toFixed(3) + 's;--step:' + ((b && b.step ? b.step : 110) / 1000).toFixed(3) + 's';
  function resolveFx(cur, outcome, overlays, revealed, ok, trap, refund) {
    const big = cur.chips === 3, n = cur.item.steps.length, motion = M.motionOn(), runs = !revealed && M.act.runs(cur), bt = cur.beat = revealed ? null : beat(n, runs ? M.act.MS : cur.item.steps.some((s, i) => (s.kind === 'choice' || s.kind === 'tf') && cur.inputs[i].choice != null) ? 900 : cur.item.note || cur.item.steps.some((s, i) => M.act.margin(s, cur.inputs[i])) ? 700 : 0);
    const wait = !!bt && bt.lag > 500, keep = wait ? [['.hud', $('.hud')], ['.enc > .bossbar', $('.enc > .bossbar')]] : null, tall = wait && $('#enc') ? $('#enc').offsetHeight : 0; UI.hush = wait ? cur : null; document.body.classList.toggle('hushed', wait);
    render(); if (wait) hush(keep, tall); cur.fbSeen = true; // later re-renders (plan check, error tag) do not replay the reveal
    const lag = bt ? bt.lag : 0; if (bt) M.scene.hold(lag + 40); let land = null; // where the sketch ended : the light goes out from there
    if (wait) { plan = { t: performance.now(), lag, l: [], cur }; const p = plan; ['keydown', 'pointerdown'].forEach((e) => addEventListener(e, hurry, true)); G.setTimeout(() => { if (plan === p) endPlan(); }, lag); } const setTimeout = (f, ms) => later(ms, f);
    document.body.style.setProperty('--wait', (lag / 1000).toFixed(3) + 's');
    if (wait) $$('.fb .opts.walk').forEach((o) => { // slower and slower, and it stops on the right one
      const l = [...o.children], n = l.length, m = n * (n > 2 ? 1 : 2) + +o.dataset.t + 1;
      for (let j = 0; j < m; j++) setTimeout(() => { l.forEach((x, k) => x.classList.toggle('walked', k === j % n)); M.sfx('hover', j % n); }, lag * (1 - Math.pow(1 - (j + 1) / m, 0.62)) - 8);
    });
    if (runs) M.act.run(cur, 'you', Math.max(300, lag - 20), (q) => { land = q; });
    if (outcome.lamp && motion) setTimeout(emberDown, lag + 620);
    if (M.audio && M.audio.setStreak) { let k = 0; const h = UI.run.hist; for (let i = h.length - 1; i >= 0 && h[i].ok; i--) if (!h[i].gauntlet) k++; M.audio.setStreak(ok ? Math.max(0, k - 1) : 0); }
    if (lag) (cur.results || []).forEach((r, i) => { if (r.correct || r.ecf) setTimeout(() => { M.sfx('pip', i); }, bt.off + i * bt.step); });
    if (outcome.lamp) setTimeout(() => M.sfx('lampout'), lag + 220);
    if (bt && lag > 200) M.sfx('hold', lag / 1000);
    { const w = cur.spec.warden && UI.run.d && UI.run.d.warden; if (w && !revealed) { setTimeout(() => M.sfx(w.last ? (w.hp <= 0 ? 'defeat' : 'strike') : 'loom'), lag + 170); if (w.last) setTimeout(() => { const q = $('.enc > .bossbar .hp i.x, .enc > .bossbar .hp i.half'); if (q) { q.classList.add('broke'); const r = q.getBoundingClientRect(); M.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 12, spread: 58, colors: ['#ff4d70', '#ffd0d8', '#a3143a'] }); } }, lag + 210); } } // a shard of him breaks off
    setTimeout(() => {
      if (revealed) return; const v = $('.fb .verdict'); if (!v) return; const r = v.getBoundingClientRect();
      if (ok) M.scene.pulse(land ? land.x : r.left + Math.min(120, r.width / 2), land ? land.y : r.top + r.height / 2, 0.55 + 0.4 * (cur.chips || 1)); else if (outcome.credit < 0.5) M.scene.snuff(big ? 0.75 : 0.45);
    }, lag);
    setTimeout(() => M.sfx(revealed ? 'reveal' : ok ? (big ? 'win3' : 'win') : big || trap ? 'lose3' : 'lose', cur.chips), Math.max(0, lag - (bt && bt.on ? 45 : 0))); // a little early: the sound itself then waits for the same grid point
    const fbEl = $('.fb'); let settle = 0;
    if (fbEl) {
      const r = fbEl.getBoundingClientRect();
      if (r.top > innerHeight * 0.55) { scrollBy({ top: r.top - Math.max(150, innerHeight * 0.22), behavior: motion ? 'smooth' : 'auto' }); settle = 420; }
    }
    const total = outcome.delta + refund + (outcome.bounty || 0);
    if (!revealed) setTimeout(() => flyDelta((total >= 0 ? '+' : '') + Math.round(total), total >= 0 ? 'delta pos' : 'delta neg'), settle + lag + 150);
    setTimeout(() => {
      const vh = $('.fb .verdict h2');
      if (vh && !revealed) {
        const r = vh.getBoundingClientRect();
        if (land) M.burst(land.x, land.y - 4, ok ? { n: 6 + 3 * (cur.chips || 1), spread: 46, colors: ['var(--amber)', '#ffe2ab', '#ff9a3c'] } : { n: 7, spread: 26, colors: ['#ece5d6', '#a79f91', '#6f6a61'] }); // light where it lands, or only chalk dust
        if (ok) {
          M.burst(r.left + Math.min(r.width, 160) / 2, r.top + r.height / 2, { n: 5 + 5 * (cur.chips || 1), spread: 50 + 26 * (cur.chips || 1), colors: ['var(--amber)', '#ffe2ab', '#ff9a3c'] }); // sparks from the lantern. The light through the room is js/scene.js
        } else if (M.scene.staged()) { /* the light goes out: that is loud enough */ } else if (big || trap) M.flash('loss');
      }
      if (!ok && !revealed && (big || trap) && motion) { const e = $('#enc'); if (e) { e.classList.add('shake'); } }
      (outcome.hits || []).forEach((h, i) => { if (h.event === 'wound') setTimeout(() => { M.sfx('wound'); const el = $('.hp i.break') || $('.hit .hp i.break'); if (el) { const q = el.getBoundingClientRect(); M.burst(q.left + q.width / 2, q.top + q.height / 2, { n: 10, spread: 40, colors: ['#ff3d68', 'var(--amber)', '#fff'] }); } }, 380 + i * 300); });
      if (outcome.stolen || outcome.born) setTimeout(() => M.sfx('spawn'), 420);
    }, lag);
    if (overlays.length) setTimeout(() => overlays.forEach(showOverlay), 350 + lag);
    fbFocus();
  }
  // The light you lost runs down the path to the Warden, and his eye opens. That is the rule of a dive, as a picture.
  function emberDown() {
    const a = $('.lamps i.dying') || $$('.lamps i:not(.on)')[0], b = $('.dstrip .boss'); if (!a || !b || !UI.run || !UI.run.d || UI.run.d.warden) return;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), e = document.createElement('i'); e.className = 'ember'; e.setAttribute('aria-hidden', 'true');
    e.style.cssText = 'left:' + (p.left + p.width / 2) + 'px;top:' + (p.top + p.height / 2) + 'px;--dx:' + (q.left + q.width / 2 - p.left - p.width / 2).toFixed(0) + 'px;--dy:' + (q.top + q.height / 2 - p.top - p.height / 2).toFixed(0) + 'px';
    document.body.appendChild(e); setTimeout(() => { e.remove(); b.classList.add('wakes'); setTimeout(() => b.classList.remove('wakes'), 1400); }, 720);
  }
  // After a verdict: the dark line if there is one, else the way on.
  function fbFocus() { const c = UI.run && UI.run.cur, nb = c && c.phase === 'fb' && M.relight.open(c.relit) ? $('#relight') : $('#nextbtn'); if (nb) nb.focus({ preventScroll: true }); }
  // The dark line is lit: the lines after it follow on the beat, a note each, and the light comes back into the room.
  function lightLine(st) {
    const run = UI.run, n = $$('.relight .after').length, el = $('.relight .relit'), bt = beat(0);
    if (!st.shown) { run.xpLog = run.xpLog || { wound: 0, defeat: 0, tag: 0 }; run.xpLog.relit = (run.xpLog.relit || 0) + 1; }
    const box = $('.relight'); if (box) box.style.cssText = beatCss(bt) + ';--step:' + (((bt.on ? 2 : 1) * (bt.step || 0)) / 1000).toFixed(3) + 's';
    if (st.shown) M.sfx('reveal'); else for (let i = 0; i <= n; i++) setTimeout(() => M.sfx('line', i), bt.off + i * (bt.on ? 2 : 1) * bt.step);
    if (run.cur && run.cur.phase === 'fb') M.act.run(run.cur, 'lit', M.act.MS, (q, good) => { if (q && !st.shown) { M.scene.pulse(q.x, q.y, 0.7); M.burst(q.x, q.y, { n: 9, spread: 44, colors: ['var(--amber)', '#ffe2ab', '#ff9a3c'] }); } }); // and the sketch runs again, with the right number
    if (el && !st.shown) { const r = el.getBoundingClientRect(); setTimeout(() => M.scene.pulse(r.left + 60, r.top + r.height / 2, 0.8), bt.off); }
    const nb = $('#nextbtn'); if (nb) nb.focus({ preventScroll: true });
  }
  function advanceIndex() { UI.run.index++; }

  // Nemesis overlays go through one queue: events of the same kind that arrive together share one card
  // (every creature in a row), and the next card or an ambush entrance waits until the open one closes.
  const OVQ = [];
  let ovTimer = null;
  function showOverlay(o) {
    if (o && !OVQ.some((x) => x.n.key === o.n.key && x.kind === o.kind)) OVQ.push(o);
    // wait one tick so every event from the same answer lands in the same card
    if (!document.querySelector('.spawn') && !ovTimer) ovTimer = setTimeout(() => { ovTimer = null; if (!document.querySelector('.spawn')) drainOverlays(); }, 0);
  }
  M.showOverlay = showOverlay;
  M.overlayBusy = () => !!document.querySelector('.spawn') || OVQ.length > 0;
  function drainOverlays() {
    setTimeout(() => M.dress(document), 0);
    if (!OVQ.length) { const k = UI.pendingEntrance; UI.pendingEntrance = null; if (k && UI.screen === 'run' && UI.run && UI.run.cur && UI.run.cur.spec.nemesis === k && UI.run.cur.phase === 'answer') bossEntrance(k); else fbFocus(); return; }
    const kind = OVQ[0].kind, batch = [];
    for (let i = 0; i < OVQ.length;) { if (OVQ[i].kind === kind) batch.push(OVQ.splice(i, 1)[0]); else i++; }
    const defeat = kind === 'defeat', many = batch.length > 1;
    const ms = batch.map((o) => M.getMisc(o.n.course, o.n.id) || { name: o.n.id, tell: '' });
    const bounty = batch.reduce((s, o) => s + (o.bounty || 0), 0);
    const size = many ? Math.max(90, Math.floor(300 / batch.length)) : 170;
    const el = document.createElement('div');
    el.className = 'spawn' + (defeat ? ' defeat' : '') + (many ? ' many' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const title = defeat ? (many ? batch.length + ' nemeses defeated' : 'Nemesis defeated') : many ? batch.length + ' nemeses are born' : batch[0].n.reborn ? 'A nemesis returns' : 'A nemesis is born';
    // A defeat is one beat: a single strike, the mask splits along it, the halves fall away, the cold mask is left as a trophy.
    // A birth summons the creature.
    const sigArt = (o) => defeat ? '<span class="kill-live a">' + M.creature(o.n.key, size, { state: 'wounded' }) + '</span><span class="kill-live b" aria-hidden="true">' + M.creature(o.n.key, size, { state: 'wounded' }) + '</span><span class="kill-slash" aria-hidden="true"></span><span class="kill-trophy">' + M.creature(o.n.key, size, { state: 'dead' }) + '</span>'
      : M.creature(o.n.key, size, { state: 'full' });
    el.innerHTML = '<div class="box"><div class="sigs">' + batch.map((o, i) => '<div class="sig' + (defeat ? ' kill' : '') + '" style="--i:' + i + ';width:' + size + 'px;height:' + size + 'px"><span class="rings" aria-hidden="true"><i></i><i></i><i></i></span>' + sigArt(o) + '</div>').join('') + '</div><div class="k">' + title + '</div>' +
      (many ? '<div class="ov-list">' + ms.map((m) => '<div><b>' + esc(m.name) + '</b>' + (defeat ? '' : '<span>' + esc(m.tell) + '</span>') + '</div>').join('') + '</div><p>' + (defeat ? 'Two wins each, spread out. Each will try once more in a week, unannounced.' + (bounty ? ' <b style="color:var(--amber)">+' + bounty + ' bounty</b>' : '') : 'Each returns in 3 hours, in a new disguise.') + '</p>'
        : '<h2>' + esc(ms[0].name) + '</h2><p>' + (defeat ? 'Two wins, spread out. In a week it will try once more, unannounced.' + (bounty ? ' <b style="color:var(--amber)">+' + bounty + ' bounty</b>' : '') : esc(ms[0].tell) + ' It will return in 3 hours, in a new disguise.') + '</p>') +
      '<button class="btn ' + (defeat ? 'course' : 'primary') + '" data-act="closeov" style="margin-top:12px">' + (defeat ? 'Onward' : many ? 'Bring them on' : 'I’ll be ready') + '</button></div>';
    document.body.appendChild(el);
    M.sfx(defeat ? 'defeat' : 'spawn');
    el.querySelector('button').focus();
    if (defeat) $$('.sig', el).forEach((sg, i) => setTimeout(() => { if (!el.isConnected) return; const r = sg.getBoundingClientRect(), col = M.art.color(batch[i].n.key); M.burst(r.left + r.width / 2, r.top + r.height / 2, { n: Math.round(26 / batch.length) + 8, spread: 140, colors: [col, col, '#ffffff', 'var(--ok)'], ring: true }); }, 420 + i * 140));
    else if (M.motionOn()) setTimeout(() => { if (el.isConnected) { el.classList.add('quake'); } }, 1000);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-act="closeov"]') || e.target === el) { el.remove(); setTimeout(drainOverlays, OVQ.length ? 220 : 0); } });
  }

  // An ambush announces itself: a short, skippable entrance (any key or click), then the fight.
  function bossEntrance(key) {
    const n = M.state().nemeses[key]; if (!n) return;
    const m = M.getMisc(n.course, n.id) || { name: n.id };
    if (M.scene.staged()) { M.sfx('loom'); return; } // it rises behind the slate in front of you: no card needs to say so
    M.sfx('spawn'); if (M.scene) M.scene.kick('spawn');
    if (!M.motionOn()) return;
    const el = document.createElement('div'); el.className = 'bossin'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="bi-box">' + M.creature(n.key, 130, { state: M.creatureState(n) }) + '<div class="bi-k">Ambush</div><div class="bi-name">' + esc(m.name) + '</div><div class="hp bi-hp">' + Array.from({ length: n.maxHp }, (_, i) => '<i class="' + (i < n.hp ? '' : 'x') + '"></i>').join('') + '</div></div>';
    document.body.appendChild(el);
    const done = (e) => { if (e && e.type === 'keydown') { e.stopPropagation(); e.preventDefault(); } if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 260); removeEventListener('keydown', done, true); removeEventListener('pointerdown', done, true); };
    addEventListener('keydown', done, true); addEventListener('pointerdown', done, true);
    setTimeout(done, 950);
  }
  function proceed() { if (plan) endPlan();
    const run = UI.run;
    tickClock(); { const l = (S().times || {})[run.course], e = l && l[l.length - 1]; if (e && run.cur.rev && e.k === run.cur.item.kc && run.cur.ms) e.r = Math.round(run.cur.rev / 1000); }
    if (run.mode === 'descent') { advanceIndex(); if (M.descent.next(run) === 'end') { finishRun(); return; } if (run.queue.length) nextEncounter(); saveRun(); render(); scrollTo({ top: 0 }); focusFirst(); return; }
    if (run.index + 1 >= run.target && !run.queue.length) { advanceIndex(); finishRun(); return; }
    advanceIndex();
    nextEncounter(); saveRun(); render(); scrollTo({ top: 0, behavior: 'smooth' });
    focusFirst();
  }
  // A number to type: the caret is in its box already. Else focus rests on the problem, so A to D work at once. Never on a bet.
  function focusFirst() { setTimeout(() => { const c = UI.screen === 'run' && UI.run && UI.run.cur, s = c && c.phase === 'answer' && c.item && c.item.steps[0], b = (s && !/^(choice|tf|text)$/.test(s.kind) && $('#in0')) || $('#enc') || $('#nextbtn'); if (b && !document.querySelector('.spawn') && !document.querySelector('.modal')) b.focus({ preventScroll: true }); }, 30); }

  function finishRun() {
    const run = UI.run;
    run.ended = Date.now(); if (run.d) M.descent.finish(run);
    const summary = { t: run.started, end: run.ended, course: run.course, mode: run.mode, n: run.hist.length, ok: run.hist.filter((h) => h.ok).length, insight: Math.round(run.insight), won: !!(run.d && run.d.end === 'won'), pts: run.hist.reduce((s, h) => s + h.pts, 0), max: run.hist.reduce((s, h) => s + h.max, 0), active: run.hist.reduce((s, h) => s + (h.ms || 0), 0), brier: M.brier(run.hist.filter((h) => !h.revealed && h.chips).map((h) => ({ chips: h.chips || 1, ok: h.credit || 0 }))) };
    if (run.mode === 'drill' && run.filterTopic) summary.topic = run.filterTopic;
    S().runs.push(summary);
    if (run.mode !== 'drill' && summary.end - summary.t >= 20 * 60000) S().rest = { course: run.course, until: summary.end + REST_MS };
    const ledger = M.progress.settle(run, summary);
    M.save();
    const up = !!run.d && run.hist.length > 0 && M.trip.can(); if (up) M.scene.away = true;
    UI.debrief = { run, summary, ledger, fresh: true, beat: run.d && M.motionOn() ? 0 : 3 };
    UI.run = null; saveRun(); M.safe.finished();
    UI.screen = 'debrief'; render(); scrollTo({ top: 0 }); const d = UI.debrief, ring = () => M.sfx(run.d && run.d.end === 'won' ? 'beacon' : 'debrief');
    if (!run.d) { setTimeout(ring, 120); return; }
    if (d.beat === 3) { ring(); return; }
    if (up) M.trip.up({ course: run.course, topic: run.d.topic, depth: M.descent.depth(run.d), won: run.d.end === 'won', dark: run.d.end === 'dark', ups: ledger.ups.map((u) => ({ kc: u.kc, from: M.progress.tileName(u.from), to: M.progress.tileName(u.to) })), done: (skipped) => surface(d, ring, skipped) }); else surface(d, ring, false);
  }
  // You are out. The star of this dive lights, then the words come, then the numbers. Each beat is one step of data-beat (css/stage.css).
  function surface(d, ring, quick) {
    if (UI.debrief !== d || UI.screen !== 'debrief') return; const box = $('.db-night'), to = (b) => { d.beat = b; const x = $('.db-night'); if (x) x.dataset.beat = b; const w = $('.db-world'); if (w) w.dataset.beat = b; };
    const star = $('.db-night .born'), n = $('.stars-n b[data-from]'), light = () => { ring(); to(1); if (n) { const k = S().runs.filter((x) => x.n > 0).length; n.textContent = k; n.nextSibling.textContent = k === 1 ? ' star' : ' stars'; n.parentNode.classList.add('up'); } if (star) { const r = star.getBoundingClientRect(); M.burst(r.left, r.top, { n: d.run.d.end === 'won' ? 16 : 8, spread: d.run.d.end === 'won' ? 90 : 46, colors: ['#ffe2ab', '#fff', 'var(--amber)'] }); } };
    const numbers = () => { if (UI.debrief !== d || d.beat === 3) return; to(3); clearTimeout(d.t1); clearTimeout(d.t2); playLedger(); }; d.hurry = () => { if (d.beat < 1) { d.hush = true; light(); } to(2); numbers(); };
    if (quick || !star || !box) { light(); to(2); d.t2 = setTimeout(numbers, quick ? 250 : 700); return; }
    // a spark of your lantern goes up to where the star will be
    const f = $('.db-night .ln-f').getBoundingClientRect(), q = star.getBoundingClientRect(), e = document.createElement('i'); e.className = 'spark'; e.setAttribute('aria-hidden', 'true'); const x0 = f.left + f.width / 2, y0 = f.top + f.height / 2, dx = q.left - x0, dy = q.top - y0;
    e.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px'; document.body.appendChild(e); M.sfx('spark'); e.animate([{ transform: 'translate(0,0) scale(1.5)', opacity: 0 }, { transform: 'translate(' + dx * 0.16 + 'px,' + dy * 0.42 + 'px) scale(1.15)', opacity: 1, offset: 0.4 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.5)', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.3,.1,.3,1)' }).onfinish = () => { e.remove(); if (d.beat < 1 && !d.hush) light(); };
    d.t1 = setTimeout(() => { if (d.beat < 2) to(2); }, 1250); d.t2 = setTimeout(numbers, 1900);
  }

  // ---------- DEBRIEF ----------
  function calibSvg(rows) {
    if (!rows.some((x) => x.n)) return '<p class="muted">No bets yet. After a few, this shows how well your light matches what you know.</p>';
    const W = 300, H = 180, L = 36, B = 28, T = 10, R = 10;
    const x = (i) => L + 42 + i * ((W - L - R - 84) / 2);
    const y = (v) => T + (1 - v) * (H - T - B);
    let g = '<line class="axis" x1="' + L + '" y1="' + y(0) + '" x2="' + (W - R) + '" y2="' + y(0) + '"/><line class="axis" x1="' + L + '" y1="' + y(0) + '" x2="' + L + '" y2="' + y(1) + '"/>';
    [0, 0.5, 1].forEach((v) => { g += '<text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + Math.round(v * 100) + '%</text>'; });
    rows.forEach((r, i) => {
      const bw = 34;
      if (r.acc != null) g += '<rect class="bar" x="' + (x(i) - bw / 2) + '" y="' + y(r.acc) + '" width="' + bw + '" height="' + (y(0) - y(r.acc)) + '" rx="4" opacity=".85"/>';
      const C = M.CHIPS[r.chips];
      g += '<rect class="band" x="' + (x(i) - bw / 2 - 6) + '" width="' + (bw + 12) + '" y="' + y(C.hi) + '" height="' + (y(C.lo) - y(C.hi)) + '" rx="3"/>';
      g += '<text x="' + x(i) + '" y="' + (H - 10) + '" text-anchor="middle">' + M.CHIPS[r.chips].name + ' (' + r.n + ')</text>';
    });
    return '<svg class="calib" viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>';
  }
  // Offer more of what you just did, under its own name. A drill offers the same drill; a run is a labelled switch.
  function again(run, p, main) {
    const b = (cls, attrs, t) => '<button class="btn ' + cls + '" ' + attrs + '>' + esc(t) + '</button>', first = main ? 'primary" id="nextbtn' : '';
    if (run.mode === 'drill') return b(first, run.filterTopic ? 'data-act="drill" data-course="' + p.id + '" data-topic="' + esc(run.filterTopic) + '"' : 'data-act="drill" data-kc="' + run.filterKc + '"', 'Same drill again') + b(main ? 'ghost' : '', 'data-act="start" data-mode="run"', 'Switch to a ' + p.code + ' run');
    if (run.mode === 'check') { const left = M.courseReadiness(p.id).left; return (left ? b(first, 'data-act="start" data-mode="check"', 'Check ' + Math.min(left, 12) + ' more') : '') + b(left ? '' : first, 'data-act="start" data-mode="run"', 'Switch to a ' + p.code + ' run'); }
    if (run.mode === 'descent') return b(first, 'data-act="start" data-mode="descent" data-course="' + p.id + '"', 'Dive again');
    if (run.mode === 'boss') return b(first, 'data-act="start" data-mode="boss"', 'Another mock exam') + b(main ? 'ghost' : '', 'data-act="start" data-mode="run"', 'Switch to a ' + p.code + ' run');
    return b(first, 'data-act="start" data-mode="run"', 'Another ' + p.code + ' run');
  }
  function renderDebrief() {
    const d = UI.debrief; if (!d) return renderHome();
    const { run, summary } = d; setHue(run.course);
    const L = d.ledger || { lines: [], ups: [], feats: [], unlocks: [], total: 0, before: 0, after: 0, rankBefore: M.progress.rankOf(0), rankAfter: M.progress.rankOf(0) };
    const p = pack(run.course);
    const mins = Math.round((summary.end - summary.t) / 60000);
    const bets = run.hist.filter((h) => !h.revealed && h.chips).map((h) => ({ chips: h.chips || 1, ok: h.credit || 0 }));
    const status = M.courseStatus(run.course), over = M.termOver();
    const cal = M.calibrationTable(bets);
    const allB = M.brier(S().bets.filter((b) => b.course === run.course));
    const touched = Array.from(new Set(run.hist.map((h) => h.kc)));
    const now = Date.now();
    const changes = touched.map((id) => ({ id, a: run.before[id] || 0, first: !run.before[id], b: M.mastery(id, now), st: M.tileState(id, now) })).sort((x, y) => (y.b - y.a) - (x.b - x.a));
    const traps = run.hist.filter((h) => h.trap);
    const rd = M.courseReadiness(run.course, now);
    const active = M.activeNemeses(run.course);
    const nextDue = active.length ? Math.min(...active.map((n) => n.due)) : null;
    const overconf = cal[2].n >= 2 && cal[2].acc != null && cal[2].acc < 0.8;
    const underconf = cal[0].n >= 3 && cal[0].acc != null && cal[0].acc > 0.8;
    let advice = run.mode === 'drill' || run.mode === 'check' ? '' : mins >= 22 ? 'Good stopping point. Take a real break: spacing works only if there is space.' : 'Short run. Another one now is fine; mixing in a different course is better.';
    if (overconf) advice = 'Your “Certain” bets earned ' + Math.round(cal[2].acc * 100) + '% of the credit. Certain should mean 80% or more. Slow down on the step you skip.';
    else if (underconf) advice = 'Your hunches earned ' + Math.round(cal[0].acc * 100) + '% of the credit. You know more than you bet: try Sure.';
    const anim = d.fresh && M.motionOn();
    const P = M.progress, rb = L.rankBefore, ra = L.rankAfter, promoted = ra.i > rb.i;
    // headline: the single best thing that happened
    const proven = L.ups.filter((u) => u.to === 4).length, solid = L.ups.filter((u) => u.to === 3).length;
    const slain = L.lines.find((l) => l.k === 'defeat');
    const highlights = [];
    if (slain) highlights.push(['nem', slain.n + ' nemes' + (slain.n > 1 ? 'es' : 'is') + ' defeated']);
    if (proven) highlights.push(['ok', proven + ' skill' + (proven > 1 ? 's' : '') + ' proven']);
    if (solid) highlights.push(['c', solid + ' skill' + (solid > 1 ? 's' : '') + ' now solid']);
    if (run.sweeps) highlights.push(['amber', 'Gauntlet swept']);
    if (L.insBest && L.insBest.isNew && L.insBest.prev != null) highlights.push(['ok', 'New Insight best: ' + L.insBest.v + ' (was ' + L.insBest.prev + ')']);
    L.feats.forEach((f) => highlights.push(['amber', 'Feat: ' + f.name])); if (run.d && run.d.newLens) highlights.push(['amber', 'New lens: ' + M.descent.LENSES[run.d.newLens].name]);
    const sub = run.mode === 'boss' ? Math.round((summary.pts / Math.max(1, summary.max)) * 100) + '% of exam points · ' + summary.ok + '/' + summary.n + ' correct · ' + mins + ' min'
      : summary.ok + '/' + summary.n + ' correct · ' + mins + ' min · Insight ' + summary.insight;
    const nx = coachPlan(now)[0], same = !!(run.d && nx && nx.id === run.course && nx.mode === 'descent'); // the advice is what you just did: say it once
    const tagX = run.d ? 'div' : 'h1'; // a dive already has its headline
    // After a dive you stand on the campus again: the sky holds your stars, the windows are your rank, and the numbers are cut into the ground.
    const stage = d.beat == null ? 3 : d.beat, low = run.d && M.descent.below(run.course);
    let h = (run.d ? '<div class="db-night" data-beat="' + stage + '">' + stars(d.fresh) + campus(anim ? rb.n : 0) + LANTERN + '<section class="db-hero">' : '<div class="db-top"><section class="db-hero">') + (run.d ? M.descent.debrief(run) : '<div class="kicker">' + ({ boss: 'Mock exam results', drill: 'Drill debrief', check: 'Check results', purge: 'Last call debrief' }[run.mode] || 'Run debrief') + ', ' + p.code + '</div>') +
      '<' + tagX + ' class="db-xp"><span id="xptotal" data-to="' + L.total + '">+' + (anim ? 0 : L.total) + '</span><span class="serif"> XP earned</span></' + tagX + '>' +
      '<div class="db-sub">' + esc(sub) + '</div>' +
      (highlights.length ? '<div class="db-hl">' + highlights.map(([c, t], i) => '<span class="chip ' + c + (anim ? ' pending' : '') + '" style="--i:' + i + '">' + esc(t) + '</span>').join('') + '</div>' : '') +
      '<div class="nextup" style="--h:' + (nx ? pack(nx.id).hue : p.hue) + '">' + (nx && !same ? '<div class="nx-pick">Next: <b>' + pack(nx.id).code + ' ' + MODE_NAME[nx.mode] + '</b> <span class="muted">' + esc(nx.why.join(', ')) + '</span></div>' : !nx ? '<div class="nx-pick"><span class="muted">' + (over ? 'Nothing is due: every exam is done. Come back when you want to.' : '') + '</span></div>' : '') +
      '<div class="foot">' + (nx && !same ? '<button class="btn primary" data-act="coach-go" data-id="' + nx.id + '" data-mode="' + nx.mode + '" id="nextbtn">Start ' + pack(nx.id).code + ' ' + MODE_NAME[nx.mode] + '</button>' : '') + again(run, p, !nx || same) + (run.d ? '<button class="btn" data-act="share">Copy result</button>' : '') + '<button class="btn ghost" data-act="go" data-to="home">Home</button></div>' +
      ((t) => (t ? '<p class="muted nx-note">' + t + '</p>' : ''))((mins >= 20 ? 'Take a 5–10 minute break first. ' + (nx && nx.id !== run.course ? 'Switching course after a full session interleaves your exams. ' : nx && (M.examTime(run.course) - now) / HOUR < 24 ? 'The exam is close, so stay on ' + p.code + '. ' : '') : '') + (nextDue ? 'Next nemesis ambush: ' + (nextDue <= now ? 'ready now' : 'in ' + fmtDur(nextDue - now)) + '.' : '')) + '</div></section>';
    // ledger
    const tileRow = (u) => '<span class="tup"><i class="tile-dot ' + P.tileName(u.from) + '"></i>' + esc(M.getKC(u.kc).name) + ' <span class="muted">' + P.STATE[P.tileName(u.from)].toLowerCase() + ' →</span> <b class="t-' + P.tileName(u.to) + '">' + P.STATE[P.tileName(u.to)].toLowerCase() + '</b></span>';
    if (run.d) h += '</div><section class="world db-world" data-beat="' + stage + '" aria-label="What this dive was worth"><div class="stratum lair" style="--lit:' + (low.top * 0.55).toFixed(3) + '"><span class="st-shaft end" aria-hidden="true">' + M.creature(run.course + ':warden-' + low.t, 62, { level: 3 }) + '</span>';
    h += '<div class="db-grid"><div class="card ledger' + (UI.ledgerFull ? ' full' : '') + '" id="ledger" data-act="skip-ledger"><div class="lg-head"><span class="kicker">What it was worth</span><button class="linkbtn quiet" data-act="ledger-full" aria-expanded="' + !!UI.ledgerFull + '">' + (UI.ledgerFull ? 'Less' : 'Explain') + '</button></div>' +
      '<div class="lg-lines">' + (L.lines.length ? L.lines.map((l, i) => '<div class="lg-line' + (anim ? ' pending' : ' in') + '" data-k="' + l.k + '" data-xp="' + l.xp + '" data-i="' + i + '"><div class="lg-top"><span class="lg-label">' + esc(l.label) + (l.n > 1 ? ' <small>×' + l.n + '</small>' : '') + '</span><span class="lg-xp">+' + l.xp + '</span></div>' +
        (l.k === 'tiles' ? '<div class="lg-tiles">' + L.ups.slice(0, 6).map(tileRow).join('') + (L.ups.length > 6 ? '<span class="muted">+' + (L.ups.length - 6) + ' more</span>' : '') + '</div>' : l.detail ? '<div class="lg-detail">' + esc(l.detail) + '</div>' : '') + '</div>').join('')
        : '<p class="muted">No XP this time. XP comes from correct answers, spaced recall, levelled skills and beaten nemeses, never from bet size.</p>') +
      (L.feats.length ? L.feats.map((f, i) => '<div class="lg-line lg-feat' + (anim ? ' pending' : ' in') + '" data-xp="' + P.XP.feat + '" data-feat="' + i + '"><div class="lg-top"><span class="lg-label">★ ' + esc(f.name) + '</span><span class="lg-xp">+' + P.XP.feat + '</span></div><div class="lg-detail">' + esc(f.desc) + '</div></div>').join('') : '') +
      '</div><div class="lg-total"><span>Total</span><b>+' + L.total + '</b></div>' + (anim ? '<div class="muted lg-skip">Click to skip</div>' : '') + '</div>';
    // rank
    const startR = anim ? rb : ra, startPct = anim ? (P.rankOf(L.before).pct) : ra.pct;
    const nu = P.nextUnlock(L.after);
    h += '<div class="card rankcard" id="rankcard"><div class="kicker">Rank</div><div class="rk-head"><span class="rk-n" id="rkn">' + startR.n + '</span><div><div class="rk-title" id="rktitle">' + esc(startR.title) + '</div><div class="muted rk-sub" id="rksub">' + (ra.next ? (ra.toNext) + ' XP to ' + esc(ra.nextTitle) : 'Top rank') + '</div></div></div>' +
      '<div class="rk-bar"><i id="rkbar" style="width:' + (startPct * 100).toFixed(1) + '%"></i></div>' +
      '<div class="rk-promo' + (promoted ? '' : ' hidden') + (anim ? ' pending' : '') + '" id="rkpromo"><b>Promoted to ' + esc(ra.title) + '</b>' + (L.unlocks.length ? '<div>Unlocked: ' + L.unlocks.map((u) => '<span class="chip amber">♪ ' + esc(u.name) + '</span>').join(' ') + '</div><div class="muted" style="font-size:12.5px">' + esc(L.unlocks.map((u) => u.desc).join(' ')) + (L.unlocks.some((u) => u.kind === 'lead') ? ' Pick it under Sound.' : '') + '</div>' : '') + '</div>' +
      (nu && !promoted ? '<div class="rk-next"><span class="muted">Next unlock</span> <b>♪ ' + esc(nu.name) + '</b> <span class="muted">at ' + esc(P.rankAt(nu.rank)[1]) + ' (' + Math.max(0, P.rankAt(nu.rank)[0] - L.after) + ' XP)</span></div>' : '') +
      (L.course ? '<div class="rk-course"><span class="lvchip">' + p.code + ' Lv ' + L.course.after.L + '</span><div class="rk-bar thin"><i style="width:' + (L.course.after.pct * 100).toFixed(1) + '%"></i></div><span class="muted">' + L.course.after.toNext + ' XP to Lv ' + (L.course.after.L + 1) + ' · total lv ' + P.totalLevel() + '</span></div>' : '') +
      (run.d && run.d.newLens ? '<p class="db-lens"><b class="amb">' + M.descent.LENSES[run.d.newLens].name + '</b> can now turn up in your dives. ' + M.descent.LENSES[run.d.newLens].text + '</p>' : '') + '</div></div>' + (run.d ? M.descent.ahead(run.course) + '</div></section>' : '</div>');
    // details
    h += '<details class="db-more"' + (run.mode === 'boss' ? ' open' : '') + '><summary>Numbers from this session</summary><div class="kpis"><div class="card kpi"><div class="l">' + (run.mode === 'boss' ? 'Exam score' : 'Insight') + '</div><div class="v">' + (run.mode === 'boss' ? Math.round((summary.pts / Math.max(1, summary.max)) * 100) + '%' : summary.insight) + '</div><div class="s">' + summary.ok + '/' + summary.n + ' correct · ' + mins + ' min</div></div>' +
      '<div class="card kpi"><div class="l">' + (run.mode === 'boss' ? 'Exam points' : 'Points earned') + '</div><div class="v">' + summary.pts.toFixed(1) + '</div><div class="s">of ' + Math.round(summary.max) + ' possible</div></div>' +
      '<div class="card kpi"><div class="l">Brier (run)</div><div class="v">' + (summary.brier == null ? '–' : summary.brier.toFixed(2)) + '</div><div class="s">course avg ' + (allB == null ? '–' : allB.toFixed(2)) + ' · lower is better</div></div>' +
      '<div class="card kpi"><div class="l">' + (status === 'ahead' && rd.enough ? 'Exam estimate' : 'On what is measured') + '</div><div class="v">' + (rd.known == null ? '–' : status === 'ahead' && rd.enough ? pc(rd.lo) + '–' + pc(rd.hi) + '%' : pc(rd.known) + '%') + '</div><div class="s">' + (rd.coverage < 1 ? pc(1 - rd.coverage) + '% of the exam not measured' : 'every skill measured') + '</div></div></div>';
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:14px">';
    h += '<div class="card pad"><h3>Calibration</h3><p class="muted" style="font-size:13px;margin:4px 0">Bars: the credit you earned at each bet. Bands: where an honest bet lands.</p>' + calibSvg(cal) + '<p class="dim" style="font-size:14px">' + esc(advice) + '</p></div>';
    h += '<div class="card pad"><h3>What changed</h3><div class="list" style="margin-top:8px">' + changes.slice(0, 8).map((c) => { const dlt = c.b - c.a; return '<div class="li"><span class="grow">' + esc(M.getKC(c.id).name) + '</span><span class="chip">' + P.STATE[c.st] + '</span><span class="' + (dlt >= 0 ? 'tag-up' : 'tag-down') + '">' + (c.first ? 'measured: ' + pc(c.b) + '%' : (dlt >= 0 ? '+' : '') + Math.round(dlt * 100)) + '</span></div>'; }).join('') + '</div></div>';
    h += '</div>';
    if (traps.length) h += '<div class="card pad" style="margin-top:14px"><p style="margin:0">Errors recognized this run: ' + traps.map((t) => '<b style="color:#ffd1da">' + esc((M.getMisc(run.course, t.trap) || {}).name || t.trap) + '</b>').join(', ') + '. ' + (status === 'finished' ? 'This course is finished, so they will not hunt you.' : M.examTime(run.course) - Date.now() < 12 * HOUR && M.examTime(run.course) > Date.now() ? 'They return after the exam starts, so read their fixes in the brief now.' : 'A win tomorrow is stronger evidence than a win tonight.') + '</p></div>';
    h += '</details>';
    if (run.mode === 'boss') {
      const unanswered = run.hist.filter((x) => x.skipped).length, by = {};
      run.hist.forEach((x) => { const c = by[x.cat] = by[x.cat] || { p: 0, m: 0 }; c.p += x.pts; c.m += x.max; });
      h += '<div class="card pad" style="margin-top:14px"><h3>By question type</h3><p class="muted" style="font-size:13px;margin:4px 0 8px">Points follow the exam’s blueprint, 100 in all.</p><div class="list">' + ['C', 'S', 'L'].filter((c) => by[c]).map((c) => '<div class="li"><span class="grow">' + CAT_NAME[c] + '</span><span class="mono">' + by[c].p.toFixed(1) + ' / ' + Math.round(by[c].m) + '</span></div>').join('') + '</div></div>';
      h += '<div class="section-h"><h3>Review every item</h3>' + (unanswered ? '<span class="chip nem">' + unanswered + ' not handed in</span>' : '') + '</div>' + run.hist.map((x, i) => '<div class="card pad review-item" style="margin-bottom:10px"><div class="row"><b>' + (i + 1) + '. ' + esc(M.getKC(x.kc).name) + '</b><span class="spacer"></span>' + (x.skipped ? '<span class="chip">not reached</span>' : '<span class="chip">' + M.CHIPS[x.chips || 1].name + '</span>') + '<span class="chip">' + x.pts.toFixed(1) + '/' + x.max.toFixed(1) + '</span><span class="rb ' + (x.ok ? 'y' : 'n') + '">' + (x.ok ? '✓' : '✗') + '</span></div><div class="dim" style="font-size:14px;margin-top:6px">' + x.prompt + '</div>' +
        (x.review || []).filter((r) => r.you || r.key).map((r) => '<div class="stepres"><div class="row"><b style="font-size:13px">' + esc(r.label) + '</b><span class="spacer"></span><span class="rb ' + (r.ok ? 'y' : 'n') + '">' + (r.ok ? '✓' : '✗') + '</span></div><div class="you">You: ' + r.you + '</div>' + (r.ok ? '' : '<div class="ans">Key: ' + r.key + '</div>') + '</div>').join('') +
        (x.trap ? '<div class="muted" style="font-size:12.5px;color:#ff8fa3">Matched a known error: ' + esc((M.getMisc(run.course, x.trap) || {}).name || x.trap) + '</div>' : '') +
        '<details class="sol" ' + (x.ok ? '' : 'open') + '><summary>Worked solution</summary>' + M.txHtml(x.solution) + '</details>' + (x.skipped ? '' : '<div class="row" style="justify-content:flex-end"><button class="btn small ghost" data-act="dispute" data-h="' + i + '">Dispute</button></div>') + '</div>').join('');
    }
    return h;
  }
  // The payout: ledger lines land on the music's beat, the total counts up, then the rank bar fills.
  function playLedger() {
    const d = UI.debrief; if (!d || !d.fresh) return;
    d.fresh = false; d.playing = true;
    const L = d.ledger, P = M.progress;
    const lines = $$('.ledger .lg-line.pending'), tot = $('#xptotal'), bar = $('#rkbar');
    let acc = 0, i = 0, timer = null;
    const beat = (fallback) => { const w = M.audio && M.audio.untilGrid ? M.audio.untilGrid(2) : 0; return w ? (w < 140 ? w + M.audio.gridMs(2) : w) : fallback; };
    const setTot = (v) => { if (tot) tot.textContent = '+' + Math.round(v); };
    const setRank = (r) => { const n = $('#rkn'), t = $('#rktitle'); if (n) n.textContent = r.n; if (t) t.textContent = r.title; };
    function finish() {
      clearTimeout(timer); d.playing = false;
      $$('.pending').forEach((el) => el.classList.remove('pending')); $$('.ledger .lg-line').forEach((el) => el.classList.add('in'));
      setTot(L.total); setRank(L.rankAfter);
      const chip = $('.rankchip'); if (chip) chip.outerHTML = rankChip();
      if (bar) { bar.style.transition = 'none'; bar.style.width = (L.rankAfter.pct * 100).toFixed(1) + '%'; }
      { const c = $('.db-night .campus'), n = document.createElement('div'); if (c) { n.innerHTML = campus(); const w = $$('.cp-w', n); $$('.cp-w', c).forEach((x, i) => x.classList.toggle('on', w[i].classList.contains('on'))); } }
      const sk = $('.lg-skip'); if (sk) sk.remove();
      const nb = $('#nextbtn'); if (nb) nb.focus({ preventScroll: true });
    }
    d.skip = finish;
    function rankPhase() {
      M.sfx('total');
      const tl = $('.lg-total'); if (tl) tl.classList.add('flash');
      let cur = L.rankBefore.i;
      const fillTo = (pct, ms, then) => { if (!bar) return then(); bar.style.transition = 'width ' + ms + 'ms cubic-bezier(.2,.8,.2,1)'; bar.style.width = (pct * 100).toFixed(1) + '%'; timer = setTimeout(then, ms + 80); };
      const step = () => {
        if (cur < L.rankAfter.i) {
          fillTo(1, 700, () => {
            cur++; M.sfx('rankup');
            setRank({ n: cur + 1, title: P.rankAt(cur)[1] });
            const pr = $('#rkpromo'); if (pr) pr.classList.remove('pending');
            const win = $('.db-night .cp-w:not(.on)'); if (win) { win.classList.add('on', 'kindled'); const r = win.getBoundingClientRect(); M.burst(r.left + 2, r.top + 4, { n: 7, spread: 34, colors: ['#ffe2ab', 'var(--amber)'] }); } // a rank is a lit window on the campus
            const rc = $('#rankcard'); if (rc) { rc.classList.remove('promoted'); void rc.offsetWidth; rc.classList.add('promoted'); const r = rc.getBoundingClientRect(); M.burst(r.left + 40, r.top + 50, { n: 26, spread: 130, colors: ['var(--amber)', 'var(--course)', '#fff'], ring: true }); M.flash('win'); }
            if (bar) { bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth; }
            timer = setTimeout(step, 1300);
          });
        } else fillTo(L.rankAfter.pct, 900, () => { if (L.unlocks.length) M.sfx('unlock'); finish(); });
      };
      timer = setTimeout(step, 250);
    }
    function next() {
      if (!d.playing) return;
      if (i < lines.length) {
        const el = lines[i];
        el.classList.remove('pending'); el.classList.add('in');
        acc += +el.dataset.xp || 0; setTot(acc);
        M.sfx(el.classList.contains('lg-feat') ? 'feat' : 'tally', i);
        i++;
        timer = setTimeout(next, beat(300));
      } else {
        $$('.db-hl .pending').forEach((el) => el.classList.remove('pending'));
        rankPhase();
      }
    }
    timer = setTimeout(next, 420);
  }

  // ---------- PEEKERS: a course's nemeses hide behind its tab and peek over the edge ----------
  function peekers(course, list, now) {
    if (!list.length) return '';
    const show = list.slice().sort((a, b) => a.due - b.due).slice(0, 3);
    return '<div class="peek" aria-hidden="true">' + show.map((n, j) => {
      const due = n.due <= now, h = M.hashStr(n.key);
      return '<span class="peeker' + (due ? ' due' : '') + '" data-act="peek" data-id="' + course + '" data-key="' + esc(n.key) + '" style="--j:' + j + ';--pd:' + (-((h % 9000) / 1000)).toFixed(2) + 's" title="' + esc(((M.getMisc(n.course, n.id) || {}).name || n.id) + (due ? ' · due now' : '')) + '"><span class="pk-in">' + M.creature(n.key, 36, { state: M.creatureState(n) }) + (due ? '<i class="bang">!</i>' : '') + '</span></span>';
    }).join('') + (list.length > 3 ? '<span class="peek-more">+' + (list.length - 3) + '</span>' : '') + '</div>';
  }

  // ---------- MAP: a skill tree ----------
  // One branch per topic, skills in exam order (concept → short → long). Duolingo moved from a tree to a path because
  // learners did not know what to do next, so the tree always marks ONE next skill and opens on it.
  const CAT_ORDER = { C: 0, S: 1, L: 2 };
  const CAT_NAME = { C: 'Concept', S: 'Short problem', L: 'Long problem' };
  function nextSkill(p, now) {
    let best = null, bp = -1;
    p.kcs.forEach((k) => {
      if (k.disabled) return;
      const st = S().kc[k.id], t = M.tileState(k.id, now);
      let pr = k.weight * (1 - M.mastery(k.id, now)) + 0.08;
      if (!st || !st.n) pr *= 1.35;
      if (t === 'proven') pr *= 0.15;
      if (pr > bp) { bp = pr; best = k; }
    });
    return best;
  }
  function renderMap() {
    const c = selCourse(); setHue(c);
    const p = pack(c), now = Date.now();
    const active = M.activeNemeses(c);
    const nemBy = {};
    active.forEach((n) => { const m = M.getMisc(c, n.id); ((m && m.kcs) || [n.kc]).forEach((id) => { (nemBy[id] = nemBy[id] || []).push(n); }); });
    const byTopic = {};
    p.kcs.forEach((k) => { (byTopic[k.topic] = byTopic[k.topic] || []).push(k); });
    const counts = { fog: 0, seen: 0, fragile: 0, solid: 0, proven: 0 };
    p.kcs.forEach((k) => counts[M.tileState(k.id, now)]++);
    const nx = nextSkill(p, now);
    if (!UI.treeSel || !p.kcIndex[UI.treeSel]) UI.treeSel = nx ? nx.id : p.kcs[0].id;
    const rd = M.courseReadiness(c, now);
    let h = '<div class="row"><div><div class="kicker">Skill tree</div><h2 style="margin-top:4px">' + p.code + ' · ' + esc(p.title) + '</h2></div><span class="spacer"></span>' +
      (nx ? '<button class="btn primary small" data-act="drill" data-kc="' + nx.id + '">Drill next: ' + esc(nx.name) + '</button>' : '') +
      courseMenu(c) + '</div>';
    const list = UI.mapView === 'list';
    h += '<div class="map-bar"><div class="seg" role="group" aria-label="View"><button class="' + (list ? '' : 'on') + '" data-act="map-view" data-v="tree" aria-pressed="' + !list + '">Tree</button><button class="' + (list ? 'on' : '') + '" data-act="map-view" data-v="list" aria-pressed="' + list + '">Pick a drill</button></div>' +
      '<div class="legend">' + ['fog', 'seen', 'fragile', 'solid', 'proven'].map((k) => [k, M.progress.STATE[k]]).map(([k, l]) => '<span><i class="lg-dot ' + k + '"></i>' + l + ' ' + counts[k] + '</span>').join('') + '<span><i class="lg-dot next"></i>Next</span></div></div>';
    const topics = Object.keys(byTopic);
    if (list) return h + drillList(p, byTopic, topics, nx, nemBy, now);
    h += '<div class="map-layout"><div class="tree-scroll"><div class="tree" style="--cols:' + topics.length + '">';
    topics.forEach((t, ti) => {
      const ks = byTopic[t].slice().sort((a, b) => (CAT_ORDER[a.cat || 'S'] - CAT_ORDER[b.cat || 'S']) || (b.weight - a.weight));
      const W = ks.reduce((s, k) => s + k.weight, 0), m = W ? ks.reduce((s, k) => s + k.weight * M.mastery(k.id, now), 0) / W : 0;
      const pv = ks.filter((k) => M.tileState(k.id, now) === 'proven').length;
      h += '<div class="branch" style="--b:' + ti + '"><div class="hub" title="' + esc((p.topics && p.topics[t]) || t) + '"><span class="hub-ring" style="--m:' + m.toFixed(3) + '"><span>' + (ti + 1) + '</span></span><span class="hub-name">' + esc((p.topics && p.topics[t]) || t) + '</span><span class="hub-sub muted">' + pv + '/' + ks.length + ' proven</span></div><div class="twigs">' +
        ks.map((k) => {
          const st = M.tileState(k.id, now), mm = M.mastery(k.id, now), ns = nemBy[k.id] || [];
          const sel = UI.treeSel === k.id, isNext = nx && nx.id === k.id;
          return '<button class="node ' + st + (sel ? ' sel' : '') + (isNext ? ' next' : '') + '" data-act="tree-sel" data-kc="' + k.id + '" aria-pressed="' + sel + '" aria-label="' + esc(k.name + ', ' + st + ', ' + Math.round(mm * 100) + '%' + (isNext ? ', recommended next' : '') + (ns.length ? ', nemesis lurking' : '')) + '">' +
            '<span class="nd-ring" style="--m:' + mm.toFixed(3) + '"><span class="nd-core">' + (st === 'proven' ? '★' : '') + '</span>' + (ns.length ? '<span class="nd-nem">' + M.creature(ns[0].key, 22, { state: M.creatureState(ns[0]) }) + '</span>' : '') + '</span>' +
            '<span class="nd-name">' + esc(k.name) + '</span>' + (isNext ? '<span class="nd-flag">Next</span>' : '') + '</button>';
        }).join('') + '</div></div>';
    });
    h += '<div class="branch capstone"><div class="hub cap"><span class="hub-ring" style="--m:' + rd.mean.toFixed(3) + '"><span>★</span></span><span class="hub-name">Final exam</span><span class="hub-sub muted">' + esc(readyTxt(rd)) + '</span></div><div class="cap-act"><button class="btn small" data-act="start" data-mode="boss">Mock exam</button></div></div>';
    h += '</div></div><div class="card tree-panel" id="treepanel" aria-live="polite">' + treePanel(UI.treeSel, now, nx, nemBy) + '</div></div>';
    return h;
  }
  // Every skill, grouped by topic, each with its own Drill button: choose exactly what to practise.
  function drillList(p, byTopic, topics, nx, nemBy, now) {
    return '<p class="muted dl-note">Drill any skill (5 problems), or a whole topic (6, mixed). Drills never ambush you and never change your next run.</p><div class="dlist">' + topics.map((t) => {
      const ks = byTopic[t].slice().sort((a, b) => (CAT_ORDER[a.cat || 'S'] - CAT_ORDER[b.cat || 'S']) || (b.weight - a.weight)).filter((k) => !k.disabled);
      const W = ks.reduce((s, k) => s + k.weight, 0), m = W ? ks.reduce((s, k) => s + k.weight * M.mastery(k.id, now), 0) / W : 0;
      return '<section class="card dl-topic"><div class="dl-head"><div><b>' + esc((p.topics && p.topics[t]) || t) + '</b><span class="muted"> · ' + ks.filter((k) => M.measured(k.id)).length + ' of ' + ks.length + ' measured</span></div><button class="btn small" data-act="drill" data-course="' + p.id + '" data-topic="' + esc(t) + '">Drill topic</button></div>' +
        ks.map((k) => {
          const st = M.tileState(k.id, now), mm = M.mastery(k.id, now), ns = nemBy[k.id] || [];
          return '<div class="dl-row"><i class="lg-dot ' + st + '" title="' + st + '"></i><span class="dl-name">' + esc(k.name) + (nx && nx.id === k.id ? ' <span class="chip amber">Next</span>' : '') + '</span>' +
            (ns.length ? '<span class="dl-nem" title="' + esc(ns.map((n) => (M.getMisc(n.course, n.id) || {}).name || n.id).join(', ')) + '">' + M.creature(ns[0].key, 22, { state: M.creatureState(ns[0]) }) + '</span>' : '<span></span>') +
            '<span class="muted dl-cat">' + CAT_NAME[k.cat || 'S'] + '</span><span class="dl-m">' + (st === 'fog' ? '–' : Math.round(mm * 100) + '%') + '</span><button class="btn small ' + (nx && nx.id === k.id ? 'primary' : 'ghost') + '" data-act="drill" data-kc="' + k.id + '" aria-label="' + esc('Drill ' + k.name) + '">Drill</button></div>';
        }).join('') + '</section>';
    }).join('') + '</div>';
  }
  // When a skill is due for a refresh, said as a date rather than a score.
  function fadeTxt(id, now) {
    const k = S().kc[id], days = 2.4 * k.S - (now - k.last) / (24 * HOUR); // recall reaches 80 % after about 2.4 S days
    return days <= 0 ? 'Fading: ' + pc(M.recall(id, now)) + '% chance you still remember it' : days < 1 ? 'Stays fresh until tomorrow' : 'Stays fresh for about ' + plural(Math.round(days), 'day');
  }
  // Where do the problems of this skill come from? From a page of your own notes, or written for this game.
  const SRC = {};
  function sourceLine(id) {
    if (!SRC[id]) { const s = new Set(); for (let i = 0; i < 150; i++) { const x = M.makeItem(id, i * 31 + 7).source; if (x) s.add(x); } SRC[id] = [...s]; }
    return '<div class="tp-src">' + (SRC[id].length ? '<span class="chip ok">Your notes</span> ' + esc(SRC[id].slice(0, 2).join(' · ')) + (SRC[id].length > 2 ? ' · +' + (SRC[id].length - 2) : '') : '<span class="chip">Original</span> Written for this game. It does not come from your instructor.') + '</div>';
  }
  function treePanel(id, now, nx, nemBy) {
    const k = M.getKC(id); if (!k) return '';
    const p = pack(k.course), st = S().kc[id] || { n: 0, ok: 0, hist: [] }, t = M.tileState(id, now), m = M.mastery(id, now);
    const need = M.proofOf(id, now);
    const ns = (nemBy && nemBy[id]) || [];
    const dots = (st.hist || []).map((v) => '<i class="' + (v ? 'y' : 'n') + '"></i>').join('');
    return '<div class="tp-head"><div><div class="kicker">' + esc((p.topics && p.topics[k.topic]) || k.topic) + ' · ' + CAT_NAME[k.cat || 'S'] + '</div><h3 style="margin:4px 0 0">' + esc(k.name) + (nx && nx.id === id ? ' <span class="chip amber">Recommended next</span>' : '') + '</h3></div><span class="spacer"></span><span class="tp-state ' + t + '">' + M.progress.STATE[t] + '</span><button class="btn primary small tp-go" data-act="drill" data-kc="' + id + '" aria-label="' + esc('Drill ' + k.name) + '">Drill</button></div>' +
      '<div class="tp-grid"><div><div class="tp-bar"><i class="' + t + '" style="width:' + Math.round(m * 100) + '%"></i></div><div class="muted" style="font-size:12.5px;margin-top:4px">' + (st.n ? 'You would earn about ' + pc(m) + '% now · ' + plural(st.n, 'attempt') + ' · ' + st.ok + ' right' : 'Not measured yet') + '</div>' + (st.n && st.S ? '<div class="muted" style="font-size:12.5px">' + fadeTxt(id, now) + '</div>' : '') + sourceLine(id) +
      (dots ? '<div class="tp-dots" aria-label="Recent results, oldest first">' + dots + '</div>' : '') +
      '<div class="tp-need"><div class="kicker" style="margin-bottom:4px">' + (t === 'proven' ? 'Proven' : 'To prove it') + '</div>' + need.map((x) => '<div class="' + (x.ok ? 'ok' : '') + '"><span>' + (x.ok ? '✓' : '○') + '</span>' + esc(x.label) + (x.now && !x.ok ? ' <span class="muted">· ' + esc(x.now) + '</span>' : '') + '</div>').join('') + '</div></div>' +
      '<div class="tp-side">' + (ns.length ? '<div class="kicker" style="margin-bottom:4px">Lurking here</div>' + ns.map((n) => '<button class="tp-nem" data-act="beast" data-key="' + esc(n.key) + '">' + M.creature(n.key, 34, { state: M.creatureState(n) }) + '<span>' + esc((M.getMisc(n.course, n.id) || {}).name || n.id) + '</span></button>').join('') : '') +
      '<div class="row tp-foot" style="margin-top:10px"><button class="btn primary" data-act="drill" data-kc="' + id + '">Drill this skill · 5</button>' + (M.lessonFor(id) ? '<button class="btn" data-act="dv-open" data-id="' + M.lessonFor(id).id + '">Teach me</button>' : '') + '</div>' + (M.restingSkill(id, now) ? '<p class="muted" style="font-size:12.5px;margin:8px 0 0">Resting until ' + new Date(st.restTo).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + '. Runs leave it out.</p>' : '') + '</div></div>';
  }

  // ---------- BESTIARY: a gallery; a card opens a detail sheet (no dropdowns that reflow the grid) ----------
  function beastStatus(n, now) { return n.sealed ? 'sealed' : n.status === 'defeated' ? (M.retired(n, now) || !n.checkAt ? 'defeated' : n.checkAt <= now ? 'one last try, any time' : 'last try in ' + fmtDur(n.checkAt - now)) : M.retired(n, now) ? 'at rest' : n.due <= now ? 'due now' : 'returns in ' + fmtDur(n.due - now); }
  function beastCard(n, now) {
    const m = M.getMisc(n.course, n.id) || { name: n.id }, st = M.creatureState(n);
    return '<button class="bcard ' + st + (n.sealed ? ' sealed' : '') + (M.retired(n, now) && n.status !== 'defeated' ? ' retired' : n.status !== 'defeated' && n.due <= now ? ' due' : '') + '" data-act="beast" data-key="' + esc(n.key) + '" aria-label="' + esc(m.name + ', ' + pack(n.course).code + ', ' + beastStatus(n, now) + ', HP ' + n.hp + ' of ' + n.maxHp) + '">' +
      '<span class="bc-art" style="--fam:' + M.art.color(n.key) + '">' + M.creature(n.key, 158, { state: st }) + '</span><span class="bc-name">' + esc(m.name) + '</span>' +
      '<span class="bc-meta"><span class="chip c" style="--hue:' + pack(n.course).hue + '">' + pack(n.course).code + '</span><span class="bc-st">' + beastStatus(n, now) + '</span></span>' +
      '<span class="hp" aria-hidden="true">' + Array.from({ length: n.maxHp }, (_, i) => '<i class="' + (i < n.hp ? '' : 'x') + '"></i>').join('') + '</span>' + (n.captures > 1 ? '<span class="bc-fed">fed ×' + n.captures + '</span>' : '') + '</button>';
  }
  function renderBeasts() {
    const now = Date.now();
    const all = Object.values(S().nemeses);
    const courses = M.packOrder.filter((id) => all.some((n) => n.course === id));
    const f = courses.length === 1 ? courses[0] : UI.beastCourse && M.packs[UI.beastCourse] ? UI.beastCourse : '';
    let h = '<div class="kicker">Bestiary</div><h2 style="margin:4px 0 6px">Your nemeses</h2><p class="muted" style="font-size:13.5px;margin:0 0 12px">Each one is an error you made. Beat it twice without help: once after 3 hours, once after a night. A week later it tries one last time.</p>';
    if (!all.length) return h + '<div class="empty">Nobody hunts you yet. Make a mistake the game knows by name, and it will put on a mask.</div>';
    if (courses.length > 1) h += '<div class="bfilter" role="group" aria-label="Filter by course"><button class="btn small ' + (f ? 'ghost' : 'on') + '" data-act="beast-filter" data-id="" aria-pressed="' + !f + '">All <b>' + all.length + '</b></button>' +
      courses.map((id) => { const k = all.filter((n) => n.course === id).length, d = M.dueNemeses(id, now).length; return '<button class="btn small ' + (f === id ? 'on' : 'ghost') + '" data-act="beast-filter" data-id="' + id + '" aria-pressed="' + (f === id) + '">' + pack(id).code + ' <b>' + k + '</b>' + (d ? ' <span class="chip nem">' + d + ' due</span>' : '') + '</button>'; }).join('') + '</div>';
    const list = all.filter((n) => !f || n.course === f);
    const groups = [
      ['Hunting you now', list.filter((n) => n.status !== 'defeated' && !M.retired(n, now) && n.due <= now).sort((a, b) => a.due - b.due), 'They ambush your next run on this course. Last call faces them all at once.'],
      ['Lurking', list.filter((n) => n.status !== 'defeated' && !M.retired(n, now) && n.due > now).sort((a, b) => a.due - b.due), ''],
      ['Defeated', list.filter((n) => n.status === 'defeated').sort((a, b) => (b.defeatedAt || 0) - (a.defeatedAt || 0)), ''],
      ['At rest', list.filter((n) => n.status !== 'defeated' && M.retired(n, now)).sort((a, b) => b.captures - a.captures), 'Their courses are put away. They hunt again when you bring a course back.'],
    ];
    groups.forEach(([title, ns, sub], gi) => {
      if (!ns.length) return;
      const lc = gi === 0 && f ? '<button class="btn small" data-act="start" data-mode="purge" data-course="' + f + '">Last call: face ' + M.activeNemeses(f).length + '</button>' : '';
      h += '<div class="section-h"><h3>' + title + ' <span class="muted">' + ns.length + '</span></h3><span class="spacer"></span>' + lc + '</div>' + (sub ? '<p class="muted" style="font-size:12.5px;margin:-6px 0 8px">' + sub + '</p>' : '') +
        '<div class="bgrid' + (gi >= 2 ? ' small' : ns.length <= 8 ? ' hall' + (courses.length < 2 ? ' one' : '') : '') + '">' + ns.map((n) => beastCard(n, now)).join('') + '</div>';
    });
    return h;
  }
  // ---------- a course is on, or it is put away ----------
  // One click each way, no question, and an Undo. The rule is M.setAway (js/engine.js). A dive you left in the course waits with it.
  const waiting = () => S().waiting;
  // One dive is open at a time. Take up the one that waits here, and put the open one aside for its own course.
  function takeUp(c) { const r = waiting()[c], old = UI.run || loadSavedRun(); delete waiting()[c]; if (old) waiting()[old.course] = JSON.parse(JSON.stringify(old)); UI.run = null; try { localStorage.setItem(RUN_KEY, JSON.stringify(r)); } catch (e) { waiting()[c] = r; } M.save(); }
  function leaveRun(r) { waiting()[r.course] = JSON.parse(JSON.stringify(r)); UI.run = null; saveRun(); M.save(); }
  // The calendar puts a course away too. A dive you left in it before that goes with it. One you started later is still yours to finish.
  function tidyRun(now) { const r = UI.run || loadSavedRun(); if (r && M.packs[r.course] && M.away(r.course, now) && !M.away(r.course, r.started)) leaveRun(r); }
  function moveCourse(id, away) {
    const s = S().settings, r = UI.run || loadSavedRun(); if (away && r && r.course === id) leaveRun(r);
    M.setAway(id, away); if (!away) { s.course = id; if (waiting()[id] && !UI.run && !loadSavedRun()) takeUp(id); } else if (s.course === id) delete s.course;
  }
  function switchCourse(id, away) {
    const s = S().settings, had = s.course, code = (M.packs[id] || M.shelf.rec(id)).code;
    const turn = (to) => { slide(() => { moveCourse(id, to); if (to !== away) s.course = had; M.save(); render(); }, id); M.sfx(to ? 'drawer' : 'select', 2); const b = $('[data-act="away"][data-id="' + id + '"]') || $('.hero .actions .btn.primary, .arrive .btn.primary, .cx-top .btn.primary'); if (b) b.focus({ preventScroll: true }); };
    turn(away); const k = away ? 0 : M.activeNemeses(id).length;
    toast(code + (away ? ' is put away. It keeps everything.' : ' is back.' + (k ? ' ' + beasts(k) + ' woke up.' : '')), 7000, () => turn(!away));
  }
  // The row glides to its new place, so you see where the course went. The rows under it close up. One that changes its column just stands there: crossing rows are noise.
  function slide(change, id) {
    const at = {}; $$('.cx-row').forEach((x) => { at[x.dataset.id] = x.getBoundingClientRect(); }); change(); if (!M.motionOn()) return;
    $$('.cx-row').forEach((x) => { const a = at[x.dataset.id], b = x.getBoundingClientRect(), me = x.dataset.id === id; if (!a || (!me && (Math.abs(a.left - b.left) > 1 || Math.abs(a.top - b.top) < 1))) return; if (me) x.classList.add('moved'); x.animate([{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px)' }, { transform: 'none' }], { duration: me ? 340 : 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
  }
  function beastSheet(key) {
    const n = S().nemeses[key]; if (!n) return;
    const now = Date.now(), m = M.getMisc(n.course, n.id) || { name: n.id, tell: '', fix: '' }, st = M.creatureState(n);
    const kcs = ((m.kcs && m.kcs.length ? m.kcs : [n.kc]) || []).filter((id) => M.getKC(id));
    const when = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    const story = ['<li>Born ' + when(n.born) + (n.reborn ? ' (returned)' : '') + '</li>'].concat((n.wounds || []).map((w, i) => '<li>' + (i + 1 === n.maxHp ? 'Slain' : 'Hit') + ' ' + when(w.t) + '</li>'));
    if (n.captures > 1) story.push('<li>Caught you ' + n.captures + ' times in all</li>');
    if (n.sealed) story.push('<li>Sealed ' + when(n.sealed) + '</li>');
    if (n.status === 'defeated' && n.defeatedAt && (n.wounds || []).length < n.maxHp) story.push('<li>Defeated ' + when(n.defeatedAt) + '</li>');
    const el = document.createElement('div'); el.className = 'modal bsheet-wrap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', m.name);
    el.innerHTML = '<div class="card bsheet ' + st + '"><button class="iconbtn bs-x" data-d="close" aria-label="Close">✕</button><div class="bs-art">' + M.creature(n.key, 170, { state: st }) + '<div class="hp">' + Array.from({ length: n.maxHp }, (_, i) => '<i class="' + (i < n.hp ? '' : 'x') + '"></i>').join('') + '</div></div>' +
      '<div class="bs-body"><div class="kicker">' + pack(n.course).code + ' · ' + esc((M.art.FAMILIES[M.art.profile(n.key).f] || {}).kind || '') + ' · ' + esc(beastStatus(n, now)) + '</div><h2>' + esc(m.name) + (M.art.profile(n.key).g ? ' <span class="bs-mark" title="The symbol of its error">' + esc(M.art.profile(n.key).g) + '</span>' : '') + '</h2>' +
      '<div class="bs-sec"><div class="kicker">How it gets you</div><p>' + M.tx(m.tell) + '</p></div>' +
      '<div class="bs-sec fix"><div class="kicker">Counter-spell</div><p>' + M.tx(m.fix) + '</p></div>' +
      (kcs.length ? '<div class="bs-sec"><div class="kicker">Where it hides</div><div class="row" style="gap:6px">' + kcs.map((id) => '<button class="btn small ghost" data-d="drill" data-kc="' + id + '">' + esc(M.getKC(id).name) + ' · drill</button>').join('') + '</div></div>' : '') +
      '<div class="bs-sec"><div class="kicker">History</div><ul class="bs-story">' + story.join('') + '</ul></div>' +
      (n.status !== 'defeated' && M.retired(n, now) ? '<div class="row" style="margin-top:12px"><button class="btn" data-d="back">Bring ' + pack(n.course).code + ' back</button><span class="muted" style="font-size:12.5px">Every nemesis of this course starts hunting again.</span></div>' : n.status !== 'defeated' ? '<div class="row" style="margin-top:12px"><button class="btn primary" data-d="hunt">Last call: ' + pack(n.course).code + '</button><span class="muted" style="font-size:12.5px">' + (n.due <= now ? 'It is ready to fight.' : 'Too soon to count: ' + fmtDur(n.due - now) + ' left.') + '</span></div>' : '') + '</div></div>';
    document.body.appendChild(el);
    M.sfx('drawer');
    const close = () => { el.remove(); const b = document.querySelector('[data-act="beast"][data-key="' + CSS.escape(key) + '"]'); if (b) b.focus({ preventScroll: true }); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]');
      if (e.target === el || (b && b.dataset.d === 'close')) return close();
      if (b && b.dataset.d === 'drill') { el.remove(); M.sfx('start'); startRun(n.course, 'drill', { kc: b.dataset.kc, n: 5 }); }
      if (b && b.dataset.d === 'back') { el.remove(); switchCourse(n.course, false); }
      if (b && b.dataset.d === 'hunt') { el.remove(); M.sfx('start'); S().settings.course = n.course; M.save(); startRun(n.course, 'purge'); }
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    el.querySelector('.bs-x').focus();
  }

  // ---------- STATS ----------
  function paceTxt(id) { const s = M.sessionPlan(id); return s.per ? ' · ' + (s.per < 10 ? s.per.toFixed(1) : Math.round(s.per)) + ' min a problem' + (s.from === 'runs' ? ' (clock time)' : '') : ''; }
  function renderStats() {
    const st = S(), now = Date.now();
    const B = M.brier(st.bets);
    const nb = st.bets.filter((b) => b.r === 2), old = nb.length < 20 && nb.length < st.bets.length; // older bets stored partly right Sure and Certain answers as zero
    const cal = M.calibrationTable(old ? st.bets : nb);
    const mins = st.runs.reduce((s, r) => s + (r.end - r.t), 0) / 60000;
    const recent = st.bets.slice(-40), older = st.bets.slice(-80, -40);
    const bR = M.brier(recent), bO = M.brier(older);
    let h = '<div class="kicker">Progress &amp; evidence</div><h2 style="margin:4px 0 4px">How far you have come</h2>' + renderProgress() + '<div class="section-h"><h3>Is this working?</h3></div>';
    h += '<div class="kpis"><div class="card kpi"><div class="l">Study time</div><div class="v">' + Math.round(mins) + 'm</div><div class="s">' + st.runs.length + ' runs</div></div>' +
      '<div class="card kpi"><div class="l">Attempts</div><div class="v">' + st.bets.length + '</div><div class="s">' + Math.round((st.bets.filter((b) => b.ok).length / Math.max(1, st.bets.length)) * 100) + '% correct</div></div>' +
      '<div class="card kpi"><div class="l">Brier score</div><div class="v">' + (B == null ? '–' : B.toFixed(3)) + '</div><div class="s">' + (bR != null && bO != null ? 'last 40: ' + bR.toFixed(3) + ' vs prior ' + bO.toFixed(3) : 'lower = better calibrated') + '</div></div>' +
      '<div class="card kpi"><div class="l">Nemeses</div><div class="v">' + Object.values(st.nemeses).filter((n) => n.status === 'defeated').length + '/' + Object.keys(st.nemeses).length + '</div><div class="s">defeated / met</div></div></div>';
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:14px"><div class="card pad"><h3>Calibration, all courses</h3>' + calibSvg(cal) + (old ? '<p class="muted" style="font-size:12.5px">Mostly bets from version 1, which stored a partly right Sure or Certain answer as zero. Those bars read low.</p>' : '') + '</div>';
    h += '<div class="card pad"><h3>What is measured</h3><div class="list" style="margin-top:8px">' + M.packOrder.map((id) => { const r = M.courseReadiness(id, now); return '<div class="li" style="--h:' + pack(id).hue + '">' + ring(r, pack(id).hue) + '<span class="grow"><b>' + pack(id).code + '</b><br><span class="muted" style="font-size:12.5px">' + (r.known == null ? 'Not measured' : pc(r.known) + '% on the ' + pc(r.coverage) + '% measured') + paceTxt(id) + '</span></span><span class="mono muted">' + countdown(id, now).txt + '</span></div>'; }).join('') + '</div><p class="muted" style="font-size:12.5px">Ring number: your score on the topics you have tried. Dim arc: how much of the exam that covers.</p></div></div>';
    // Prediction check: the sealed estimate against the real score. This is the only external test of the model.
    const rows = marginRows(now);
    if (rows.length) h += '<div class="section-h"><h3>Prediction check</h3></div><div class="card mg small"><p class="muted" style="font-size:13px;margin:0 0 6px">Each estimate is sealed when its exam starts. Later practice cannot change it. Enter the real score when it comes back.</p>' + marginTable(rows) + marginKey(rows) + '</div>';
    h += '<div class="section-h"><h3>Settings & data</h3></div><div class="card pad"><div class="row">' +
      '<div class="audioset">' + audioControls() + '</div>' +
      '<label class="sw"><input type="checkbox" data-act="set" data-k="motion" ' + (st.settings.motion ? 'checked' : '') + '><span>Motion & shake</span></label>' + '</div>' +
      '<h3 style="margin-top:18px">Earlier copies</h3><p class="muted" style="font-size:13px;margin:4px 0 8px">One a day, for a week, in this browser.' + (M.courses.view.folder === 'granted' ? ' A second set goes to your course folder, under _moe/save.' : ' For a copy outside this browser, export the save or watch a folder under Courses.') + '</p><div class="list" id="copies"></div><div class="row" style="margin-top:14px">' +
      '<button class="btn small" data-act="export">Export save</button><label class="btn small">Import file<input type="file" accept=".json,application/json" data-act="import" hidden></label><button class="btn small" data-act="paste-save">Paste save</button>' +
      '<button class="btn small" data-act="copy-unknown">Copy error log (' + st.unknownErrors.length + ' unknown, ' + st.disputes.length + ' disputes' + ((st.crashes || []).length ? ', ' + st.crashes.length + ' crashes' : '') + ')</button><span class="spacer"></span><button class="btn small danger" data-act="reset">Reset all</button></div></div>';
    return h;
  }

  // ---------- error log: everything needed to reproduce a problem, as one paste ----------
  const APP_VERSION = '2.0-phase3.3';
  function plain(html, n) { const t = String(html || '').replace(/<svg[\s\S]*?<\/svg>/g, ' [chart] ').replace(/<(table|tr)[^>]*>/g, ' | ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); return n && t.length > n ? t.slice(0, n) + '…' : t; }
  function itemInfo(e) {
    const o = { kc: e.kc, seed: e.seed, when: new Date(e.t).toISOString() };
    try {
      const it = M.makeItem(e.kc, e.seed);
      o.surface = it.surface; o.question = plain(it.prompt, 500);
      o.steps = it.steps.map((st, i) => ({ label: st.label || 'Answer', kind: st.kind, key: st.na ? 'does not apply' : plain(fmtAns(st)), you: e.inputs && e.inputs[i] ? plain(youText(st, e.inputs[i])) : '' }));
      // how it was graded, so a dispute can be checked without the save
      if (e.inputs && e.inputs.length) { const g = M.gradeItem(it, e.inputs); o.credit = Math.round(g.credit * 100) / 100; g.results.forEach((r, i) => { if (r.need != null) o.steps[i].ideas = r.got + ' of ' + r.need + ' needed'; }); }
    } catch (err) { o.regenError = String(err.message || err); }
    if (e.tag) o.tag = e.tag;
    if (e.note) o.note = e.note;
    return o;
  }
  function errorLog() {
    const st = S();
    return JSON.stringify({
      app: 'Margin of Error', version: APP_VERSION, exported: new Date().toISOString(), browser: navigator.userAgent, screen: innerWidth + 'x' + innerHeight,
      crashes: (st.crashes || []).slice(-30),
      disputes: st.disputes.slice(-40).map(itemInfo),
      unknownErrors: st.unknownErrors.slice(-60).map(itemInfo),
    }, null, 1);
  }
  function logCrash(msg, where, stack) {
    try {
      const st = S(); if (!st) return;
      st.crashes = st.crashes || [];
      st.crashes.push({ t: new Date().toISOString(), msg: String(msg || '').slice(0, 300), where: String(where || '').slice(0, 160), stack: String(stack || '').slice(0, 900), screen: UI.screen, kc: UI.run && UI.run.cur && UI.run.cur.item ? UI.run.cur.item.kc : null });
      if (st.crashes.length > 40) st.crashes.splice(0, st.crashes.length - 40);
      M.save();
    } catch (e) { /* never throw from the error handler */ }
  }
  M.logCrash = logCrash;

  function renderHelp() {
    const card = (t, b, c) => '<div class="card pad' + (c ? ' ' + c : '') + '"><h3>' + t + '</h3>' + b + '</div>', tx = (x) => '<p class="dim" style="font-size:14px">' + x + '</p>';
    const pay = (c, x) => { const v = Math.round(M.payout(c, x)); return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); };
    return '<div class="kicker">Rules</div><h2 style="margin:4px 0 14px">How Margin of Error scores you</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">' +
      card('Your bet', '<table class="mini"><tr><th>Bet</th><th>If you expect</th><th>All right</th><th>3/4 right</th><th>Half right</th><th>None</th></tr>' + [1, 2, 3].map((c) => '<tr><td>' + M.CHIPS[c].name + '</td><td>' + M.CHIPS[c].rule + '</td>' + [1, 0.75, 0.5, 0].map((x) => '<td>' + pay(c, x) + '</td>').join('') + '</tr>').join('') + '</table>' +
        tx('Fill the boxes, then choose your light: that hands the answer in. By key: Enter in the last box, then 1, 2 or 3. You bet on how much of the credit you will earn. Every bet pays in proportion to your credit, so one wrong unit never costs the whole bet. The scale follows certainty-based marking from UCL: you earn the most by betting what you believe. What bets pay is called Insight. A quarter of it becomes XP.'), 'wide') +
      card('The world', tx('A campus stands on the hill, and under every course there is a shaft. What you have not learned yet lives down there in the dark. Your mistakes put on masks and wait for you. You go down with a lantern, and the lantern is your confidence.') + tx('What you learn stays lit as veins in the rock. Each finished session is a star, each rank a lit window on campus. The exam is dawn: the sky begins to turn three days before it.')) +
      card('The dive', tx('Choose a door, solve, go on. You carry ' + 3 + ' lamps. An answer that earns less than half the credit puts one out. Hollows relight them, and some rooms give a lens that lasts for the dive. The bet never costs a lamp, so an honest bet stays the best bet.') + tx('What you miss leaves an echo further down, and the Warden at the bottom is made of it. A full answer hits it once, half an answer half as much, and a miss feeds it. When all lamps are out, you get one match. You always keep what you earned.') + tx('A lens that tells you something about your answer makes it a helped answer. It pays half and does not count as proof.')) +
      card('When you miss', tx('The solution stops at the line that broke. Choose the version that is right: the others are what one slip would write, and one of them may be yours. The right one lights the rest. You can always go on, or press Show me.') + tx('Lighting a line is practice, not proof. The skill counts only when you solve a new problem later.')) +
      card('Your own course', tx('Drop your slides or notes on any screen. The game finds the course and cuts questions from your own lines, without an AI. A bad one leaves with one click, and costs nothing.') + tx('For problems with changing numbers, an AI you choose writes them from your notes. The game checks each one, and nothing from an AI plays before you say so. A course opens from the top down, so week 2 never asks for week 12. If your class is further, open that level on the home screen.') + tx('Put a course away on the Courses screen when you do not need it. It keeps everything, and nothing in it hunts you. The game does it for you when the last exam is over. Bring it back with one click.')) +
      card('Nemeses', tx('Every numeric problem knows the answers that common mistakes produce. If yours matches one, that error becomes a named nemesis. It ambushes you after 3 hours. Beat it once, then again after a night, on a different kind of problem where one exists. A week later it tries once more with no warning. Miss nothing and its mask is sealed.') + tx('Hits pay +' + M.BOUNTY.wound + ', the kill +' + M.BOUNTY.defeat + ', the seal +' + M.BOUNTY.seal + '. Fall for it in an ambush and it heals and steals ' + Math.abs(M.BOUNTY.steal) + '. Only a win without a hint hurts it. An ambush is announced only on a problem where its error can really happen. When you put a course away, its nemeses rest.')) +
      card('Skills and memory', tx('Never tried, tried, shaky, solid, <b class="t-proven">proven</b>: dark to fully lit. Proven needs two wins after a gap, one of them overnight, a win on a second kind of problem, your latest attempt right, and a memory that is still fresh. Hints and revealed solutions are not wins.') + tx('How long a skill stays fresh comes from a forgetting curve (FSRS, the open scheduler Anki uses). Each win after a real gap stretches it. The curve was fitted to flashcards, so treat the dates as a guide.')) +
      card('What the estimate means', tx('The app keeps two numbers apart: your score on what is measured, and how much of the exam is measured. A topic you never tried is shown as not measured, never as failed. Under half measured, it gives no estimate.') + tx('Each estimate is sealed when its exam starts. Enter your real score later and the app shows its own margin of error.')) +
      card('Check what you know', tx('One problem per skill, no ambushes, no repeats. Use it first in a new course to find out what you can skip, or weeks later to find out what you kept.')) +
      card('Gauntlets and mock exams', tx('A gauntlet is three look-alike problems, sealed: no key, no marking, no hint and no score until all three are in. A mock exam works the same way, with a clock. Its points follow the exam’s blueprint, 100 in all. Unanswered problems score zero.')) +
      card('Length', tx('A run aims for about 25 minutes. The app times each problem while it is on screen and sets the number of problems from your own pace in that course.')) +
      card('Second looks', tx('Miss a problem in a run and a new version returns a few problems later. In a dive it returns as an echo. Recalling the fix after a short gap is what makes it stick.')) +
      card('Exam conditions', tx('Work on paper. Enter only values and choices. Written answers are self-marked against key ideas. The game flags an idea you tick without words to back it.')) +
      card('Coach and brief', tx('The coach ranks your courses by how soon the exam is, its share of the grade, what is missing and which nemeses are due. The brief prints the errors you actually made, with fixes. Read it the morning of the exam.')) +
      card('Rank and feats', tx('XP records learning: right answers, wins after a gap, skills levelling up, nemeses beaten, honest bets. It is never taken away. Ranks have no cap. Some unlock a new voice or layer in the soundtrack.')) +
      card('Keyboard', tx('<span class="kbd">Enter</span> next empty box, then on · type a unit after the number, as in 2.5 m · <span class="kbd">1</span> <span class="kbd">2</span> <span class="kbd">3</span> bet and hand in · <span class="kbd">Esc</span> pause · <span class="kbd">A</span>–<span class="kbd">D</span> choose · <span class="kbd">J</span> journal, with <span class="kbd">Alt</span> while you type · <span class="kbd">F</span> formula sheet · <span class="kbd">M</span> mute music')) + '</div>';
  }

  // You walk through the door you chose: its arch grows past you while the next room lands. The game itself does not wait for it.
  function walkThrough(el) {
    const door = el.matches('.door') ? el : $('.door[data-c="' + el.dataset.c + '"]'), art = door && door.querySelector('.dr-i > *'); if (!art || !M.motionOn()) return;
    if (M.scene.staged()) { const r = door.querySelector('.dr-i').getBoundingClientRect(); UI.via = [r.left + r.width / 2, r.top + r.height * 0.56]; return; } // the room itself comes towards you (js/scene.js)
    const q = art.getBoundingClientRect(), d = document.createElement('div'); d.className = 'through'; d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'left:' + q.left + 'px;top:' + q.top + 'px;width:' + q.width + 'px;height:' + q.height + 'px'; d.appendChild(art.cloneNode(true)); document.body.appendChild(d); setTimeout(() => d.remove(), 720);
  }
  // The light leans toward what you point at: a bet shows its light before you choose it, a doorway answers with a note.
  let hovered = null, gazeAt = null;
  function gaze(e) {
    M.scene.gaze(e.clientX, e.clientY);
    const l = $$('.st-shaft .creature, .door.k-warden .creature, .ahead .creature'); if (!l.length || !M.motionOn()) return;
    if (!gazeAt) requestAnimationFrame(() => { const g = gazeAt; gazeAt = null; l.forEach((c) => { const r = c.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; const dx = g.x - r.left - r.width / 2, dy = g.y - r.top - r.height * 0.42, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) * 1.9; c.style.setProperty('--gx', (dx / d * k).toFixed(2) + 'px'); c.style.setProperty('--gy', (dy / d * k).toFixed(2) + 'px'); }); });
    gazeAt = { x: e.clientX, y: e.clientY };
  }
  function onHover(e) {
    const b = e.target.closest && e.target.closest('.betbtn:not([disabled]), .door:not([disabled]), .hero .actions .btn.primary'); if (b === hovered) return; hovered = b;
    if (b && b.matches('.btn.primary')) M.scene.kick('chip');
    M.scene.point(b && b.matches('.door') ? $$('.door').indexOf(b) : -1);
    M.scene.preview(b && b.matches('.betbtn') ? +b.dataset.c : null); if (b && b.matches('.door')) M.sfx('hover', $$('.door').indexOf(b));
  }

  // ---------- events ----------
  // acts that make their own sound (or none)
  const QUIET = new Set(['again', 'book', 'away', 'dv2-enter', 'dv2-lens', 'dv2-match', 'dv2-rest', 'fork', 'map-view', 'pick-drill', 'peek', 'beast-filter', 'tree-sel', 'beast', 'skip-ledger', 'actual', 'relight', 'relight-show', 'len', 'share', 'coach-go', 'bet', 'unit', 'choose', 'submit', 'score', 'giveup', 'start', 'resume', 'course', 'sheet', 'set', 'vol', 'tick', 'reasonok', 'course-sel', 'import', 'triage-mark', 'drill', 'errtag', 'install', 'trace', 'tooeasy', 'blank']);
  function onClick(e) {
    if (UI.screen === 'debrief' && UI.debrief && UI.debrief.beat < 3 && UI.debrief.hurry && !e.target.closest('.modal')) { e.preventDefault(); UI.debrief.hurry(); return; }
    setTimeout(() => M.dress(document), 0); // a sheet or a card that opens on this click
    if (UI.audioOpen && !e.target.closest('.audiowrap')) { UI.audioOpen = false; const pop = $('#audiopop'); if (pop) pop.hidden = true; const sb = $('#soundbtn'); if (sb) sb.setAttribute('aria-expanded', 'false'); }
    if (UI.stratum && UI.screen === 'home' && !e.target.closest('.stratum.open')) openLevel(null);
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const run = UI.run;
    if (/^(go|endrun)$/.test(act)) UI.audioOpen = false;
    if (act === 'dv2-enter') walkThrough(el);
    if (act === 'dv2-lens') { M.motes(el.querySelector('.glass'), $('.bk-i'), 6); M.book.fresh = el.dataset.k; } // the words of a lens go into the book
    if (/^dv2-/.test(act)) { const x = M.descent.act(act.slice(4), el); if (x === 'end') { finishRun(); return; } if (x === 'problem') nextEncounter(); if (x) { saveRun(); render(); scrollTo({ top: 0 }); focusFirst(); } return; }
    if (/^cx-/.test(act)) { if (el.dataset.go) { UI.screen = el.dataset.go; UI.visit = (UI.visit || 0) + 1; } M.courses.act(act.slice(3), el); return; }
    if (/^dv-/.test(act)) { M.dive.act(act.slice(3), el); return; }
    if (!QUIET.has(act)) M.sfx('ui');
    switch (act) {
      case 'audio-menu': {
        UI.audioOpen = !UI.audioOpen;
        const pop = $('#audiopop'); if (pop) pop.hidden = !UI.audioOpen;
        el.setAttribute('aria-expanded', UI.audioOpen);
        if (UI.audioOpen && inRun()) $('button', pop).focus({ preventScroll: true });
        break;
      }
      case 'go': if (el.dataset.to === 'home' && UI.screen === 'run') { go('home'); return; } go(el.dataset.to); break;
      case 'course': S().settings.course = el.dataset.id; M.save(); render(); M.sfx('select', M.packOrder.indexOf(el.dataset.id)); break;
      case 'len': S().settings.sessionMin = +el.dataset.v; M.save(); render(); { const b = document.querySelector('[data-act="len"][data-v="' + el.dataset.v + '"]'); if (b) b.focus({ preventScroll: true }); } break;
      case 'share': {
        const txt = M.descent.shareText(UI.debrief.run), fail = () => dialog({ title: 'Your result', body: 'Select and copy it.', input: true, rows: 4, value: txt, ok: 'Close', cancel: false });
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('Result copied. It shows your path, not the questions.', 2600), fail); else fail();
        break;
      }
      case 'start': M.sfx(el.dataset.mode === 'descent' ? 'toll' : 'start'); leaveCampus(el.dataset.course || (UI.debrief && UI.screen === 'debrief' ? UI.debrief.run.course : selCourse()), el.dataset.mode); break;
      case 'resume': M.sfx('start'); if (el.dataset.course && S().waiting[el.dataset.course]) takeUp(el.dataset.course); UI.run = wake(loadSavedRun()); if (UI.run) { S().settings.course = UI.run.course; UI.screen = 'run'; } render(); focusFirst(); break;
      case 'drill': M.sfx('start'); safeStart(el.dataset.kc ? el.dataset.kc.split('.')[0] : el.dataset.course, 'drill', el.dataset.topic ? { topic: el.dataset.topic, n: 6 } : { kc: el.dataset.kc, n: 5 }); break;
      case 'map-view': UI.mapView = el.dataset.v; render(); break;
      case 'stratum': openLevel(UI.stratum === el.dataset.t ? null : el.dataset.t); break;
      case 'reach': S().reach = S().reach || {}; S().reach[el.dataset.c] = el.dataset.t; M.save(); render(); toast('Dives now reach this far.'); break;
      case 'fork': { collectInputs(); const l = M.descent.fork(run, run.cur); M.sfx(l.length && l.every((x) => x.ok) ? 'win' : 'nope', 1); saveRun(); render(); toast(l.length ? l.filter((x) => x.ok).length + ' of ' + l.length + ' ring true.' : 'Fill in a box first.', 2600); break; }
      case 'pick-drill': UI.mapView = 'list'; go('map'); break;
      case 'tree-sel': {
        UI.treeSel = el.dataset.kc; M.sfx('select', 2);
        $$('.node').forEach((b) => { const on = b.dataset.kc === UI.treeSel; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
        const tp = $('#treepanel'), c = selCourse(), p = pack(c), now = Date.now(), nemBy = {};
        M.activeNemeses(c).forEach((n) => { const m = M.getMisc(c, n.id); ((m && m.kcs) || [n.kc]).forEach((id) => { (nemBy[id] = nemBy[id] || []).push(n); }); });
        if (tp) { tp.innerHTML = treePanel(UI.treeSel, now, nextSkill(p, now), nemBy); tp.classList.remove('told'); void tp.offsetWidth; tp.classList.add('told'); const r = tp.getBoundingClientRect(); if (r.top > innerHeight - 120 || r.bottom < 80) tp.scrollIntoView({ block: 'nearest', behavior: M.motionOn() ? 'smooth' : 'auto' }); }
        break;
      }
      case 'beast': beastSheet(el.dataset.key); break;
      case 'beast-filter': UI.beastCourse = el.dataset.id || ''; render(); break;
      case 'peek': e.stopPropagation(); UI.beastCourse = el.dataset.id; go('beasts'); setTimeout(() => beastSheet(el.dataset.key), 60); break;
      case 'endrun':
        if (run && run.mode === 'boss' && !run.marking && (run.sealed || []).length) {
          dialog({ title: 'Hand in the exam now?', body: 'Items you have not handed in score zero. You then mark your written answers and see your results.', ok: 'Hand in' }).then((v) => { if (v) startMarking('early'); });
        } else if (run && run.mode === 'boss' && run.marking) scoreMock();
        else if (run && run.gauntlet && (run.gauntlet.sealed || []).length && run.cur.phase !== 'gmark') { run.gauntlet.early = true; closeGauntlet(); }
        else if (run && run.mode === 'descent' && run.hist.length && !run.d.end) dialog({ title: 'Surface now?', body: 'You keep everything you earned. The Warden stays where it is.', ok: 'Surface', cancel: 'Dive on' }).then((v) => { if (v) finishRun(); });
        else if (run && run.hist.length) finishRun(); else { UI.run = null; saveRun(); go('home'); }
        break;
      case 'triage-mark': {
        M.sfx(el.dataset.v === '1' ? 'pip' : 'ui', 2); run.cur.triage = el.dataset.v === '1' ? 'hit' : 'miss';
        const pl = S().plans = S().plans || {}; const k = pl[run.course] = pl[run.course] || { hit: 0, n: 0 }; k.n++; if (run.cur.triage === 'hit') k.hit++; M.save();
        saveRun(); render(); const nb = $('#nextbtn'); if (nb) nb.focus({ preventScroll: true }); break;
      }
      case 'bet': placeBet(+el.dataset.c); break;
      case 'unit': { const i = +el.dataset.step; setUnit(i, el.dataset.u); M.sfx('select', 1); if (e.detail === 0) { const box = $('#in' + i), nx = box && nextEmptyField(box); if (nx) nx.focus(); else if (box && box.value.trim() && UI.screen === 'run' && !run.cur.chips) submit(); } break; } // by key: on to the next box
      case 'choose': { collectInputs(); const i = +el.dataset.step; const k = el.dataset.k; liveBox().inputs[i].choice = k === 'true' ? true : k === 'false' ? false : +k; M.sfx('select', k === 'true' ? 4 : k === 'false' ? 1 : +k); if (UI.screen === 'dive') { M.save(); render(); const b = $('.opt[data-step="' + i + '"][data-k="' + k + '"]'); if (b) b.focus({ preventScroll: true }); break; } saveRun(); render(); break; }
      case 'submit': submit(); break;
      case 'gscore': M.sfx('submit'); revealGauntlet(); break;
      case 'away': switchCourse(el.dataset.id, !M.away(el.dataset.id)); break;
      case 'book': { const k = e.target.closest('[data-k]'); M.book.open(k ? k.dataset.k : null); break; }
      case 'hint': if (run.gauntlet && run.cur.spec.gauntlet) break; { collectInputs(); const cur = run.cur, first = !cur.assisted; cur.assisted = true; if (cur.item.triage && !cur.triage) cur.triage = 'shown-hint'; else { const id = stuckLine(cur); if (id) (cur.hintLines = cur.hintLines || []).push(id); } saveRun(); render(); if (first) toast('Hint shown. A right answer now earns credit, but it does not count as a win.'); break; }
      case 'leaveout': leaveOut().catch((e2) => toast(e2.message)); break;
      case 'giveup': collectInputs(); resolve(true); break;
      case 'blank': collectInputs(); run.cur.blank = true; resolve(true); break;
      case 'tooeasy': run.cur.tooEasy = true; run.queue.unshift({ kc: run.cur.item.kc, hard: true }); run.target++; saveRun(); render(); { const nb = $('#nextbtn'); if (nb) nb.focus({ preventScroll: true }); } break;
      case 'again': { const c = run && run.cur; if (c) { const m = c.actEnd || 'you'; M.act.run(c, m, M.act.MS); } break; }
      case 'relight': case 'relight-show': {
        const camp = run.cur.phase === 'camp', st = camp ? run.d.studyLit : run.cur.relit; if (!M.relight.open(st)) break;
        let res = 'lit'; if (act === 'relight') res = M.relight.pick(st, +el.dataset.i); else M.relight.show(st);
        if (!res) break;
        if (!camp && res === 'lit') { const h = run.hist[run.hist.length - 1]; if (h) h.relit = st.shown ? 0 : st.tried.length; }
        saveRun(); render();
        if (res === 'lit') lightLine(st); else { M.sfx('nope'); M.scene.snuff(0.2); const b = $('.rlb:not([disabled])'); if (b) b.focus({ preventScroll: true }); }
        break;
      }
      case 'trace': {
        const cur = run.cur, v = +el.dataset.v, x = v >= 0 ? cur.trace.hyps[v] : cur.trace.hyps[0]; cur.traceAns = v;
        const twice = M.recordTrace(cur.item.kc, cur.item.seed, x.kind, x.p, v >= 0);
        const e = S().unknownErrors.slice().reverse().find((q) => q.seed === cur.item.seed && q.kc === cur.item.kc); if (e) e.trace = v >= 0 ? x.kind : 'no';
        if (twice && !cur.tagNem) { const r = M.spawnOrFeedNemesis(cur.item.course, 'tag:' + cur.item.kc, cur.item.kc, cur.item.surface); if (r.event !== 'retired') { cur.tagNem = r.nemesis.key; r.nemesis.tag = x.kind; M.sfx('spawn'); } }
        M.save(); saveRun(); render(); { const nb = $('#nextbtn'); if (nb) nb.focus({ preventScroll: true }); }
        break;
      }
      case 'tick': {
        const i = +el.dataset.step, k = +el.dataset.k; run.cur.inputs[i].ticks[k] = el.checked; saveRun();
        const lab = el.closest('.idea'); const idea = run.cur.item.steps[i].ideas[k];
        let fl = lab.querySelector('.flag'); const warn = el.checked && M.ideaMentioned(run.cur.inputs[i].value, idea) === false;
        if (warn && !fl) { fl = document.createElement('span'); fl.className = 'flag'; fl.textContent = '⚠ Your answer doesn’t use the expected wording. Sure you covered it?'; lab.lastElementChild.appendChild(fl); }
        if (!warn && fl) fl.remove();
        break;
      }
      case 'mtick': {
        const c = sealedNow()[+el.dataset.s], i = +el.dataset.step, k = +el.dataset.k;
        c.inputs[i].ticks[k] = el.checked; saveRun();
        const lab = el.closest('.idea'); const idea = c.item.steps[i].ideas[k];
        let fl = lab.querySelector('.flag'); const warn = el.checked && M.ideaMentioned(c.inputs[i].value, idea) === false;
        if (warn && !fl) { fl = document.createElement('span'); fl.className = 'flag'; fl.textContent = '⚠ Your answer doesn’t use the expected wording. Sure you covered it?'; lab.lastElementChild.appendChild(fl); }
        if (!warn && fl) fl.remove();
        break;
      }
      case 'mreason': { const c = sealedNow()[+el.dataset.s]; c.inputs[+el.dataset.step].reasonOk = el.checked; saveRun(); break; }
      case 'mscore': M.sfx('submit'); scoreMock(); break;
      case 'errtag': {
        const cur = run.cur, v = el.dataset.v;
        if (!cur.errTag) { run.xpLog = run.xpLog || { wound: 0, defeat: 0, tag: 0 }; run.xpLog.tag++; }
        cur.errTag = v;
        const log = S().unknownErrors; const e = log.slice().reverse().find((x) => x.seed === cur.item.seed && x.kc === cur.item.kc);
        if (e) { e.tag = v; e.course = cur.item.course; }
        // Name it to hunt it: the first tag on this item spawns (or feeds) the skill's personal nemesis; a change renames it.
        if (!cur.tagNem) {
          const r = M.spawnOrFeedNemesis(cur.item.course, 'tag:' + cur.item.kc, cur.item.kc, cur.item.surface);
          if (r.event !== 'retired') { cur.tagNem = r.nemesis.key; cur.tagEvent = r.event; M.sfx(r.event === 'feed' ? 'lose' : 'spawn'); } else M.sfx('ui');
        }
        const nm = cur.tagNem && S().nemeses[cur.tagNem]; if (nm) nm.tag = v;
        M.save(); saveRun(); render();
        { const tb = $('.tagborn'); if (tb && M.motionOn()) tb.classList.add('in'); }
        break;
      }
      case 'coach-go': S().settings.course = el.dataset.id; M.save(); M.sfx(el.dataset.mode === 'descent' ? 'toll' : 'start'); leaveCampus(el.dataset.id, el.dataset.mode); break;
      case 'print': $$('details').forEach((d) => { d.open = true; }); window.print(); break;
      case 'reasonok': { const i = +el.dataset.step; run.cur.inputs[i].reasonOk = el.checked; saveRun(); break; }
      case 'score': resolve(false); break;
      case 'next': proceed(); break;
      case 'ledger-full': { UI.ledgerFull = !UI.ledgerFull; if (UI.debrief && UI.debrief.playing && UI.debrief.skip) UI.debrief.skip(); const l = $('#ledger'); l.classList.toggle('full', UI.ledgerFull); el.textContent = UI.ledgerFull ? 'Less' : 'Explain'; el.setAttribute('aria-expanded', UI.ledgerFull); break; }
      case 'skip-ledger': if (UI.debrief && UI.debrief.playing && UI.debrief.skip) UI.debrief.skip(); break;
      case 'install': { const pr = UI.installPrompt; if (!pr) break; UI.installPrompt = null; pr.prompt(); (pr.userChoice || Promise.resolve()).then(() => render(), () => render()); break; }
      case 'credit-ok': S().prog.creditSeen = true; M.save(); render(); break;
      case 'gnext': {
        const ovs = run.pendingOverlays || []; run.pendingOverlays = [];
        const early = run.gauntlet && run.gauntlet.early; run.gauntlet = null;
        if (run.mode === 'descent' && !early) { ovs.forEach(showOverlay); const nx = M.descent.next(run); if (nx === 'end') finishRun(); else { if (nx === 'problem') nextEncounter(); saveRun(); render(); scrollTo({ top: 0 }); focusFirst(); } break; }
        if (early || run.index >= run.target) { finishRun(); ovs.forEach(showOverlay); return; }
        ovs.forEach(showOverlay);
        nextEncounter(); saveRun(); render(); scrollTo({ top: 0 });
        break;
      }
      case 'exam-date': {
        const id = el.dataset.id, had = S().examDates[id], pad = (n) => String(n).padStart(2, '0'), d = had && new Date(had);
        dialog({ title: 'When is your exam?', input: 'date', value: d ? d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : '', ok: 'Set' }).then((v) => {
          if (v === null) return; const t = new Date(v).getTime(); if (t && t < Date.now()) { toast('That day is over. Pick one that lies ahead.', 3000); return; } if (t) { S().examDates[id] = t; delete S().reopened[id]; } else delete S().examDates[id]; M.save(); render();
        });
        break;
      }
      case 'dispute': {
        // the open item, a gauntlet result (data-g) or a mock-exam review item (data-h)
        const src = el.dataset.g != null && run && run.gauntlet ? run.gauntlet.res[+el.dataset.g] : el.dataset.h != null && UI.debrief ? UI.debrief.run.hist[+el.dataset.h] : run && run.cur && run.cur.item ? { kc: run.cur.item.kc, seed: run.cur.item.seed, surface: run.cur.item.surface, inputs: run.cur.inputs } : null;
        if (!src) break;
        const it = { kc: src.kc, seed: src.seed, surface: src.surface || (src.seed == null ? '' : (function () { try { return M.makeItem(src.kc, src.seed).surface; } catch (e) { return ''; } })()) };
        dialog({ title: 'Dispute this item', body: 'What looks wrong? It is saved with the item\'s seed so it can be reproduced and fixed.', input: true, placeholder: 'e.g. the key says 4.2 m/s, I get 4.6 m/s', ok: 'Log dispute' }).then((note) => {
          if (note && note.trim()) { S().disputes.push({ t: Date.now(), kc: it.kc, seed: it.seed, surface: it.surface, note: note.trim(), inputs: src.inputs || [] }); M.save(); toast('Dispute logged.'); }
        });
        break;
      }
      case 'sheet': { const d = $('#drawer'); if (d) { d.classList.toggle('open'); M.sfx('drawer'); } break; }
      case 'copy-out': M.safe.download(); toast('Saved to your Downloads.'); { const n = $('.nudge.safe'); if (n) n.remove(); } break;
      case 'copy-back': dialog({ title: 'Go back to this copy?', body: 'Your progress since then is put aside as a copy of its own, so you can undo this.', ok: 'Go back to it' }).then((v) => { if (v) M.safe.restore(+el.dataset.t).then(() => { UI.run = null; saveRun(); toast('You are back at that copy.'); render(); }, (err) => toast(err.message)); }); break;
      case 'export': {
        S().copied = Date.now();
        try {
          const blob = new Blob([M.exportJSON()], { type: 'application/json' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'margin-of-error-save-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        } catch (e) { /* sandboxed: fall through to copy */ }
        dialog({ title: 'Your save', body: 'If no file downloaded, copy this text and paste it into "Paste save" on the other device.', input: true, rows: 6, value: M.exportJSON(), ok: 'Copy', cancel: 'Close' }).then((v) => { if (v != null && navigator.clipboard) navigator.clipboard.writeText(v).then(() => toast('Copied.'), () => toast('Select the text and copy it manually.')); });
        break;
      }
      case 'paste-save': {
        dialog({ title: 'Paste save', body: 'Paste the text from "Export save" on your other device. This replaces progress on this device.', input: true, rows: 6, ok: 'Import', danger: true }).then((v) => {
          if (v) M.safe.aside('before an import').then(() => { M.importJSON(v); toast('Save imported.'); render(); }).catch((err) => toast('Import failed: ' + err.message, 4200));
        });
        break;
      }
      case 'copy-unknown': {
        const txt = errorLog();
        const copy = (t) => (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject(new Error('no clipboard')));
        copy(txt).then(() => toast('Error log copied. Paste it to Claude to diagnose.'), () => {});
        dialog({ title: 'Error log', body: 'Copied to your clipboard if the browser allowed it. If not, select all of this text and copy it.', input: true, rows: 10, value: txt, ok: 'Copy again', cancel: 'Close' }).then((v) => { if (v != null) copy(v).then(() => toast('Copied.'), () => toast('Select the text and copy it manually.')); });
        break;
      }
      case 'reset': dialog({ title: 'Erase all progress?', body: 'This clears all mastery, nemeses and history. One copy stays in this browser under Stats → Earlier copies.', ok: 'Erase everything', danger: true }).then(async (v) => { if (v) { await M.safe.copy('before a reset'); M.resetAll(); UI.run = null; saveRun(); toast('Reset.'); go('home'); } }); break;
    }
  }
  function onChange(e) {
    const el = e.target;
    if (/^cx-/.test(el.dataset.act || '')) { M.courses.change(el.dataset.act.slice(3), el); return; }
    if (el.dataset.act === 'course-sel') { S().settings.course = el.value; M.save(); render(); return; }
    if (el.dataset.act === 'actual') { const v = parseFloat(el.value); S().actual = S().actual || {}; if (Number.isFinite(v) && v >= 0 && v <= 110) S().actual[el.dataset.id] = v; else delete S().actual[el.dataset.id]; M.save(); setTimeout(() => { const id = document.activeElement && document.activeElement.id; render(); const f = id && document.getElementById(id); if (f) f.focus({ preventScroll: true }); }, 0); return; }
    if (el.dataset.act === 'set') {
      S().settings[el.dataset.k] = el.checked; M.save(); applySettings();
      if (el.dataset.k === 'sound' || el.dataset.k === 'music') { if (M.audio) M.audio.apply(); syncAudioUI(); M.sfx('ui'); }
      return;
    }
    if (el.dataset.act === 'vol') { M.save(); if (el.dataset.k === 'sfxVol') M.sfx('win', 1); return; }
    if (el.dataset.act === 'lead') { S().settings.lead = el.value; M.save(); if (M.audio) M.audio.refresh(); M.sfx('preview', el.value); syncAudioUI(); return; }
    if (el.dataset.act === 'import' && el.files && el.files[0]) {
      const r = new FileReader();
      r.onload = async () => { try { await M.safe.aside('before an import'); M.importJSON(r.result); const lost = (M.shelf && M.shelf.lost) || []; toast('Save imported.' + (lost.length ? ' Not usable any more: ' + lost.join(', ') + '.' : ''), lost.length ? 5000 : 2200); render(); } catch (err) { toast('Import failed: ' + err.message); } };
      r.readAsText(el.files[0]); return;
    }
    if (el.dataset.f === 'unit' && liveBox()) { setUnit(+el.dataset.step, el.value); return; }
    if (el.dataset.f === 'value' && UI.screen === 'run' && liveBox()) takeUnits();
  }
  function onInput(e) {
    const el = e.target;
    if (el.dataset.act === 'vol') { S().settings[el.dataset.k] = (+el.value) / 100; el.style.setProperty('--v', el.value + '%'); if (M.audio) M.audio.apply(); return; }
    if (UI.screen === 'dive' && M.dive.input(el)) return;
    if (!liveBox() || el.dataset.step == null || !el.dataset.f) return;
    const i = +el.dataset.step; const cur = liveBox();
    cur.inputs[i][el.dataset.f] = el.value;
    const step = cur.item.steps[i];
    { const g = step.kind === 'word' && $('#gap'); if (g) g.textContent = el.value; }
    const pv = $('#pv' + i);
    if (pv && el.dataset.f === 'value') {
      let txt = '', reads = false;
      try {
        const sp = step.kind === 'num' && splitUnit(step, el.value.trim()), v = sp ? sp.value : el.value.trim();
        if (step.kind === 'num' && step.units && (sp || !cur.inputs[i].unit)) paintUnits(i, sp ? sp.unit : '');
        if (v) {
          if (/^[-+]?[\d.,]+(e[-+]?\d+)?$/i.test(v) && step.kind === 'num') { M.evalExpr(v.replace(/,/g, '')); reads = true; } // a plain number needs no echo
          else if (step.kind === 'num' || (step.kind === 'expr' && !(step.vars && step.vars.length))) { const x = M.evalExpr(v.replace(/x\s*10\^/gi, '*10^')); txt = '= ' + (Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-3 && x !== 0) ? x.toExponential(4) : M.trimNum(x, 6)); }
          else if (step.kind === 'expr') { M.parse(v); txt = 'reads OK'; }
          else if (step.kind === 'eqn') { v.split('=').forEach((x) => M.parse(x)); txt = v.includes('=') ? 'reads OK' : 'reads OK (taken as … = 0)'; }
          else if (step.kind === 'basis') { const L = M.parseVecList(v); txt = L.length ? L.length + ' vector' + (L.length > 1 ? 's' : '') + ': ' + L.map((p) => '(' + p.map((x) => M.trimNum(x, 4)).join(', ') + ')').join(' ') : 'no vectors (zero space)'; }
          else if (step.kind === 'solves') txt = '(' + M.parseVector(v).map((x) => M.trimNum(x, 4)).join(', ') + ')';
          else if (step.kind === 'vec') txt = '⟨' + M.parseVector(v).map((x) => M.trimNum(x, 4)).join(', ') + '⟩';
          else if (step.kind === 'set') txt = '{' + M.parseNumList(v).map((x) => M.trimNum(x, 4)).join(', ') + '}';
          else if (step.kind === 'pts') txt = M.parsePointList(v).map((p) => '(' + p.map((x) => M.trimNum(x, 4)).join(', ') + ')').join(' ');
          else if (step.kind === 'mat') txt = M.parseMatrix(v).map((r) => '[' + r.map((x) => M.trimNum(x, 4)).join('  ') + ']').join(' ');
        }
      } catch (err) { txt = '… ' + err.message; }
      pv.textContent = txt;
      el.classList.toggle('reads', reads || (!!txt && txt[0] !== '…')); // the box glows once it holds something the grader can read
    }
    syncReady();
    clearTimeout(onInput._t); onInput._t = setTimeout(UI.screen === 'dive' ? M.save : saveRun, 400);
  }
  function onKey(e) {
    if (document.querySelector('.modal')) return;
    const typingAny = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName) && document.activeElement.type !== 'checkbox' && document.activeElement.type !== 'range';
    if (e.key === 'Escape' && (UI.audioOpen || (inRun() && !$('.spawn')))) { // Esc opens and closes the pause menu
      const d = $('#drawer.open'), b = $('#soundbtn'); if (!UI.audioOpen && d) { d.classList.remove('open'); return; }
      if (b) { b.click(); if (!UI.audioOpen) { const t = inRun() && ($('#enc') || $('#nextbtn')); (t || b).focus({ preventScroll: true }); } } return;
    }
    if (!typingAny && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'm' || e.key === 'M')) {
      const st = S().settings;
      if (!st.sound) { st.sound = true; st.music = true; } else st.music = !st.music;
      M.save(); if (M.audio) M.audio.apply(); syncAudioUI();
      toast(st.music ? 'Music on' : 'Music muted', 1200); return;
    }
    if (e.key === 'Escape' && UI.screen === 'home' && UI.stratum) { const b = $('.stratum.open .st-row'); openLevel(null); if (b) b.focus({ preventScroll: true }); return; }
    if (UI.audioOpen && inRun()) return; // the menu is open: keys belong to it
    if (!e.ctrlKey && !e.metaKey && (e.altKey ? e.code === 'KeyJ' : !typingAny && /^j$/i.test(e.key)) && $('.bookbtn')) { e.preventDefault(); M.book.open(); return; }
    if (UI.screen === 'debrief' && UI.debrief && UI.debrief.beat < 3 && UI.debrief.hurry && ['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); UI.debrief.hurry(); return; }
    if (UI.screen === 'debrief' && UI.debrief && UI.debrief.playing && ['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); UI.debrief.skip(); return; }
    if (UI.screen === 'dive') { M.dive.key_(e, typingAny); return; }
    if (UI.screen !== 'run' || !UI.run) return;
    const cur = UI.run.cur;
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName);
    if (/^Arrow/.test(e.key) && document.activeElement && document.activeElement.matches('.unit')) { const l = $$('.unit[data-step="' + document.activeElement.dataset.step + '"]'), k = l.indexOf(document.activeElement) + (/Right|Down/.test(e.key) ? 1 : -1); e.preventDefault(); l[(k + l.length) % l.length].focus(); return; }
    if (/^[1-3]$/.test(e.key) && !typing && !e.ctrlKey && !e.altKey && !e.metaKey && !document.querySelector('.spawn') && document.querySelector('.rlb')) { const b = $('.rlb[data-i="' + (+e.key - 1) + '"]:not([disabled])'); if (b) { e.preventDefault(); b.click(); } return; }
    if (/^(map|lens|camp|dark)$/.test(cur.phase) && !document.querySelector('.spawn')) { // doors: 1, 2, 3, or Enter for the first
      if (e.ctrlKey || e.metaKey || e.altKey) return; const ds = $$('.doors .door'), b = /^[1-5]$/.test(e.key) ? ds[+e.key - 1] : e.key === 'Enter' && !(document.activeElement && document.activeElement.matches('button:not(#nextbtn)')) ? $('#nextbtn') : null; if (b && !b.disabled) { e.preventDefault(); b.click(); } return;
    }
    if (document.querySelector('.spawn')) { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); document.querySelector('.spawn [data-act="closeov"]').click(); } return; }
    if (!typing && (cur.phase === 'bet' || cur.phase === 'answer') && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); const b = $('.betbtn[data-c="' + e.key + '"]'); if (b) b.click(); return; }
    if (!typing && (e.key === 'f' || e.key === 'F') && $('#drawer')) { $('#drawer').classList.toggle('open'); M.sfx('drawer'); return; }
    if (!typing && cur.phase === 'answer' && /^[a-hA-H]$/.test(e.key)) {
      const ci = cur.item.steps.findIndex((s) => s.kind === 'choice' && cur.inputs[cur.item.steps.indexOf(s)].choice == null);
      const idx = ci >= 0 ? ci : cur.item.steps.findIndex((s) => s.kind === 'choice');
      if (idx >= 0) { const b = $('.opt[data-step="' + idx + '"][data-k="' + ('abcdefgh'.indexOf(e.key.toLowerCase())) + '"]'); if (b) { b.click(); return; } }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      if (document.activeElement && document.activeElement.tagName === 'TEXTAREA' && !e.ctrlKey && !e.metaKey) return;
      if (document.activeElement && document.activeElement.tagName === 'BUTTON' && !document.activeElement.matches('#nextbtn')) return;
      e.preventDefault();
      if (cur.phase === 'fb' && M.relight.open(cur.relit) && !cur.relitAsked) { cur.relitAsked = true; const b = $('#relight'); if (b) { b.scrollIntoView({ block: 'nearest' }); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); } M.sfx('nope'); return; } // the first Enter points at the dark line; the second one goes on
      if (cur.phase === 'answer' && typing) { takeUnits(); const at = document.activeElement, i = +at.dataset.step, s = cur.item.steps[i], ux = s && s.units && at.value.trim() && !cur.inputs[i].unit ? gapField(i) : null, nx = ux || nextEmptyField(at); if (nx) { nx.focus(); return; } }
      if (cur.phase === 'answer' && cur.lock && !cur.chips) { const b = $('#betbox'); if (b) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); } M.sfx('nope'); return; }
      if (cur.phase === 'answer') submit();
      else if (cur.phase === 'self') resolve(false);
      else if (cur.phase === 'fb') proceed();
      else if (cur.phase === 'gfb') $('[data-act="gnext"]').click();
      else if (cur.phase === 'gmark') $('[data-act="gscore"]').click();
    }
  }
  function applySettings() { document.body.classList.toggle('nomotion', !S().settings.motion); }
  function countTo(el, from, to, ms, dec) {
    if (!M.motionOn() || from === to) { el.textContent = dec ? to.toFixed(dec) : Math.round(to); return; }
    const t0 = performance.now();
    const stepF = (now) => {
      const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e;
      el.textContent = dec ? v.toFixed(dec) : Math.round(v);
      if (k < 1 && el.isConnected) requestAnimationFrame(stepF);
    };
    requestAnimationFrame(stepF);
  }
  function updateMood() {
    if (UI.hush) { if (UI.sceneWas && UI.run && UI.run.cur === UI.hush) { const st = Object.assign({}, UI.sceneWas, { chips: UI.hush.chips || 0, at: '.fb .verdict' }); try { M.scene.sync(st); } catch (e) { console.error(e); } return; } UI.hush = null; unhush(); } // the room does not know yet either
    let scene = 'home', course = selCourse(), ambush = false, intensity = 0, depth = 0, glow = 0, lamps = 1, fire = 0; // glow: how much light there is, so the music opens and closes with it. lamps: how many still burn. depth: the music sinks into the rock with you
    if (UI.screen === 'run' && UI.run) {
      const run = UI.run, ph = run.cur.phase;
      course = run.course;
      depth = run.d ? M.descent.depth(run.d) : 0; lamps = run.d ? Math.max(0, run.d.lamps) / run.d.max : 1; fire = ph === 'camp' ? 1 : 0;
      { const c = run.cur, o = ph === 'fb' && c.outcome; glow = o ? (o.ok ? 0.6 : c.relit && c.relit.done ? 0.35 : o.credit >= 0.5 ? (c.relit ? -0.25 : 0.4) : -0.7) : ph === 'answer' && run.mode !== 'boss' ? [0, 0.08, 0.3, 0.55][c.chips || 0] : 0; }
      if (/^(map|lens|camp)$/.test(ph)) scene = 'shaft'; else if (ph === 'dark') scene = 'dark';
      else if (ph === 'fb' || ph === 'gfb') scene = 'feedback';
      else if (run.mode === 'boss') scene = 'boss';
      else if (run.gauntlet && run.cur.spec.gauntlet) { scene = 'gauntlet'; intensity = run.gauntlet.sealed.length; }
      else { scene = 'solve'; ambush = !!(run.cur.spec.nemesis || run.cur.spec.warden); if (run.cur.spec.warden && M.descent.lastStand(run.d)) intensity = 3; }
    } else if (UI.screen === 'debrief' && UI.debrief) { scene = 'debrief'; course = UI.debrief.run.course; }
    else if (UI.screen === 'dive') { scene = 'solve'; course = 'math220'; } // the lessons belong to linear algebra
    M.scene.calm = scene === 'solve' || scene === 'boss' || scene === 'gauntlet';
    document.body.classList.toggle('gmode', scene === 'gauntlet');
    if (M.audio) M.audio.setMood({ scene, course, ambush, intensity, depth, glow, lamps, fire });
    syncScene();
  }
  // The room this moment of a run happens in, and who stands in it. The picture itself is js/stage.js.
  const DOWN = { robe: 0, lid: 0, crack: 1, tilt: 0.62, dy: 128 };
  function stageOf(run, st) {
    const cur = run.cur, ph = cur.phase, d = run.d, o = ph === 'fb' && cur.outcome, fresh = !!o && !cur.fbSeen && !o.revealed, wait = 90 + (cur.beat ? cur.beat.lag : 0), w = d && d.warden, sp = cur.spec || {}, last = M.descent.lastStand(d) && ph !== 'fb';
    const r = { kind: 'cave', seed: M.hashStr(run.started + ':' + (d ? d.at + (st.mode === 'map' ? 'm' : '') : run.index)), via: UI.via };
    if (d && (w || (ph === 'map' && $('.lair-in')))) { r.kind = 'lair'; r.seed = M.hashStr(run.started + ':w'); }
    if (ph === 'camp') r.kind = 'hollow';
    // Three kinds of door keep their promise: a vault is full of crystal, an echo stands under water, a trial has a pillar for each sealed answer.
    if (r.kind === 'cave') {
      const g = run.gauntlet, why = ph === 'lens' && d.offer ? d.offer.why : ''; if (why) r.seed = M.hashStr(run.started + ':' + d.at);
      if (sp.hard || why === 'vault') r.kind = 'crystal'; else if (sp.redeem || sp.retry) r.kind = 'water';
      else if ((g && (sp.gauntlet || /^(gfb|gmark)$/.test(ph))) || why === 'trial') { r.kind = 'pillars'; r.bowls = why ? [2, 2, 2] : ph === 'gfb' ? g.res.map((x) => (x.ok ? 2 : 3)) : [0, 1, 2].map((i) => (ph === 'gmark' || i < g.sealed.length ? 1 : 0)); if (!d) r.seed = M.hashStr(run.started + ':g' + g.name); }
    }
    if (d && (r.kind === 'lair' && (sp.warden || ph === 'map'))) {
      const dead = w && w.hp <= 0; r.fig = { key: M.descent.wardenKey(run), level: 3, to: dead ? DOWN : { crack: w && w.hp < w.max ? 0.2 + 0.8 * (1 - w.hp / w.max) : 0, heat: ph === 'map' ? 0.3 : last ? 0.62 : 0.12, k: last ? 1.34 : 1, dy: last ? 34 : 0 } }; if (last) r.tint = 0.4;
      if (fresh && w) { r.fig.act = w.last ? (dead ? 'fall' : 'hit') : 'lean'; r.fig.wait = wait; r.fig.ms = dead ? 1500 : 950; }
    } else if (sp.nemesis && ph !== 'gfb' && S().nemeses[sp.nemesis]) {
      const n = S().nemeses[sp.nemesis], h = o && (o.hits || []).find((x) => x.key === sp.nemesis && !x.hidden), dead = h && h.event !== 'wound'; r.fig = { key: sp.nemesis, level: M.creatureLevel(n), to: dead ? DOWN : { crack: n.hp < n.maxHp || h ? 1 : 0, heat: 0.12 } };
      if (fresh && (h || !o.ok)) { r.fig.act = h ? (dead ? 'fall' : 'hit') : 'lean'; r.fig.wait = wait; r.fig.ms = dead ? 1500 : 950; }
    } else if (d && ph === 'dark') r.fig = { key: M.descent.wardenKey(run), level: 0, to: { heat: 0.5 }, act: 'rise', ms: 2400 };
    if (ph === 'dark') r.tint = 0.22;
    return r;
  }
  // The light behind the page follows the game: your bet, the verdict, how deep you are, and what waits there.
  function syncScene() {
    const run = UI.screen === 'run' && UI.run, sc = M.scene, b = document.body; let st;
    if (run) {
      const cur = run.cur, ph = cur.phase, deep = run.d ? M.descent.depth(run.d) : Math.min(1, run.index / Math.max(1, run.target)) * 0.6, o = ph === 'fb' && cur.outcome;
      const mode = /^(map|lens|camp)$/.test(ph) ? 'map' : ph === 'dark' ? 'wrong' : o ? (o.ok ? 'right' : cur.relit && cur.relit.done ? 'relit' : o.credit >= 0.5 ? (cur.relit ? 'half' : 'right') : 'wrong') : 'solve'; // half: part of it is right and one line is still dark
      st = { mode, deep, chips: cur.chips || 0, boss: !!(cur.spec && (cur.spec.warden || cur.spec.nemesis)) && ph !== 'gfb', at: mode === 'relit' ? '.relight .relit' : ph === 'fb' ? '.fb .verdict' : '#betbox', known: mode === 'right' ? 0.16 : mode === 'relit' ? 0.12 : 0, light: mode === 'map' ? 0.8 : mode === 'right' ? 0.9 : mode === 'relit' ? 0.75 : mode === 'half' ? 0.4 : mode === 'wrong' ? 0.08 : [0.3, 0.42, 0.68, 1][cur.chips || 0] };
      st.room = stageOf(run, st); UI.via = null;
    } else if (UI.screen === 'debrief' && UI.debrief && !UI.debrief.run.d) st = { mode: 'end', deep: 0.1, light: 0.5, known: 0.1, room: { kind: 'cave', seed: M.hashStr('end' + UI.debrief.run.started) } };
    else st = { mode: document.querySelector('.world') ? 'home' : 'quiet', light: 0.3, dawn: dawnOf(selCourse()),
      tint: UI.screen === 'beasts' ? [0.085, 0.008, 0.022] : /^(term|home)$/.test(UI.screen) ? [0.075, 0.034, 0.018] : null, // where the masks hang; and morning, once the term is over
      known: /^(map|stats)$/.test(UI.screen) ? M.courseReadiness(selCourse()).mean * 0.08 : 0, // your skills glow in the rock behind them
 deep: UI.screen === 'dive' ? (parseFloat(b.style.getPropertyValue('--deep')) || 0) * 0.8 : null }; // a lesson goes down too
    if (st.mode === 'quiet') st.room = { kind: 'cave', seed: M.hashStr(UI.screen), tint: 1.25 }; // every page of the game is a place under the campus
    b.style.setProperty('--dawn', st.mode === 'home' ? st.dawn.toFixed(2) : 0); b.classList.toggle('inrun', !!run); b.classList.toggle('atend', UI.screen === 'debrief'); b.classList.toggle('athome', st.mode === 'home'); b.classList.toggle('bossroom', !!st.boss);
    UI.sceneWas = st; try { sc.sync(st); } catch (e) { console.error(e); } // a picture must never stop the game
  }
  function afterRender(entering) {
    if (UI.screen === 'run' && UI.run && UI.run.cur) M.act.mount(UI.run.cur);
    applySettings(); track();
    if (UI.run && UI.run.cur) UI.run.cur.betAnim = false;
    $$('[data-step][data-f="value"]').forEach((el) => { if (el.value) el.dispatchEvent(new Event('input', { bubbles: true })); });
    const main = $('#main');
    if (entering && main) {
      main.classList.add('enter');
      Array.from(main.children).forEach((c, i) => c.style.setProperty('--i', Math.min(i, 10)));
      $$('.tile', main).forEach((t, i) => t.style.setProperty('--t', Math.min(i, 40)));
      $$('[data-count]', main).forEach((el) => countTo(el, 0, +el.dataset.count, 900, +(el.dataset.dec || 0)));
    }
    if (UI.screen === 'run' && UI.run) {
      const run = UI.run, ph = run.cur.phase;
      const justFb = !entering && UI.lastPhase !== ph && ph === 'fb';
      if (!entering && UI.lastPhase && UI.lastPhase !== ph) {
        if (ph === 'answer') { const s = $('.steps'); if (s) s.classList.add('appear'); }
        if (ph === 'bet') { const b = $('.bet'); if (b) b.classList.add('appear'); }
      }
      UI.lastPhase = ph;
      const pb = $('#progbar'); if (pb) requestAnimationFrame(() => requestAnimationFrame(() => { pb.style.width = pb.dataset.to + '%'; }));
      const ins = $('#ins');
      if (ins) {
        const from = +ins.textContent, to = +ins.dataset.to;
        if (from !== to) {
          const go = () => { if (!ins.isConnected) return; countTo(ins, from, to, 650); const box = ins.parentNode; box.classList.remove('up', 'down'); void box.offsetWidth; box.classList.add(to > from ? 'up' : 'down'); };
          if (justFb && M.motionOn()) setTimeout(go, 700 + ((run.cur.beat && run.cur.beat.lag > 500 && run.cur.beat.lag) || 0)); else go();
        }
      }
      UI.hud = { started: run.started, ins: run.insight, pct: Math.min(100, (run.index / run.target) * 100) };
      if (run.gauntletIntro && entering) { run.gauntletIntro = false; setTimeout(() => M.sfx('gauntlet'), 60); }
      if (run.bossIntro) { run.bossIntro = false; saveRun(); if (run.cur.spec.nemesis && run.cur.phase === 'answer') { if (M.overlayBusy()) UI.pendingEntrance = run.cur.spec.nemesis; else bossEntrance(run.cur.spec.nemesis); } }
      if (run.gauntletReveal) {
        run.gauntletReveal = false;
        const ovs = run.pendingOverlays || []; run.pendingOverlays = []; saveRun();
        if (ovs.length) setTimeout(() => ovs.forEach(showOverlay), M.motionOn() ? 1100 : 0);
        const all = run.gauntlet && run.gauntlet.res.every((x) => x.ok);
        setTimeout(() => {
          M.sfx(all ? 'gsweep' : run.gauntlet && run.gauntlet.res.some((x) => x.ok) ? 'win' : 'lose', 2);
          const h = $('.enc h2');
          if (all && h) { const r = h.getBoundingClientRect(); M.burst(r.left + 90, r.top + r.height / 2, { n: 22, spread: 110, colors: ['var(--amber)', 'var(--ok)', '#fff'], ring: true }); M.flash('win'); }
        }, 80);
      }
    } else UI.lastPhase = null;
    if (UI.screen === 'dive') M.dive.after(entering);
    { const l = $('#copies'); if (l) M.safe.list(l).catch(() => {}); }
    document.body.classList.toggle('diving', UI.screen === 'dive');
    if (UI.screen === 'debrief' && UI.debrief && UI.debrief.fresh && !(UI.debrief.beat < 3)) { if (M.motionOn()) playLedger(); else UI.debrief.fresh = false; } // after a dive the star comes first: surface()
    if (M.courses && M.courses.view.held.length && UI.screen !== 'run') setTimeout(M.courses.flush, UI.screen === 'debrief' ? 2600 : 0);
    updateMood(); M.dress(document);
    if (M.creatureIdle) M.creatureIdle(UI.screen !== 'run'); // creatures stay still while you solve
  }
  let timerHandle = null;
  let ticks = 0;
  function tickTimer() {
    tickClock();
    if (++ticks % 20 === 0) { const a = JSON.stringify(S().predictions); M.freezePredictions(); if (JSON.stringify(S().predictions) !== a) { M.save(); if (UI.screen === 'home') render(); } }
    const cdEl = UI.screen === 'home' && $('.countdown[data-course]');
    if (cdEl) { const cd = countdown(cdEl.dataset.course, Date.now()), b = cdEl.firstChild, u = cdEl.lastChild; if (b.textContent !== cd.big || u.textContent !== cd.unit) { b.textContent = cd.big; u.textContent = cd.unit; cdEl.classList.toggle('soon', !!cd.soon); } }
    const t = $('#timer'); if (!t || !UI.run) return;
    const el = Date.now() - UI.run.started;
    t.textContent = UI.run.limitMs ? fmtClock(UI.run.limitMs - el) : fmtClock(el);
    if (UI.run.limitMs) {
      const left = UI.run.limitMs - el;
      if (left < 5 * 60000) t.classList.add('warn');
      if (left <= 0) { t.style.color = 'var(--bad)'; if (UI.screen === 'run' && !UI.run.marking && UI.run.mode === 'boss') { startMarking('time'); return; } }
      const marks = UI.run.chimes || (UI.run.chimes = {});
      [[5 * 60000, '5'], [60000, '1'], [0, '0']].forEach(([ms, k]) => { if (left <= ms && left > ms - 5000 && !marks[k]) { marks[k] = 1; M.sfx('chime'); if (k !== '0') toast(k + ' minute' + (k === '1' ? '' : 's') + ' left', 1800); } });
    }
  }

  // A browser prepares its drawing code for a new kind of picture the first time it shows one. That took half a second, on the first door of
  // a session. So the parts of a problem are drawn once on the first screen, far too faint to see, and then taken away.
  function warm() {
    if (document.hidden || inRun() || !M.motionOn()) return;
    const e = document.createElement('div'), cur = (c, ph) => ({ phase: ph, chips: c, item: { steps: [{ kind: 'num', answer: 1 }] }, inputs: [{}] });
    e.className = 'warm'; e.setAttribute('aria-hidden', 'true'); e.inert = true;
    let prompt = ''; try { const p = pack(selCourse()), k = p.kcs.find((x) => !x.disabled); prompt = M.txHtml(M.makeItem(k.id, 5).prompt); } catch (x) { /* a course without problems yet */ }
    const fig = '<svg class="fig" viewBox="0 0 90 40"><path d="M4 30C20 4 50 4 70 30" fill="none" stroke="#9fb3c8" stroke-width="1.5" stroke-dasharray="4 3"/><path d="M4 30L18 18" stroke="#5bb8e8" stroke-width="2"/><circle cx="4" cy="30" r="3" fill="#0a0f16" stroke="#e0a850"/><text x="30" y="36" font-size="8" fill="#fff">h</text></svg>';
    e.innerHTML = '<div class="enc split"><div class="enc-q"><div class="meta"><b>A</b></div><div class="prompt">' + prompt + fig + '</div><div class="plan"><span class="muted">First</span><b>Which one?</b></div></div><div class="enc-a"><button class="btn small">Stuck?</button>' + [0, 3].map((c) => renderBet(cur(c, 'answer'))).join('') + '<div class="bet ready"><div class="chips"><span class="betbtn on pop"><span class="stack s2">' + lampArt(2) + '</span></span></div></div><div class="inrow field"><input class="inp" tabindex="-1" disabled><span class="units"><span class="unit on">m</span></span></div><span class="opt on">A</span>' +
      '<div class="fb win"><div class="verdict"><h2>Yes</h2><span class="delta pos">+30</span></div><div class="foot"><span class="btn primary">Go on</span></div></div><div class="fb loss"><div class="verdict"><h2>No</h2></div><div class="versus"><div class="you">1</div><div class="ans">2</div></div></div></div></div>' +
      '<span class="dstrip">' + ['at', 'r2', 'r1', 'r0', 'camp', 'far', 'at boss', 'boss wakes', 'won'].map((k) => '<i class="' + k + '"></i>').join('') + '</span><span class="lamps"><i class="on"></i><i></i><i class="dying"></i></span>';
    e.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); e.querySelectorAll('[data-act]').forEach((x) => x.removeAttribute('data-act'));
    document.body.appendChild(e); setTimeout(() => e.remove(), 260);
  }
  M.boot = function () {
    setTimeout(warm, 900);
    M.load(); if (M.shelf) M.shelf.park();
    M.progress.ensure(); M.save();
    if (M.loadError) { logCrash('Save could not be read: ' + M.loadError, 'load'); setTimeout(() => dialog({ title: 'Your save could not be read', body: 'Nothing was deleted. A copy is kept in this browser under "margin-of-error.unreadable". Do not press Reset. Import your last exported save under Stats, or copy the error log.', cancel: false }), 0); }
    applySettings();
    if (M.audio && M.audio.onBeat) M.audio.onBeat((b) => {
      if (!M.motionOn()) return;
      const el = document.querySelector('.gauntlet-banner'); if (!el) return;
      el.classList.remove('beat', 'down'); void el.offsetWidth; el.classList.add('beat'); if (b === 0) el.classList.add('down');
    });
    addEventListener('error', (e) => logCrash(e.message, (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno, e.error && e.error.stack));
    addEventListener('unhandledrejection', (e) => logCrash('Unhandled promise: ' + (e.reason && e.reason.message || e.reason), '', e.reason && e.reason.stack));
    document.addEventListener('click', onClick); document.addEventListener('pointerover', onHover); document.addEventListener('pointermove', gaze, { passive: true });
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey);
    timerHandle = setInterval(tickTimer, 1000);
    const cv = $('#scene'); if (cv) M.scene.boot(cv);
    let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(syncScene, 120); });
    // Chromium offers to install the game as a desktop app (own window, taskbar icon, offline). Keep the offer for the Install button.
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); UI.installPrompt = e; if (UI.screen === 'home' || UI.screen === 'stats') render(); });
    addEventListener('appinstalled', () => { UI.installPrompt = null; toast('Installed. Open Margin of Error from the Start menu or taskbar.', 3200); });
    const params = new URLSearchParams(location.search);
    if (params.get('course') && M.packs[params.get('course')]) S().settings.course = params.get('course');
    addEventListener('popstate', onBack); addEventListener('pagehide', () => { if (UI.run) saveRun(); });
    render(); M.safe.boot(); if (M.courses) M.courses.boot();
  };
})(typeof window !== 'undefined' ? window : globalThis);
