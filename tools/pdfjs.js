/* Make the PDF reader loadable from a double-clicked index.html. Browsers refuse modules and workers from file://, but they
   allow plain scripts and workers made from text. So both files become plain scripts, and nothing else in them changes:
     pdf.js         sets globalThis.pdfjsLib
     pdf.worker.js  sets globalThis.pdfjsWorkerCode, a function whose text becomes the worker
   Run after an update of the library:  node tools/pdfjs.js <folder with pdf.min.mjs and pdf.worker.min.mjs> */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), from = process.argv[2], to = path.join(__dirname, '..', 'vendor', 'pdfjs');
if (!from) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].slice(3)); process.exit(2); }
const read = (n) => fs.readFileSync(path.join(from, n), 'utf8'), EXPORT = /export\s*\{([^}]*)\};?\s*$/, meta = (s) => s.replace(/\bimport\.meta\.url\b/g, '""');
const lib = read('pdf.min.mjs'), work = read('pdf.worker.min.mjs'), m = EXPORT.exec(lib); if (!m || !EXPORT.test(work)) throw new Error('No export at the end. The library changed its form.');
const names = m[1].split(',').map((s) => { const [a, b] = s.trim().split(/\s+as\s+/); return (b || a) + ':' + a; }).join(',');
const out = { 'pdf.js': '(function(){' + meta(lib.slice(0, m.index)) + ';globalThis.pdfjsLib={' + names + '};})();\n', 'pdf.worker.js': 'globalThis.pdfjsWorkerCode=function(){' + meta(work.replace(EXPORT, '')) + '};\n' };
for (const [n, s] of Object.entries(out)) { if (/\bimport\.meta\b/.test(s)) throw new Error('import.meta is left in ' + n); new Function(s); fs.writeFileSync(path.join(to, n), s); console.log(n, s.length, 'from', crypto.createHash('sha256').update(n === 'pdf.js' ? lib : work).digest('hex').slice(0, 16)); }
