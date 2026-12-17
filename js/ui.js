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
    if (s && M.packs[s] && !(UI.screen === 'home' && Date.now() - M.examTime(s) > 3 * HOUR && (S().settings.coursePicked || 0) < M.examTime(s) + 3 * HOUR && M.nextExam())) return s; // a finished exam hands home to the next one
    const n = M.nextExam();
    return n ? n.id : M.packOrder[0];
  }
  function setHue(course) { const p = pack(course); document.body.style.setProperty('--hue', p ? p.hue : 172); }
  // The big countdown counts in the unit that still moves: days, then hours, then hours and minutes, then minutes.
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function countdown(course, now) {
    const ms = M.examTime(course) - (now || Date.now());
    if (ms <= 0) return { past: true, live: -ms < 3 * HOUR, txt: 'done', big: '0', unit: '' };
    const mins = Math.ceil(ms / 60000), h = Math.floor(mins / 60), m = mins % 60;
    if (mins < 60) return { big: mins + '', unit: mins === 1 ? 'minute' : 'minutes', txt: fmtDur(ms), soon: true };
    if (h < 3) return { big: h + '', unit: (h === 1 ? 'hour' : 'hours') + (m ? ' ' + m + ' min' : ''), txt: fmtDur(ms), soon: true };
    if (h < 48) return { big: h + '', unit: 'hours', txt: fmtDur(ms) };
    return { big: Math.floor(h / 24) + '', unit: 'days ' + (h % 24) + 'h', txt: fmtDur(ms) };
  }
  function examLabel(course) {
    const d = new Date(pack(course).exam);
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  function ring(v, hue, label) {
    const r = 18, C = 2 * Math.PI * r, f = Math.max(0, Math.min(1, v));
    return '<svg class="ring" viewBox="0 0 44 44" style="--h:' + hue + '"><circle class="bg" cx="22" cy="22" r="' + r + '"/><circle class="fg" cx="22" cy="22" r="' + r + '" stroke-dasharray="' + (C * f).toFixed(1) + ' ' + C.toFixed(1) + '"/><text x="22" y="26" text-anchor="middle">' + (label != null ? label : Math.round(f * 100)) + '</text></svg>';
  }
  function toast(msg, ms) {
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms || 2200);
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
  // Score flies from the verdict into the HUD Insight counter (falls back to a simple float)
  function flyDelta(txt, cls) {
    const from = $('.fb .verdict .delta'), to = $('#ins');
    if (!from || !to || !M.motionOn()) return floatText(txt, cls);
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'fly ' + cls; f.textContent = txt;
    f.style.left = a.left + 'px'; f.style.top = a.top + 'px';
    f.style.setProperty('--dx', (b.right - a.right).toFixed(0) + 'px'); f.style.setProperty('--dy', (b.top - a.top).toFixed(0) + 'px');
    document.body.appendChild(f); setTimeout(() => f.remove(), 950);
  }
  // In-page dialog (prompt/confirm are blocked in sandboxed frames and ugly on phones)
  function dialog(o) {
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      el.innerHTML = '<div class="card pad"><h3 style="margin-bottom:8px">' + esc(o.title) + '</h3>' + (o.body ? '<div class="dim" style="font-size:14px;margin-bottom:10px">' + o.body + '</div>' : '') +
        (o.input ? '<textarea class="inp" rows="' + (o.rows || 3) + '" placeholder="' + esc(o.placeholder || '') + '" style="width:100%">' + esc(o.value || '') + '</textarea>' : '') +
        '<div class="foot"><button class="btn ' + (o.danger ? 'danger' : 'primary') + '" data-d="ok">' + esc(o.ok || 'OK') + '</button>' + (o.cancel === false ? '' : '<button class="btn ghost" data-d="cancel">' + esc(o.cancel || 'Cancel') + '</button>') + '</div></div>';
      document.body.appendChild(el);
      const ta = el.querySelector('textarea'); (ta || el.querySelector('[data-d=ok]')).focus();
      const done = (v) => { el.remove(); resolve(v); };
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) done(b.dataset.d === 'ok' ? (ta ? ta.value : true) : null); else if (e.target === el) done(null); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); e.stopPropagation(); });
    });
  }
  M.dialog = dialog;
  const ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 11 12 4l9 7M5 10v10h14V10"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    beasts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 3l2.6 13.5L4 8.5h16L9.4 16.5z"/></svg>',
    stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    sound: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  };

  // ---------- shell ----------
  function shell(content) {
    const nav = [['home', 'Home'], ['map', 'Skills'], ['beasts', 'Nemeses'], ['stats', 'Stats']];
    const on = (k) => (UI.screen === k || (k === 'home' && /^(run|debrief|brief|help)$/.test(UI.screen)) ? 'on' : '');
    return '<header class="top"><button class="brand" data-act="go" data-to="home" aria-label="Home"><b>Margin <i>of</i> Error</b><small>— know whether you know</small></button>' + rankChip() +
      '<nav>' + nav.map(([k, l]) => '<button class="' + on(k) + '" data-act="go" data-to="' + k + '">' + l + '</button>').join('') + '</nav>' +
      '<div class="audiowrap"><button class="iconbtn" id="soundbtn" data-act="audio-menu" aria-label="Sound settings" aria-expanded="' + !!UI.audioOpen + '" title="Sound (M mutes music)">' + soundIcon() + '</button>' + audioPanel() + '</div></header>' +
      '<main id="main">' + content + '</main>' +
      '<nav class="tabs" aria-label="Sections">' + nav.map(([k, l]) => '<button class="' + on(k) + '" data-act="go" data-to="' + k + '">' + ICON[k] + l + '</button>').join('') + '</nav>';
  }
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
    return '<div class="audiopop card" id="audiopop" role="group" aria-label="Sound settings" ' + (UI.audioOpen ? '' : 'hidden') + '>' + audioControls() +
      '<p class="muted">One theme, arranged live in each course\'s key. While you solve, the melody drops out and the groove steadies, so nothing competes with your working memory. Gauntlets kick into double time. Mock exams stay near-silent. Rank up to unlock new voices and layers. <span class="kbd">M</span> mutes music.</p></div>';
  }
  function syncAudioUI() {
    $$('.audiopop, .audioset').forEach((el) => { el.innerHTML = el.classList.contains('audiopop') ? audioPanel().replace(/^<div[^>]*>|<\/div>$/g, '') : audioControls(); });
    const b = $('#soundbtn'); if (b) b.innerHTML = soundIcon();
  }
  function enterKey() {
    if (UI.screen === 'run' && UI.run) return 'run:' + UI.run.started + ':' + UI.run.index + ':' + (UI.run.cur && UI.run.cur.phase === 'gfb' ? 'g' : '');
    if (UI.screen === 'debrief') return 'debrief:' + (UI.debrief ? UI.debrief.summary.end : '');
    return UI.screen + ':' + selCourse();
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
      default: html = renderHome();
    }
    const key = enterKey(), entering = key !== UI.lastKey;
    UI.lastKey = key;
    app.innerHTML = shell(html);
    afterRender(entering);
  }
  M.render = render;
  function go(screen) { if (screen !== 'run') UI.pendingEntrance = null; UI.screen = screen; UI.visit = (UI.visit || 0) + 1; render(); scrollTo({ top: 0 }); }

  // ---------- COACH: which course and which mode, right now ----------
  // Share of the final course grade per course id. Unknown courses count as 0.2.
  const STAKES = {};
  const MODE_NAME = { run: 'run', boss: 'mock exam', drill: 'drill', purge: 'last call' };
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
      const h = (M.examTime(id) - now) / HOUR;
      if (h <= 0) return null;
      const r = M.courseReadiness(id, now);
      const due = M.dueNemeses(id, now).length, active = M.activeNemeses(id).length;
      const urgency = h < 20 ? 3 : h < 44 ? 1.6 : 1 / (1 + (h - 44) / 48);
      const score = (STAKES[id] || 0.2) * (0.25 + (1 - r.mean)) * urgency + 0.04 * due;
      let mode = 'run', why = [];
      if (h < 20) why.push('exam in ' + fmtDur(h * HOUR));
      else if (h < 44) why.push('exam ' + (h < 30 ? 'tomorrow' : 'in under 2 days'));
      if ((STAKES[id] || 0) >= 0.25) why.push(Math.round(STAKES[id] * 100) + '% of the grade');
      if (r.coverage < 0.5) why.push(r.coverage === 0 ? 'not yet measured' : 'only ' + Math.round(r.coverage * 100) + '% of topics seen');
      else why.push('readiness ' + Math.round(r.mean * 100) + '%');
      if (due) why.push(due + ' nemes' + (due > 1 ? 'es' : 'is') + ' due');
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
    return '<section class="card coach" style="--h:' + pack(top.id).hue + '" aria-label="Coach"><div class="coach-main"><div class="kicker">Coach · best use of the next 25 min</div>' +
      '<div class="coach-pick"><b>' + pack(top.id).code + ' ' + MODE_NAME[top.mode] + '</b><span class="muted"> — ' + esc(top.why.join(' · ')) + '</span></div>' +
      (alt ? '<div class="muted" style="font-size:12.5px;margin-top:2px">Then: ' + pack(alt.id).code + ' (' + esc(alt.why.slice(0, 2).join(', ')) + ')</div>' : '') + '</div>' +
      '<div class="coach-act"><button class="btn primary" data-act="coach-go" data-id="' + top.id + '" data-mode="' + top.mode + '">Start</button></div>' + note + '</section>';
  }

  // ---------- PROGRESS: rank strip (home) and the full progress section (stats) ----------
  function renderProgStrip() {
    const P = M.progress, pr = P.ensure(), r = P.rankOf(pr.xp), nu = P.nextUnlock(pr.xp);
    const feats = Object.keys(pr.feats).length;
    let h = '<section class="card progstrip" aria-label="Rank"><button class="ps-rank" data-act="go" data-to="stats"><span class="rk-n">' + r.n + '</span><span><b>' + esc(r.title) + '</b><span class="muted"> · ' + pr.xp.toLocaleString() + ' XP</span></span></button>' +
      '<div class="ps-mid"><div class="rk-bar"><i style="width:' + (r.pct * 100).toFixed(1) + '%"></i></div><div class="muted ps-sub">' + r.toNext.toLocaleString() + ' XP to <b>' + esc(r.nextTitle) + '</b>' + (nu ? ' · next unlock <b>♪ ' + esc(nu.name) + '</b>' : '') + '</div></div>' +
      '<div class="ps-feats" title="Total level: the sum of your course levels"><b>' + P.totalLevel() + '</b><span class="muted"> total lv · ' + feats + '/' + P.FEATS.length + ' feats</span></div></section>';
    if (pr.credited >= 50 && !pr.creditSeen) h += '<div class="card credit"><div><b>Your study so far counts.</b> <span class="dim">' + pr.credited.toLocaleString() + ' XP credited from your record: every correct answer, levelled skill and nemesis you have already beaten. You start at <b>' + esc(P.rankOf(pr.credited).title) + '</b>.</span></div><button class="btn small" data-act="credit-ok">Nice</button></div>';
    return h;
  }
  function renderProgress() {
    const P = M.progress, pr = P.ensure(), r = P.rankOf(pr.xp);
    let h = '<div class="section-h"><h3>Rank &amp; feats</h3><span class="spacer"></span><span class="muted" style="font-size:13px">' + pr.xp.toLocaleString() + ' XP</span></div>';
    const rungs = Array.from({ length: Math.max(P.RANKS.length + 2, r.i + 3) }, (_, i) => P.rankAt(i));
    h += '<div class="card pad ladder-card"><div class="ladder">' + rungs.map(([xp, t], i) => {
      const u = P.UNLOCKS.filter((x) => x.rank === i);
      return '<div class="rung ' + (i < r.i ? 'past' : i === r.i ? 'now' : '') + '"><span class="rk-n">' + (i + 1) + '</span><span class="rg-t">' + esc(t) + '</span><span class="muted rg-x">' + xp.toLocaleString() + '</span>' + u.map((x) => '<span class="rg-u" title="' + esc(x.desc) + '">♪ ' + esc(x.name) + '</span>').join('') + '</div>';
    }).join('') + '</div>' +
      '<p class="muted" style="font-size:12.5px;margin:10px 0 0">XP comes only from evidence of learning: correct answers (+' + P.XP.correct + '), spaced recall after ≥ 3 h (+' + P.XP.delayed + '), a new surface (+' + P.XP.novel + '), a skill reaching a new level for the first time (seen +' + P.TILE_XP[1] + ', fragile +' + P.TILE_XP[2] + ', solid +' + P.TILE_XP[3] + ', proven +' + P.TILE_XP[4] + '), nemeses wounded (+' + P.XP.wound + ') and defeated (+' + P.XP.defeat + '), a well-calibrated run (+' + P.XP.calib + '), feats (+' + P.XP.feat + '). Bet size never changes XP, so honest bets stay the best strategy. Nothing is ever taken away. Ranks have no cap: after Emeritus come Laureate I, II, III and on.</p></div>';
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
      '<select class="sel" data-act="course-sel" aria-label="Course">' + M.packOrder.map((id) => '<option value="' + id + '" ' + (id === c ? 'selected' : '') + '>' + pack(id).code + '</option>').join('') + '</select>' +
      '<button class="btn small" data-act="print">Print</button></div>';
    h += '<div class="printonly"><h2>' + p.code + ' — pre-exam brief</h2></div>';
    h += '<p class="dim" style="font-size:14px">' + esc(examLabel(c)) + (cd.past ? '' : ' · in ' + cd.txt) + '. ' + esc(p.format) + '</p>';
    h += '<div class="section-h"><h3>Errors you actually made</h3>' + (active.length ? '<span class="spacer"></span><button class="btn small noprint" data-act="start" data-mode="purge">Last call: face all ' + active.length + '</button>' : '') + '</div>';
    if (!nem.length) h += '<div class="empty">No recorded errors yet. Play a run first: this list is built from your own mistakes.</div>';
    else h += '<div class="brief-list">' + active.concat(beaten).map((n) => { const m = M.getMisc(n.course, n.id) || { name: n.id, tell: '', fix: '' }; return '<div class="brief-item ' + (n.status === 'defeated' ? 'done' : '') + '"><div class="row"><b>' + esc(m.name) + '</b><span class="spacer"></span><span class="chip ' + (n.status === 'defeated' ? '' : 'nem') + '">' + (n.status === 'defeated' ? 'defeated' : 'caught you ×' + n.captures) + '</span></div><div class="dim" style="font-size:13.5px">' + esc(m.tell) + '</div><div style="font-size:13.5px;margin-top:3px"><b>Fix:</b> ' + esc(m.fix) + '</div></div>'; }).join('') + '</div>';
    h += '<div class="section-h"><h3>Weakest, weighted by exam value</h3></div><div class="brief-list">' + weak.map((x) => {
      const pr = principle(x.k.id);
      return '<div class="brief-item"><div class="row"><b>' + esc(x.k.name) + '</b><span class="spacer"></span><span class="chip">' + x.t + '</span><button class="btn small ghost noprint" data-act="drill" data-kc="' + x.k.id + '">Drill</button></div>' + (pr ? '<div class="dim" style="font-size:13.5px">' + esc(pr) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
    const c3 = cal[2], c1 = cal[0];
    const calTxt = bets.length < 8 ? 'Not enough bets yet to judge your confidence.' :
      c3.n >= 3 && c3.acc < 0.8 ? 'Your “Certain” answers were right ' + Math.round(c3.acc * 100) + '% of the time. On the exam, re-check the answers you feel surest about: that is where your points leak.' :
      c1.n >= 4 && c1.acc > 0.8 ? 'Your hunches were right ' + Math.round(c1.acc * 100) + '% of the time. Trust your first method and keep moving.' : 'Your confidence tracks your accuracy. Use it to triage: do sure items first, return to hunches.';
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
  function renderHome() {
    const c = selCourse(); setHue(c);
    const p = pack(c), now = Date.now();
    const cd = countdown(c, now);
    const rd = M.courseReadiness(c, now);
    const due = M.dueNemeses(c, now), active = M.activeNemeses(c);
    const order = M.packOrder.slice().sort((a, b) => M.examTime(a) - M.examTime(b));
    const pending = (G.MOE_PENDING || []).filter((x) => !M.packs[x.id]);
    const rail = order.map((id, i) => {
      const q = pack(id), r = M.courseReadiness(id, now), d = countdown(id, now);
      const nd = M.dueNemeses(id, now).length, na = M.activeNemeses(id);
      const lv = M.progress.courseLevel(id).L;
      return '<div class="exam-wrap" style="--z:' + (i + 1) + '">' + (d.past ? '' : peekers(id, na, now)) + '<button class="exam ' + (id === c ? 'sel ' : '') + (d.past ? 'past' : '') + '" style="--h:' + q.hue + '" data-act="course" data-id="' + id + '" aria-label="' + esc(q.code + ', ' + q.title + ', course level ' + lv + (na.length ? ', ' + na.length + ' nemes' + (na.length > 1 ? 'es' : 'is') + (nd ? ', ' + nd + ' due' : '') : '')) + '">' + ring(r.mean, q.hue) +
        '<div><div class="name">' + q.code + ' <span class="lvchip" title="Course level">Lv ' + lv + '</span>' + (nd ? ' <span class="chip nem">' + nd + ' due</span>' : '') + '</div><div class="sub">' + esc(q.title) + '</div></div>' +
        '<div class="when"><b>' + (d.past ? 'done' : d.txt) + '</b>' + examLabel(id).split(' · ')[0] + '</div></button></div>';
    }).join('') + pending.map((x) => '<div class="exam past" style="--h:' + x.hue + '">' + ring(0, x.hue, '–') + '<div><div class="name">' + x.code + '</div><div class="sub">Pack in progress</div></div><div class="when">' + x.when + '</div></div>').join('');
    const saved = loadSavedRun();
    return renderCoach(now) + renderProgStrip() + '<section class="hero"><div class="card lead">' +
      '<div class="kicker">' + (cd.live ? 'Exam in progress' : cd.past ? 'Exam finished' : 'Next up') + ' · ' + esc(examLabel(c)) + (p.place ? ' · ' + esc(p.place) : '') + '</div>' +
      '<h1>' + p.code + '<br><span class="serif" style="font-size:.5em">' + esc(p.title) + '</span></h1>' +
      '<div class="countdown' + (cd.soon ? ' soon' : '') + '" data-course="' + c + '"><span class="big">' + cd.big + '</span><span class="unit">' + cd.unit + '</span></div>' +
      '<div class="row" style="margin:6px 0 2px"><span class="chip c">' + (rd.coverage > 0 ? 'Readiness ' + Math.round(rd.lo * 100) + '–' + Math.round(rd.hi * 100) + '%' : 'Readiness: not yet measured') + '</span><span class="chip">Coverage ' + Math.round(rd.coverage * 100) + '%</span>' + (due.length ? '<span class="chip nem">' + due.length + ' nemes' + (due.length > 1 ? 'es' : 'is') + ' due</span>' : '') + '</div>' +
      (tip('readiness', 3) ? '<p class="muted" style="font-size:12.5px;margin:6px 0 0">Readiness is a model estimate, not yet validated against a real exam.</p>' : '') +
      '<div class="actions">' + (saved ? '<button class="btn primary" data-act="resume">Resume ' + pack(saved.course).code + ' ' + (MODE_NAME[saved.mode] || saved.mode) + ' · ' + Math.min(saved.index + 1, saved.target) + '/' + saved.target + '</button>' + (saved.course !== c ? '<button class="btn" data-act="start" data-mode="run">New ' + p.code + ' run</button>' : '') : '<button class="btn primary" data-act="start" data-mode="run">Begin run · ~25 min</button>') +
      '<button class="btn" data-act="start" data-mode="boss">Mock exam</button><button class="btn" data-act="go" data-to="brief">Pre-exam brief</button><button class="btn" data-act="go" data-to="map">Skill tree</button><button class="btn" data-act="pick-drill">Pick a drill</button>' + (UI.installPrompt ? '<button class="btn ghost" data-act="install" title="Its own window, works offline, no browser tabs">Install app</button>' : '') + '</div>' +
      '</div><div class="exam-rail">' + rail + '</div></section>' +
      (S().runs.length >= 3 ? '' : '<div class="section-h"><h3>How a run works</h3><span class="spacer"></span><button class="btn small ghost" data-act="go" data-to="help">Rules</button></div>' +
      '<div class="card pad why"><ol style="margin:0;padding-left:18px">' +
      '<li><b>Work on paper.</b> ' + esc(p.format) + '</li>' +
      '<li><b>Answer, then bet:</b> 1 chip = hunch, 2 = sure, 3 = certain. Hunch never loses; a Certain miss costs 60. Honest bets earn the most Insight, and a quarter of a run’s Insight becomes XP.</li>' +
      '<li><b>Your mistakes come back.</b> A recognized error spawns a named nemesis. Defeat it twice: after ≥3 h, then on a new surface.</li>' +
      '<li><b>Mastery is earned with delay.</b> Tiles turn <span style="color:var(--ok)">proven</span> only after a delayed, novel, unassisted success.</li></ol></div>');
  }

  // ---------- RUN state ----------
  function saveRun() { try { if (UI.run) localStorage.setItem(RUN_KEY, JSON.stringify(UI.run)); else localStorage.removeItem(RUN_KEY); } catch (e) { /* ignore */ } }
  function loadSavedRun() { try { const r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); return r && r.v === 1 && M.packs[r.course] ? r : null; } catch (e) { return null; } }

  function startRun(course, mode, opts) {
    opts = opts || {};
    const p = pack(course);
    const run = { v: 1, course, mode, started: Date.now(), index: 0, insight: 0, recent: [], cats: [], facedNemeses: [], hist: [], queue: [], cur: null, events: [], before: {} };
    p.kcs.forEach((k) => { run.before[k.id] = M.mastery(k.id); });
    if (mode === 'drill') { run.target = opts.n || 5; run.filterKc = opts.kc; run.filterTopic = opts.topic; }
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
    } else { run.target = 15; }
    UI.run = run; UI.pendingEntrance = null;
    nextEncounter();
    UI.screen = 'run'; render(); scrollTo({ top: 0 });
  }
  UI.startForTest = (c, m, o) => startRun(c, m, o); // e2e hooks
  UI.nextEncounterForTest = () => nextEncounter();
  function safeStart(course, mode, opts) {
    try { startRun(course, mode, opts); } catch (e) { logCrash(e.message, 'startRun ' + mode, e.stack); toast('Could not start that ' + (MODE_NAME[mode] || mode) + '. It is in the error log (Stats).'); }
  }
  function bossQueue(p) {
    // blueprint-weighted selection without feedback
    const bp = p.blueprint || { C: 0.34, S: 0.33, L: 0.33 };
    const n = p.boss ? p.boss.n : 10;
    const want = { C: Math.round(n * bp.C), S: Math.round(n * bp.S), L: Math.round(n * bp.L) };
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
    let spec = null;
    const later = run.later || [];
    const dueLater = later.findIndex((x) => x.at <= run.index || run.target - run.index <= later.length);
    if (run.queue.length) spec = run.queue.shift();
    else if (run.mode === 'run' && p.gauntlets && p.gauntlets.length && (run.index === 5 || run.index === 11) && !run.gauntlet && run.target - run.index >= 3) {
      const gnt = p.gauntlets[Math.floor(Math.random() * p.gauntlets.length)];
      const kcs = gnt.kcs.slice().sort(() => Math.random() - 0.5).slice(0, 3).filter((id) => M.getKC(id));
      run.gauntlet = { name: gnt.name, n: kcs.length, pos: 0, res: [], held: true };
      run.gauntletIntro = true;
      kcs.slice(1).forEach((kc) => run.queue.push({ kc, gauntlet: true }));
      spec = { kc: kcs[0], gauntlet: true };
    } else if (dueLater >= 0) spec = later.splice(dueLater, 1)[0];
    else if (run.mode === 'drill' && run.filterTopic) spec = M.pickNext(run.course, { recent: run.recent, cats: run.cats, index: run.index, noAmbush: true, filter: (k) => k.topic === run.filterTopic });
    else if (run.mode === 'drill') spec = { kc: run.filterKc };
    else spec = M.pickNext(run.course, { recent: run.recent, cats: run.cats, facedNemeses: run.facedNemeses, index: run.index, ambushes: run.ambushes || 0, lastAmbushAt: run.lastAmbushAt });
    // fresh question: not one you saw recently, and a different kind of problem than earlier in this run where possible
    const surf = {}; run.hist.concat(run.gauntlet ? run.gauntlet.res : []).forEach((x) => { if (x.kc === spec.kc) surf[x.surface] = (surf[x.surface] || 0) + 1; });
    const item = M.freshItem(spec.kc, { armed: spec.armed }, { surfaces: surf });
    M.noteSeen(item);
    const st = M.state().kc[spec.kc];
    const showTriage = !!item.triage && run.mode !== 'boss' && !spec.gauntlet && (item.cat === 'L' || !st || st.n < 2 || Math.random() < 0.35);
    run.cur = { item, spec, phase: 'answer', plan: showTriage, chips: spec.redeem ? spec.redeem.chips : 0, inputs: item.steps.map(() => ({})), triage: null, assisted: false, t0: Date.now() };
    if (spec.nemesis) {
      run.facedNemeses.push(spec.nemesis);
      if (run.mode !== 'purge') { run.ambushes = (run.ambushes || 0) + 1; run.lastAmbushAt = run.index; }
      run.bossIntro = true;
    }
    saveRun();
  }

  // ---------- RUN render ----------
  function renderRun() {
    const run = UI.run; if (!run) return renderHome();
    const p = pack(run.course); setHue(run.course);
    if (run.marking) return '<div class="hud"><span class="chip c">' + p.code + '</span><span class="chip">Mock exam · ' + (run.sealed || []).length + '/' + run.target + ' handed in</span><span class="spacer"></span></div>' + renderMarking();
    const cur = run.cur, it = cur.item;
    if (cur.phase === 'triage') { cur.phase = 'bet'; cur.plan = true; cur.triage = null; } // runs saved by an older version
    const kc = M.getKC(it.kc);
    const elapsed = Date.now() - run.started;
    const pct = Math.min(100, (run.index / run.target) * 100);
    const same = UI.hud && UI.hud.started === run.started;
    const shownPct = same ? UI.hud.pct : pct, shownIns = same ? UI.hud.ins : run.insight;
    const catName = { C: 'Conceptual', S: 'Short numerical', L: 'Long numerical' }[it.cat] || it.cat;
    const nem = cur.spec.nemesis && M.state().nemeses[cur.spec.nemesis];
    const nemMisc = nem && M.getMisc(nem.course, nem.id);
    let streak = 0;
    if (run.mode !== 'boss') for (let i = run.hist.length - 1; i >= 0; i--) { const h = run.hist[i]; if (h.gauntlet) continue; if (h.ok) streak++; else break; }
    let html = '<div class="hud"><span class="chip c hide-sm">' + p.code + '</span><span class="chip">' + (run.mode === 'boss' ? 'Mock exam' : run.mode === 'drill' ? 'Drill' : run.mode === 'purge' ? 'Last call' : 'Run') + ' ' + Math.min(run.index + 1, run.target) + '/' + run.target + '</span>' +
      '<div class="prog"><i id="progbar" style="width:' + shownPct + '%" data-to="' + pct + '"></i></div><span class="timer' + (run.limitMs && run.limitMs - elapsed < 5 * 60000 ? ' warn' : '') + '" id="timer">' + (run.limitMs ? fmtClock(run.limitMs - elapsed) : fmtClock(elapsed)) + '</span>' +
      (run.mode === 'boss' ? '<div class="insight" title="Bets are sealed until the end"><small>Sealed</small><span>' + (run.sealed || []).length + '</span></div>' : '<div class="insight"' + (insBest(run) != null ? ' title="Your best ' + p.code + ' run: ' + insBest(run) + ' Insight"' : '') + '><small>Insight' + (insBest(run) != null ? ' · best ' + insBest(run) : '') + '</small><span id="ins" data-to="' + Math.round(run.insight) + '">' + Math.round(shownIns) + '</span></div>') + (streak >= 3 ? '<span class="chip streak' + (UI.lastStreak !== streak ? ' pop' : '') + '" title="' + streak + ' correct in a row">×' + streak + '</span>' : '') + (p.sheet ? '<button class="btn small" data-act="sheet" title="Formula sheet (F)">Sheet</button>' : '') + '<button class="btn small ghost" data-act="endrun">End</button></div>';
    UI.lastStreak = streak;
    if (run.gauntlet && (cur.spec.gauntlet || cur.phase === 'gfb')) {
      html += '<div class="gauntlet-banner"><b>Gauntlet · ' + esc(run.gauntlet.name) + '</b>' + (tip('gauntlet', 2, run.started + ':g' + (run.index - run.gauntlet.res.length)) ? '<span class="muted" style="font-size:13px">Three look-alikes. No feedback until all three are in.</span>' : '') + '<span class="spacer"></span><span class="pips">' + Array.from({ length: run.gauntlet.n }, (_, i) => '<i class="' + (i < run.gauntlet.res.length ? 'f' : '') + (i === run.gauntlet.res.length - 1 ? ' new' : '') + '"></i>').join('') + '</span></div>';
    }
    if (cur.phase === 'gfb') return html + renderGauntletFeedback();
    // The ambush header is its own row above both columns. Inside the scrolling problem column it was clipped.
    html += '<article class="card enc split ' + (nem ? 'ambush' : '') + '" id="enc">' + (nem ? bossBar(nem, nemMisc, cur) : '') + '<div class="enc-q">';
    html += '<div class="meta"><span class="chip">' + esc(catName) + '</span><span class="chip">' + esc((p.topics && p.topics[kc.topic]) || kc.topic) + '</span><span class="chip">' + esc(kc.name) + '</span>' +
      (cur.spec.redeem ? '<span class="chip amber">Redemption · win back ' + Math.round(cur.spec.redeem.refund) + '</span>' : '') +
      (cur.spec.retry ? '<span class="chip amber">Second look</span>' : '') +
      (it.source ? '<span class="chip ok" title="Where this item comes from">' + esc(it.source) + '</span>' : '') + '</div>';
    html += '<div class="prompt">' + it.prompt + '</div></div><div class="enc-a">';
    // The principle stays hidden until the answer is in (it would hand over the method). A paid hint can show it early.
    if (it.triage && cur.triage === 'shown-hint' && cur.phase !== 'fb') html += '<div class="triage"><div class="q">Hint · ' + esc(it.triage.q) + '</div><div class="a">' + esc(it.triage.a) + '</div></div>';
    else if (cur.plan && it.triage && run.mode !== 'boss' && (cur.phase === 'bet' || cur.phase === 'answer')) html += '<div class="plan"><span class="kicker">Plan first</span><b>' + esc(it.triage.q) + '</b>' + (tip('plan', 2) ? '<span class="muted">Write it on paper. You check it against the key after you submit.</span>' : '') + '</div>';
    if (cur.phase === 'bet') html += renderBet(cur); // runs saved by an older version (bet before answer)
    if (cur.phase === 'answer' || cur.phase === 'self' || cur.phase === 'fb') html += renderSteps(cur) + renderBet(cur);
    if (cur.phase === 'answer') {
      html += '<div class="foot"><button class="btn primary" data-act="submit">' + (run.mode === 'boss' ? 'Hand in' : 'Submit') + ' <span class="kbd">' + (it.steps.some((s) => s.kind === 'text') ? 'Ctrl+Enter' : 'Enter') + '</span></button>' +
        (it.triage && !cur.triage && run.mode !== 'boss' ? '<button class="btn small ghost" data-act="hint">Hint' + (tip('hintnote', 2) ? ' (counts as assisted)' : '') + '</button>' : '') +
        (run.mode !== 'boss' ? '<button class="btn small ghost" data-act="giveup">Show solution</button>' : '') + '</div>';
    }
    if (cur.phase === 'self') html += renderSelfMark(cur);
    if (cur.phase === 'fb') html += renderFeedback(cur);
    html += '</div></article>';
    if (p.sheet) html += '<div class="drawer" id="drawer"><div class="grab"></div>' + p.sheet + '<div class="row" style="margin-top:12px"><button class="btn small" data-act="sheet">Close</button></div></div>';
    return html;
  }
  function insBest(run) { const b = run.mode === 'run' && S().insBest && S().insBest[run.course]; return b ? b.v : null; }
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
    return '<div class="bossbar" role="group" aria-label="' + esc('Ambush: ' + name + ', ' + n.hp + ' of ' + n.maxHp + ' HP. ' + (early ? 'Practice round: too soon after its last hit to count.' : 'Beat it for ' + win + ' Insight' + (canSteal ? '; fall for its error and it steals ' + Math.abs(M.BOUNTY.steal) : '') + '.')) + '">' + M.creature(n.key, 48, { state: M.creatureState(n) }) +
      '<div class="bb-main"><div class="bb-k">Ambush</div><div class="bb-name">' + esc(name) + '</div></div><div class="bb-side"><div class="hp bb-hp" aria-hidden="true">' + pips + '</div><div class="bb-stakes">' + stakes + '</div></div></div>';
  }
  // Answer first, then lock in your confidence (certainty is given with the answer, as in certainty-based marking).
  // A bet can also be set before answering. Submit without a bet turns the chips into "Lock it in".
  function renderBet(cur) {
    const locked = cur.phase !== 'bet' && cur.phase !== 'answer';
    const lock = !locked && cur.lock && !cur.chips;
    const touch = G.matchMedia && G.matchMedia('(pointer: coarse)').matches;
    const kick = lock ? '<span class="lockcall">Lock it in</span> <span class="muted">· ' + (touch ? 'tap your confidence' : '1 · 2 · 3') + '</span>' : locked ? 'Your bet' : 'Confidence';
    return '<div class="bet' + (lock ? ' lock' : '') + (locked ? ' done' : '') + '" id="betbox" tabindex="-1" role="group" aria-label="Confidence bet"><div class="kicker">' + kick + '</div><div class="chips">' +
      [1, 2, 3].map((c) => { const C = M.CHIPS[c]; return '<button class="betbtn ' + (cur.chips === c ? 'on' + (cur.betAnim ? ' pop' : '') : '') + '" data-act="bet" data-c="' + c + '" ' + (locked ? 'disabled' : '') + ' aria-pressed="' + (cur.chips === c) + '" title="' + esc(c === 1 ? 'Hunch: you would get this fully right less than 2 in 3 times. Never loses; partial answers pay part.' : C.name + ': you would get the whole item right at least ' + (c === 2 ? '2 times in 3' : '4 times in 5') + '. All-or-nothing.') + '"><span class="stack">' + '<i></i>'.repeat(c) + '</span><span class="lbl">' + C.name + '</span><span class="odds">+' + C.win + ' / ' + (C.lose ? '−' + Math.abs(C.lose) : '0') + '</span></button>'; }).join('') +
      '</div>' + (!locked && !cur.chips && tip('betrule', 3) ? '<div class="betrule muted">Answer, then bet. Hunch never loses and pays partial answers. <b>Sure</b> and <b>Certain</b> pay only a fully right item: Sure if you would get it all right 2 times in 3, Certain only if 4 in 5.</div>' : '') + '</div>';
  }
  // How this run's bets at the chosen level are landing, so every bet teaches something about your confidence.
  function calibLine(cur, r) {
    if (r.revealed || !cur.chips || UI.run.mode === 'boss') return '';
    const C = M.CHIPS[cur.chips], hs = UI.run.hist.filter((h) => h.chips === cur.chips && !h.revealed && !h.skipped);
    if (!hs.length) return '';
    const acc = hs.reduce((s, h) => s + M.betCredit(h.chips, h.credit != null ? h.credit : h.ok ? 1 : 0), 0) / hs.length;
    const verdict = hs.length < 3 ? '' : acc > C.hi + 0.05 ? ' <b class="tag-up">bet higher</b>' : acc < C.lo - 0.05 ? ' <b class="tag-down">overconfident</b>' : ' <b class="tag-up">on target</b>';
    if (!tip('calline', 3)) return '<div class="calline muted">' + C.name + ' · ' + Math.round(acc * 100) + '% over ' + hs.length + verdict + '</div>';
    return '<div class="calline muted">' + C.name + ' bets this run: ' + Math.round(acc * 100) + '% earned over ' + hs.length + ' (honest ' + C.name + ' lands ' + Math.round(C.lo * 100) + '–' + Math.round(C.hi * 100) + '%).' + verdict + '</div>';
  }

  function stepInput(step, i, inp, cur) {
    const done = cur.phase !== 'answer';
    const dis = done ? 'disabled' : '';
    const res = cur.results && cur.results[i];
    const cls = res ? (res.correct ? 'ok' : 'bad') : '';
    const label = step.label ? '<label class="sl" for="in' + i + '">' + esc(step.label) + '</label>' : '';
    const unitSel = step.units ? '<select class="sel" data-step="' + i + '" data-f="unit" ' + dis + ' aria-label="Units"><option value="">units…</option>' + shuffleStable(step.units.options, cur.item.seed + i).map((u) => '<option ' + (inp.unit === u ? 'selected' : '') + '>' + esc(u) + '</option>').join('') + '</select>' : '';
    switch (step.kind) {
      case 'eqn':
        return '<div class="step">' + label + '<input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(step.placeholder || 'e.g. 2x - y + 3z = 7') + '" autocomplete="off" autocapitalize="off" spellcheck="false" ' + dis + '><div class="preview" id="pv' + i + '"></div></div>';
      case 'num': case 'expr': {
        const ph = step.kind === 'num' ? (step.db ? 'whole dB, e.g. 80' : Number.isInteger(step.answer) && step.tol && step.tol.abs >= 0.5 ? 'whole number' : 'e.g. 6.31e-3 or 6.31*10^-3') : (step.placeholder || (step.vars && step.vars.length ? 'expression in ' + step.vars.join(', ') : 'exact, e.g. 3/4, sqrt(2)/2, pi/3'));
        return '<div class="step">' + label + '<div class="inrow"><input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(ph) + '" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="' + (step.kind === 'num' ? 'decimal' : 'text') + '" ' + dis + '>' + unitSel + '</div><div class="preview" id="pv' + i + '"></div></div>';
      }
      case 'basis': case 'solves':
        return '<div class="step">' + label + '<input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(step.placeholder || (step.kind === 'basis' ? '(1, 0, 2), (0, 1, -1)   or  none' : '(1, -2, 0)')) + '" autocomplete="off" spellcheck="false" ' + dis + '><div class="preview" id="pv' + i + '"></div></div>';
      case 'vec': case 'set': case 'pts':
        return '<div class="step">' + label + '<input class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" value="' + esc(inp.value || '') + '" placeholder="' + esc(step.placeholder || (step.kind === 'vec' ? '<1, -2, 3>' : step.kind === 'set' ? '-1, 2, 5' : '(0,0), (1,-2)')) + '" autocomplete="off" spellcheck="false" ' + dis + '><div class="preview" id="pv' + i + '"></div></div>';
      case 'mat':
        return '<div class="step">' + label + '<textarea class="inp ' + cls + '" id="in' + i + '" data-step="' + i + '" data-f="value" rows="3" placeholder="one row per line, e.g.&#10;1 0 2&#10;0 1 -1" spellcheck="false" ' + dis + ' style="font-family:var(--f-mono)">' + esc(inp.value || '') + '</textarea><div class="preview" id="pv' + i + '"></div></div>';
      case 'choice':
        return '<div class="step">' + label + '<div class="opts' + (step.options.every((o) => String(o).replace(/<[^>]+>/g, '').length <= 14) ? ' compact' : '') + '">' + step.options.map((o, k) => {
          let c = inp.choice === k ? 'on' : '';
          if (res) { if (k === step.answer) c = 'right'; else if (inp.choice === k) c = 'wrong'; }
          return '<button class="opt ' + c + '" data-act="choose" data-step="' + i + '" data-k="' + k + '" ' + dis + '><span class="k">' + 'ABCDEFGH'[k] + '</span>' + o + '</button>';
        }).join('') + '</div></div>';
      case 'tf': {
        const b = (v, l) => { let c = inp.choice === v ? 'on' : ''; if (res) { if (v === step.answer) c = 'right'; else if (inp.choice === v) c = 'wrong'; } return '<button class="opt ' + c + '" data-act="choose" data-step="' + i + '" data-k="' + v + '" ' + dis + '>' + l + '</button>'; };
        return '<div class="step">' + label + '<div class="tf">' + b(true, 'True — always') + b(false, 'False — not always') + '</div><textarea class="inp" data-step="' + i + '" data-f="reason" rows="2" placeholder="One-line reason or counterexample (required on the exam)" ' + dis + '>' + esc(inp.reason || '') + '</textarea></div>';
      }
      case 'text':
        return '<div class="step">' + label + '<textarea class="inp" id="in' + i + '" data-step="' + i + '" data-f="value" rows="5" placeholder="Answer like on the exam: 2–4 sentences, key terms, a sketch description if needed." ' + dis + '>' + esc(inp.value || '') + '</textarea></div>';
    }
    return '';
  }
  function shuffleStable(arr, seed) { const r = M.makeRng((seed >>> 0) + 7); return r.shuffle(arr); }
  function renderSteps(cur) {
    if (cur.phase === 'bet') return '';
    return '<div class="steps">' + cur.item.steps.map((s, i) => stepInput(s, i, cur.inputs[i], cur)).join('') + '</div>';
  }
  function renderSelfMark(cur) {
    // text steps: tick ideas; tf steps: confirm reason
    let h = '<div class="fb"><div class="kicker">Mark yourself honestly — the game checks your wording</div>';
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

  function fmtAns(step) {
    switch (step.kind) {
      case 'num': return (step.db ? Math.round(step.answer) : M.sig(step.answer, 3)) + (step.units ? ' ' + step.units.correct : '');
      case 'expr': return step.display || String(step.answer);
      case 'eqn': return step.display || String(step.answer);
      case 'vec': return step.display || '⟨' + step.answer.map((x) => M.trimNum(x, 4)).join(', ') + '⟩' + (step.parallel ? ' (any nonzero multiple)' : '');
      case 'mat': return step.display || step.answer.map((r) => '[' + r.map((x) => M.trimNum(x, 4)).join(' ') + ']').join(' ');
      case 'basis': return step.display || (step.answer.length ? step.answer.map((v) => '(' + v.map((x) => M.trimNum(x, 4)).join(', ') + ')').join(', ') : 'none') + ' (any basis of the same space)';
      case 'solves': return step.display || 'any vector with Ax = b';
      case 'set': return step.display || (step.answer.length ? step.answer.map((x) => M.trimNum(x, 4)).join(', ') : 'none');
      case 'pts': return step.display || (step.answer.length ? step.answer.map((p) => '(' + p.map((x) => M.trimNum(x, 4)).join(', ') + ')').join(', ') : 'none');
      case 'choice': return step.options[step.answer];
      case 'tf': return step.answer ? 'True' : 'False';
      case 'text': return '';
    }
    return '';
  }

  // A nemesis hit in feedback: the HP pip that broke, and the bounty. Hidden = it was lurking in a normal problem.
  function hitCard(h) {
    const n = M.state().nemeses[h.key]; if (!n) return '';
    const pips = Array.from({ length: h.maxHp }, (_, i) => '<i class="' + (i < h.hp ? '' : 'x') + (i === h.hp && h.event === 'wound' ? ' break' : '') + '"></i>').join('');
    const title = h.event === 'defeat' ? (h.hidden ? 'Hidden ambush · slain' : 'Slain') : h.hidden ? 'Hidden ambush' : 'Direct hit';
    const line = h.hidden ? (tip('hidden', 2) ? h.name + ' was lurking in this problem: its error was one of the wrong answers here. You dodged it.' : h.name + ' was lurking here. Dodged.') : h.name;
    return '<div class="hit' + (h.hidden ? ' hidden-amb' : '') + '">' + M.creature(h.key, 50, { state: h.event === 'defeat' ? 'dead' : 'wounded' }) + '<div class="hit-main"><div class="t">' + title + '</div><div class="x">' + line + '</div></div><div class="hit-side"><div class="hp" aria-label="HP ' + h.hp + ' of ' + h.maxHp + '">' + pips + '</div><span class="chip amber">+' + h.bounty + '</span></div></div>';
  }
  function renderFeedback(cur) {
    const r = cur.outcome; if (!r) return '';
    const it = cur.item;
    const partial = !r.ok && !r.revealed && r.credit > 0;
    const n = it.steps.length, lagS = (M.motionOn() && !r.revealed ? n * CASCADE_MS : 0) / 1000;
    let h = '<div class="fb ' + (r.ok ? 'win' : partial && r.credit >= 0.5 ? 'part' : 'loss') + (cur.fbSeen ? ' still' : '') + '" role="status" aria-live="polite" style="--lag:' + lagS + 's"><div class="verdict"><h2>' + (r.revealed ? 'Revealed' : r.ok ? (cur.chips === 3 ? 'Called it' : 'Correct') : partial ? 'Partial · ' + Math.round(r.credit * 100) + '%' : cur.chips === 3 ? 'Confident miss' : 'Not quite') + '</h2>' +
      '<span class="delta ' + (r.delta >= 0 ? 'pos' : 'neg') + '">' + (r.delta >= 0 ? '+' : '') + Math.round(r.delta) + '</span>' +
      (r.refund ? '<span class="chip amber">+' + Math.round(r.refund) + ' redeemed</span>' : '') +
      (r.bounty > 0 ? '<span class="chip amber">+' + r.bounty + ' bounty</span>' : r.bounty < 0 ? '<span class="chip nem">' + r.bounty + ' stolen</span>' : '') +
      '<span class="spacer"></span><span class="chip">Exam pts ' + r.pts.toFixed(1) + '/' + it.points + '</span></div>' + (partial && cur.chips >= 2 ? '<div class="calline muted">' + M.CHIPS[cur.chips].name + ' is all-or-nothing: the exam gives you ' + Math.round(r.credit * 100) + '% of the points, but the bet needed the whole item right.</div>' : '') + calibLine(cur, r);
    // per-step: your answer against the key
    h += '<div>' + it.steps.map((s, i) => {
      const res = cur.results[i]; if (!res) return '';
      const rub = res.parts.map((p) => '<span class="rb ' + (p.ok ? 'y' : p.minor || p.partial ? 'm' : 'n') + '">' + esc(p.name) + (p.ok ? ' ✓' : p.partial ? ' ½' : ' ✗') + '</span>').join('');
      const you = s.kind === 'choice' ? (cur.inputs[i].choice != null ? s.options[cur.inputs[i].choice] : '—') : s.kind === 'tf' ? (cur.inputs[i].choice == null ? '—' : cur.inputs[i].choice ? 'True' : 'False') : s.kind === 'text' ? '' : esc(cur.inputs[i].value || '—') + (cur.inputs[i].unit ? ' ' + esc(cur.inputs[i].unit) : '');
      const notes = res.parts.filter((p) => p.note).map((p) => '<div class="muted" style="font-size:12.5px">' + esc(p.note) + '</div>').join('') + (res.note ? '<div class="muted" style="font-size:12.5px">' + esc(res.note) + '</div>' : '');
      return '<div class="stepres" style="--k:' + i + '"><div class="row"><b style="font-size:13px">' + esc(s.label || 'Answer') + '</b><span class="spacer"></span>' + rub + '</div>' +
        (s.kind !== 'text' ? '<div class="you">You: ' + you + '</div>' + (!res.correct ? '<div class="ans">Key: ' + fmtAns(s) + '</div>' : '') : '') + notes + '</div>';
    }).join('') + '</div>';
    // nemeses: hidden hits (direct hits show on the ambush bar), and the error that caught you
    (r.hits || []).filter((x) => x.hidden).forEach((x) => { h += hitCard(x); });
    if (r.trap) {
      const m = M.getMisc(it.course, r.trap.id);
      if (m) h += '<div class="diag">' + M.creature(M.nemesisKey(it.course, r.trap.id), 64, { state: 'full' }) + '<div><div class="t">' + esc(m.name) + (r.stolen ? ' <span class="chip nem">' + M.BOUNTY.steal + ' · healed</span>' : '') + '</div><div class="x">Your answer matches this error exactly: ' + esc(m.tell) + '</div><div class="x" style="margin-top:6px;color:#fff">Fix: ' + esc(m.fix) + '</div></div></div>';
    } else if (!r.ok && !r.revealed && it.steps.some((s) => s.kind !== 'text')) {
      // Naming the error makes it a nemesis of this skill: it comes back after a gap with new numbers (a spaced retest).
      const tag = cur.errTag, born = cur.tagNem && M.state().nemeses[cur.tagNem];
      h += '<div class="errtag"><div class="muted" style="font-size:13px">' + (tip('errtag', 2) ? 'Not a known trap. <b>Name it to hunt it:</b> it becomes a nemesis of this skill and returns after 3 h with new numbers.' : '<b>Name it to hunt it:</b>') + '</div><div class="row" role="group" aria-label="What went wrong">' +
        ERR_TAGS.map(([k, l]) => '<button class="btn small ' + (tag === k ? 'on' : 'ghost') + '" data-act="errtag" data-v="' + k + '" aria-pressed="' + (tag === k) + '">' + l + '</button>').join('') + '</div>' +
        (born ? '<div class="tagborn">' + M.creature(born.key, 34) + '<span><b>' + esc((M.getMisc(born.course, born.id) || {}).name || '') + '</b> <span class="muted">· hunts you in 3 h</span></span></div>' : '') + '</div>';
    }
    if (it.triage && UI.run.mode !== 'boss') {
      const asked = cur.plan && cur.triage !== 'shown-hint';
      h += '<div class="triage plancheck"><div class="q">' + (cur.triage === 'hit' ? 'Plan ✓ · ' : cur.triage === 'miss' ? 'Plan ✗ · ' : asked ? 'Plan check · ' : 'Principle · ') + esc(it.triage.q) + '</div><div class="a">' + esc(it.triage.a) + '</div>' +
        (asked && !cur.triage ? '<div class="row" style="margin-top:10px" role="group" aria-label="Did your plan match?"><button class="btn small" data-act="triage-mark" data-v="1">My plan matched</button><button class="btn small ghost" data-act="triage-mark" data-v="0">It didn’t</button></div>' : '') +
        (cur.triage === 'miss' && tip('planmiss', 2) ? '<div class="muted" style="font-size:12.5px;margin-top:6px">Picking the method is half of a long problem. Next time, write this line before any numbers.</div>' : '') + '</div>';
    }
    if (r.hyper) h += '<div class="hyper">' + (tip('hyper', 2) ? '<b>Confident miss</b> — the best moment to fix a belief. Study the contrast below. A fresh variant returns in a few problems, after a short gap, so you recall the fix rather than copy it. Solve it to win back ' + Math.round(r.hyper) + '.' : '<b>Confident miss.</b> It returns in a few problems: win back ' + Math.round(r.hyper) + '.') + '</div>';
    else if (r.retry) h += '<p class="dim" style="font-size:13.5px">↻ ' + (tip('retry', 2) ? 'A new version returns in a few items. Getting it right after a gap is what makes the fix stick.' : 'Returns in a few items with new numbers.') + '</p>';
    const evs = (r.events || []).filter(Boolean);
    if (evs.length) h += '<div class="evs">' + evs.map((e) => '<span class="ev">' + e + '</span>').join('') + '</div>';
    h += '<details class="sol" ' + (!r.ok || r.revealed ? 'open' : '') + '><summary>Worked solution</summary>' + it.solution + '</details>';
    h += '<div class="foot"><button class="btn primary" data-act="next" id="nextbtn">' + (UI.run.index + 1 >= UI.run.target && !UI.run.queue.length ? 'Debrief' : 'Next') + ' <span class="kbd">Enter</span></button><button class="btn small ghost" data-act="dispute">Dispute this item</button></div></div>';
    return h;
  }

  function renderGauntletFeedback() {
    const g = UI.run.gauntlet;
    const all = g.res.every((x) => x.ok);
    let h = '<article class="card enc"><div class="kicker">Gauntlet resolved</div><h2 style="margin:6px 0 12px">' + (all ? 'Clean sweep' : g.res.filter((x) => x.ok).length + ' of ' + g.res.length + ' confirmed') + '</h2>';
    g.res.forEach((x, i) => {
      h += '<div class="gres' + (x.ok ? ' ok' : '') + '"><div class="row"><b>' + (i + 1) + '. ' + esc(M.getKC(x.kc).name) + '</b><span class="spacer"></span><span class="delta ' + (x.delta >= 0 ? 'pos' : 'neg') + '" style="font-size:15px">' + (x.delta >= 0 ? '+' : '') + Math.round(x.delta) + '</span><span class="rb ' + (x.ok ? 'y' : 'n') + '">' + (x.ok ? '✓' : '✗') + '</span></div><div class="dim gprompt">' + x.prompt + '</div>' +
        // what you typed against the key, step by step: the point of reviewing a gauntlet
        (x.review || []).filter((r) => r.you || r.key).map((r) => '<div class="cmp ' + (r.ok ? 'y' : 'n') + '"><span class="cl">' + esc(r.label) + '</span><span class="cy">' + r.you + '</span>' + (r.ok ? '<span class="ck">✓</span>' : '<span class="ca">' + r.key + '</span>') + '</div>').join('') +
        (x.trap ? '<div class="muted" style="font-size:12.5px;color:#ff8fa3">Matched: ' + esc((M.getMisc(UI.run.course, x.trap) || {}).name || x.trap) + (x.stolen ? ' · ' + M.BOUNTY.steal + ' stolen' : '') + '</div>' : '') +
        (x.hits || []).filter((y) => y.hidden).map(hitCard).join('') +
        '<details class="sol" ' + (x.ok ? '' : 'open') + '><summary>Solution</summary>' + x.solution + '</details><div class="row" style="justify-content:flex-end"><button class="btn small ghost" data-act="dispute" data-g="' + i + '">Dispute</button></div></div>';
    });
    if (all) h += '<div class="hyper"><b>Sweep bonus +' + SWEEP_INS + '</b>' + (tip('sweep', 1) ? ' — you separated three look-alikes without per-item feedback.' : '') + '</div>';
    h += '<div class="foot"><button class="btn primary" data-act="gnext" id="nextbtn">Continue <span class="kbd">Enter</span></button></div></article>';
    return h;
  }

  // Self-classified errors: naming the error is itself useful, and the brief turns the tally into exam advice.
  const ERR_TAGS = [['slip', 'Arithmetic slip'], ['formula', 'Wrong formula/method'], ['units', 'Units or conversion'], ['misread', 'Misread the question'], ['blank', 'Didn’t know how']];
  // ---------- grading & resolution ----------
  function collectInputs() {
    const cur = UI.run.cur;
    $$('[data-step][data-f]').forEach((el) => { const i = +el.dataset.step; cur.inputs[i][el.dataset.f] = el.value; });
  }
  function submit() {
    const run = UI.run, cur = run.cur;
    collectInputs();
    // validation: every step answered
    const missing = cur.item.steps.findIndex((s, i) => {
      const inp = cur.inputs[i];
      if (s.kind === 'choice') return inp.choice == null;
      if (s.kind === 'tf') return inp.choice == null || !(inp.reason || '').trim();
      if (s.kind === 'text') return !(inp.value || '').trim() || (inp.value || '').trim().length < 12;
      if (s.kind === 'num' && s.units && !inp.unit) return true;
      return !(inp.value || '').trim();
    });
    if (missing >= 0) { M.sfx('nope'); const s = cur.item.steps[missing]; toast(s.kind === 'text' ? 'Write a real answer first (a sentence or two).' : s.kind === 'tf' ? 'Pick True/False and give a reason.' : s.units && !cur.inputs[missing].unit && (cur.inputs[missing].value || '').trim() ? 'Choose units for "' + (s.label || 'answer') + '".' : 'Answer "' + (s.label || 'the question') + '" first.'); const el = $('#in' + missing); if (el) el.focus(); return; }
    // syntax check for math inputs
    for (let i = 0; i < cur.item.steps.length; i++) {
      const s = cur.item.steps[i];
      if (['expr', 'vec', 'mat', 'set', 'pts', 'num', 'eqn', 'basis', 'solves'].includes(s.kind)) {
        const r = M.gradeStep(s, cur.inputs[i]);
        if (r.parseError) { M.sfx('nope'); toast('Can’t read "' + (s.label || 'answer') + '": ' + r.note); const el = $('#in' + i); if (el) el.focus(); return; }
      }
    }
    // Sanity check, like re-reading on the exam: an impossible value (ᾱ or τ outside 0–1) gets one warning. Not in mock exams.
    if (run.mode !== 'boss' && !cur.rangeWarned) {
      const bad = cur.item.steps.findIndex((s, i) => { if (!s.range) return false; const v = M.tryEval(String(cur.inputs[i].value || '').replace(/,/g, '').replace(/x\s*10\^/gi, '*10^')); return v != null && (v < s.range[0] || v > s.range[1]); });
      if (bad >= 0) {
        cur.rangeWarned = true; saveRun(); M.sfx('nope');
        const s = cur.item.steps[bad];
        toast(s.label + ' = ' + cur.inputs[bad].value + ' is impossible: it must be between ' + s.range[0] + ' and ' + s.range[1] + '. Fix it, or press Submit again to hand it in.', 4200);
        const el = $('#in' + bad); if (el) el.focus();
        return;
      }
    }
    if (!cur.chips) { lockIn(); return; }
    M.sfx('submit');
    if (run.mode === 'boss') { sealMock(); return; }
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
    if (s.kind === 'tf') return (inp.choice == null ? '—' : inp.choice ? 'True' : 'False') + (inp.reason ? ' — ' + esc(inp.reason) : '');
    if (s.kind === 'text') return esc(inp.value || '—');
    return esc(inp.value || '—') + (inp.unit ? ' ' + esc(inp.unit) : '');
  }
  // Grade one item and apply every model update (mastery, bets, nemeses). Used by runs and by mock-exam scoring.
  function gradeAndRecord(run, cur, revealed) {
    const it = cur.item;
    const ctx = { steps: it.steps, inputs: cur.inputs };
    cur.results = it.steps.map((s, i) => (revealed ? { correct: false, parts: [], kind: s.kind } : M.gradeStep(s, cur.inputs[i], ctx)));
    const ok = !revealed && cur.results.every((r) => r.correct);
    const credit = revealed ? 0 : ok ? 1 : M.itemCredit(cur.results);
    const nStep = it.steps.length;
    const pts = revealed ? 0 : cur.results.reduce((s, r) => {
      if (!r.parts.length) return s;
      const minor = r.parts.some((p) => p.minor && !p.ok) ? 0.1 : 0;
      return s + Math.max(0, (r.credit || 0) * (it.points / nStep) - minor);
    }, 0);
    const trapRes = cur.results.find((r) => r.trap && M.getMisc(it.course, r.trap.id));
    const trap = trapRes ? trapRes.trap : null;
    const delta = revealed ? 0 : Math.round(M.payout(cur.chips, credit, cur.assisted));
    const refund = ok && cur.spec.redeem ? cur.spec.redeem.refund : 0;
    const outcome = { ok, credit, revealed, delta, refund, pts, trap, events: [], hits: [], bounty: 0 };
    const ev = M.recordAttempt(it.kc, { correct: ok, credit, chips: cur.chips, assisted: cur.assisted, revealed, surface: it.surface });
    if (!revealed) M.recordBet(it.course, it.kc, cur.chips || 1, credit);
    if (ev.delayed && ok) outcome.events.push(tip('ev-delayed', 2) ? 'Spaced recall: a win after a gap counts fully toward mastery.' : 'Spaced recall ✓');
    if (ev.novel && ok) outcome.events.push(tip('ev-novel', 2) ? 'New kind of problem solved: transfer evidence logged.' : 'New surface ✓');
    const overlays = [];
    if (!ok && trap && !revealed) {
      const r = M.spawnOrFeedNemesis(it.course, trap.id, it.kc, it.surface);
      if (r.event === 'spawn' || r.event === 'reborn') overlays.push({ kind: 'spawn', n: r.nemesis });
      else if (r.nemesis.key === cur.spec.nemesis) { outcome.stolen = { key: r.nemesis.key, name: M.getMisc(it.course, trap.id).name }; outcome.bounty += M.BOUNTY.steal; } // it ambushed you and won: it heals and steals
      else outcome.events.push('<b style="color:#ff8fa3">' + esc(M.getMisc(it.course, trap.id).name) + '</b> fed on the repeat: its HP is restored.');
    }
    if (ok) {
      const armedIds = new Set();
      it.steps.forEach((s) => { (s.traps || []).forEach((t) => armedIds.add(t.id)); if (s.units && s.units.traps) Object.values(s.units.traps).forEach((id) => armedIds.add(id)); });
      M.activeNemeses(it.course).forEach((n) => {
        const personal = /^tag:/.test(n.id) && n.kc === it.kc; // named by the player: any correct solve of its skill counts
        if (!armedIds.has(n.id) && !personal && n.key !== cur.spec.nemesis) return;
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
    run.insight += delta + refund + outcome.bounty;
    if (!ok && !revealed && !trap) {
      M.state().unknownErrors.push({ t: Date.now(), kc: it.kc, seed: it.seed, inputs: cur.inputs });
      if (M.state().unknownErrors.length > 300) M.state().unknownErrors.shift();
    }
    run.xpLog = run.xpLog || { wound: 0, defeat: 0, tag: 0 };
    const review = it.steps.map((s, i) => ({ label: s.label || 'Answer', you: s.kind === 'text' ? '' : youText(s, cur.inputs[i]), key: s.kind === 'text' ? '' : fmtAns(s), ok: !!(cur.results[i] && cur.results[i].correct) }));
    run.hist.push({ kc: it.kc, seed: it.seed, inputs: cur.inputs, cat: it.cat, ok, credit, chips: cur.chips, delta: delta + refund + outcome.bounty, bounty: outcome.bounty, pts, max: it.points, trap: trap && trap.id, revealed, prompt: it.prompt, solution: it.solution, surface: it.surface, gauntlet: !!cur.spec.gauntlet, nemesis: cur.spec.nemesis, retry: !!(cur.spec.retry || cur.spec.redeem), review,
      assisted: !!cur.assisted, delayed: !!ev.delayed, novel: !!ev.novel, gapH: ev.gapH || 0, redeemed: !!(ok && cur.spec.redeem) });
    run.recent.push(it.kc); run.cats.push(it.cat);
    return { outcome, overlays, delta: delta + outcome.bounty, refund, trap, ok, review };
  }

  function resolve(revealed) {
    const run = UI.run, cur = run.cur, it = cur.item;
    if (run.mode === 'boss') { sealMock(); return; } // mock exams are graded only at the end (also rescues a mock saved mid-self-mark by an older version)
    const g = gradeAndRecord(run, cur, revealed);
    const { outcome, delta, refund, trap, ok } = g;
    const overlays = g.overlays;
    // Get it wrong → it comes back later this run (successive relearning). Confident errors win chips back.
    if (!ok && !cur.spec.gauntlet && run.mode !== 'drill') {
      run.later = run.later || [];
      if (!revealed && (cur.chips === 3 || (cur.chips === 2 && trap))) {
        const refundAmt = Math.abs(outcome.delta) * 0.7; // the bet's loss only, not a nemesis's theft
        outcome.hyper = refundAmt;
        run.later.push({ kc: it.kc, redeem: { refund: refundAmt, chips: 0 }, at: run.index + 3 });
      } else if (!cur.spec.retry && !cur.spec.redeem) {
        outcome.retry = true;
        run.later.push({ kc: it.kc, retry: true, at: run.index + 4 });
      }
    }
    cur.outcome = outcome;
    M.save();
    // gauntlet: hide all feedback until the batch is complete. Insight is held back too: the HUD must not move.
    if (cur.spec.gauntlet && run.gauntlet) {
      if (run.gauntlet.held) run.insight -= delta + refund;
      run.gauntlet.res.push({ kc: it.kc, seed: it.seed, surface: it.surface, inputs: cur.inputs, ok, delta: delta + refund, trap: trap && trap.id, prompt: it.prompt, solution: it.solution, review: g.review, hits: outcome.hits, stolen: outcome.stolen });
      M.sfx('pip', run.gauntlet.res.length - 1);
      if (overlays.length) run.pendingOverlays = (run.pendingOverlays || []).concat(overlays);
      advanceIndex();
      if (run.gauntlet.res.length >= run.gauntlet.n) {
        settleGauntlet(run);
        cur.phase = 'gfb';
        run.gauntletReveal = true;
      } else { nextEncounter(); }
      saveRun(); render(); return;
    }
    cur.phase = 'fb';
    saveRun();
    resolveFx(cur, outcome, overlays, revealed, ok, trap, refund);
  }
  // Pay out a gauntlet's held Insight in one go (also called if the run ends mid-gauntlet).
  function settleGauntlet(run) {
    const g = run.gauntlet; if (!g || g.settled) return;
    g.settled = true;
    g.sweep = g.res.length >= g.n && g.res.every((x) => x.ok);
    run.insight += (g.held ? g.res.reduce((s, x) => s + x.delta, 0) : 0) + (g.sweep ? SWEEP_INS : 0); // saves from before v5 already counted the deltas
    if (g.sweep) run.sweeps = (run.sweeps || 0) + 1;
  }
  // ---------- mock exam: sealed answers, graded only after pencils-down ----------
  function sealMock() {
    const run = UI.run, cur = run.cur;
    run.sealed = run.sealed || [];
    run.sealed.push({ item: cur.item, spec: cur.spec, chips: cur.chips || 1, inputs: cur.inputs, assisted: false });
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
  function renderMarking() {
    const run = UI.run;
    let h = '<article class="card enc"><div class="kicker">' + (run.marking === 'time' ? 'Time is up' : 'Pencils down') + ' · self-marking</div><h2 style="margin:6px 0 8px">Mark your written answers</h2>' +
      '<p class="muted" style="font-size:13.5px;margin:0 0 12px">Numbers are graded automatically. For each written answer, tick only the ideas you actually wrote. A ⚠ appears when your wording does not back a tick. Nothing is scored until you press Score exam.</p>';
    run.sealed.forEach((c, si) => {
      if (!c.item.steps.some((st) => st.kind === 'text' || st.kind === 'tf')) return;
      h += '<div class="stepres"><div class="dim" style="font-size:14px;margin-bottom:6px"><b>' + (si + 1) + '.</b> ' + c.item.prompt + '</div>';
      c.item.steps.forEach((st, i) => {
        const inp = c.inputs[i] || (c.inputs[i] = {});
        if (st.kind === 'text') {
          if (!inp.ticks) inp.ticks = st.ideas.map(() => false);
          h += '<div class="you">You wrote: ' + esc(inp.value || '—') + '</div><div class="needline muted">Full credit: any <b>' + (st.need || Math.max(1, Math.ceil(st.ideas.length * 0.6))) + ' of ' + st.ideas.length + '</b> ideas.</div>' + ideaList(Object.assign({ _i: i }, st), inp, 'data-act="mtick" data-s="' + si + '"') + '<div class="model">' + esc(st.model) + '</div>';
        } else if (st.kind === 'tf') {
          h += '<div class="you">You: ' + youText(st, inp) + '</div><div class="model"><b>Key: ' + (st.answer ? 'True' : 'False') + '.</b> ' + st.reason + '</div><label class="idea"><input type="checkbox" data-act="mreason" data-s="' + si + '" data-step="' + i + '" ' + (inp.reasonOk ? 'checked' : '') + '><span>My reason makes the same point (or gives a valid counterexample).</span></label>';
        }
      });
      h += '</div>';
    });
    h += '<div class="foot"><button class="btn primary" data-act="mscore">Score exam</button></div></article>';
    return h;
  }
  function scoreMock() {
    const run = UI.run;
    (run.sealed || []).forEach((c) => gradeAndRecord(run, { item: c.item, spec: c.spec || {}, chips: c.chips, inputs: c.inputs, assisted: false }, false));
    (run.unanswered || []).forEach((u) => run.hist.push({ kc: u.kc, cat: u.cat, ok: false, chips: 0, delta: 0, pts: 0, max: u.points, revealed: true, skipped: true, prompt: u.prompt, solution: u.solution, review: [] }));
    M.save();
    finishRun();
  }

  // The reveal: each step resolves in turn (rising pips on the beat), then the verdict lands with its payout.
  const CASCADE_MS = 110;
  function resolveFx(cur, outcome, overlays, revealed, ok, trap, refund) {
    render(); cur.fbSeen = true; // later re-renders (plan check, error tag) do not replay the reveal
    const big = cur.chips === 3, n = cur.item.steps.length, motion = M.motionOn();
    const lag = revealed || !motion ? 0 : n * CASCADE_MS;
    if (M.audio && M.audio.setStreak) { let k = 0; const h = UI.run.hist; for (let i = h.length - 1; i >= 0 && h[i].ok; i--) if (!h[i].gauntlet) k++; M.audio.setStreak(ok ? Math.max(0, k - 1) : 0); }
    if (lag) (cur.results || []).forEach((r, i) => { if (r.correct || r.ecf) setTimeout(() => M.sfx('pip', i), i * CASCADE_MS); });
    setTimeout(() => M.sfx(revealed ? 'reveal' : ok ? (big ? 'win3' : 'win') : big || trap ? 'lose3' : 'lose', cur.chips), lag);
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
        if (ok) {
          M.burst(r.left + Math.min(r.width, 160) / 2, r.top + r.height / 2, { n: 6 + 5 * (cur.chips || 1), spread: 50 + 22 * (cur.chips || 1), colors: ['var(--ok)', 'var(--amber)', '#ffffff', 'var(--course)'], ring: big });
          if (big) M.flash('win');
        } else if (big || trap) M.flash('loss');
      }
      if (!ok && !revealed && (big || trap) && motion) { const e = $('#enc'); if (e) { e.classList.add('shake'); } }
      (outcome.hits || []).forEach((h, i) => { if (h.event === 'wound') setTimeout(() => { M.sfx('wound'); const el = $('.hp i.break') || $('.hit .hp i.break'); if (el) { const q = el.getBoundingClientRect(); M.burst(q.left + q.width / 2, q.top + q.height / 2, { n: 10, spread: 40, colors: ['#ff3d68', 'var(--amber)', '#fff'] }); } }, 380 + i * 300); });
      if (outcome.stolen) setTimeout(() => M.sfx('spawn'), 420);
    }, lag);
    if (overlays.length) setTimeout(() => overlays.forEach(showOverlay), 350 + lag);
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
    if (!OVQ.length) { const k = UI.pendingEntrance; UI.pendingEntrance = null; if (k && UI.screen === 'run' && UI.run && UI.run.cur && UI.run.cur.spec.nemesis === k && UI.run.cur.phase === 'answer') bossEntrance(k); else { const nb = $('#nextbtn'); if (nb) nb.focus({ preventScroll: true }); } return; }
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
    // A defeat plays the standard game beat: the creature you know, a strike and a flash, a pop of its own colour, then
    // what stays is a trophy (eyes shut, stone grey, still wearing its badge) in a seal. A birth summons the creature.
    const sigArt = (o) => defeat ? '<span class="kill-live">' + M.creature(o.n.key, size, { state: 'wounded' }) + '</span><span class="kill-slash" aria-hidden="true"></span><span class="kill-trophy">' + M.creature(o.n.key, size, { state: 'dead' }) + '</span>'
      : M.creature(o.n.key, size, { state: 'full' });
    el.innerHTML = '<div class="box"><div class="sigs">' + batch.map((o, i) => '<div class="sig' + (defeat ? ' kill' : '') + '" style="--i:' + i + ';width:' + size + 'px;height:' + size + 'px"><span class="rings" aria-hidden="true"><i></i><i></i><i></i></span>' + sigArt(o) + '</div>').join('') + '</div><div class="k">' + title + '</div>' +
      (many ? '<div class="ov-list">' + ms.map((m) => '<div><b>' + esc(m.name) + '</b>' + (defeat ? '' : '<span>' + esc(m.tell) + '</span>') + '</div>').join('') + '</div><p>' + (defeat ? 'Two spaced, varied wins each. These errors no longer fool you.' + (bounty ? ' <b style="color:var(--amber)">+' + bounty + ' bounty</b>' : '') : 'Each returns in 3 hours, in a new disguise.') + '</p>'
        : '<h2>' + esc(ms[0].name) + '</h2><p>' + (defeat ? 'Two spaced, varied wins. This error no longer fools you.' + (bounty ? ' <b style="color:var(--amber)">+' + bounty + ' bounty</b>' : '') : esc(ms[0].tell) + ' It will return in 3 hours, in a new disguise.') + '</p>') +
      '<button class="btn ' + (defeat ? 'course' : 'primary') + '" data-act="closeov" style="margin-top:12px">' + (defeat ? 'Onward' : many ? 'Bring them on' : 'I’ll be ready') + '</button></div>';
    document.body.appendChild(el);
    M.sfx(defeat ? 'defeat' : 'spawn');
    el.querySelector('button').focus();
    if (defeat) $$('.sig', el).forEach((sg, i) => setTimeout(() => { if (!el.isConnected) return; const r = sg.getBoundingClientRect(), col = M.art.color(batch[i].n.key); M.burst(r.left + r.width / 2, r.top + r.height / 2, { n: Math.round(26 / batch.length) + 8, spread: 140, colors: [col, col, '#ffffff', 'var(--ok)'], ring: true }); }, 700 + i * 140));
    else if (M.motionOn()) setTimeout(() => { if (el.isConnected) { el.classList.add('quake'); } }, 1000);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-act="closeov"]') || e.target === el) { el.remove(); setTimeout(drainOverlays, OVQ.length ? 220 : 0); } });
  }

  // An ambush announces itself: a short, skippable entrance (any key or click), then the fight.
  function bossEntrance(key) {
    const n = M.state().nemeses[key]; if (!n) return;
    const m = M.getMisc(n.course, n.id) || { name: n.id };
    M.sfx('spawn'); if (M.scopeKick) M.scopeKick('boss');
    if (!M.motionOn()) return;
    const el = document.createElement('div'); el.className = 'bossin'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="bi-box">' + M.creature(n.key, 130, { state: M.creatureState(n) }) + '<div class="bi-k">Ambush</div><div class="bi-name">' + esc(m.name) + '</div><div class="hp bi-hp">' + Array.from({ length: n.maxHp }, (_, i) => '<i class="' + (i < n.hp ? '' : 'x') + '"></i>').join('') + '</div></div>';
    document.body.appendChild(el);
    const done = (e) => { if (e && e.type === 'keydown') { e.stopPropagation(); e.preventDefault(); } if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 260); removeEventListener('keydown', done, true); removeEventListener('pointerdown', done, true); };
    addEventListener('keydown', done, true); addEventListener('pointerdown', done, true);
    setTimeout(done, 1250);
  }
  function proceed() {
    const run = UI.run;
    if (run.index + 1 >= run.target && !run.queue.length) { advanceIndex(); finishRun(); return; }
    advanceIndex();
    nextEncounter(); saveRun(); render(); scrollTo({ top: 0, behavior: 'smooth' });
    focusFirst();
  }
  function focusFirst() { setTimeout(() => { const b = $('.betbtn:not([disabled])'); if (b && innerWidth > 720) b.focus({ preventScroll: true }); }, 30); }

  function finishRun() {
    const run = UI.run;
    if (run.gauntlet) settleGauntlet(run);
    run.ended = Date.now();
    const summary = { t: run.started, end: run.ended, course: run.course, mode: run.mode, n: run.hist.length, ok: run.hist.filter((h) => h.ok).length, insight: Math.round(run.insight), pts: run.hist.reduce((s, h) => s + h.pts, 0), max: run.hist.reduce((s, h) => s + h.max, 0), brier: M.brier(run.hist.filter((h) => !h.revealed && h.chips).map((h) => ({ chips: h.chips || 1, ok: h.ok ? 1 : 0 }))) };
    S().runs.push(summary);
    if (run.mode !== 'drill' && summary.end - summary.t >= 20 * 60000) S().rest = { course: run.course, until: summary.end + REST_MS };
    const ledger = M.progress.settle(run, summary);
    M.save();
    UI.debrief = { run, summary, ledger, fresh: true };
    UI.run = null; saveRun();
    UI.screen = 'debrief'; render(); scrollTo({ top: 0 });
    setTimeout(() => M.sfx('debrief'), 120);
  }

  // ---------- DEBRIEF ----------
  function calibSvg(rows) {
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
  function renderDebrief() {
    const d = UI.debrief; if (!d) return renderHome();
    const { run, summary } = d; setHue(run.course);
    const L = d.ledger || { lines: [], ups: [], feats: [], unlocks: [], total: 0, before: 0, after: 0, rankBefore: M.progress.rankOf(0), rankAfter: M.progress.rankOf(0) };
    const p = pack(run.course);
    const mins = Math.round((summary.end - summary.t) / 60000);
    const bets = run.hist.filter((h) => !h.revealed && h.chips).map((h) => ({ chips: h.chips || 1, ok: h.ok ? 1 : 0 }));
    const cal = M.calibrationTable(bets);
    const allB = M.brier(S().bets.filter((b) => b.course === run.course));
    const touched = Array.from(new Set(run.hist.map((h) => h.kc)));
    const now = Date.now();
    const changes = touched.map((id) => ({ id, a: run.before[id] || 0, b: M.mastery(id, now), st: M.tileState(id, now) })).sort((x, y) => (y.b - y.a) - (x.b - x.a));
    const traps = run.hist.filter((h) => h.trap);
    const rd = M.courseReadiness(run.course, now);
    const active = M.activeNemeses(run.course);
    const nextDue = active.length ? Math.min(...active.map((n) => n.due)) : null;
    const overconf = cal[2].n >= 2 && cal[2].acc != null && cal[2].acc < 0.8;
    const underconf = cal[0].n >= 3 && cal[0].acc != null && cal[0].acc > 0.8;
    let advice = mins >= 22 ? 'Good stopping point. Take a real break — spacing works only if there is space.' : 'Short run. Another one now is fine; mixing in a different course is better.';
    if (overconf) advice = 'Your “Certain” bets hit ' + Math.round(cal[2].acc * 100) + '%. Certain should mean ≥ 80%. Slow down on the step you skip.';
    else if (underconf) advice = 'Your hunches hit ' + Math.round(cal[0].acc * 100) + '% — you know more than you bet. Trust yourself with 2 chips.';
    const anim = d.fresh && M.motionOn();
    const P = M.progress, rb = L.rankBefore, ra = L.rankAfter, promoted = ra.i > rb.i;
    // headline: the single best thing that happened
    const proven = L.ups.filter((u) => u.to === 4).length, solid = L.ups.filter((u) => u.to === 3).length;
    const slain = L.lines.find((l) => l.k === 'defeat');
    const highlights = [];
    if (promoted) highlights.push(['rank', 'Promoted: ' + ra.title]);
    if (L.course && L.course.after.L > L.course.before.L) highlights.push(['c', p.code + ' level ' + L.course.after.L]);
    if (slain) highlights.push(['nem', slain.n + ' nemes' + (slain.n > 1 ? 'es' : 'is') + ' defeated']);
    if (proven) highlights.push(['ok', proven + ' skill' + (proven > 1 ? 's' : '') + ' proven']);
    if (solid) highlights.push(['c', solid + ' skill' + (solid > 1 ? 's' : '') + ' now solid']);
    if (run.sweeps) highlights.push(['amber', 'Gauntlet swept']);
    if (L.insBest && L.insBest.isNew && L.insBest.prev != null) highlights.push(['ok', 'New Insight best: ' + L.insBest.v + ' (was ' + L.insBest.prev + ')']);
    L.feats.forEach((f) => highlights.push(['amber', 'Feat: ' + f.name]));
    const sub = run.mode === 'boss' ? Math.round((summary.pts / Math.max(1, summary.max)) * 100) + '% of exam points · ' + summary.ok + '/' + summary.n + ' correct · ' + mins + ' min'
      : summary.ok + '/' + summary.n + ' correct · ' + mins + ' min · Insight ' + summary.insight;
    let h = '<section class="db-hero"><div class="kicker">' + (run.mode === 'boss' ? 'Mock exam results' : 'Debrief') + ' · ' + p.code + '</div>' +
      '<h1 class="db-xp"><span id="xptotal" data-to="' + L.total + '">+' + (anim ? 0 : L.total) + '</span><span class="serif"> XP earned</span></h1>' +
      '<div class="db-sub">' + esc(sub) + '</div>' +
      (highlights.length ? '<div class="db-hl">' + highlights.map(([c, t], i) => '<span class="chip ' + c + (anim ? ' pending' : '') + '" style="--i:' + i + '">' + esc(t) + '</span>').join('') + '</div>' : '') + '</section>';
    // ledger
    const tileRow = (u) => '<span class="tup"><i class="tile-dot ' + P.tileName(u.from) + '"></i>' + esc(M.getKC(u.kc).name) + ' <span class="muted">' + P.tileName(u.from) + ' →</span> <b class="t-' + P.tileName(u.to) + '">' + P.tileName(u.to) + '</b></span>';
    h += '<div class="db-grid"><div class="card ledger" id="ledger" data-act="skip-ledger"><div class="kicker">Where your XP came from</div>' +
      '<div class="lg-lines">' + (L.lines.length ? L.lines.map((l, i) => '<div class="lg-line' + (anim ? ' pending' : ' in') + '" data-k="' + l.k + '" data-xp="' + l.xp + '" data-i="' + i + '"><div class="lg-top"><span class="lg-label">' + esc(l.label) + (l.n > 1 ? ' <small>×' + l.n + '</small>' : '') + '</span><span class="lg-xp">+' + l.xp + '</span></div>' +
        (l.k === 'tiles' ? '<div class="lg-tiles">' + L.ups.slice(0, 6).map(tileRow).join('') + (L.ups.length > 6 ? '<span class="muted">+' + (L.ups.length - 6) + ' more</span>' : '') + '</div>' : l.detail ? '<div class="lg-detail">' + esc(l.detail) + '</div>' : '') + '</div>').join('')
        : '<p class="muted">No XP this time. XP comes from correct answers, spaced recall, levelled skills and beaten nemeses — never from bet size.</p>') +
      (L.feats.length ? L.feats.map((f, i) => '<div class="lg-line lg-feat' + (anim ? ' pending' : ' in') + '" data-xp="' + P.XP.feat + '" data-feat="' + i + '"><div class="lg-top"><span class="lg-label">★ ' + esc(f.name) + '</span><span class="lg-xp">+' + P.XP.feat + '</span></div><div class="lg-detail">' + esc(f.desc) + '</div></div>').join('') : '') +
      '</div><div class="lg-total"><span>Total</span><b>+' + L.total + '</b></div>' + (anim ? '<div class="muted lg-skip">Click to skip</div>' : '') + '</div>';
    // rank
    const startR = anim ? rb : ra, startPct = anim ? (P.rankOf(L.before).pct) : ra.pct;
    const nu = P.nextUnlock(L.after);
    h += '<div class="card rankcard" id="rankcard"><div class="kicker">Rank</div><div class="rk-head"><span class="rk-n" id="rkn">' + startR.n + '</span><div><div class="rk-title" id="rktitle">' + esc(startR.title) + '</div><div class="muted rk-sub" id="rksub">' + (ra.next ? (ra.toNext) + ' XP to ' + esc(ra.nextTitle) : 'Top rank') + '</div></div></div>' +
      '<div class="rk-bar"><i id="rkbar" style="width:' + (startPct * 100).toFixed(1) + '%"></i></div>' +
      '<div class="rk-promo' + (promoted ? '' : ' hidden') + (anim ? ' pending' : '') + '" id="rkpromo"><b>Promoted to ' + esc(ra.title) + '</b>' + (L.unlocks.length ? '<div>Unlocked: ' + L.unlocks.map((u) => '<span class="chip amber">♪ ' + esc(u.name) + '</span>').join(' ') + '</div><div class="muted" style="font-size:12.5px">' + esc(L.unlocks.map((u) => u.desc).join(' ')) + (L.unlocks.some((u) => u.kind === 'lead') ? ' Pick it under Sound.' : '') + '</div>' : '') + '</div>' +
      (nu ? '<div class="rk-next"><span class="muted">Next unlock</span> <b>♪ ' + esc(nu.name) + '</b> <span class="muted">at ' + esc(P.rankAt(nu.rank)[1]) + ' (' + Math.max(0, P.rankAt(nu.rank)[0] - L.after) + ' XP)</span></div>' : '') +
      (L.course ? '<div class="rk-course"><span class="lvchip">' + p.code + ' Lv ' + L.course.after.L + '</span><div class="rk-bar thin"><i style="width:' + (L.course.after.pct * 100).toFixed(1) + '%"></i></div><span class="muted">' + L.course.after.toNext + ' XP to Lv ' + (L.course.after.L + 1) + ' · total lv ' + P.totalLevel() + '</span></div>' : '') +
      '<div class="muted" style="font-size:12.5px;margin-top:8px">' + Object.keys(S().prog.feats).length + '/' + P.FEATS.length + ' feats · <button class="linkbtn" data-act="go" data-to="stats">See all</button></div></div></div>';
    // next session
    const nx = coachPlan(now)[0];
    h += '<div class="card nextup" style="--h:' + (nx ? pack(nx.id).hue : p.hue) + '"><div><div class="kicker">Next up</div>' +
      (nx ? '<div class="nx-pick"><b>' + pack(nx.id).code + ' ' + MODE_NAME[nx.mode] + '</b> <span class="muted">— ' + esc(nx.why.join(' · ')) + '</span></div>' : '<div class="nx-pick"><b>Another run</b></div>') +
      '<div class="muted" style="font-size:12.5px">' + (mins >= 20 ? 'Take a 5–10 minute break first. ' + (nx && nx.id !== run.course ? 'Switching course after a full session interleaves your exams. ' : nx && (M.examTime(run.course) - now) / HOUR < 24 ? 'The exam is close, so stay on ' + p.code + '. ' : '') : '') + (nextDue ? 'Next nemesis ambush: ' + (nextDue <= now ? 'ready now' : 'in ' + fmtDur(nextDue - now)) + '.' : '') + '</div></div>' +
      '<div class="foot">' + (nx ? '<button class="btn primary" data-act="coach-go" data-id="' + nx.id + '" data-mode="' + nx.mode + '" id="nextbtn">Start ' + pack(nx.id).code + ' ' + MODE_NAME[nx.mode] + '</button><button class="btn" data-act="start" data-mode="run">Another ' + p.code + ' run</button>' : '<button class="btn primary" data-act="start" data-mode="run" id="nextbtn">Another run</button>') + '<button class="btn ghost" data-act="go" data-to="home">Home</button></div></div>';
    // details
    h += '<div class="section-h"><h3>Run details</h3></div>';
    h += '<div class="kpis"><div class="card kpi"><div class="l">' + (run.mode === 'boss' ? 'Exam score' : 'Insight') + '</div><div class="v">' + (run.mode === 'boss' ? Math.round((summary.pts / Math.max(1, summary.max)) * 100) + '%' : summary.insight) + '</div><div class="s">' + summary.ok + '/' + summary.n + ' correct · ' + mins + ' min</div></div>' +
      '<div class="card kpi"><div class="l">Exam points</div><div class="v">' + summary.pts.toFixed(1) + '</div><div class="s">of ' + summary.max + ' possible</div></div>' +
      '<div class="card kpi"><div class="l">Brier (run)</div><div class="v">' + (summary.brier == null ? '–' : summary.brier.toFixed(2)) + '</div><div class="s">course avg ' + (allB == null ? '–' : allB.toFixed(2)) + ' · lower is better</div></div>' +
      '<div class="card kpi"><div class="l">Readiness</div><div class="v">' + Math.round(rd.mean * 100) + '%</div><div class="s">range ' + Math.round(rd.lo * 100) + '–' + Math.round(rd.hi * 100) + '% · unvalidated</div></div></div>';
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:14px">';
    h += '<div class="card pad"><h3>Calibration</h3><p class="muted" style="font-size:13px;margin:4px 0">Bars: how much you earned at each bet. Bands: where an honest bet lands.</p>' + calibSvg(cal) + '<p class="dim" style="font-size:14px">' + esc(advice) + '</p></div>';
    h += '<div class="card pad"><h3>Mastery moved</h3><div class="list" style="margin-top:8px">' + changes.slice(0, 8).map((c) => { const dlt = c.b - c.a; return '<div class="li"><span class="grow">' + esc(M.getKC(c.id).name) + '</span><span class="chip">' + c.st + '</span><span class="' + (dlt >= 0 ? 'tag-up' : 'tag-down') + '">' + (dlt >= 0 ? '+' : '') + Math.round(dlt * 100) + '</span></div>'; }).join('') + '</div></div>';
    h += '</div>';
    if (traps.length) h += '<div class="card pad" style="margin-top:14px"><p style="margin:0">Errors recognized this run: ' + traps.map((t) => '<b style="color:#ffd1da">' + esc((M.getMisc(run.course, t.trap) || {}).name || t.trap) + '</b>').join(', ') + '. ' + (M.examTime(run.course) - Date.now() < 12 * HOUR && M.examTime(run.course) > Date.now() ? 'They return after the exam starts, so read their fixes in the brief now.' : 'Sleep counts — morning rechecks are the strongest evidence.') + '</p></div>';
    if (run.mode === 'boss') {
      const unanswered = run.hist.filter((x) => x.skipped).length;
      h += '<div class="section-h"><h3>Review every item</h3>' + (unanswered ? '<span class="chip nem">' + unanswered + ' not handed in</span>' : '') + '</div>' + run.hist.map((x, i) => '<div class="card pad review-item" style="margin-bottom:10px"><div class="row"><b>' + (i + 1) + '. ' + esc(M.getKC(x.kc).name) + '</b><span class="spacer"></span>' + (x.skipped ? '<span class="chip">not reached</span>' : '<span class="chip">' + M.CHIPS[x.chips || 1].name + '</span>') + '<span class="chip">' + x.pts.toFixed(1) + '/' + x.max + '</span><span class="rb ' + (x.ok ? 'y' : 'n') + '">' + (x.ok ? '✓' : '✗') + '</span></div><div class="dim" style="font-size:14px;margin-top:6px">' + x.prompt + '</div>' +
        (x.review || []).filter((r) => r.you || r.key).map((r) => '<div class="stepres"><div class="row"><b style="font-size:13px">' + esc(r.label) + '</b><span class="spacer"></span><span class="rb ' + (r.ok ? 'y' : 'n') + '">' + (r.ok ? '✓' : '✗') + '</span></div><div class="you">You: ' + r.you + '</div>' + (r.ok ? '' : '<div class="ans">Key: ' + r.key + '</div>') + '</div>').join('') +
        (x.trap ? '<div class="muted" style="font-size:12.5px;color:#ff8fa3">Matched a known error: ' + esc((M.getMisc(run.course, x.trap) || {}).name || x.trap) + '</div>' : '') +
        '<details class="sol" ' + (x.ok ? '' : 'open') + '><summary>Worked solution</summary>' + x.solution + '</details>' + (x.skipped ? '' : '<div class="row" style="justify-content:flex-end"><button class="btn small ghost" data-act="dispute" data-h="' + i + '">Dispute</button></div>') + '</div>').join('');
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
      const sk = $('.lg-skip'); if (sk) sk.remove();
      const nb = $('#nextbtn'); if (nb) { follow(nb.closest('.nextup') || nb); if (innerWidth > 720) nb.focus({ preventScroll: true }); }
    }
    d.skip = finish;
    // Keep whatever is animating on screen: the newest ledger line, then the rank card, then the next-session button.
    function follow(el) {
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect(), tabs = $('.tabs'), bottom = innerHeight - (tabs && tabs.offsetHeight ? tabs.offsetHeight : 0) - 14, top = 72;
      const by = r.bottom > bottom ? Math.min(r.bottom - bottom, r.top - top) : r.top < top ? r.top - top : 0;
      if (by) scrollBy({ top: by, behavior: M.motionOn() ? 'smooth' : 'auto' });
    }
    function rankPhase() {
      follow($('.lg-total'));
      setTimeout(() => follow($('#rankcard')), 450);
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
        follow(el);
        acc += +el.dataset.xp || 0; setTot(acc);
        M.sfx(el.classList.contains('lg-feat') ? 'feat' : 'tally', i);
        i++;
        timer = setTimeout(next, beat(300));
      } else {
        $$('.db-hl .pending').forEach((el) => el.classList.remove('pending'));
        rankPhase();
      }
    }
    timer = setTimeout(next, 700);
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
  const CAT_NAME = { C: 'Conceptual', S: 'Short numerical', L: 'Long numerical' };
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
      '<select class="sel" data-act="course-sel" aria-label="Course">' + M.packOrder.map((id) => '<option value="' + id + '" ' + (id === c ? 'selected' : '') + '>' + pack(id).code + '</option>').join('') + '</select></div>';
    const list = UI.mapView ? UI.mapView === 'list' : innerWidth < 720;
    h += '<div class="map-bar"><div class="seg" role="group" aria-label="View"><button class="' + (list ? '' : 'on') + '" data-act="map-view" data-v="tree" aria-pressed="' + !list + '">Tree</button><button class="' + (list ? 'on' : '') + '" data-act="map-view" data-v="list" aria-pressed="' + list + '">Pick a drill</button></div>' +
      '<div class="legend">' + [['fog', 'Fog'], ['seen', 'Seen'], ['fragile', 'Fragile'], ['solid', 'Solid'], ['proven', 'Proven']].map(([k, l]) => '<span><i class="lg-dot ' + k + '"></i>' + l + ' ' + counts[k] + '</span>').join('') + '<span><i class="lg-dot next"></i>Next</span></div></div>';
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
            '<span class="nd-ring" style="--m:' + mm.toFixed(3) + '"><span class="nd-core">' + (st === 'fog' ? '?' : st === 'proven' ? '★' : (k.cat || 'S')) + '</span>' + (ns.length ? '<span class="nd-nem">' + M.creature(ns[0].key, 22, { state: M.creatureState(ns[0]) }) + '</span>' : '') + '</span>' +
            '<span class="nd-name">' + esc(k.name) + '</span>' + (isNext ? '<span class="nd-flag">Next</span>' : '') + '</button>';
        }).join('') + '</div></div>';
    });
    h += '<div class="branch capstone"><div class="hub cap"><span class="hub-ring" style="--m:' + rd.mean.toFixed(3) + '"><span>★</span></span><span class="hub-name">Final exam</span><span class="hub-sub muted">' + (rd.coverage > 0 ? 'readiness ' + Math.round(rd.lo * 100) + '–' + Math.round(rd.hi * 100) + '%' : 'not yet measured') + '</span></div><div class="cap-act"><button class="btn small" data-act="start" data-mode="boss">Mock exam</button></div></div>';
    h += '</div></div><div class="card tree-panel" id="treepanel" aria-live="polite">' + treePanel(UI.treeSel, now, nx, nemBy) + '</div></div>';
    return h;
  }
  // Every skill, grouped by topic, each with its own Drill button: choose exactly what to practise.
  function drillList(p, byTopic, topics, nx, nemBy, now) {
    return '<p class="muted dl-note">Drill any skill (5 problems), or a whole topic (6, mixed). Drills never ambush you and never change your next run.</p><div class="dlist">' + topics.map((t) => {
      const ks = byTopic[t].slice().sort((a, b) => (CAT_ORDER[a.cat || 'S'] - CAT_ORDER[b.cat || 'S']) || (b.weight - a.weight)).filter((k) => !k.disabled);
      const W = ks.reduce((s, k) => s + k.weight, 0), m = W ? ks.reduce((s, k) => s + k.weight * M.mastery(k.id, now), 0) / W : 0;
      return '<section class="card dl-topic"><div class="dl-head"><div><b>' + esc((p.topics && p.topics[t]) || t) + '</b><span class="muted"> · ' + Math.round(m * 100) + '% · ' + ks.length + ' skills</span></div><button class="btn small" data-act="drill" data-course="' + p.id + '" data-topic="' + esc(t) + '">Drill topic</button></div>' +
        ks.map((k) => {
          const st = M.tileState(k.id, now), mm = M.mastery(k.id, now), ns = nemBy[k.id] || [];
          return '<div class="dl-row"><i class="lg-dot ' + st + '" title="' + st + '"></i><span class="dl-name">' + esc(k.name) + (nx && nx.id === k.id ? ' <span class="chip amber">Next</span>' : '') + '</span>' +
            (ns.length ? '<span class="dl-nem" title="' + esc(ns.map((n) => (M.getMisc(n.course, n.id) || {}).name || n.id).join(', ')) + '">' + M.creature(ns[0].key, 22, { state: M.creatureState(ns[0]) }) + '</span>' : '<span></span>') +
            '<span class="muted dl-cat">' + CAT_NAME[k.cat || 'S'] + '</span><span class="dl-m">' + Math.round(mm * 100) + '%</span><button class="btn small ' + (nx && nx.id === k.id ? 'primary' : 'ghost') + '" data-act="drill" data-kc="' + k.id + '" aria-label="' + esc('Drill ' + k.name) + '">Drill</button></div>';
        }).join('') + '</section>';
    }).join('') + '</div>';
  }
  function treePanel(id, now, nx, nemBy) {
    const k = M.getKC(id); if (!k) return '';
    const p = pack(k.course), st = S().kc[id] || { n: 0, ok: 0, hist: [] }, t = M.tileState(id, now), m = M.mastery(id, now);
    const need = [
      [m >= 0.85, 'Mastery at 85% or more', Math.round(m * 100) + '% now'],
      [!!st.delayedOk, 'A win 3 h or more after your last win', 'spaced recall'],
      [!!st.novelOk, 'A win on a second kind of problem', 'transfer'],
      [!!st.lastCorrect, 'Your latest attempt correct', ''],
    ];
    const ns = (nemBy && nemBy[id]) || [];
    const dots = (st.hist || []).map((v) => '<i class="' + (v ? 'y' : 'n') + '"></i>').join('');
    return '<div class="tp-head"><div><div class="kicker">' + esc((p.topics && p.topics[k.topic]) || k.topic) + ' · ' + CAT_NAME[k.cat || 'S'] + '</div><h3 style="margin:4px 0 0">' + esc(k.name) + (nx && nx.id === id ? ' <span class="chip amber">Recommended next</span>' : '') + '</h3></div><span class="spacer"></span><span class="tp-state ' + t + '">' + t + '</span><button class="btn primary small tp-go" data-act="drill" data-kc="' + id + '" aria-label="' + esc('Drill ' + k.name) + '">Drill</button></div>' +
      '<div class="tp-grid"><div><div class="tp-bar"><i class="' + t + '" style="width:' + Math.round(m * 100) + '%"></i></div><div class="muted" style="font-size:12.5px;margin-top:4px">' + Math.round(m * 100) + '% mastery · ' + st.n + ' attempt' + (st.n === 1 ? '' : 's') + ' · ' + st.ok + ' right</div>' +
      (dots ? '<div class="tp-dots" aria-label="Recent results, oldest first">' + dots + '</div>' : '') +
      '<div class="tp-need"><div class="kicker" style="margin-bottom:4px">' + (t === 'proven' ? 'Proven' : 'To prove it') + '</div>' + need.map(([ok, l, d]) => '<div class="' + (ok ? 'ok' : '') + '"><span>' + (ok ? '✓' : '○') + '</span>' + esc(l) + (d && !ok ? ' <span class="muted">· ' + esc(d) + '</span>' : '') + '</div>').join('') + '</div></div>' +
      '<div class="tp-side">' + (ns.length ? '<div class="kicker" style="margin-bottom:4px">Lurking here</div>' + ns.map((n) => '<button class="tp-nem" data-act="beast" data-key="' + esc(n.key) + '">' + M.creature(n.key, 34, { state: M.creatureState(n) }) + '<span>' + esc((M.getMisc(n.course, n.id) || {}).name || n.id) + '</span></button>').join('') : '') +
      '<div class="row tp-foot" style="margin-top:10px"><button class="btn primary" data-act="drill" data-kc="' + id + '">Drill this skill · 5</button></div></div></div>';
  }

  // ---------- BESTIARY: a gallery; a card opens a detail sheet (no dropdowns that reflow the grid) ----------
  function beastStatus(n, now) { return n.status === 'defeated' ? 'defeated' : n.due <= now ? 'due now' : 'returns in ' + fmtDur(n.due - now); }
  function beastCard(n, now) {
    const m = M.getMisc(n.course, n.id) || { name: n.id }, st = M.creatureState(n);
    return '<button class="bcard ' + st + (n.status !== 'defeated' && n.due <= now ? ' due' : '') + '" data-act="beast" data-key="' + esc(n.key) + '" aria-label="' + esc(m.name + ', ' + pack(n.course).code + ', ' + beastStatus(n, now) + ', HP ' + n.hp + ' of ' + n.maxHp) + '">' +
      '<span class="bc-art">' + M.creature(n.key, 84, { state: st }) + '</span><span class="bc-name">' + esc(m.name) + '</span>' +
      '<span class="bc-meta"><span class="chip c" style="--hue:' + pack(n.course).hue + '">' + pack(n.course).code + '</span><span class="bc-st">' + beastStatus(n, now) + '</span></span>' +
      '<span class="hp" aria-hidden="true">' + Array.from({ length: n.maxHp }, (_, i) => '<i class="' + (i < n.hp ? '' : 'x') + '"></i>').join('') + '</span>' + (n.captures > 1 ? '<span class="bc-fed">fed ×' + n.captures + '</span>' : '') + '</button>';
  }
  function renderBeasts() {
    const now = Date.now();
    const all = Object.values(S().nemeses).filter((n) => M.packs[n.course]); // a save can hold courses this edition does not have
    const f = UI.beastCourse && M.packs[UI.beastCourse] ? UI.beastCourse : '';
    let h = '<div class="kicker">Bestiary</div><h2 style="margin:4px 0 6px">Your nemeses</h2><p class="muted" style="font-size:13.5px;margin:0 0 12px">Each one is an error you actually made. Two spaced wins defeat it: the first after ≥ 3 h, the second on a different kind of problem. Repeat the error and it heals.</p>';
    if (!all.length) return h + '<div class="empty">Empty. Nemeses spawn when your wrong answer matches a known error exactly, or when you name a miss.</div>';
    const courses = M.packOrder.filter((id) => all.some((n) => n.course === id));
    h += '<div class="bfilter" role="group" aria-label="Filter by course"><button class="btn small ' + (f ? 'ghost' : 'on') + '" data-act="beast-filter" data-id="" aria-pressed="' + !f + '">All <b>' + all.length + '</b></button>' +
      courses.map((id) => { const k = all.filter((n) => n.course === id).length, d = all.filter((n) => n.course === id && n.status !== 'defeated' && n.due <= now).length; return '<button class="btn small ' + (f === id ? 'on' : 'ghost') + '" data-act="beast-filter" data-id="' + id + '" aria-pressed="' + (f === id) + '">' + pack(id).code + ' <b>' + k + '</b>' + (d ? ' <span class="chip nem">' + d + ' due</span>' : '') + '</button>'; }).join('') + '</div>';
    const list = all.filter((n) => !f || n.course === f);
    const groups = [
      ['Hunting you now', list.filter((n) => n.status !== 'defeated' && n.due <= now).sort((a, b) => a.due - b.due), 'They ambush your next run on this course. Last call faces them all at once.'],
      ['Lurking', list.filter((n) => n.status !== 'defeated' && n.due > now).sort((a, b) => a.due - b.due), ''],
      ['Defeated', list.filter((n) => n.status === 'defeated').sort((a, b) => (b.defeatedAt || 0) - (a.defeatedAt || 0)), ''],
    ];
    groups.forEach(([title, ns, sub], gi) => {
      if (!ns.length) return;
      const lc = gi === 0 && f ? '<button class="btn small" data-act="start" data-mode="purge" data-course="' + f + '">Last call: face ' + M.activeNemeses(f).length + '</button>' : '';
      h += '<div class="section-h"><h3>' + title + ' <span class="muted">' + ns.length + '</span></h3><span class="spacer"></span>' + lc + '</div>' + (sub ? '<p class="muted" style="font-size:12.5px;margin:-6px 0 8px">' + sub + '</p>' : '') +
        '<div class="bgrid' + (gi === 2 ? ' small' : '') + '">' + ns.map((n) => beastCard(n, now)).join('') + '</div>';
    });
    return h;
  }
  function beastSheet(key) {
    const n = S().nemeses[key]; if (!n) return;
    const now = Date.now(), m = M.getMisc(n.course, n.id) || { name: n.id, tell: '', fix: '' }, st = M.creatureState(n);
    const kcs = ((m.kcs && m.kcs.length ? m.kcs : [n.kc]) || []).filter((id) => M.getKC(id));
    const when = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    const story = ['<li>Born ' + when(n.born) + (n.reborn ? ' (returned)' : '') + '</li>'].concat((n.wounds || []).map((w, i) => '<li>' + (i + 1 === n.maxHp ? 'Slain' : 'Hit') + ' ' + when(w.t) + '</li>'));
    if (n.captures > 1) story.push('<li>Caught you ' + n.captures + ' times in all</li>');
    if (n.status === 'defeated' && n.defeatedAt && (n.wounds || []).length < n.maxHp) story.push('<li>Defeated ' + when(n.defeatedAt) + '</li>');
    const el = document.createElement('div'); el.className = 'modal bsheet-wrap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', m.name);
    el.innerHTML = '<div class="card bsheet ' + st + '"><button class="iconbtn bs-x" data-d="close" aria-label="Close">✕</button><div class="bs-art">' + M.creature(n.key, 170, { state: st }) + '<div class="hp">' + Array.from({ length: n.maxHp }, (_, i) => '<i class="' + (i < n.hp ? '' : 'x') + '"></i>').join('') + '</div></div>' +
      '<div class="bs-body"><div class="kicker">' + pack(n.course).code + ' · ' + esc((M.art.FAMILIES[M.art.profile(n.key).f] || {}).kind || '') + ' · ' + esc(beastStatus(n, now)) + '</div><h2>' + esc(m.name) + (M.art.profile(n.key).g ? ' <span class="bs-mark" title="The symbol of its error">' + esc(M.art.profile(n.key).g) + '</span>' : '') + '</h2>' +
      '<div class="bs-sec"><div class="kicker">How it gets you</div><p>' + esc(m.tell) + '</p></div>' +
      '<div class="bs-sec fix"><div class="kicker">Counter-spell</div><p>' + esc(m.fix) + '</p></div>' +
      (kcs.length ? '<div class="bs-sec"><div class="kicker">Where it hides</div><div class="row" style="gap:6px">' + kcs.map((id) => '<button class="btn small ghost" data-d="drill" data-kc="' + id + '">' + esc(M.getKC(id).name) + ' · drill</button>').join('') + '</div></div>' : '') +
      '<div class="bs-sec"><div class="kicker">History</div><ul class="bs-story">' + story.join('') + '</ul></div>' +
      (n.status !== 'defeated' ? '<div class="row" style="margin-top:12px"><button class="btn primary" data-d="hunt">Last call: ' + pack(n.course).code + '</button><span class="muted" style="font-size:12.5px">' + (n.due <= now ? 'It is ready to fight.' : 'Too soon to count: ' + fmtDur(n.due - now) + ' left.') + '</span></div>' : '') + '</div></div>';
    document.body.appendChild(el);
    M.sfx('drawer');
    const close = () => { el.remove(); const b = document.querySelector('[data-act="beast"][data-key="' + CSS.escape(key) + '"]'); if (b) b.focus({ preventScroll: true }); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]');
      if (e.target === el || (b && b.dataset.d === 'close')) return close();
      if (b && b.dataset.d === 'drill') { el.remove(); M.sfx('start'); startRun(n.course, 'drill', { kc: b.dataset.kc, n: 5 }); }
      if (b && b.dataset.d === 'hunt') { el.remove(); M.sfx('start'); S().settings.course = n.course; M.save(); startRun(n.course, 'purge'); }
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    el.querySelector('.bs-x').focus();
  }

  // ---------- STATS ----------
  function renderStats() {
    const st = S(), now = Date.now();
    const B = M.brier(st.bets);
    const cal = M.calibrationTable(st.bets);
    const mins = st.runs.reduce((s, r) => s + (r.end - r.t), 0) / 60000;
    const recent = st.bets.slice(-40), older = st.bets.slice(-80, -40);
    const bR = M.brier(recent), bO = M.brier(older);
    let h = '<div class="kicker">Progress &amp; evidence</div><h2 style="margin:4px 0 4px">How far you have come</h2>' + renderProgress() + '<div class="section-h"><h3>Is this working?</h3></div>';
    h += '<div class="kpis"><div class="card kpi"><div class="l">Study time</div><div class="v">' + Math.round(mins) + 'm</div><div class="s">' + st.runs.length + ' runs</div></div>' +
      '<div class="card kpi"><div class="l">Attempts</div><div class="v">' + st.bets.length + '</div><div class="s">' + Math.round((st.bets.filter((b) => b.ok).length / Math.max(1, st.bets.length)) * 100) + '% correct</div></div>' +
      '<div class="card kpi"><div class="l">Brier score</div><div class="v">' + (B == null ? '–' : B.toFixed(3)) + '</div><div class="s">' + (bR != null && bO != null ? 'last 40: ' + bR.toFixed(3) + ' vs prior ' + bO.toFixed(3) : 'lower = better calibrated') + '</div></div>' +
      '<div class="card kpi"><div class="l">Nemeses</div><div class="v">' + Object.values(st.nemeses).filter((n) => n.status === 'defeated').length + '/' + Object.keys(st.nemeses).length + '</div><div class="s">defeated / met</div></div></div>';
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:14px"><div class="card pad"><h3>Calibration, all courses</h3>' + calibSvg(cal) + '</div>';
    h += '<div class="card pad"><h3>Readiness by course</h3><div class="list" style="margin-top:8px">' + M.packOrder.map((id) => { const r = M.courseReadiness(id, now); return '<div class="li" style="--h:' + pack(id).hue + '">' + ring(r.mean, pack(id).hue) + '<span class="grow"><b>' + pack(id).code + '</b><br><span class="muted" style="font-size:12.5px">' + Math.round(r.lo * 100) + '–' + Math.round(r.hi * 100) + '% · coverage ' + Math.round(r.coverage * 100) + '%</span></span><span class="mono muted">' + countdown(id, now).txt + '</span></div>'; }).join('') + '</div><p class="muted" style="font-size:12.5px">Unvalidated until real exam scores come back. After each exam, compare.</p></div></div>';
    // Prediction check: readiness at exam time vs the real score. This is the only external test of the model.
    const past = M.packOrder.filter((id) => M.examTime(id) < now);
    if (past.length) {
      st.actual = st.actual || {};
      h += '<div class="section-h"><h3>Prediction check</h3></div><div class="card pad"><p class="muted" style="font-size:13px;margin-top:0">When a grade comes back, enter it. If the model was off for one exam, trust its readiness less for the next.</p><div class="list">' + past.map((id) => {
        const pr = M.courseReadiness(id, M.examTime(id)), a = st.actual[id];
        const gap = a != null ? a - Math.round(pr.mean * 100) : null;
        return '<div class="li"><span class="grow"><b>' + pack(id).code + '</b> <span class="muted" style="font-size:12.5px">model said ' + Math.round(pr.lo * 100) + '–' + Math.round(pr.hi * 100) + '%</span>' + (gap != null ? ' <span class="' + (Math.abs(gap) <= 10 ? 'tag-up' : 'tag-down') + '">' + (gap >= 0 ? 'model low by ' : 'model high by ') + Math.abs(gap) + '</span>' : '') + '</span><label class="sr" for="act-' + id + '">' + pack(id).code + ' real score in percent</label><input class="inp" id="act-' + id + '" data-act="actual" data-id="' + id + '" inputmode="decimal" placeholder="score %" value="' + (a != null ? a : '') + '" style="width:110px"></div>';
      }).join('') + '</div></div>';
    }
    h += '<div class="section-h"><h3>Settings & data</h3></div><div class="card pad"><div class="row">' +
      '<div class="audioset">' + audioControls() + '</div>' +
      '<label class="sw"><input type="checkbox" data-act="set" data-k="motion" ' + (st.settings.motion ? 'checked' : '') + '><span>Motion & shake</span></label></div>' +
      '<p class="muted" style="font-size:13px">Progress lives in this browser only. Export to move it between laptop and phone.</p><div class="row">' +
      '<button class="btn small" data-act="export">Export save</button><label class="btn small">Import file<input type="file" accept=".json,application/json" data-act="import" hidden></label><button class="btn small" data-act="paste-save">Paste save</button>' +
      '<button class="btn small" data-act="copy-unknown">Copy error log (' + st.unknownErrors.length + ' unknown, ' + st.disputes.length + ' disputes' + ((st.crashes || []).length ? ', ' + st.crashes.length + ' crashes' : '') + ')</button><span class="spacer"></span><button class="btn small danger" data-act="reset">Reset all</button></div></div>';
    return h;
  }

  // ---------- error log: everything needed to reproduce a problem, as one paste ----------
  const APP_VERSION = '2026-12-14a';
  function plain(html, n) { const t = String(html || '').replace(/<svg[\s\S]*?<\/svg>/g, ' [chart] ').replace(/<(table|tr)[^>]*>/g, ' | ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); return n && t.length > n ? t.slice(0, n) + '…' : t; }
  function itemInfo(e) {
    const o = { kc: e.kc, seed: e.seed, when: new Date(e.t).toISOString() };
    try {
      const it = M.makeItem(e.kc, e.seed);
      o.surface = it.surface; o.question = plain(it.prompt, 500);
      o.steps = it.steps.map((st, i) => ({ label: st.label || 'Answer', kind: st.kind, key: plain(fmtAns(st)), you: e.inputs && e.inputs[i] ? plain(youText(st, e.inputs[i])) : '' }));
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
    return '<div class="kicker">Rules</div><h2 style="margin:4px 0 14px">How Margin of Error scores you</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">' +
      '<div class="card pad"><h3>Insight (confidence bets)</h3><table class="mini"><tr><th>Bet</th><th>When</th><th>Right</th><th>Wrong</th></tr>' + [1, 2, 3].map((c) => '<tr><td>' + M.CHIPS[c].name + '</td><td>' + M.CHIPS[c].rule + '</td><td>+' + M.CHIPS[c].win + '</td><td>' + M.CHIPS[c].lose + '</td></tr>').join('') + '</table><p class="dim" style="font-size:14px">Answer, then bet (or bet first if you prefer). Submit without a bet and the chips light up: press 1, 2 or 3 to lock it in. Certainty-based marking, as used in UCL medical exams. It is a proper scoring rule: you maximize Insight only by betting what you truly believe. Hunch pays partial answers in proportion. Sure and Certain are all-or-nothing, as in the standard CBM table: only a fully right item wins, so bet them only when you would get the whole item right. Exam points still give partial credit, like the real exam. A quarter of each run\'s Insight is paid out as XP, and each course keeps your best run.</p></div>' +
      '<div class="card pad"><h3>Nemeses</h3><p class="dim" style="font-size:14px">Every numeric item knows the answers that common mistakes produce. If yours matches one exactly, that error becomes a named nemesis. It ambushes you after 3 hours. Beat it once after the delay, then again on a different kind of problem. Each hit pays a bounty (+' + M.BOUNTY.wound + ', +' + M.BOUNTY.defeat + ' for the kill). Fall for it in an ambush and it heals and steals ' + Math.abs(M.BOUNTY.steal) + ' Insight (anywhere else it just heals). The bounty never depends on your bet, so honest betting stays best. A nemesis can also hide in a normal problem: if its error was possible there and you avoided it, that counts too (a hidden ambush). A miss that matches no known error can be named; naming it makes it a nemesis of that skill.</p></div>' +
      '<div class="card pad"><h3>Skill tree</h3><p class="dim" style="font-size:14px">Fog → seen → fragile → solid → <b style="color:var(--ok)">proven</b>. Same-session wins count half. A win after ≥ 3 h counts fully and lengthens memory. A win on a new surface counts 1.2×. Hints count 0.3; revealing the solution counts 0. Proven requires a delayed win, a novel-surface win, and your latest attempt correct. The Map shows each topic as a branch, and the pulsing node is the skill to practise next.</p></div>' +
      '<div class="card pad"><h3>Exam conditions</h3><p class="dim" style="font-size:14px">Work on paper; enter only values and choices. No calculator: enter exact forms like 3/4, sqrt(2)/2, pi/3. Concept answers are self-marked against key ideas; the game flags ideas you tick without the words to back them.</p></div>' +
      '<div class="card pad"><h3>Gauntlets & mock exams</h3><p class="dim" style="font-size:14px">Gauntlets are three look-alike problems with feedback held until all three are in, so guessing doesn’t pay. Mock exams follow the course blueprint and reveal nothing until pencils-down: no Insight, no hints, no self-marking mid-exam. When time runs out, unanswered items score zero. Then you mark your written answers and review every item against the key.</p></div>' +
      '<div class="card pad"><h3>Second looks</h3><p class="dim" style="font-size:14px">Miss a problem and a new version of it returns a few items later. Recalling the fix after a short gap, not straight away, is what makes it stick (successive relearning).</p></div>' +
      '<div class="card pad"><h3>Coach & brief</h3><p class="dim" style="font-size:14px">The coach ranks your exams by how soon they are, how much of the grade they carry, your readiness and nemeses due. The pre-exam brief prints the errors you actually made, with fixes, and your weakest skills. Read it the morning of the exam.</p></div>' +
      '<div class="card pad"><h3>Keyboard</h3><p class="dim" style="font-size:14px"><span class="kbd">Enter</span> next empty box, then submit / next · <span class="kbd">1</span> <span class="kbd">2</span> <span class="kbd">3</span> bet (locks in after Submit) · <span class="kbd">A</span>–<span class="kbd">D</span> choose · <span class="kbd">F</span> formula sheet · <span class="kbd">M</span> mute music</p></div>' +
      '<div class="card pad"><h3>Rank &amp; feats</h3><p class="dim" style="font-size:14px">XP is a permanent record of learning evidence: correct answers, spaced recall, skills levelling up, nemeses beaten, honest calibration. It never depends on bet size and is never taken away. Ranks run from Undeclared past Dean to Emeritus, then Laureate I, II, III with no cap; each few early ranks unlock a new voice or layer in the soundtrack. Each course also has its own level from the XP earned in it, and your total level is their sum. Feats mark good study habits, like getting a skill right after sleeping on it.</p></div>' +
      '<div class="card pad"><h3>Sound</h3><p class="dim" style="font-size:14px">One theme, arranged live in each course\'s own key, mode and tempo. While you solve, the melody drops out and the groove steadies: changing background sound competes with working memory, a steady pulse much less. The theme returns between problems; wins climb higher as your streak grows. Gauntlets switch to a driving double-time arrangement that builds over the three items. Mock exams stay near-silent, like the exam room.</p></div></div>';
  }

  // ---------- events ----------
  // acts that make their own sound (or none)
  const QUIET = new Set(['map-view', 'pick-drill', 'peek', 'beast-filter', 'tree-sel', 'beast', 'skip-ledger', 'actual', 'coach-go', 'bet', 'choose', 'submit', 'score', 'giveup', 'start', 'resume', 'course', 'sheet', 'set', 'vol', 'tick', 'reasonok', 'course-sel', 'import', 'triage-mark', 'drill', 'errtag', 'install']);
  function onClick(e) {
    if (UI.audioOpen && !e.target.closest('.audiowrap')) { UI.audioOpen = false; const pop = $('#audiopop'); if (pop) pop.hidden = true; const sb = $('#soundbtn'); if (sb) sb.setAttribute('aria-expanded', 'false'); }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const run = UI.run;
    if (!QUIET.has(act)) M.sfx('ui');
    switch (act) {
      case 'audio-menu': {
        UI.audioOpen = !UI.audioOpen;
        const pop = $('#audiopop'); if (pop) pop.hidden = !UI.audioOpen;
        el.setAttribute('aria-expanded', UI.audioOpen);
        break;
      }
      case 'go': if (el.dataset.to === 'home' && UI.screen === 'run') { go('home'); return; } go(el.dataset.to); break;
      case 'course': S().settings.course = el.dataset.id; S().settings.coursePicked = Date.now(); M.save(); render(); M.sfx('select', M.packOrder.indexOf(el.dataset.id)); break;
      case 'start': M.sfx('start'); startRun(el.dataset.course || (UI.debrief && UI.screen === 'debrief' ? UI.debrief.run.course : selCourse()), el.dataset.mode); break;
      case 'resume': M.sfx('start'); UI.run = loadSavedRun(); if (UI.run) { S().settings.course = UI.run.course; UI.screen = 'run'; } render(); break;
      case 'drill': M.sfx('start'); safeStart(el.dataset.kc ? el.dataset.kc.split('.')[0] : el.dataset.course, 'drill', el.dataset.topic ? { topic: el.dataset.topic, n: 6 } : { kc: el.dataset.kc, n: 5 }); break;
      case 'map-view': UI.mapView = el.dataset.v; render(); break;
      case 'pick-drill': UI.mapView = 'list'; go('map'); break;
      case 'tree-sel': {
        UI.treeSel = el.dataset.kc; M.sfx('select', 2);
        $$('.node').forEach((b) => { const on = b.dataset.kc === UI.treeSel; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
        const tp = $('#treepanel'), c = selCourse(), p = pack(c), now = Date.now(), nemBy = {};
        M.activeNemeses(c).forEach((n) => { const m = M.getMisc(c, n.id); ((m && m.kcs) || [n.kc]).forEach((id) => { (nemBy[id] = nemBy[id] || []).push(n); }); });
        if (tp) { tp.innerHTML = treePanel(UI.treeSel, now, nextSkill(p, now), nemBy); tp.classList.remove('flash'); void tp.offsetWidth; tp.classList.add('flash'); const r = tp.getBoundingClientRect(); if (r.top > innerHeight - 120 || r.bottom < 80) tp.scrollIntoView({ block: 'nearest', behavior: M.motionOn() ? 'smooth' : 'auto' }); }
        break;
      }
      case 'beast': beastSheet(el.dataset.key); break;
      case 'beast-filter': UI.beastCourse = el.dataset.id || ''; render(); break;
      case 'peek': e.stopPropagation(); UI.beastCourse = el.dataset.id; go('beasts'); setTimeout(() => beastSheet(el.dataset.key), 60); break;
      case 'endrun':
        if (run && run.mode === 'boss' && !run.marking && (run.sealed || []).length) {
          dialog({ title: 'Hand in the exam now?', body: 'Items you have not handed in score zero. You then mark your written answers and see your results.', ok: 'Hand in' }).then((v) => { if (v) startMarking('early'); });
        } else if (run && run.mode === 'boss' && run.marking) scoreMock();
        else if (run && run.hist.length) finishRun(); else { UI.run = null; saveRun(); go('home'); }
        break;
      case 'triage-mark': {
        M.sfx(el.dataset.v === '1' ? 'pip' : 'ui', 2); run.cur.triage = el.dataset.v === '1' ? 'hit' : 'miss';
        const pl = S().plans = S().plans || {}; const k = pl[run.course] = pl[run.course] || { hit: 0, n: 0 }; k.n++; if (run.cur.triage === 'hit') k.hit++; M.save();
        saveRun(); render(); const nb = $('#nextbtn'); if (nb) nb.focus({ preventScroll: true }); break;
      }
      case 'bet': {
        if (run.cur.phase !== 'bet' && run.cur.phase !== 'answer') return;
        if (run.cur.phase === 'answer') collectInputs();
        const lockNow = run.cur.lock && run.cur.phase === 'answer';
        const keep = document.activeElement && document.activeElement.id;
        run.cur.chips = +el.dataset.c; run.cur.betAnim = true; run.cur.lock = false; const first = run.cur.phase === 'bet'; run.cur.phase = 'answer'; M.sfx('chip', run.cur.chips);
        const sparks = () => { const b = $('.betbtn[data-c="' + run.cur.chips + '"] .stack'); if (b) { const r = b.getBoundingClientRect(); M.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 3 + 2 * run.cur.chips, spread: 26 + 6 * run.cur.chips, colors: ['var(--amber)', '#ffe0a8'] }); } };
        if (lockNow) { sparks(); submit(); break; } // locked in: bet and hand in, one move
        saveRun(); render(); sparks();
        if (first) setTimeout(() => { const i = $('#in0') || $('.opt'); if (i) i.focus({ preventScroll: innerWidth < 720 }); }, 20);
        else if (keep && /^in\d+$/.test(keep)) { const i = document.getElementById(keep); if (i) i.focus({ preventScroll: true }); }
        break;
      }
      case 'choose': { collectInputs(); const i = +el.dataset.step; const k = el.dataset.k; run.cur.inputs[i].choice = k === 'true' ? true : k === 'false' ? false : +k; M.sfx('select', k === 'true' ? 4 : k === 'false' ? 1 : +k); saveRun(); render(); break; }
      case 'submit': submit(); break;
      case 'hint': collectInputs(); run.cur.assisted = true; run.cur.triage = 'shown-hint'; saveRun(); render(); toast('Hint shown — a correct answer now counts as assisted.'); break;
      case 'giveup': collectInputs(); resolve(true); break;
      case 'tick': {
        const i = +el.dataset.step, k = +el.dataset.k; run.cur.inputs[i].ticks[k] = el.checked; saveRun();
        const lab = el.closest('.idea'); const idea = run.cur.item.steps[i].ideas[k];
        let fl = lab.querySelector('.flag'); const warn = el.checked && M.ideaMentioned(run.cur.inputs[i].value, idea) === false;
        if (warn && !fl) { fl = document.createElement('span'); fl.className = 'flag'; fl.textContent = '⚠ Your answer doesn’t use the expected wording. Sure you covered it?'; lab.lastElementChild.appendChild(fl); }
        if (!warn && fl) fl.remove();
        break;
      }
      case 'mtick': {
        const c = run.sealed[+el.dataset.s], i = +el.dataset.step, k = +el.dataset.k;
        c.inputs[i].ticks[k] = el.checked; saveRun();
        const lab = el.closest('.idea'); const idea = c.item.steps[i].ideas[k];
        let fl = lab.querySelector('.flag'); const warn = el.checked && M.ideaMentioned(c.inputs[i].value, idea) === false;
        if (warn && !fl) { fl = document.createElement('span'); fl.className = 'flag'; fl.textContent = '⚠ Your answer doesn’t use the expected wording. Sure you covered it?'; lab.lastElementChild.appendChild(fl); }
        if (!warn && fl) fl.remove();
        break;
      }
      case 'mreason': { const c = run.sealed[+el.dataset.s]; c.inputs[+el.dataset.step].reasonOk = el.checked; saveRun(); break; }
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
          cur.tagNem = r.nemesis.key; cur.tagEvent = r.event;
          M.sfx(r.event === 'feed' ? 'lose' : 'spawn');
        }
        const nm = S().nemeses[cur.tagNem]; if (nm) nm.tag = v;
        M.save(); saveRun(); render();
        { const tb = $('.tagborn'); if (tb && M.motionOn()) tb.classList.add('in'); }
        break;
      }
      case 'coach-go': S().settings.course = el.dataset.id; M.save(); M.sfx('start'); startRun(el.dataset.id, el.dataset.mode); break;
      case 'print': $$('details').forEach((d) => { d.open = true; }); window.print(); break;
      case 'reasonok': { const i = +el.dataset.step; run.cur.inputs[i].reasonOk = el.checked; saveRun(); break; }
      case 'score': resolve(false); break;
      case 'next': proceed(); break;
      case 'skip-ledger': if (UI.debrief && UI.debrief.playing && UI.debrief.skip) UI.debrief.skip(); break;
      case 'install': { const pr = UI.installPrompt; if (!pr) break; UI.installPrompt = null; pr.prompt(); (pr.userChoice || Promise.resolve()).then(() => render(), () => render()); break; }
      case 'credit-ok': S().prog.creditSeen = true; M.save(); render(); break;
      case 'gnext': {
        const ovs = run.pendingOverlays || []; run.pendingOverlays = [];
        run.gauntlet = null;
        if (run.index >= run.target) { finishRun(); ovs.forEach(showOverlay); return; }
        ovs.forEach(showOverlay);
        nextEncounter(); saveRun(); render(); scrollTo({ top: 0 });
        break;
      }
      case 'dispute': {
        // the open item, a gauntlet result (data-g) or a mock-exam review item (data-h)
        const src = el.dataset.g != null && run && run.gauntlet ? run.gauntlet.res[+el.dataset.g] : el.dataset.h != null && UI.debrief ? UI.debrief.run.hist[+el.dataset.h] : run && run.cur && run.cur.item ? { kc: run.cur.item.kc, seed: run.cur.item.seed, surface: run.cur.item.surface, inputs: run.cur.inputs } : null;
        if (!src) break;
        const it = { kc: src.kc, seed: src.seed, surface: src.surface || (src.seed == null ? '' : (function () { try { return M.makeItem(src.kc, src.seed).surface; } catch (e) { return ''; } })()) };
        dialog({ title: 'Dispute this item', body: 'What looks wrong? It is saved with the item\'s seed so it can be reproduced and fixed.', input: true, placeholder: 'e.g. the key says line but the span is a plane…', ok: 'Log dispute' }).then((note) => {
          if (note && note.trim()) { S().disputes.push({ t: Date.now(), kc: it.kc, seed: it.seed, surface: it.surface, note: note.trim(), inputs: src.inputs || [] }); M.save(); toast('Dispute logged.'); }
        });
        break;
      }
      case 'sheet': { const d = $('#drawer'); if (d) { d.classList.toggle('open'); M.sfx('drawer'); } break; }
      case 'export': {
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
          if (!v) return; try { M.importJSON(v); toast('Save imported.'); render(); } catch (err) { toast('Import failed: ' + err.message); }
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
      case 'reset': dialog({ title: 'Erase all progress?', body: 'This deletes all mastery, nemeses and history on this device. It cannot be undone (export first if unsure).', ok: 'Erase everything', danger: true }).then((v) => { if (v) { M.resetAll(); UI.run = null; saveRun(); toast('Reset.'); go('home'); } }); break;
    }
  }
  function onChange(e) {
    const el = e.target;
    if (el.dataset.act === 'course-sel') { S().settings.course = el.value; M.save(); render(); return; }
    if (el.dataset.act === 'actual') { const v = parseFloat(el.value); S().actual = S().actual || {}; if (Number.isFinite(v) && v >= 0 && v <= 110) S().actual[el.dataset.id] = v; else delete S().actual[el.dataset.id]; M.save(); render(); return; }
    if (el.dataset.act === 'set') {
      S().settings[el.dataset.k] = el.checked; M.save(); applySettings();
      if (el.dataset.k === 'sound' || el.dataset.k === 'music') { if (M.audio) M.audio.apply(); syncAudioUI(); M.sfx('ui'); }
      return;
    }
    if (el.dataset.act === 'vol') { M.save(); if (el.dataset.k === 'sfxVol') M.sfx('win', 1); return; }
    if (el.dataset.act === 'lead') { S().settings.lead = el.value; M.save(); if (M.audio) M.audio.refresh(); M.sfx('preview', el.value); syncAudioUI(); return; }
    if (el.dataset.act === 'import' && el.files && el.files[0]) {
      const r = new FileReader();
      r.onload = () => { try { M.importJSON(r.result); toast('Save imported.'); render(); } catch (err) { toast('Import failed: ' + err.message); } };
      r.readAsText(el.files[0]); return;
    }
    if (el.dataset.f === 'unit' && UI.run) { UI.run.cur.inputs[+el.dataset.step].unit = el.value; saveRun(); }
  }
  function onInput(e) {
    const el = e.target;
    if (el.dataset.act === 'vol') { S().settings[el.dataset.k] = (+el.value) / 100; el.style.setProperty('--v', el.value + '%'); if (M.audio) M.audio.apply(); return; }
    if (!UI.run || el.dataset.step == null || !el.dataset.f) return;
    const i = +el.dataset.step; const cur = UI.run.cur;
    cur.inputs[i][el.dataset.f] = el.value;
    const step = cur.item.steps[i];
    const pv = $('#pv' + i);
    if (pv && el.dataset.f === 'value') {
      let txt = '';
      try {
        const v = el.value.trim();
        if (v) {
          if (step.kind === 'num' || (step.kind === 'expr' && !(step.vars && step.vars.length))) { const x = M.evalExpr(v.replace(/x\s*10\^/gi, '*10^')); txt = '= ' + (Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-3 && x !== 0) ? x.toExponential(4) : M.trimNum(x, 6)); }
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
      el.classList.toggle('reads', !!txt && txt[0] !== '…'); // the box glows once it holds something the grader can read
    }
    clearTimeout(onInput._t); onInput._t = setTimeout(saveRun, 400);
  }
  function onKey(e) {
    if (document.querySelector('.modal')) return;
    const typingAny = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName) && document.activeElement.type !== 'checkbox' && document.activeElement.type !== 'range';
    if (e.key === 'Escape' && UI.audioOpen) { UI.audioOpen = false; const pop = $('#audiopop'); if (pop) pop.hidden = true; return; }
    if (!typingAny && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'm' || e.key === 'M')) {
      const st = S().settings;
      if (!st.sound) { st.sound = true; st.music = true; } else st.music = !st.music;
      M.save(); if (M.audio) M.audio.apply(); syncAudioUI();
      toast(st.music ? 'Music on' : 'Music muted', 1200); return;
    }
    if (UI.screen === 'debrief' && UI.debrief && UI.debrief.playing && ['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); UI.debrief.skip(); return; }
    if (UI.screen !== 'run' || !UI.run) return;
    const cur = UI.run.cur;
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName);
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
      if (cur.phase === 'answer' && typing) { const nx = nextEmptyField(document.activeElement); if (nx) { nx.focus(); return; } }
      if (cur.phase === 'answer' && cur.lock && !cur.chips) { const b = $('#betbox'); if (b) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); } M.sfx('nope'); return; }
      if (cur.phase === 'answer' && typing) { const nx = nextEmptyField(document.activeElement); if (nx) { nx.focus(); return; } }
      if (cur.phase === 'answer') submit();
      else if (cur.phase === 'self') resolve(false);
      else if (cur.phase === 'fb') proceed();
      else if (cur.phase === 'gfb') $('[data-act="gnext"]').click();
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
    let scene = 'home', course = selCourse(), ambush = false, intensity = 0;
    if (UI.screen === 'run' && UI.run) {
      const run = UI.run, ph = run.cur.phase;
      course = run.course;
      if (ph === 'fb' || ph === 'gfb') scene = 'feedback';
      else if (run.mode === 'boss') scene = 'boss';
      else if (run.gauntlet && run.cur.spec.gauntlet) { scene = 'gauntlet'; intensity = run.gauntlet.res.length; }
      else { scene = 'solve'; ambush = !!run.cur.spec.nemesis; }
    } else if (UI.screen === 'debrief' && UI.debrief) { scene = 'debrief'; course = UI.debrief.run.course; }
    M.scopeCalm = scene === 'solve' || scene === 'boss';
    document.body.classList.toggle('gmode', scene === 'gauntlet');
    if (M.audio) M.audio.setMood({ scene, course, ambush, intensity });
    if (M.scopeWake) M.scopeWake();
  }
  function afterRender(entering) {
    applySettings();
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
          if (justFb && M.motionOn()) setTimeout(go, 1150); else go();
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
    if (UI.screen === 'debrief' && UI.debrief && UI.debrief.fresh) { if (M.motionOn()) playLedger(); else UI.debrief.fresh = false; }
    updateMood();
    if (M.creatureIdle) M.creatureIdle(UI.screen !== 'run'); // creatures stay still while you solve
  }
  let timerHandle = null;
  function tickTimer() {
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

  M.boot = function () {
    M.load();
    M.progress.ensure(); M.save();
    applySettings();
    if (M.audio && M.audio.onBeat) M.audio.onBeat((b) => {
      if (!M.motionOn()) return;
      const el = document.querySelector('.gauntlet-banner'); if (!el) return;
      el.classList.remove('beat', 'down'); void el.offsetWidth; el.classList.add('beat'); if (b === 0) el.classList.add('down');
    });
    addEventListener('error', (e) => logCrash(e.message, (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno, e.error && e.error.stack));
    addEventListener('unhandledrejection', (e) => logCrash('Unhandled promise: ' + (e.reason && e.reason.message || e.reason), '', e.reason && e.reason.stack));
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey);
    timerHandle = setInterval(tickTimer, 1000);
    const cv = $('#scope'); if (cv) M.startScope(cv);
    // Chromium offers to install the game as a desktop app (own window, taskbar icon, offline). Keep the offer for the Install button.
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); UI.installPrompt = e; if (UI.screen === 'home' || UI.screen === 'stats') render(); });
    addEventListener('appinstalled', () => { UI.installPrompt = null; toast('Installed. Open Margin of Error from the Start menu or taskbar.', 3200); });
    const params = new URLSearchParams(location.search);
    if (params.get('course') && M.packs[params.get('course')]) S().settings.course = params.get('course');
    render();
  };
})(typeof window !== 'undefined' ? window : globalThis);
