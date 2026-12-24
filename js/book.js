/* Margin of Error — the journal: a small book in the top right corner, on the campus and in a dive. The lenses you find are drawn in it.
   The lenses you carry lie on its button: point at one for its words, press it and the book opens at its place.
   The book lies over the page and never touches it: what you typed, your bet and the caret are still there when it closes.
   The words of each lens are in js/descent.js. What you have met is in the save, as found. */
(function (G) {
  'use strict';
  const M = G.MOE, B = (M.book = {}), D = M.descent, L = D.LENSES, $ = (q) => document.querySelector(q);
  let el = null, was = null, top = 0;
  const ART = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5 5.500A2.500 2.500 0 0 1 7.500 3H19V17.500H7.500A2.500 2.500 0 0 0 5 20Z"/><path d="M5 20A2.500 2.500 0 0 0 7.500 21H19V17.500M15.500 3V10L13.500 8.300L11.500 10V3"/></svg>';
  const words = (k) => L[k].text + (L[k].cost ? ' <i>' + L[k].cost + '</i>' : '');
  const dive = () => (M.UI.screen === 'run' && M.UI.run && M.UI.run.d) || null;
  // d: the dive you are in, or nothing on the campus.
  B.button = function (d) {
    const held = d ? d.lenses : [], fresh = B.fresh; B.fresh = null;
    return '<button class="bookbtn" data-act="book" aria-haspopup="dialog" aria-keyshortcuts="J" aria-label="Journal' + (held.length ? '. You carry ' + held.map((k) => L[k].name + (D.spent(d, k) ? ' (used)' : '')).join(', ') : '') + '">' +
      held.map((k) => '<span class="bk-c' + (D.spent(d, k) ? ' spent' : '') + (fresh === k ? ' fresh' : '') + '" data-k="' + k + '">' + D.lensIco(k, 24) + '<span class="bk-tip" aria-hidden="true"><b>' + L[k].name + '</b>' + words(k) + (D.spent(d, k) ? ' <i>Used in this dive.</i>' : '') + '</span></span>').join('') + '<span class="bk-i" title="Journal (J)">' + ART + '</span></button>';
  };
  // One spread with every place on it. A found lens has its glass, its name and one sentence. An empty place has a pencil ring and two empty lines.
  function spread(d, at) {
    const f = M.state().found || {}, got = D.ORDER.filter((k) => f[k]), pool = D.pool(), more = pool.some((k) => !f[k]);
    const li = (k) => (f[k] ? '<li class="got' + (k === at ? ' here' : '') + '" data-k="' + k + '" tabindex="-1">' + D.glass(k, 1.7) + '<div><b>' + L[k].name + '</b>' + (d && d.lenses.includes(k) ? '<span class="bk-with">' + (D.spent(d, k) ? 'used' : 'with you') + '</span>' : '') + '<p>' + words(k) + '</p></div></li>' : '<li class="no"><span class="bk-o" aria-hidden="true"></span><div aria-hidden="true"><i></i><i></i></div><span class="sr">Not found yet</span></li>');
    const hint = got.length === D.ORDER.length ? 'You have met them all.' : [more ? 'Vaults, trials and hollows hold more.' : '', pool.length < D.ORDER.length ? 'Each Warden you beat adds one.' : ''].filter(Boolean).join(' ');
    return '<div class="bk" tabindex="-1"><button class="bk-x" data-d="cancel" aria-label="Close the journal">✕</button><header><div><h2>Journal</h2><p>Lenses you find in a dive. Each one works until you surface.</p></div><p class="bk-n">' + got.length + ' of ' + D.ORDER.length + ' found</p></header><ol>' + D.ORDER.map(li).join('') + '</ol><footer><p>' + hint + '</p>' + (d ? '' : '<button class="bk-r" data-act="go" data-to="help">Rules of the game</button>') + '</footer></div>';
  }
  const up = () => !!el && el.isConnected;
  B.open = function (k) {
    if (up() || $('.modal, .spawn')) return; const d = dive(); if (d) D.meet(d.lenses.concat(d.offer ? d.offer.l : [])); // a dive from an older version
    was = document.activeElement; top = scrollY; M.uiKit.tick();
    el = document.createElement('div'); el.className = 'modal bookwrap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Journal'); el.innerHTML = spread(d, k); document.body.appendChild(el); M.sfx('drawer');
    const bk = $('.bk'), here = $('.bk .here'); if (here) here.scrollIntoView({ block: 'nearest' }); (here || $('.bk-x')).focus({ preventScroll: true });
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-d="cancel"]')) { e.stopPropagation(); B.close(); } else if (e.target.closest('[data-act="go"]')) { el.remove(); } });
    el.addEventListener('keydown', (e) => {
      e.stopPropagation(); if (e.key === 'Escape' || e.code === 'KeyJ') { e.preventDefault(); B.close(); return; }
      if (e.key === 'Tab') { const l = [...el.querySelectorAll('button')], i = l.indexOf(document.activeElement); e.preventDefault(); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); }
    });
    el.addEventListener('wheel', (e) => { if (!bk.contains(e.target) || bk.scrollHeight <= bk.clientHeight) e.preventDefault(); }, { passive: false }); // the page behind stays where it is
  };
  B.close = function () {
    if (!up()) return; M.uiKit.tick(); el.remove(); el = null; if (Math.abs(scrollY - top) > 1) scrollTo(0, top);
    const b = was && was.isConnected && was !== document.body ? was : $('.bookbtn'); if (b) b.focus({ preventScroll: true });
  };
  if (G.document) document.addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('.bookbtn')) e.preventDefault(); }); // the caret stays in the box you were typing in
})(typeof window !== 'undefined' ? window : globalThis);
