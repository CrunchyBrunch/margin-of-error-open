/* Margin of Error — boot + PWA registration. */
(function (G) {
  'use strict';
  const M = G.MOE;
  G.MOE_PENDING = [];
  try { M.boot(); } catch (e) {
    document.getElementById('app').innerHTML = '<main style="padding:24px;color:#ff8fa3;font-family:monospace">Boot error: ' + String(e && e.stack || e).replace(/</g, '&lt;') + '</main>';
    throw e;
  }
  // Service worker only works over http(s) (not file://). Offline play after first visit.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})(window);
