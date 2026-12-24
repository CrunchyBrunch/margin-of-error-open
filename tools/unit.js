/* Check a unit file from the command line, with the game's own checker. For an AI helper that drafts units in a loop.
     node tools/unit.js check  week_5.unit.json [week_5.text.json]     what passes, what fails and why (exit 1 if anything fails)
     node tools/unit.js sheet  week_5.unit.json                        the questions without the key, for a second solver
     node tools/unit.js second week_5.unit.json answers.json           compare the second solver's answers with the key
   week_5.text.json is { sourceId: [page text, …] }. The game writes it beside the brief. With it, quotes are looked up. */
'use strict';
const fs = require('fs'), F = require('../tests/load.js')().forge;
const [cmd, file, extra] = process.argv.slice(2); if (!/^(check|sheet|second)$/.test(cmd || '') || !file) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].slice(3)); process.exit(2); }
const u = F.mend(F.readJSON(fs.readFileSync(file, 'utf8')));
if (cmd === 'sheet') console.log(F.blindPrompt(u));
else if (cmd === 'second') { const c = F.blindCompare(u, fs.readFileSync(extra, 'utf8')); console.log(c.agree.length + ' agree.'); Object.entries(c.clash).forEach(([k, v]) => console.log('DISPUTED  ' + k + ': ' + v.join('; '))); if (c.missing.length) console.log('Not answered: ' + c.missing.join(', ')); process.exit(Object.keys(c.clash).length ? 1 : 0); }
else { const r = F.check(u, { text: extra ? JSON.parse(fs.readFileSync(extra, 'utf8')) : undefined }); r.errors.forEach((e) => console.log('UNIT  ' + e)); Object.entries(r.problems).forEach(([k, x]) => { x.errors.forEach((e) => console.log('FAIL  ' + k + ': ' + e)); x.warns.forEach((e) => console.log('note  ' + k + ': ' + e)); }); console.log(r.pass + ' of ' + r.total + ' problems pass.' + (r.warn ? ' ' + r.warn : '')); process.exit(r.errors.length || r.pass < r.total ? 1 : 0); }
