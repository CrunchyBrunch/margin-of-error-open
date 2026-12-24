/* Loads the game's engine and its two courses in Node, for tests that need no browser. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
module.exports = function load(extra) {
  const ctx = Object.assign({ console, Math, Date, JSON, Number, String, Array, Object, Set, Map, RegExp, Error, parseFloat, parseInt, isFinite, TextDecoder, TextEncoder, DecompressionStream, Blob, Uint8Array, DataView, URL, localStorage: { getItem: () => null, setItem: () => {} } }, extra);
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ['util', 'engine', 'graph', 'forge', 'ingest', 'notes', 'lessons', 'relight', 'act', 'progress', 'packs/emch212', 'packs/math220', 'descent'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), ctx, { filename: f }));
  return ctx.MOE;
};
