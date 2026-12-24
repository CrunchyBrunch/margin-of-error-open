/* Margin of Error — safe: your progress must not get lost.
   1. One pen. Only one window writes the save. A second window used to write its own older copy over the newer one.
   2. A loud failure. When the browser refuses to store the save, a bar says so and stays, and the save goes to a second place.
   3. Copies. One a day for a week in this browser (IndexedDB), and one per weekday in the watched folder.
   Nothing here leaves this computer. */
(function (G) {
  'use strict';
  const M = G.MOE, X = (M.safe = {}), DAY = 864e5, PEN = 'margin-of-error.pen', KEY = 'margin-of-error.v1', KEEP = 7;
  const $ = (q) => document.querySelector(q), kv = () => M.shelf.kv;
  const dayOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  // ---------- one pen ----------
  // Resolves true when this window may write. The browser gives the pen back when a window closes or crashes.
  X.claim = function (steal) {
    if (!G.navigator || !navigator.locks) return Promise.resolve(true);
    return new Promise((ok) => {
      let mine = false; const hold = (l) => { if (!l) { ok(false); return undefined; } mine = true; ok(true); return new Promise(() => {}); };
      navigator.locks.request(PEN, steal ? { steal: true } : { ifAvailable: true }, hold).catch(() => { if (mine) lost(); else ok(true); });
    });
  };
  // Another window took the pen: stop writing at once, then start again. The start shows who has it.
  function lost() { M.passive = true; location.reload(); }
  X.open = async function (begin) {
    for (let i = 0; i < 4; i++) { if (await X.claim()) { begin(); return; } await new Promise((r) => setTimeout(r, 120)); } // a reload may need a moment to let go
    let done = false, held = false; const quit = new AbortController(), go = () => { if (!done) { done = true; begin(); } };
    navigator.locks.request(PEN, { signal: quit.signal }, () => { if (done) return undefined; held = true; go(); return new Promise(() => {}); }).catch(() => { if (held) lost(); }); // the other window closed: go on by yourself
    $('#app').innerHTML = '<main class="elsewhere"><h1>The game is open in another window</h1><p class="dim">Only one window writes your progress, so that nothing gets lost.</p><button class="btn primary" id="takepen">Play here</button></main>';
    $('#takepen').focus(); $('#takepen').onclick = async () => { if (done) return; done = true; quit.abort(); await X.claim(true); begin(); };
  };

  // ---------- when the browser refuses ----------
  // M.save calls this after every write. bad: the error, or null when the write worked.
  X.wrote = function (bad) {
    if (!bad) { if (X.bad) { X.bad = false; bar(); if (kv()) kv().del('spill').catch(() => {}); } return; }
    X.bad = true; const t = Date.now(), json = JSON.stringify(M.state()); X.spilled = null;
    if (kv()) kv().put('spill', { t, json }).then(() => { X.spilled = kv().real(); bar(); }, () => { X.spilled = false; bar(); }); else X.spilled = false;
    bar();
  };
  function bar() {
    if (!G.document || !document.body) return; let b = $('#savebar'); if (!X.bad) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'savebar'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.innerHTML = '<span><b>This browser’s storage is full.</b> ' + (X.spilled ? 'Your progress goes to a second place for now. Save a copy to be sure.' : 'Your last answers are only in this window. Save a copy before you close it.') + '</span><button class="btn small primary" data-act="copy-out">Save a copy</button>';
  }
  // Before the save is read: what could not be written last time comes first, if it is the newer one.
  X.ready = async function () {
    try {
      const s = await kv().get('spill'); if (!s || !s.json) return; const at = localStorage.getItem(KEY) ? +localStorage.getItem(KEY + '.at') || 0 : 0;
      if (s.t <= at) { await kv().del('spill'); return; }
      try { localStorage.setItem(KEY, s.json); await kv().del('spill'); } catch (e) { M.spill = s.json; }
    } catch (e) { /* no second place in this browser */ }
  };

  // ---------- copies ----------
  const worth = (S) => (S.bets || []).length + (S.runs || []).length;
  X.copies = async () => (((await kv().get('copies').catch(() => null)) || []).filter((c) => c && c.json).sort((a, b) => b.t - a.t));
  // why: 'day' (the state at the first start of a day, never replaced) or what is about to replace your progress.
  X.copy = async function (why) {
    const S = M.state(); if (M.passive || !S || !worth(S)) return false; const now = Date.now(), all = await X.copies(), d = dayOf(now);
    if (why === 'day' && all.some((c) => c.why === 'day' && c.d === d)) return false;
    const mine = { t: now, d, why, n: worth(S), json: JSON.stringify(S) }, days = all.filter((c) => c.why === 'day'), other = all.filter((c) => c.why !== 'day');
    const next = why === 'day' ? [mine].concat(days).slice(0, KEEP).concat(other) : days.concat([mine].concat(other).slice(0, 3));
    try { await kv().put('copies', next); return true; } catch (e) { return false; }
  };
  // Before anything replaces your progress. No copy, no change.
  X.aside = async function (why) { if (worth(M.state()) && !(await X.copy(why))) throw new Error('Your progress of now could not be put aside, so nothing was changed.'); };
  X.restore = async function (t) { const c = (await X.copies()).find((x) => x.t === t); if (!c) throw new Error('This copy is gone.'); await X.aside('before you went back'); M.importJSON(c.json); return c; };
  // One file per weekday in the watched folder: seven copies, and nothing to tidy up.
  X.toFolder = async function () {
    const S = M.state(); if (M.passive || !worth(S) || !M.shelf.folder || (await M.shelf.folderState()) !== 'granted') return false;
    const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]; await M.shelf.writeFile(['_moe', 'save'], 'margin-save-' + day + '.json', M.exportJSON()); S.copied = Date.now(); M.save(); return true;
  };
  X.download = function () {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([M.exportJSON()], { type: 'application/json' })); a.download = 'margin-of-error-save-' + dayOf(Date.now()) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); M.state().copied = Date.now(); M.save();
  };
  // Is it time to ask? Five sessions and a week without a copy outside this browser.
  X.due = function (now) { const S = M.state(); return !!S && S.runs.length >= 5 && (now || Date.now()) - (S.copied || S.created || 0) > 7 * DAY && !(M.shelf.folder && M.courses.view.folder === 'granted'); };
  // After the first screen: keep today's copy, ask the browser not to clear us, and offer a copy when the progress is gone.
  X.boot = async function () {
    try {
      const S = M.state(); if (worth(S)) { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); await X.copy('day'); X.toFolder().catch(() => {}); return; }
      const c = (await X.copies())[0]; if (!c || M.loadError) return;
      const yes = await M.dialog({ title: 'Your progress is missing here', body: 'A copy from ' + new Date(c.t).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + ' is still in this browser.', ok: 'Bring it back', cancel: 'Start fresh' });
      if (yes) { M.importJSON(c.json); M.render(); }
    } catch (e) { console.error(e); } // a copy must never stop the game
  };
  X.finished = () => { X.toFolder().catch(() => {}); };
  // For Stats. Filled in after the page stands, because the copies are read from the disk.
  X.list = async function (el) {
    const l = await X.copies(); if (!el.isConnected) return;
    el.innerHTML = l.length ? l.map((c) => '<div class="li"><span class="grow"><b>' + new Date(c.t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + '</b> <span class="muted">' + new Date(c.t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + (c.why === 'day' ? '' : ', ' + M.esc(c.why)) + '</span></span><button class="btn small ghost" data-act="copy-back" data-t="' + c.t + '">Go back to this</button></div>').join('') : '<p class="muted">The first copy is made tomorrow, when there is something to copy.</p>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
