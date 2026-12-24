/* Questions cut from lecture text (js/notes.js). Run: node tests/notes.js [--list]
   The lectures (tests/lectures.js) are invented. */
'use strict';
const M = require('./load.js')(), N = M.notes, F = M.forge, list = process.argv.includes('--list');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL  ' + m); } };
const DECKS = require('./lectures.js');
const got = { terms: 0, laws: 0, sums: 0 }, all = [];
Object.entries(DECKS).forEach(([name, pages]) => {
  const d = { id: 'd' + M.hashStr(name).toString(36), name, kind: 'txt', pages };
  const used = new Set(), ex = N.examples(d, used), terms = N.find(d), laws = N.laws(d, used); got.terms += terms.length; got.laws += laws.length; got.sums += ex.length; all.push({ d, terms, laws, ex });
  if (list) console.log('\n' + d.name + terms.map((x) => '\n  ' + x.term + ' → ' + x.body).join('') + laws.map((x) => '\n  ' + (x.lab ? x.lab + ': ' : '') + x.left + ' = ' + x.right).join('') + ex.map((x) => '\n  ' + x.prompt + ' ⇒ ' + x.steps.map((s) => s.label + ' ' + s.answer + ' ' + s.unit).join('; ')).join(''));
  const page = d.pages.map((p) => F.norm(p)); terms.forEach((x) => { ok(page.some((p) => p.includes(F.norm(x.quote))), d.name + ': a reworded line: ' + x.quote); ok(x.quote.slice(x.gap[0]).startsWith(x.term), 'the gap covers the term: ' + x.quote); });
  // the whole way: unit → checker → items → grader
  const u = N.unit({ id: 'c1', code: 'C 1', title: 'T' }, { id: 'u1', name: 'U', order: 1 }, [d]); if (!u) return; const r = F.check(u, { text: { [d.id]: d.pages } }); ok(!r.errors.length && r.pass === r.total, d.name + ': the checker refuses ' + JSON.stringify(Object.entries(r.problems).filter(([, x]) => x.errors.length).slice(0, 2)) + r.errors.join());
  u.skills.forEach((s) => s.problems.forEach((p) => { for (let i = 0; i < 24; i++) { const it = N.item(M.makeRng(i * 7 + 1), p, s, u), st = it.steps[0];
    ok(M.gradeItem(it, it.steps.map(F.keyInput)).ok, d.name + ': its own key is wrong: ' + it.prompt);
    if (st.kind === 'choice') { ok(st.options.length >= 3 || p.type === 'law', 'three options at least'); ok(new Set(st.options).size === st.options.length, d.name + ': two equal options: ' + st.options.join(' | ')); }
    if (st.kind === 'word') { ok(!F.norm(it.prompt.replace(/<[^>]+>/g, ' ')).split(' ').join(' ').includes(F.norm(st.answer)), 'the word does not stand in its own line: ' + it.prompt); (st.not || []).forEach((x) => ok(!M.wordMatch(x.t, st).ok, x.t + ' must not pass for ' + st.answer)); }
    if (st.kind === 'num') { const nums = F.numbersIn(it.prompt.replace(/<[^>]+>/g, ' ')).map((x) => +x.s * x.k); it.steps.forEach((q) => ok(!nums.some((v) => Math.abs(v - q.answer) < 1e-9), d.name + ': the answer stands in the question: ' + it.prompt)); } } }));
});
const at = (n) => all.find((x) => x.d.name.includes(n)), sum = (n, label, v, unit) => at(n).ex.some((e) => e.steps.some((s) => s.label === label && Math.abs(s.answer - v) < 1e-9 && s.unit === unit)), terms = (n) => at(n).terms.map((t) => t.term);
ok(got.terms >= 16 && got.laws >= 8 && got.sums >= 4, 'the yield fell: ' + JSON.stringify(got));
ok(terms('lighthouses').includes('Fresnel lens') && terms('lighthouses').includes('Loom'), 'a sentence and a line with a colon both define: ' + terms('lighthouses')); ok(terms('bridges').includes('Dead load') && terms('bridges').includes('Live load'), 'look-alike pairs come in together'); ok(!terms('bakery').some((t) => /remember|apron/i.test(t)), 'a word to the class is no definition');
ok(sum('bridges', 's', 75, 'MPa') || sum('bridges', 'the stress', 75, 'MPa') || at('bridges').ex.some((e) => e.steps.map((s) => s.answer).join() === '75,1.875'), 'parts (a) and (b) keep their own answers: ' + JSON.stringify(at('bridges').ex.map((e) => e.steps.map((s) => [s.label, s.answer, s.unit]))));

// ---- what real course files hold besides lectures ----
{
  const doc = (name, ...lines) => ({ id: 'x', name, kind: 'txt', pages: ['Sailing', lines.join('\n')] }), t = (...l) => N.find(doc('Lecture 3.pdf', ...l)).map((x) => x.term), good = ['Leeway is the sideways drift of a boat that the wind causes.', 'Broach: The sudden turn of a boat into the wind when a wave lifts its stern.'];
  ok(t(...good).length === 2, 'two clear definitions of a lecture come through: ' + t(...good));
  [['a story from a problem', 'The sail is then lowered until its area is 12 m^2.'], ['an event', 'A small boat is towed into the harbour by a larger one.'], ['a value of one case', 'Power is lost to the waves with 3 kW on this trip.'], ['a heading', 'Prerequisite: knots and the parts of a boat'], ['a heading', 'New Concepts: the wind triangle and the polar chart'], ['where it is this time', 'Buoys are in the middle of the channel and move slowly.'],
    ['a gap to fill in', 'A boat is kept upright by the _______ of its keel and its crew.'], ['torn letters', 'The conven:on for a posi:ve angle is the right-hand rule here.'], ['a fragment', 'keel is a fin that keeps the boat from sliding sideways.'], ['a reference', 'Harbour Town: Invented Press, 1931, second printing of the book'], ['an adverb', 'Leeway basically is a drift of the boat that you can see.'], ['an order', 'Wind triangle - Refer to the folder at the desk'], ['a form', 'Short Answer: Who is the maker of the mast of the boat'], ['half a bracket', 'Leeway is a drift that a boat shows (see Fig.']]
    .forEach(([why, l]) => ok(!t(l).length, why + ' is no definition: ' + l));
  ['Ch 9 Problems (Solutions).pdf', 'Exam 4 Review.pdf', 'HW7.pdf'].forEach((n) => ok(N.role(n) === 'sheet' && !N.find(doc(n, ...good)).length, 'no definitions from a problem sheet: ' + n)); ['Projector user guide.pdf', 'Wind Tables.pdf', 'Report_Guidelines.pdf', 'P_1234567_000000001.pdf'].forEach((n) => ok(N.role(n) === 'admin', 'not course matter: ' + n)); ['Lecture 4.pdf', 'Ch 9 Lesson (Slides).pdf', 'Lecture 2 - Tables of sails.pdf', 'keel_notes.pdf'].forEach((n) => ok(N.role(n) === 'talk', 'a lecture: ' + n));
  const law = (l) => N.laws(doc('Lecture 3.txt', l)).map((x) => x.left + ' = ' + x.right).join(); ok(law('P = a v + b v^3 (7)') === 'P = a v + b v^3', 'the number of an equation is not part of it: ' + law('P = a v + b v^3 (7)')); ok(!law('Rs = kab (14)') && !law('Density = kg/m^3'), 'a formula that lost a sign and a unit are no laws');
  ok(law('q = k A \uf044T') === '' && law('q = k A dT') !== '', 'a formula with a sign that nobody can read is not asked: it may be a Δ'); ok(!law('x = h / tan'), 'a function without its angle is no law'); ok(/\+ b cos t\)$/.test(law('y = c (a + b cos t)')), 'a factor in brackets at the end is never cut off: ' + law('y = c (a + b cos t)'));
  { const e = 'Example 1\nA rope with an area of 50 mm^2 carries a load of 4 kN. Find the stress in the rope.\ns = 4000 / 50 = 80 MPa', ds = ['Lecture 3.txt', 'Review.txt'].map((name, i) => ({ id: 'd' + i, name, kind: 'txt', pages: [e] })), u = N.unit({ id: 'c', code: 'C', title: 'C' }, { id: 't', name: 'T', order: 1 }, ds); ok(u.skills.flatMap((s) => s.problems).filter((p) => p.type === 'printed').length === 1, 'the same worked example in the lecture and in the review is asked once'); ok(!N.examples({ name: 'a.txt', pages: [e.replace('/ 50', '\uf044/ 50')] }).length, 'an example with an unreadable sign is not asked'); }
}

// ---------- text that lost its layout ----------
const pdf = (t) => ({ name: 'a.pdf', kind: 'pdf', pages: ['Lecture 2 on ropes\nintro line\nintro line\nintro line\nintro line\n' + t] });
ok(!N.laws(pdf('s = \u0002F\u0002 A')).length && !N.laws(pdf('s = F A')).length, 'a stacked fraction from a PDF is not asked'); ok(!N.laws(pdf('v = a + b\nm\nnext line of text')).length, 'a formula beside a stray piece is not asked'); ok(N.laws(pdf('s = F / A')).length === 1, 'a formula in one line is');
ok(!N.find(pdf('Buoyancy is the upward push of the wat-\ner that a floating body moves out of its way.')).length, 'a word broken over two lines is left alone');
{ const e = (l) => N.examples({ name: 'a.txt', pages: ['Example 1\nA rope with an area of 50 mm^2 carries a load of 4 kN. Find the stress in the rope.\n' + l] }); ok(e('s = 4000 / 50 = 80 MPa').length === 1, 'a right sum'); ok(!e('s = 4000 / 50 = 88 MPa').length, 'a sum that does not give its result is not asked'); ok(!e('s = 4000 / 50 = 80 zorg').length, 'a unit nobody knows is not asked'); }
ok(!N.examples({ name: 'a.txt', pages: ['Example 1\nA pump lifts water through a pipe of 80 mm. Find the flow.\nQ = 5 / (31.7 - 12.4) = 0.259 kg/s'] }).length, 'an example that needs a table which it does not show is not asked');

// ---------- a written word ----------
const W = (t, a, o) => M.wordMatch(t, Object.assign({ answer: a }, o)); const yes = (t, a, o) => ok(W(t, a, o).ok, t + ' is ' + a), no = (t, a, o) => ok(!W(t, a, o).ok, t + ' is not ' + a);
yes('the center of pressure', 'center of pressure'); yes('Centers of Pressure', 'center of pressure'); yes('aparent wind', 'Apparent wind'); yes('gz', 'righting arm', { also: ['GZ'] }); yes('Bakers percent', "Baker's percent"); yes('hull speed', 'hull-speed'); yes('H2', 'H2');
no('H3', 'H2'); no('strain', 'stress'); no('true wind', 'Apparent wind', { not: [{ t: 'True wind', q: 'x' }] }); no('', 'stress'); no('a', 'strain'); ok(W('focal plane', 'focal plane height').half, 'a part of a term is half right');

// ---------- a hostile file ----------
{ const x = 'Streamline"><img src=x onerror=alert(1)> is a line that is everywhere tangent to the velocity vector'; const u = { unit: { id: 'u' }, skills: [{ id: 's', problems: [{ id: 'p', type: 'note', term: x.slice(0, 40), gap: [0, 40], body: '<script>1</script> body text here', cite: { quote: x } }] }], extra: { terms: [{ term: '<b onclick=1>', body: '<i>x</i>', quote: '<u>' }, { term: 't2', body: 'b2', quote: 'q2' }] } }; for (let i = 0; i < 9; i++) { const it = N.item(M.makeRng(i), u.skills[0].problems[0], u.skills[0], u), h = it.prompt + it.solution + (it.steps[0].options || []).join(''); ok(!/<(img|script|i>|b onclick|u>)/.test(h), 'markup in a file stays text: ' + h.slice(0, 200)); } }
console.log(got.terms + ' terms, ' + got.laws + ' formulas and ' + got.sums + ' worked examples in ' + all.length + ' invented lectures.');
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
