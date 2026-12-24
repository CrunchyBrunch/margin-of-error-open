/* Margin of Error — notes: rooms cut from your own lecture files, without an AI.
   The game looks for sentences that say what something is, and for worked examples with a printed result. It never rewords them:
   every question is a line of your notes with one piece gone dark, and the key is that piece.
     word    write the missing term                      (graded by spelling, with a little mercy)
     which   which term belongs here?                    (the others are terms from the same notes)
     mean    what do your notes say about this term?     (the others are lines from the same notes)
     law     one side of a formula                       (the others are sides of formulas from the same notes)
     printed a worked example, as printed                (graded by number and unit)
   Strict on purpose: a missed sentence costs nothing, a nonsense question costs trust. One that slips through leaves with one
   click ("Bad question" in js/ui.js) and is counted, so the real rate of bad ones becomes known. */
(function (G) {
  'use strict';
  const M = G.MOE, N = (M.notes = {}), F = M.forge;
  const slug = (s) => M.ingest.slug(s), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), words = (s) => String(s).trim().split(/\s+/);

  // ---------- what counts as a sentence about a term ----------
  const TERM = "((?:[A-Z][\\w’'+-]*|[a-z][\\w’'-]+)(?: (?:of (?:a|an|the) )?[A-Za-z][\\w’'-]*){0,4}?)", ABBR = '(?: \\(([^)]{1,14})\\))?';
  const VERB = 'is defined as|are defined as|is called|are called|refers to|refer to|means|states that|says that|occurs when|occurs if|is equal to|is measured|is caused by|is due to|is made of|is used to|are used to|consists of|consist of|depends only on|depends on|depend on|is proportional to|' +
    'equals|measures|describes|represents|converts|takes|uses|contains|requires|allows|produces|transfers|stores|moves|carries|connects|controls|provides|forms|binds|separates|prevents|increases|decreases|modulates|inhibits|catalyzes|catalyses|replaces|absorbs|releases|determines|relates|links|holds|resists|keeps|turns|breaks|joins|protects|reduces|limits|' +
    'is the|is a|is an|are the|is|are';
  const SAYS = new RegExp('^((?:The|the|A|a|An|an) )?' + TERM + ABBR + ' (' + VERB + ') (.{8,260})$'), COLON = new RegExp('^((?:The|A|An) )?' + TERM + ABBR + ' ?(?::|–|—| - ) ?(.{12,260})$');
  // Words that start a sentence about the class, the page or something said before, not about a term.
  const NOT = /^(prerequisites?|new concepts?|larger|smaller|higher|lower|greater|usual|bullet|above|below|current|existing|proposed|zoom|whose|remarks?|observations?|claims?|facts?|proofs?|lemma|corollary|this|that|these|those|it|there|here|what|which|who|we|you|they|he|she|i|if|when|where|why|how|and|but|so|then|note|notes|examples?|answers?|problems?|questions?|solutions?|steps?|figures?|fig|tables?|slides?|pages?|goals?|today|homework|hw|quiz(?:zes)?|exams?|midterm|final|office|class|course|instructors?|professor|students?|attendance|grad(?:e|es|ing)|syllabus|canvas|lectures?|textbooks?|books?|papers?|reading|labs?|projects?|authors?|first|second|third|next|last|one|two|three|another|each|all|both|our|your|my|his|her|its|their|in|on|at|for|to|of|from|by|with|as|let|find|use|given|since|because|also|however|thus|hence|therefore|results?|keys?|points?|ideas?|following|same|other|only|most|some|many|values?|sum|no|not|every|any|chapters?|sections?|modules?|weeks?|wk|units?|parts?|topics?|objectives?|assumptions?|hints?|recall|remember|due|dates?|time|email|important|warning|tips?|review|summary|conclusions?|references?|sources?|agenda|outline|introduction|overview|definitions?|theorem|advantages?|disadvantages?|pros|cons|applications?|properties|types?|procedure|methods?|purpose|purposes|cases?|check|try|consider|assume|suppose|calculate|compute|determine|draw|sketch|write|read|see|show|prove|explain|compare|list|name|define|after|before|during|under|over|between|while|once|without|using|based|total points|bonus|extra|rules?|typical|typically|usually|common|main|basic|big|good|bad|real|quick|now|ok|okay|yes|why|again|finally|start|step|plug|set|good|great|people|someone|everyone|nobody|nothing|anything|something|things?|rest|way|ways|bottom|top|left|right|minimum|maximum|min|max|practice|exercises?|activity|demo|discussion|announcements?|inputs?|outputs?|taken|allowed|covered|format|location|duration|materials?|bring|reminders?|deadline|available|recommendations?|requirements?)\b/i;
  // A sign from a symbol font arrives as a character without a meaning (U+E000 to U+F8FF). It is often a Δ: "q = U A ΔT" would be taught as "q = U A T".
  const LOST = /[\u0002\uE000-\uF8FF]/, LOUD = /[?@\\\u0002\uE000-\uF8FF]|_{2,}|\.{4,}|https?:|->|→|⇒|\d{1,2}:\d\d|\bdue\b|\bpoints?\b.*\bworth\b|\bworth\b.*\bpoints?\b|\bexams?\b|\bhomework\b|\bquiz\b|\bmidterm\b|\b(?:ch|sec|fig|pp?|vol|no)\. ?\d|\b(?:chapter|section|figure|table|slide|page|lecture|example|problem|equation|annex|appendix) (?:\d|[A-Z]\b)/i;
  const OPEN = /\b(the|a|an|of|and|or|to|in|with|by|for|is|are|that|as|from|at|on|than|which|where|when|if|but|not|per|because|since|two|three|both|its|their|each|every|between|more|less|into|through)$/i, CHAT = /\b\w+[’'](?:ll|re|ve|m|d)\b|\b(?:let|here|that|what|who)[’']s\b|!|\b(?:you|your|we|our|us|i)\b/i, POINTS = /\b(this|these|those|here|previous|earlier|following|(?:next|last) (?:slide|time|week|class|lecture))\b|\b(above|below)$/i;
  const norm = (s) => F.norm(s);
  // Some PDFs lose letters that were drawn as one sign: "mo6on", "frac:on", "eEect". Nobody should learn a word like that.
  const TORN = /[a-z]\d[a-z]|[a-z]:[a-z]|\b[a-z]+[A-Z][a-z]{2,}|\b[A-Z][a-z]+[A-Z][a-z]{2,}ng\b/;
  // Real course files are lectures, but also problem sheets, old exams, tables, standards and user guides. "The cart then rolls until the
  // rope is tight" is a sentence about one cart in one problem. So definitions are cut from lectures only; worked examples from any file.
  const SHEET = /\b(solutions?|soln?|sol|examples?|problems?|answers?|key|exams?|quiz(?:zes)?|tests?|homework|hw|wh|laps?|practice|practicum|worksheets?|ws|questions?|qs|exercises?|assignments?|project|submission)\b/i, ADMIN = /\b(guide|guidelines?|instructions?|syllabus|schedule|polic(?:y|ies)|tips|troubleshooting|tables?|appendix|home ?page|overview|template|rubric|standards?|catalog(?:ue)?|brochure|specs?|specifications?|data ?sheet|manual|survey|welcome|proctorio|zoom|explainer|supports?|recordings?|links?|resources|office hours)\b/i, TALK = /\b(lectures?|lessons?|lec|notes|slides|chapter|ch|week|topic|module|unit)\b/i;
  N.role = (name) => { const n = String(name || '').replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([a-z])(\d)/gi, '$1 $2'); if (/^\d{6}\b|\b\d{7,}\b/.test(n)) return 'admin'; /* a drawing set or a product sheet, by its number */ return SHEET.test(n) ? 'sheet' : ADMIN.test(n) && !TALK.test(n) ? 'admin' : 'talk'; };
  // Something that happens once, to one thing: "is removed", "is flowing", "contains two litres of water".
  const EVENT = /^(?:(?:now|initially|slowly|steadily|also|first|next|usually|often|not|being) )*(?:(?!(?:defined|called|known|referred|measured|expressed|caused|made|used|classified|composed|conserved|based|encountered|recognized|recognised|described|related|shaped|formed|produced|generated|proportional|needed|required|associated|characteri[sz]ed|determined by|represented|governed|limited|attributed|considered|neglected|assumed|obtained by|given by|designed|directed|bounded|connected|distributed|independent)\b)[a-z]+ed|lost|driven|kept|held|shown|drawn|sent|put|cut|taken|found|left|written|fixed|(?!during)[a-z]{3,}ing)\b(?! by\b)/i;

  // The page as sentences. A word broken over two lines is skipped: nobody knows if its hyphen belongs there.
  // Only a long line that stops in the middle goes on in the next one. "= 5 m/s" and "(b) a = …" are two thoughts: joined, the
  // answer of one part would land on another.
  const wraps = (a, b) => a.length >= 30 && /[a-z,;)]$/.test(a) && /^[a-z(]/.test(b) && !/=/.test(a.slice(-40)) && !/^(?:\(?[a-h]\)|\(?[ivx]+\)|[\w’'"]{1,14}(?: ?\([^)]*\))? ?[=:])/.test(b);
  const join = (p) => { const L = String(p).replace(/\r/g, '').split('\n'), out = [L[0]]; for (let i = 1; i < L.length; i++) { const a = out[out.length - 1].replace(/\s+$/, ''), b = L[i].trim(); if (/[a-z][-\u2010]$/.test(a) && /^[a-z]/.test(b)) out[out.length - 1] = a.slice(0, -1) + '\u0002' + b; else if (wraps(L[i - 1].trim(), b)) out[out.length - 1] = a + ' ' + b; else out.push(L[i]); } return out.join('\n'); };
  const flow = (p) => join(p).split(/\n|(?<=[a-z0-9)]\.)\s+(?=[A-Z])/);
  const bare = (s) => s.replace(/^\s*(?:[•▪◦·*‣●○■□➢✓>–—-]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s+/, '').replace(/^(?:Definition|Def)\s*[:.]\s*/i, '').replace(/\s+/g, ' ').trim();
  function one(s) {
    s = bare(s).replace(/\s*\((?:see |cf\.? ?|from )?(?:figs?|tables?|ch(?:apter)?|sec(?:tion)?|pp?|eqn?|slide|page|text)\b[^()]*\)\s*\.?$/i, ''); if (!s || LOUD.test(s) || CHAT.test(s) || TORN.test(s)) return null;
    const eq = s.search(/[=≈≤≥<>∑∫√]/); if (eq >= 0) { const at = Math.max(s.lastIndexOf(',', eq), s.lastIndexOf(';', eq), s.lastIndexOf(' (', eq)); if (at < 20) return null; s = s.slice(0, at).trim(); } // a formula at the end is cut off with its comma
    const n = words(s).length; if (n < 5 || n > 40 || !bracket(s) || (s.match(/["“”]/g) || []).length % 2) return null;
    return (/^[a-zα-ω]/.test(s) ? null : sentence(s, SAYS.exec(s), 'is')) || sentence(s, COLON.exec(s), 'colon'); // a sentence that starts small lost its beginning; a line "deluge - open heads" did not
  }
  // A number with a unit belongs to one case: "with a force of 2 N". A year or a publisher belongs to a reference.
  const caseOnly = (b) => numbers(b).some((m) => unitAt(b.slice(m.index + m[0].length))) || /\b(?:19|20)\d\d\b|\bpp?\.|\bvol\b|\bPress\b|\bEds?\./.test(b);
  function sentence(s, m, form) {
    if (!m) return null; const art = m[1] || '', term = m[2], abbr = m[3] || '', verb = form === 'is' ? m[4] : '', body = (form === 'is' ? m[5] : m[4]).replace(/\.$/, '').trim();
    if (NOT.test(term) || (term.length < 4 && !/^[A-Z]{2,}\d?$|^[A-Z]{1,3}\d$|^pH$/.test(term)) || (/\d/.test(term) && !/^[A-Z][A-Za-z]{0,4}\d[+-]?$/.test(term))) return null;
    if (/\b(is|are|was|were|be|has|have|had|that|which|who|if|when|can|will|must|should|does|do|not|and|or|this|these|from|with|for|at|on|by|to|as|into|than|(?<![’'])[b-z])\b/.test(term) || /(?:^|\s)(?:the|a|an)\b/i.test(term.replace(/ of (?:a|an|the) /g, ' '))) return null;
    if (/\b(rules?|ideas?|questions?|parts?|things?|examples?|cases?|notes?|values?|plans?|steps?|tips?|topics?|numbers?)$/i.test(term)) return null;
    if (/^(?:must|short|long)\b|\b(?!supply|assembly|family|anomaly|monopoly)[a-z]{3,}ly$/i.test(term) || /[’']$/.test(body)) return null; // "Friction basically is", "Short answer: "
    if (abbr && !/^[A-Za-z][\w.&/-]*$/.test(abbr)) return null;
    const plainIs = /^(is|are)$/.test(verb), nb = words(body).length, need = plainIs ? 5 : 4; if (nb < need || OPEN.test(body) || /:$/.test(body) || (plainIs && /^(?:in|at|on|under|inside|outside|near|above|below|initially|reasonably|essential|necessary|needed|required|static|constant|straight|open|related to|used to obtain)\b/i.test(body)) /* where it is, or how it is this time */ || (form === 'is' && (/^(is|are)$/.test(verb) && EVENT.test(body) || (/^(transfers|forms|changes|moves|measures|uses|controls|limits|links|holds|turns|breaks|joins|stores|releases|increases|decreases|takes)$/.test(verb) && /^(of|and|or|between|from|due)\b/i.test(body)) || /^then\b|\b(?:(?:and|is) thus|therefore|hence|specified (?:state|condition|point)|so that no|as shown|respectively)\b/i.test(body))) || caseOnly(body) || !/[a-z]{4}/.test(body) || POINTS.test(body) || /^(see|use|check|read|try|fill|avoid|make|add|put|always|never|also|just|not|very|too|so|now|still|only|same|about|roughly|should|must|can|may|designed|draw|design|find|show|write|bring|sketch|will|we|to be|refer to|consider|assume|assuming)\b/i.test(body)) return null;
    if ((body.match(/\d+(?:\.\d+)?/g) || []).length > 1 || /^[\d(]|O\(/.test(body)) return null; // a value, not a meaning
    if (/^(is|are)( (a|an|the))?$/.test(verb) && /^(good|bad|great|important|same|best|main|key|common|only|first|most|difference|reason|case|result|example|following|one|very|topic|subject|focus|goal|cumulative|allowed|posted|required|optional|open|closed|available|near|about|zero)\b/i.test(body)) return null;
    if (form === 'colon' && (/^[A-Z][a-z]+ [A-Z][a-z]+/.test(body) || (body.split(/,|;/).filter((x) => words(x).length <= 3).length >= 3 && !/^[A-Z]{2,4}\d$/.test(term)))) return null; // names, or a list
    const low = ' ' + norm(body) + ' ', key = norm(term); if (low.includes(' ' + key + ' ') || (abbr && low.includes(' ' + norm(abbr) + ' ')) || (words(key).length > 1 && words(key).every((w) => low.includes(' ' + w + ' ')))) return null; // the line gives its own answer away
    const sure = form === 'colon' ? /^(?:a|an|the|any)\b/i.test(body) || /^[^,;]{0,60}\b(?:that|which|who|where|when|used to)\b/i.test(body) : /^(?:is|are) (?:the|a|an|defined as|called)$|^(?:refers?(?: to)?|means|states that|says that)$/.test(verb) || (verb === 'are' && /^(?:\w+ ){1,4}(?:that|which|who|where|of|over)\b/.test(body));
    return { sure, term, colon: form === 'colon', weak: plainIs, also: abbr ? [abbr] : [], gap: [art.length, term.length + (abbr ? abbr.length + 3 : 0)], quote: s, body: (form === 'is' && !/^(is|are|means|refers?)\b/.test(verb) ? verb + ' ' : '') + (/^(is|are) (the|a|an)$/.test(verb) ? verb.split(' ')[1] + ' ' : /^(is|are) (measured|caused by|due to|equal to|made of|used to|proportional to)$/.test(verb) ? verb.replace(/^\w+ /, '') + ' ' : '') + body };
  }
  N.find = function (doc, max) {
    if (N.role(doc.name) !== 'talk') return [];
    const whole = ' ' + norm((doc.pages || []).join(' ')) + ' ', often = (t) => whole.split(' ' + norm(t) + ' ').length > 2; // named more than once: a subject of the lecture, not a passing remark
    const out = [], seen = new Set(), own = N.examples(doc).map((e) => norm(e.prompt + ' ' + e.lines.join(' '))); // a line of an example speaks about that example only
    (doc.pages || []).forEach((p, i) => flow(p).forEach((s, li) => { const x1 = one(s), x0 = x1 && x1.weak && !often(x1.term) ? null : x1 && x1.colon && i === 0 && li < 4 ? null : x1, x = x0 && !own.some((t) => t.includes(norm(x0.quote))) ? x0 : null, k = x && norm(x.term); if (!x || seen.has(k)) return; seen.add(k); out.push(Object.assign(x, { page: i + 1 })); }));
    return out.slice(0, max || 40);
  };

  // ---------- formulas ----------
  // "v = v0 + a * t". The question hides one side; the options are sides of other formulas in the same notes.
  // A formula that lost its layout on the way in would teach something wrong. So files with a layout (PDF, slides, Word) must
  // show an operator in the line, stand clear of stray pieces, and carry no mark from the reader (\u0002, js/shelf.js).
  const SIDE = /^[A-Za-zΑ-Ωα-ω][\w’'*Α-Ωα-ω,+-]{0,11}(?: ?\([\w+, ]{1,8}\))?(?: [A-Za-zΑ-Ωα-ω][\w’'Α-Ωα-ω]{0,11}){0,2}$/, FN = /\b(?:sin|cos|tan|exp|ln|log|log10|sqrt|max|min|sum|floor)\b/g;
  const GREEK = /\b(alpha|beta|gamma|delta|epsilon|eps|zeta|eta|theta|phi|psi|lambda|mu|nu|rho|sigma|tau|omega|pi|sin|cos|tan|log|exp|sqrt|sum|avg|max|min)\b/i;
  N.laws = function (doc, skip) {
    if (N.role(doc.name) !== 'talk') return []; // a formula on a problem sheet holds for that problem
    const out = [], seen = new Set(), laid = !/^(txt|md|html?|xhtml)$/i.test(doc.kind || (/\.(\w+)$/.exec(doc.name || '') || [, 'txt'])[1]);
    (doc.pages || []).forEach((p, pi) => { const raw = String(p).split('\n'), L = raw.map((l) => l.replace(/\s+/g, ' ').trim()); raw.forEach((r0, i) => { const parts = r0.trim().split(/\s{2,}|\t/), many = parts.filter((x) => x.includes('=')).length > 1; (many ? parts : [L[i]]).forEach((l0) => {
      if (skip && skip.has(pi + ':' + i)) return; const l = bare(l0).replace(/(?<!\.)[.;,]$/, '').replace(/\s*\[[A-Za-z][\w/^*. ]{0,9}\]$/, '').replace(/(?<=\S)\s*\(\d{1,3}(?:[.-]\d{1,2})?[a-z]?\)$/, '').replace(/\s+\(([^()]*)\)$/, (m, t) => (/^[A-Za-z][a-z]{2,}(?:[ ,!-]+[A-Za-z][a-z]*)*!?$/.test(t) && !GREEK.test(t) ? '' : /^\w+ = [a-z]{3,}(?: [a-z]+)*$/.test(t) || F.unit(t.replace(/([A-Za-z])(\d)/g, '$1^$2').replace(/ /g, '*')) && t.includes('/') ? '' : m)).replace(/\s+(?:pg|page|slide|p)\.? ?\d+$/i, '').trim(), at = l.indexOf('='); if (at < 1 || LOST.test(r0) || /[?!→⇒<>≤≥≈\\]|->|:.*:/.test(l) || l.length > 90) return;
      const lab = /^([A-Za-z][\w’' ,-]{2,44}): /.exec(l), head = lab ? lab[0].length : 0, left = l.slice(head, at).trim(), right = l.slice(at + 1).trim();
      if (!SIDE.test(left) || right.length < 3 || right.length > 60 || !/[A-Za-zα-ωΑ-Ω]/.test(right) || /(?:[=+\-*/^(,]|\b(?:sin|cos|tan|exp|ln|log|sqrt))$/.test(right) || /^[=+*/]/.test(right) || /[;,]/.test(right.replace(/\([^)]*\)/g, ''))) return;
      if ((right.replace(FN, ' ').match(/(?<![\w])[a-z]{4,}\b/g) || []).length > 2 || (right.replace(FN, ' ').match(/\b[a-z]{2,}\b/g) || []).some((w) => /^(is|are|the|of|to|if|so|or|and|when|with|not|that|use|see|at|by|in|for|each|per|bits)$/.test(w)) || /:$/.test(right) || /^(substitute|set|let|assume|use|find|given|then|so|at|sub|plug|check|now|try|where|using|by|from)\b/i.test(left) || /^x\d$/i.test(left) || /^[\d.,]+ ?\(/.test(right)) return; // words, not symbols
      if ((right.match(/\d+(?:\.\d+)?/g) || []).some((x) => +x >= 20 && !/^(60|90|100|180|273|273\.15|298|360|1000|3600)$/.test(x)) || unitAt(right.replace(/^[-−]?[\d.,]+/, (m) => (m.length ? ' ' : ''))) && /^[-−]?[\d.,]+\s*\S+$/.test(right)) return; // this case, not a law
      if (right.split(' ').every((w) => /^[a-z]{3,}$/.test(w))) return; // the name of a symbol
      if (/^(typical|typically|approx|approximately|say|step|part|case|e\.g)\b/i.test(l) || right.split('=').some((x) => !symbols(x.replace(/([A-Za-z])(\d)\b/g, (m, a, b) => (F.unit(a + '^' + b) ? a + '^' + b : m)).replace(/([a-z]{2})(\d)\b/g, (m, a, b) => (F.unit(a + '^' + b) ? a : m)))) || new RegExp('^' + NUM + '\\s*\\S{0,6}$').test(right)) return; // one side is only numbers and units: worked out for one case
      const op = /[-+*/×·^–−]/.test(right); if (!op && !(/ /.test(right) && right.split(' ').every((w) => w.length <= 4))) return; if (laid && (!op || [L[i - 1], L[i + 1]].some((x) => x && x.length <= 3 && !/^\d+$/.test(x)))) return;
      const b = bracket(right); if (!b || F.unit(right.replace(/^\((.*)\)$/, '$1').replace(/([a-z])-(?=[a-z])/gi, '$1*').replace(/ /g, '*').replace(/([A-Za-z])(\d)/g, '$1^$2'))) return; /* "Density = kg/m" is a unit, not a law */ const k = norm((lab ? lab[1] : '') + ' ' + left); if (seen.has(k)) return; seen.add(k); out.push({ left, right, lab: lab ? lab[1] : '', quote: l, page: pi + 1 });
    }); }); });
    return out.slice(0, 15);
  };
  const symbols = (s) => s.replace(/\d+(?:\.\d+)?[eE][-−+]?\d+/g, ' ').split(/[^A-Za-zΑ-Ωα-ω_'’\d]+/).some((w) => /^[A-Za-zΑ-Ωα-ω]/.test(w) && !/^(pi|e|x|sqrt|ln|log|log10|exp|sin|cos|tan)$/.test(w) && !(w.length > 1 && F.unit(w)) && !/^(N|C|J|W|V|A|K|m|s|kg|g|Pa|Hz)$/.test(w)) || /\b[CNVAKms]\b(?! ?\^?-?\d*\s*\/)/.test(s.replace(/[\d.]+\s*(?:e-?\d+)?\s*[A-Za-z^\d\s/()·*-]*$/, ''));
  const bracket = (s) => { let d = 0; for (const c of s) { if (c === '(' || c === '[') d++; if (c === ')' || c === ']') { if (--d < 0) return false; } } return d === 0; };

  // ---------- worked examples ----------
  const NUM = '[-−]?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*[x×]\\s*10\\s*\\^?\\s*[-−]?\\d+|[eE][-−+]?\\d+)?', EX = /^(?:worked |design |numerical )?(?:example|ex\.|ex|sample problem)(?: problem)?\s*(?:\d+(?:[.-]\d+)*)?\s*[:.)–—-]?\s*(.*)$/i, EXHEAD = /^(?:worked |design |numerical )?(?:example|ex\.|ex \d|sample problem)/i;
  const value = (s) => { const m = /^(.*?)(?:\s*[x×]\s*10\s*\^?\s*([-−]?\d+))?$/.exec(s.replace(/,/g, '').replace(/−/g, '-')); return +m[1] * Math.pow(10, +(m[2] || 0)); };
  // The unit at the start of a text: "kPa. Then" → kPa, "m/s2" → m/s^2. null when there is none that the game knows.
  function unitAt(t) {
    const m = /^\s*([A-Za-zΩμµ°%][A-Za-zΩμµ°%0-9²³⁻¹·*^/() -]{0,15})/.exec(t); if (!m) return null; const ws = m[1].replace(/[\s.,;]+$/, '');
    for (let k = ws.length; k > 0; k--) { if (/[A-Za-z0-9²³°%)]/.test(ws[k] || '') && /[A-Za-z0-9]/.test(ws[k - 1])) continue; const u = ws.slice(0, k).trim().replace(/µ/g, 'μ').replace(/([A-Za-z])(-?\d)(?!\d)/g, '$1^$2').replace(/([A-Za-z])-(?=[A-Za-z])/g, '$1*').replace(/(\^-?\d)(?=[A-Za-z])/g, '$1*').replace(/\s+/g, '*'); if (u && !/^[\d^]/.test(u) && F.unit(u)) return { u, end: m[0].length - m[1].length + k }; }
    return null;
  }
  const numbers = (s) => [...s.matchAll(new RegExp('(?<![\\w.])(' + NUM + ')', 'g'))], given = (s) => numbers(s).filter((m) => unitAt(s.slice(m.index + m[0].length))).map((m) => value(m[1]));
  // "= 12 kPa" at the end of a line, if the sum in front of it really gives that number. A line that lost a digit or a sign on the
  // way in fails here, and so does a slip of the author. A factor of 1000 or a million may differ (N to kN, m to mm), and 100 for a percentage; a factor of 10 is a slip.
  function outcome(l) {
    l = l.replace(/\s*(?:->|→|⇒|<-|--).*$/, '').replace(/[✓✔☑]/g, '').replace(/\s*\([^()\d]*[a-z][^()\d]*\)\s*$|\s*\([^()]*[a-z]{3}[^()]*\)\s*$/i, '').replace(/[\s.!]+$/, '').replace(/,? (?:ok|check|good|answer)$/i, ''); const e = new RegExp('=\\s*(' + NUM + ')\\s*([^=]*)$').exec(l), u = e && unitAt(e[2]); if (!u || e[2].slice(u.end).trim() || /\b(where|when|at|if|and|with|is|for|so|then|because)\b/i.test(l.slice(l.indexOf('='), e.index))) return null;
    if (/[,;]\s/.test(l.slice(l.indexOf('='), e.index))) return null; // "a = 5.96 A, b = 4.04 A": the number at the end is not a's
    const v = value(e[1]), sides = l.slice(0, e.index).split('='), sum = sides[sides.length - 1].replace(/\bpi\b/g, 'π').trim(); if (sides.length > 1 && /^[\d\s.+\-−*/×x()^,eEπ]+$/.test(sum) && /\d\s*[-+*/×x^(−]/.test(sum)) { let w = NaN; try { w = M.formula.eval(sum.replace(/(\d|\))\s*π/g, '$1*pi').replace(/π\s*(?=[\d(])/g, 'pi*').replace(/π/g, 'pi').replace(/−/g, '-').replace(/[×x]/g, '*').replace(/(\d),(?=\d{3})/g, '$1').replace(/\)\s*(?=[\d(])/g, ')*').replace(/(\d)\s*\(/g, '$1*('), {}); } catch (x) { /* not a sum the game can read */ } if (Number.isFinite(w) && w && v) { const p = Math.log10(Math.abs(w / v)); const k = Math.round(p); if (Math.abs(p - k) > 0.012 || (k % 3 && !(k === -2 && u.u === '%'))) return null; } }
    return { answer: v, shown: e[1], unit: u.u, work: l, sum: sides.length > 1 || /[-+*/×(]/.test(l.slice(0, e.index).replace(/^[^=]*=?/, '')) };
  }
  // Can the question be solved from its own text? Every number in the working must stand in the question, follow from it by a
  // factor of 2 or a change of unit, be an earlier result, or be a constant everybody knows. "5 / (h1 - h2)" with values
  // from a table that the question does not show fails here.
  const COMMON = [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 16, 18, 24, 25, 32, 60, 64, 90, 180, 360, 365, 384, 3600, 1.5, 9.81, 9.8, 32.2, 19.62, 3.14159, 0.75, 1.2, 1.6, 273.15, 273, 62.4, 8.314, 96485, 22.4];
  function solvable(sums, known) {
    const have = known.map(Math.abs).filter(Boolean), ok = (v) => { v = Math.abs(v); if (!v || COMMON.some((c) => Math.abs(c - v) < 1e-9)) return true; return have.some((h) => [1, 0.5, 2, 0.25, 1.8].some((k) => { const p = Math.log10(v / (h * k)); return Math.abs(p - Math.round(p)) < 0.006; })); };
    return sums.map((s) => { const nums = s.work.split('=').slice(1).join(' ; ').replace(/(\d)\^\(?-?\d+\)?/g, '$1'), all = numbers(nums).map((m) => value(m[1])), good = all.slice(0, -1).every((v) => ok(v)); have.push(Math.abs(s.answer)); all.forEach((v) => { if (good) have.push(Math.abs(v)); }); return good; });
  }
  const ASK = /\b(find|determine|calculate|compute|estimate|what (?:is|are)|how (?:much|many|far|fast|long|large|high|big))\b/i, STOP = /^(lecture|chapter|summary|homework|reading|reminders?|questions? to|check\b|note\b|hint\b|what|which|why|does|do|is|are|how|midterm|quiz|exam|lab|next|[•▪◦●■➢] ?[A-Z][a-z]+ (?:is|are)\b)/i;
  const GIVENS = new RegExp("^(?:given:? )?(?:[A-Za-zα-ωΑ-Ω][\\w’'()+]*(?: [A-Za-z]\\w*)? ?= ?" + NUM + "[^=,;]{0,12}(?:[,;] ?|$))+$");
  N.examples = function (doc, used) {
    const out = [], PAGENO = /^(?:[-–[(\s]*(?:page|slide|sheet|pg|p)?\.?\s*\d{1,3}(?:\s*(?:of|\/)\s*\d+)?[-–\])\s]*)$/i;
    (doc.pages || []).forEach((p, pi) => {
      const raw = String(p).split('\n').map((x) => x.replace(/\s+/g, ' ').trim()), clean = (q) => flow(q || '').map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x && !PAGENO.test(x)), here = clean(p), L = here.concat(clean(doc.pages[pi + 1])); // the working often stands on the next slide
      raw.forEach((l, i) => { if (EXHEAD.test(l) && used) for (let j = i; j < raw.length && j < i + 14; j++) { if (j > i && EXHEAD.test(raw[j])) break; used.add(pi + ':' + j); } });
      for (let i = 0; i < here.length; i++) {
        if (!EXHEAD.test(L[i])) continue; const m = EX.exec(L[i]), st = m[1] ? [m[1]] : []; let j = i + 1;
        while (j < L.length && j < i + 9 && !work(L[j]) && !EXHEAD.test(L[j]) && !/^(solution|sol\b|answer|ans\b|given|known)/i.test(bare(L[j])) && !STOP.test(L[j])) st.push(L[j++]);
        const rest = []; for (let k = j; k < L.length && k < j + 12 && !EXHEAD.test(L[k]) && !STOP.test(L[k]); k++) rest.push(L[k]);
        const dash = st.findIndex((x, k) => k > 0 && /^[•▪◦·*●■➢–—-] /.test(x)); // bullets after the example may belong to the next thought
        const x = parts(st, rest) || asked(st, rest) || told(st) || (dash > 0 && told(st.slice(0, dash))) || solved(st, rest); if (x && !LOST.test(x.prompt) && !LOST.test(x.lines.join(''))) out.push(Object.assign(x, { page: pi + 1 }));
      }
    });
    return out.slice(0, 12);
  };
  // A line of working starts with a symbol and "=", or holds no sentence. A line of the question may hold "=" too: "copper, k = 400".
  const many = (l) => (l.match(new RegExp('= ?' + NUM, 'g')) || []).length >= 2 && !/[+*/×^]|\)\s*\(|\sx\s/.test(l.replace(/[A-Za-z]\w*\/[A-Za-z]\w*(?:\^-?\d)?/g, '')); // "a = 2 m, b = 3 m"
  const work = (l) => /=/.test(l) && !many(l) && (/^(?:\(?[a-h]\)\s*)?(?:[\w’'"%*,Α-Ωα-ω()+-]{1,14} ){0,2}[\w’'"%*,Α-Ωα-ω()+-]{1,14} ?[=:]/.test(bare(l)) || (l.match(/\b[A-Za-z][a-z]{3,}\b/g) || []).length < 2);
  // "Find (a) the speed, (b) the time." Each part has its own lines of working; its last result counts.
  function parts(st, rest) {
    const text = st.join(' ').replace(/\s+/g, ' '), f = /^(.*?)\b(find|determine|calculate|compute|what (?:is|are))\b:?\s*(\(?a\).*)$/i.exec(text); if (!f || text.length > 700) return null; const want = {}, got = {}, lines = [];
    f[3].split(/\s*\(?\b(?=[a-h]\)\s)/).forEach((s) => { const m = /^([a-h])\)\s*(.+?)[\s,;.]*(?:\band)?[\s,;.(]*$/i.exec(s); if (m) want[m[1].toLowerCase()] = m[2].replace(/^(the|its) /i, ''); });
    let at = 'a'; for (const l of rest) { const m = /^(?:solution\s*)?\(?([a-h])\)\s*(.*)$/i.exec(l.trim()), t = m ? m[2] : bare(l); if (m) at = m[1].toLowerCase(); if (!/=/.test(t)) continue; lines.push((m ? '(' + at + ') ' : '') + t); const o = outcome(clause(t)); if (o) got[at] = o; else if (new RegExp('=\\s*' + NUM + '\\s*$').test(t.replace(/\s*(?:->|→).*$/, ''))) delete got[at]; }
    const seen = numbers(f[1]).map((m) => value(m[1])), keys = Object.keys(got).sort(), fine = solvable(keys.map((k) => got[k]), seen.concat(lines.flatMap((l) => { const o = outcome(clause(l)); return o ? [o.answer] : []; }))), use = Object.keys(want).filter((k) => got[k] && fine[keys.indexOf(k)]).slice(-3); return use.length ? result(f[1].trim() + ' Find ' + use.map((k) => 'the ' + want[k]).join(', ') + '.', use.map((k) => Object.assign({ label: cap(want[k]) }, got[k])), lines.slice(0, 10), long(st), given(f[1])) : null;
  }
  const clause = (l) => l.split(/[,;:] +(?=[A-Za-zα-ωΑ-Ω%][\w’'"(),+α-ωΑ-Ω-]{0,16}(?: [\w’'"(),+α-ωΑ-Ω-]{1,12})? ?=)/).pop();
  // "… Find the pressure." and then lines of working. The last line of working holds the result.
  function asked(st, rest) {
    const text = say(st), q = st.filter((s) => ASK.test(s)); if (q.length !== 1 || text.length < 30 || text.length > 600 || !given(text).length) return null;
    const a = ASK.exec(q[0]), want = q[0].slice(a.index + a[0].length).replace(/[.?].*$/, '').replace(/^\s*(the|a|an|its)\s+/i, '').trim(); if (words(want).length > 9 || want.length < 4 || /,|;|\band\b|\(a\)|[^sui]s$|[^sui]s (?:of|in|at)\b/i.test(want) || (q[0].match(/\?/g) || []).length > 1) return null;
    const run = []; for (const l of rest) { if (/^(solution|sol\b)\W*$/i.test(l)) continue; if (/=/.test(l)) run.push(bare(l)); else if (run.length || words(l).length > 8) break; } if (!run.length || run.some((l) => /^\(?[b-h]\)/.test(l))) return null;
    const seen = numbers(text).map((m) => value(m[1])), each = run.map((l) => outcome(clause(l)) || { work: l, answer: NaN }), o = outcome(run[run.length - 1]); if (!o || !solvable(each, seen).pop()) return null; return o && result(text, [Object.assign({ label: cap(want) }, o)], run, long(st));
  }
  const say = (st) => st.map(bare).map((s, i) => (i < st.length - 1 && !/[.:;,?]$/.test(s) ? s + '.' : s)).join(' '), long = (st) => st.map(bare).sort((a, b) => b.length - a.length)[0];
  // "… The work is 8 J and the power is 2 W."
  function told(st) {
    const last = st[st.length - 1] || '', text = say(st.slice(0, -1)); if (st.length < 2 || text.length < 25 || text.length > 600 || !given(text).length) return null;
    const steps = []; for (const part of last.replace(/\.$/, '').split(/,? and (?=the )/i)) { const m = new RegExp('^(?:(?:so|then|therefore),? )?the ([a-z][a-z -]{2,48}?) (?:is|equals|becomes) (?:about |approximately |roughly )?(' + NUM + ')\\s*(.+)$', 'i').exec(part.trim()), u = m && unitAt(m[3]); if (!u || m[3].slice(u.end).trim()) return null; steps.push({ label: cap(m[1]), answer: value(m[2]), shown: m[2], unit: u.u }); }
    return result(text + ' Find ' + steps.map((s) => 'the ' + s.label.toLowerCase()).join(' and ') + '.', steps, [last], long(st), given(text));
  }
  // Givens as "a = 2 m, b = 3 m" or in the sentence, then lines "(a) c = … = 5 m". Asks for the results by their own names.
  function solved(st, rest) {
    const lines = rest.map(bare), gv = []; let i = 0; { const s = st.filter((l, k) => !k || !/^(?:\(?[a-h]\)\s*)?(?:find|determine|calculate|compute)\b/i.test(l.trim())); if (s.length) st = s; } // what to find is said again below, by the names used in the working
    while (i < lines.length && GIVENS.test(lines[i])) gv.push(lines[i++]); if (!st.length && gv.length) st = [gv.shift()]; const text = say(st).replace(/[.:]$/, ''), known = (numbers(text).length > 1 ? numbers(text).map((m) => value(m[1])) : []).concat(gv.flatMap((l) => numbers(l).map((m) => value(m[1])))); if (text.length < 8 || text.length > 500 || known.length < 2) return null;
    const steps = [], job = []; for (const l0 of lines.slice(i)) { if (!/=/.test(l0)) { if (steps.length && words(l0).length > 6) break; continue; } job.push(l0); const q = /^(.{8,90}\?)\s*(.*)$/.exec(l0), l = clause(q ? q[2] : l0), o = outcome(l), name = q ? q[1].replace(/\?$/, '').replace(/^(?:what (?:is|are)|find|determine)\s+(?:the |its )?/i, '') : l.slice(0, l.indexOf('=')).trim(); if (o && (o.sum || q) && (q || (/^[A-Za-zα-ωΑ-Ω][\w’'"()+ ,α-ωΑ-Ω-]{0,28}$/.test(name) && words(name).length <= 4 && bracket(name))) && !known.some((v) => Math.abs(v - o.answer) < 1e-9)) steps.push(Object.assign({ label: q ? cap(name) : name, q: q && q[1] }, o)); }
    const fine = solvable(steps, known.concat(numbers(text).map((m) => value(m[1])))); steps.forEach((s, k) => { s.bad = !fine[k]; });
    const use = steps.filter((s) => !s.bad).filter((s) => !steps.some((t) => t !== s && t.label === s.label)).slice(-3); // the same symbol twice: nobody knows which one is meant
    if (!use.length) return null; const q = [text].concat(gv).join('. ').replace(/\.\. /g, '. ').replace(/\.+$/, '');
    if (use.every((s) => s.q)) return result(q + '. ' + use.map((s) => s.q).join(' '), use, job.slice(0, 8), gv[0] || long(st), known);
    return result(q + '. Find ' + use.map((s) => '**' + s.label + '**').join(use.length === 2 ? ' and ' : ', ') + '.', use, job.slice(0, 8), gv[0] || long(st), known);
  }
  function result(prompt, steps, lines, quote, known) {
    const g = known || given(prompt); if (steps.length > 3 || steps.some((s) => !Number.isFinite(s.answer) || !s.answer || g.some((v) => Math.abs(v - s.answer) < 1e-9))) return null; // the answer must not stand in the question
    return { prompt, steps: steps.map((s) => ({ label: s.label, answer: s.answer, unit: s.unit })), lines, quote: quote || prompt };
  }

  // ---------- notes → a unit the shelf can hold ----------
  // Five terms make one skill, so that a dive has different doors. A skill is named after its first two terms.
  N.print = (pr) => M.hashStr(norm((pr.cite || {}).quote)).toString(36);
  // others: the same finds from the rest of the course. They only serve as wrong options where a topic has too few of its own.
  N.unit = function (course, topic, docs, thrown, others) {
    const out = new Set(thrown || []), kept = (x) => !out.has(M.hashStr(norm(x.quote)).toString(36));
    const all = [], seen = new Set(), ex = [], laws = [], ids = new Set(), fresh = (b) => { let id = b; for (let i = 2; ids.has(id); i++) id = b + '_' + i; ids.add(id); return id; }, h = (s) => M.hashStr(topic.id + '|' + s).toString(36);
    docs.forEach((d) => { N.find(d).filter(kept).forEach((x) => { const k = norm(x.term); if (!seen.has(k)) { seen.add(k); all.push(Object.assign({ d }, x)); } }); const used = new Set(); N.examples(d, used).filter(kept).forEach((x) => { if (!ex.some((y) => norm(y.prompt) === norm(x.prompt))) ex.push(Object.assign({ d }, x)); }); N.laws(d, used).filter(kept).forEach((x) => { if (!laws.some((y) => norm(y.lab + ' ' + y.left) === norm(x.lab + ' ' + x.left) || norm(y.right) === norm(x.right))) laws.push(Object.assign({ d }, x)); }); });
    const skills = [], n = Math.min(all.length, 40), g = n < 1 ? 0 : Math.max(1, Math.round(n / 5));
    for (let i = 0; i < g; i++) {
      const l = all.slice(Math.round((i * n) / g), Math.round(((i + 1) * n) / g)), pid = new Set();
      skills.push({ id: fresh('n' + h(norm(l[0].term))), name: cap(l[0].term) + (l[1] ? ', ' + l[1].term.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()) : ''), weight: 0.5, problems: l.map((x, k) => { let id = slug('t_' + x.term) || 't' + k; if (pid.has(id)) id += '_' + k; pid.add(id); return { id, type: 'note', term: x.term, also: x.also, gap: x.gap, body: x.body, prompt: x.quote.slice(0, x.gap[0]) + '_____' + x.quote.slice(x.gap[0] + x.gap[1]), cite: { source: x.d.id, page: x.page, quote: x.quote } }; }) });
    }
    const o = others || { terms: [], laws: [] }, extra = { terms: n > 0 && n < 4 ? o.terms.filter((x) => !seen.has(norm(x.term))).slice(0, 8).map((x) => ({ term: x.term, body: x.body, quote: x.quote })) : [], laws: laws.length && laws.length < 4 ? o.laws.filter((x) => !laws.some((y) => norm(y.left) === norm(x.left) || norm(y.right) === norm(x.right))).slice(0, 8).map((x) => ({ left: x.left, right: x.right, quote: x.quote })) : [] };
    if (laws.length && laws.length + extra.laws.length >= 3) skills.push({ id: fresh('f' + h('laws')), name: 'Formulas', weight: 0.6, problems: laws.slice(0, 15).map((x, k) => ({ id: 'f' + M.hashStr(x.quote).toString(36) + (k ? '_' + k : ''), type: 'law', left: x.left, right: x.right, lab: x.lab, prompt: 'Formula: ' + x.quote, cite: { source: x.d.id, page: x.page, quote: x.quote } })) });
    if (ex.length) skills.push({ id: fresh('x' + h('examples')), name: 'Worked examples', weight: 1, problems: ex.slice(0, 12).map((x, k) => ({ id: 'x' + M.hashStr(x.quote).toString(36) + (k ? '_' + k : ''), type: 'printed', prompt: x.prompt, steps: x.steps, lines: x.lines, cite: { source: x.d.id, page: x.page, quote: x.quote } })) });
    return skills.length ? { format: F.FORMAT, course: { id: course.id, code: course.code, title: course.title }, unit: { id: topic.id, name: topic.name, order: topic.order }, by: 'cards', sources: docs.map((d) => ({ id: d.id, name: d.name })), mistakes: {}, extra, skills } : null;
  };

  // ---------- one question ----------
  const HOLE = '<span class="gap"></span>', show = (s) => M.txHtml(F.rich(String(s).slice(0, 600))); // R_cond with a real subscript
  const line = (pr, mid) => '<p class="wall">' + show(pr.cite.quote.slice(0, pr.gap[0])) + mid + show(pr.cite.quote.slice(pr.gap[0] + pr.gap[1])) + '</p>';
  // live: the problems still in play. One that you threw out is no option for the others either.
  N.item = function (rng, pr, sk, u, live) {
    if (pr.type === 'printed') {
      return { cat: 'S', points: 2 + 2 * pr.steps.length, surface: pr.id, prompt: show(pr.prompt), steps: pr.steps.map((s) => ({ kind: 'num', label: String(s.label).slice(0, 80), answer: +s.answer, tol: { rel: 0.02 }, units: F.unitBox(s.unit), traps: [] })), solution: '<p class="muted">As printed in your notes:</p>' + pr.lines.map((l) => '<div class="eq">' + M.esc(l) + '</div>').join('') };
    }
    const more = (k) => ((u.extra || {})[k] || []).filter((x) => x && x.quote).slice(0, 8).map((x) => Object.assign({}, x, { cite: { quote: String(x.quote) } }));
    if (pr.type === 'law') {
      const L = u.skills.flatMap((s) => s.problems.filter((x) => x.type === 'law' && x !== pr && (!live || live.has(F.key(s, x))))).concat(more('laws')), side = pr.lab || L.some((x) => norm(x.left) === norm(pr.left)) ? 'right' : rng.pick(['left', 'right']), other = new Set([norm(pr[side])]), pre = pr.lab ? pr.lab + ': ' : ''; // "Spring: U =" and "Weight: U =" differ on the right side only
      const all = rng.shuffle([pr].concat(rng.shuffle(L).filter((x) => { const k = norm(x[side]); if (other.has(k)) return false; other.add(k); return true; }).slice(0, 3)));
      return { cat: 'C', points: 2, surface: side, prompt: '<p class="wall law">' + show(pre) + (side === 'left' ? HOLE + ' = ' + show(pr.right) : show(pr.left) + ' = ' + HOLE) + '</p>', steps: [{ kind: 'choice', options: all.map((x) => show(x[side])), answer: all.indexOf(pr), says: all.map((x) => ({ t: x[side], q: x.cite.quote })), traps: [] }], solution: '<p class="wall law">' + show(pr.cite.quote) + '</p>' };
    }
    const key = norm(pr.term), used = new Set([key]), pool = [];
    u.skills.forEach((s) => s.problems.forEach((x) => { if (x.type !== 'note' || (live && !live.has(F.key(s, x)))) return; const k = norm(x.term); if (used.has(k)) return; used.add(k); pool.push({ x, near: s === sk ? 0 : 1 }); }));
    if (pool.length < 3) more('terms').forEach((x) => { const k = norm(x.term); if (!used.has(k)) { used.add(k); pool.push({ x, near: 2 }); } });
    const form = pool.length < 2 ? 'word' : rng.pick(['word', 'which', 'mean']), solution = line(pr, '<b class="amb">' + show(pr.cite.quote.slice(pr.gap[0], pr.gap[0] + pr.gap[1])) + '</b>');
    if (form === 'word') return { cat: 'C', points: 2, surface: form, prompt: line(pr, HOLE), steps: [{ kind: 'word', label: 'The missing word' + (words(pr.term).length > 1 ? 's (' + words(pr.term).length + ')' : ''), answer: pr.term, also: pr.also || [], not: pool.map((q) => ({ t: q.x.term, q: q.x.cite.quote })) }], solution };
    // Wrong options come from the same few slides first, and for whole lines from those of a similar length: the length must not tell.
    const len = String(pr.body).length, rank = rng.shuffle(pool).sort((a, b) => (form === 'mean' ? Math.abs(String(a.x.body).length - len) - Math.abs(String(b.x.body).length - len) : 0) || a.near - b.near), clash = (x) => form === 'mean' && (' ' + norm(x.body) + ' ').includes(' ' + key + ' ');
    const opts = rng.shuffle([pr].concat(rank.map((q) => q.x).filter((x) => !clash(x)).slice(0, 3)));
    if (opts.length < 3) return { cat: 'C', points: 2, surface: 'word', prompt: line(pr, HOLE), steps: [{ kind: 'word', label: 'The missing word', answer: pr.term, also: pr.also || [], not: [] }], solution };
    return { cat: 'C', points: 2, surface: form, prompt: form === 'which' ? line(pr, HOLE) : 'What do your notes say about <b>' + show(cap(pr.term)) + '</b>?', steps: [{ kind: 'choice', options: opts.map((x) => show(form === 'which' ? cap(x.term) : cap(String(x.body)))), answer: opts.indexOf(pr), says: opts.map((x) => ({ t: cap(x.term), q: x.cite.quote })), traps: [] }], solution };
  };
  // Called by the checker (js/forge.js). E blocks the problem.
  N.check = function (pr, E) {
    const q = String((pr.cite || {}).quote || '');
    if (pr.type === 'note') {
      const g = pr.gap; if (!pr.term || typeof pr.term !== 'string' || !pr.body) { E('It has no term.'); return; }
      if (!Array.isArray(g) || !(g[0] >= 0 && g[1] > 0 && g[0] + g[1] < q.length) || !norm(q.slice(g[0], g[0] + g[1])).startsWith(norm(pr.term))) E('The missing word is not in the sentence.');
      return;
    }
    if (pr.type === 'law') { if (!pr.left || !pr.right || !q.includes(pr.left) || !q.includes(pr.right)) E('The formula is not in the notes.'); return; }
    if (!Array.isArray(pr.steps) || !pr.steps.length || pr.steps.length > 3 || !Array.isArray(pr.lines) || !pr.lines.length) { E('The example has no result.'); return; }
    pr.steps.forEach((s) => { if (!s || !Number.isFinite(+s.answer) || !+s.answer) E('The example has no result.'); else if (!F.unit(s.unit)) E('The unit "' + String(s.unit).slice(0, 20) + '" is unknown.'); });
  };

  // ---------- a written word ----------
  const flat = (s) => String(s || '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[’'`]s\b/g, 's').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|a|an) /, '').split(' ').map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w));
  // Edits between two words; two swapped neighbours count as one.
  function dist(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i].concat(Array(b.length).fill(0))); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; }
  // → { ok, near: a typing slip that is let through, other: another term of the notes, half: part of the term }
  M.wordMatch = function (txt, step) {
    const w = flat(txt), me = w.join(''), keys = [step.answer].concat(step.also || []), k0 = flat(step.answer); if (!me) return { ok: false };
    if (keys.some((k) => flat(k).join('') === me)) return { ok: true };
    const other = (step.not || []).find((x) => flat(x.t).join('') === me); if (other) return { ok: false, other };
    const k = k0.join(''), slack = k.length >= 12 ? 2 : k.length >= 5 ? 1 : 0; if (slack && me[0] === k[0] && dist(me, k) <= slack) return { ok: true, near: true };
    return { ok: false, half: k0.length > 1 && w[0] === k0[0] && w.length * 2 >= k0.length && w.every((x) => k0.includes(x)) };
  };
  // The hint: first letters, and how long each word is.
  N.hint = (step) => words(step.answer).map((w) => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join('  ');
})(typeof window !== 'undefined' ? window : globalThis);
