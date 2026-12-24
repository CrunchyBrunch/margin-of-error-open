/* Margin of Error — boot + PWA registration. */
(function (G) {
  'use strict';
  const M = G.MOE;
  G.MOE_PENDING = [];
  // Your imported courses load first, then the save that refers to them. If the shelf fails, the game starts without it.
  const start = () => { try { M.boot(); } catch (e) {
    document.getElementById('app').innerHTML = '<main style="padding:24px;color:#ff8fa3;font-family:monospace">Boot error: ' + String(e && e.stack || e).replace(/</g, '&lt;') + '</main>';
    throw e;
  } };
  // One window writes the save (js/safe.js). Then the shelf, then what last time could not be stored, then the game.
  M.safe.open(() => { M.shelf.load().then(M.safe.ready, M.safe.ready).then(start, start); });
  // Service worker only works over http(s) (not file://). Offline play after first visit.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})(window);
