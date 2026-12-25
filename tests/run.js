/* All tests, one after the other. Run: node tests/run.js [--browser]
   Without --browser: the rules, the problems and the graders, no browser needed.
   With it: also the game on real pages. Needs Edge, Chrome or Chromium (set CHROME_PATH to pick one) and Node 22 or newer. */
'use strict';
const { spawnSync } = require('child_process'), path = require('path');
const RULES = [['verify.js'], ['forge.js'], ['trace.js'], ['lessons.js'], ['descent.js'], ['ingest.js'], ['notes.js'], ['security.js', '--quick']];
const PAGES = [['play.js'], ['play.js', '--web', '--course=math220'], ['act.js'], ['stage.js'], ['trip.js'], ['look.js'], ['files.js'], ['journal.js'], ['e2e.js'], ['security.js']];
let bad = 0;
for (const [f, ...a] of RULES.concat(process.argv.includes('--browser') ? PAGES : [])) {
  const t = Date.now(), r = spawnSync(process.execPath, [path.join(__dirname, f), ...a], { encoding: 'utf8', maxBuffer: 64e6 }), out = (r.stdout || '') + (r.stderr || '');
  const sum = out.split('\n').filter((l) => /\d+ passed, \d+ failed|^SKIP/.test(l)).map((l) => l.trim()).join(' · ');
  console.log((r.status ? 'FAIL  ' : 'ok    ') + [f, ...a].join(' ').padEnd(34) + sum + '  (' + Math.round((Date.now() - t) / 1000) + ' s)');
  if (r.status) { bad++; console.log(out.split('\n').filter((l) => !/^ok /.test(l)).slice(-25).join('\n')); }
}
console.log(bad ? '\n' + bad + ' suites failed' : '\nAll suites passed'); process.exit(bad ? 1 : 0);
