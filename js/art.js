/* Margin of Error — art kit: the nemesis character system ("shadow masks"). Style guide: docs/ART.md.
   Workbench: docs/gallery.html.

   One rule set draws every nemesis, so new packs get on-model creatures for free:
   - A dark silhouette with a rim of light, a pale mask, glowing eyes. Nothing else: no mouth, no limbs, no text.
   - Shape language. The KIND of error picks the silhouette and the mask: a slip is a small hunched wisp, a unit
     error a horned hood, an omission a ragged shroud whose mask has a piece broken off (something is missing), a
     swap wears a two-faced mask, a wrong method a knight's visor, a misreading a seer's mask with one eye-hole.
   - One family colour lights the rim and the eyes. Inside a family, a painted mark on the mask, cheek lines,
     proportions and hue make each one an individual.
   - Three states. Full (eyes lit), wounded (mask cracked, one eye dims, tilted), defeated (the shadow fades and
     the cold, cracked mask is what remains: a trophy). */
(function (G) {
  'use strict';
  const M = G.MOE;
  const f1 = (v) => +(+v).toFixed(1);
  const INK = '#120d18', SHADOW = '#0c0912', MASK = '#ece4d8', MASK_DEAD = '#8d8a86';

  // ---------- Tokens ----------
  // Family hues sit away from the UI's meaning colours (correct = green, bounty = amber) and from each other.
  const FAMILIES = {
    slip:    { name: 'Wisp', kind: 'Slips', h: 24, s: 95, l: 62, desc: 'Arithmetic, counting and rounding slips: the method was right.' },
    units:   { name: 'Horned', kind: 'Units', h: 268, s: 85, l: 72, desc: 'Wrong unit, conversion or reference value.' },
    omit:    { name: 'Shroud', kind: 'Omissions', h: 190, s: 85, l: 66, desc: 'Something left out: a term, a factor, a surface, a step. Its mask is missing a piece.' },
    swap:    { name: 'Two-face', kind: 'Swaps', h: 326, s: 90, l: 68, desc: 'Flipped, inverted, swapped or doubled: the right parts in the wrong places. Its mask is split in two.' },
    method:  { name: 'Knight', kind: 'Wrong method', h: 2, s: 90, l: 64, desc: 'The wrong formula, model or test for the situation. It sees the problem through a visor slit.' },
    misread: { name: 'Seer', kind: 'Misreadings', h: 50, s: 95, l: 60, desc: 'A false belief, two concepts confused, or a different question answered. One eye, one view.' },
  };

  // Nemeses with a family and a mark chosen by hand. The mark is the symbol of the error, shown in its bestiary sheet.
  const MAP = {
    'emch212:smuggler': ['units', 'ft/m'], 'emch212:lost_minus': ['swap', '−cv'], 'emch212:chord': ['method', '∫ds'],
    'math220:pvf_shape': ['omit', '+tv'], 'math220:free_basic': ['swap', 'free'], 'math220:col_rref': ['misread', 'Col'], 'math220:det_scalar': ['misread', 'cⁿ'],
    'math220:det_rowop': ['misread', 'R⇄R'], 'math220:cofactor_sign': ['omit', '+−+'], 'math220:inv_formula': ['swap', 'A⁻¹'], 'math220:matmul_order': ['swap', 'AB'],
    'math220:transpose_order': ['swap', 'BᵀAᵀ'], 'math220:eig_sign': ['slip', 'λI'], 'math220:diag_order': ['swap', 'PDP'], 'math220:proj_norm': ['method', 'u·u'],
    'math220:projW_nonortho': ['method', '⊥?'], 'math220:normal_eq': ['method', 'AᵀA'], 'math220:sing_eig': ['omit', '√λ'], 'math220:span_dim': ['misread', 'dim'],
    'math220:onto_11': ['misread', '1-1'], 'math220:coord_dir': ['swap', '[x]B'], 'math220:quad_cross': ['swap', 'b/2'], 'math220:quad_diag': ['method', '±λ'],
    'math220:steady_norm': ['omit', 'Σ=1'], 'math220:fourspace_swap': ['swap', 'Nul'], 'math220:perp_confuse': ['misread', 'W⊥'], 'math220:markov_cols': ['swap', 'Pᵀ'],
    'math220:row_slip': ['slip', '±R'], 'math220:span_low': ['omit', 'dim'], 'math220:diag_only': ['misread', 'piv'], 'math220:wrong_room': ['swap', 'n⇄k'],
    'math220:pair_check': ['misread', '2×2'], 'math220:free_flip': ['swap', 'free'], 'math220:rel_sign': ['slip', '−x'], 'math220:row_basis': ['swap', 'Row'],
    'math220:hoarder': ['method', '+1'],
  };
  // Personal nemeses ("name it to hunt it") take their family from the tag.
  const TAG = { slip: ['slip', '2+2'], formula: ['method', 'f( )'], units: ['units', 'u?'], misread: ['misread', '?'], blank: ['misread', '…'], sign: ['swap', '±'], reverse: ['swap', 'b−a'], flip: ['swap', 'b/a'], drop: ['omit', '+?'], swap: ['swap', 'a⇄b'], const: ['slip', '#'], copy: ['slip', '12→21'], power: ['omit', 'x²'], decimal: ['slip', '.'], round: ['slip', '≈'], factor: ['swap', '×2'], fn: ['method', 'ln'], limit: ['misread', '≤'] };
  // A new pack's nemesis without a MAP entry is classified from its tell, so it is still on-model.
  const RULES = [['units', /unit|convert|conversion|reference|\bft\b|metre|meter|btu|kw\b|°f|kelvin|per hour/i], ['omit', /forget|forgets|drops|omit|ignores|skips|missing|leaves out|without/i],
    ['swap', /swap|invert|flip|upside|sign|revers|transpos|order|doubl|half|mirror|backwards/i], ['slip', /arithmetic|slip|round|count|decimal|add(s|ing)? /i],
    ['method', /uses .* (instead|when)|wrong (formula|law|method|pair)|average/i]];
  // A Warden is made of what you miss on its level, so it wears the body of the errors that live there: a level full of unit traps gets the
  // horned one, a level of swaps the two-faced one. Two Wardens in a row never share a body, and a course uses all six before it repeats one.
  // A level whose errors nobody has named yet (a course cut from your notes) takes the next free body. Same course, same Wardens, every time.
  const wards = new Map();
  function wardens(course) {
    const p = M.packs && M.packs[course]; if (!p) return {}; const by = {}, ms = p.misconceptions || {}, ts = [];
    p.kcs.forEach((k) => { if (!by[k.topic]) { by[k.topic] = {}; ts.push(k.topic); } }); const topicOf = {}; p.kcs.forEach((k) => { topicOf[k.id] = k.topic; });
    const sig = ts.join() + '|' + Object.keys(ms).length, had = wards.get(course); if (had && had.sig === sig) return had.o;
    Object.keys(ms).forEach((id) => { const f = profile(course + ':' + id).f; new Set((ms[id].kcs || []).map((k) => topicOf[k]).filter(Boolean)).forEach((t) => { by[t][f] = (by[t][f] || 0) + 1; }); });
    const all = Object.keys(FAMILIES), used = {}, o = {}; let last = null;
    ts.forEach((t) => { const n = Object.values(by[t]).reduce((a, b) => a + b, 0) || 1, h = M.hashStr(course + t), score = (f, i) => (by[t][f] || 0) / n - 1.2 * (used[f] || 0) - (f === last ? 9 : 0) + (((h >>> (i * 4)) & 15) / 15) * 0.1; const f = all.map((x, i) => [score(x, i), x]).sort((a, b) => b[0] - a[0])[0][1]; o[t] = f; used[f] = (used[f] || 0) + 1; last = f; });
    wards.set(course, { sig, o }); return o;
  }
  function profile(key) {
    const parts = String(key).split(':'), course = parts[0], id = parts.slice(1).join(':');
    if (MAP[key]) return { f: MAP[key][0], g: MAP[key][1] };
    if (/^warden-/.test(id)) return { f: wardens(course)[id.slice(7)] || 'misread', g: '' };
    if (/^tag:/.test(id)) {
      const n = M.state && M.state() && M.state().nemeses[key], t = TAG[(n && n.tag) || id.slice(4)] || TAG.slip;
      return { f: t[0], g: t[1] };
    }
    const m = M.getMisc && M.getMisc(course, id), txt = m ? m.name + ' ' + m.tell : id;
    const hit = RULES.find((r) => r[1].test(txt));
    return { f: hit ? hit[0] : 'misread', g: '' };
  }





  // ---------- Primitives ----------
  const hsl = (h, s, l, a) => 'hsl(' + Math.round(h) + ' ' + Math.round(s) + '% ' + Math.round(l) + '%' + (a != null ? ' / ' + a : '') + ')';
  // a silhouette: a soft outer glow, then the shadow body with a rim of light, so dark reads on dark
  const shade = (d, v) => '<path d="' + d + '" fill="none" stroke="' + v.rim + '" stroke-opacity="' + (v.dead ? 0 : 0.1) + '" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="' + d + '" fill="' + SHADOW + '" stroke="' + v.rim + '" stroke-opacity="' + (v.dead ? 0.5 : 0.85) + '" stroke-width="1.8" stroke-linejoin="round"/>';
  // an eye: a dark socket in the mask with a glowing iris. Defeated: the light is out.
  function eye(cx, cy, rx, ry, rot, v, dim) {
    const tf = rot ? ' transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')"' : '';
    let s = '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + f1(rx * 1.12) + '" ry="' + f1(ry * 1.25) + '"' + tf + ' fill="' + INK + '"/>';
    if (v.dead) return s;
    const r = Math.max(1.3, Math.min(rx, ry) * (dim ? 0.55 : 0.85)) * (1 + (v.lv || 0) * 0.13);
    return '<g class="cr-eye">' + s + '<g class="cr-pupil"><circle cx="' + cx + '" cy="' + cy + '" r="' + f1(r) + '" fill="' + v.glow + '"' + (dim ? ' opacity=".6"' : '') + '/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + f1(r * 0.42) + '" fill="#fff" opacity="' + (dim ? 0.5 : 0.9) + '"/></g></g>';
  }
  // The painted glyph on a mask: a picture of the error, never a letter or a number. Three strokes at most, so it still reads
  // at 48 px. At 22 px only the colour and the silhouette are left.
  const GLYPH = {
    turn: 'M-1.4 -3L-4.2 0L-1.4 3M1.4 -3L4.2 0L1.4 3', flip: 'M-3 -3H3L-3 3H3Z', bar: 'M-3.8 0H3.8', gap: 'M2.4 -2.6A3.5 3.5 0 1 0 3.4 1', half: 'M0 -3.4A3.4 3.4 0 0 0 0 3.4Z',
    square: 'M-2.8 -2.8H2.8V2.8H-2.8Z', root: 'M-4.2 .4L-2 3L.4 -3H4.2', wave: 'M-4.4 0C-3.2 -4 -1.2 -4 0 0S3.2 4 4.4 0', angle: 'M3.8 2.8H-3.6L2.6 -3', stairs: 'M-4.2 3V.6H-1.4V-1.4H1.4V-3.2H4.2',
    perp: 'M0 -3.4V2.8M-3.8 2.8H3.8', rays: 'M0 -3.8V-1.2M-3.6 2.6L-1.4 .8M3.6 2.6L1.4 .8', drop: 'M0 -3.8C2.2 -1 2.8 .2 2.8 1.2A2.8 2.8 0 0 1 -2.8 1.2C-2.8 .2 -2.2 -1 0 -3.8Z',
    ring: 'M0 -3.2A3.2 3.2 0 1 0 0 3.2A3.2 3.2 0 1 0 0 -3.2Z', arrow: 'M-4.2 0H3.6M1 -2.8L4 0L1 2.8', loop: 'M0 0C-1.6 -3.2 -4.4 -2.8 -4.4 0S-1.6 3.2 0 0S4.4 -2.8 4.4 0S1.6 3.2 0 0',
    cols: 'M-3.2 -3V3M0 -3V3M3.2 -3V3', rows: 'M-3.6 -2.7H3.6M-3.6 0H3.6M-3.6 2.7H3.6', tri: 'M0 -3.2L3.8 2.8H-3.8Z', bolt: 'M1.2 -3.8L-2.4 .5H1.4L-1.2 3.8', plane: 'M-4.4 2L-1.8 -2.2H4.4L1.8 2Z', peak: 'M-4.2 2.8L0 -3L4.2 2.8', twin: 'M-1.4 -3.2L-3.2 3.2M3.2 -3.2L1.4 3.2',
  };
  const PAINT = { // glyph → the errors that wear it
    turn: 'math220:matmul_order math220:transpose_order math220:diag_order math220:coord_dir math220:free_basic math220:free_flip tag:reverse tag:swap',
    flip: 'math220:inv_formula tag:flip',
    bar: 'emch212:lost_minus math220:eig_sign math220:rel_sign math220:row_slip tag:sign',
    gap: 'math220:hoarder tag:drop tag:blank',
    half: 'math220:quad_cross tag:factor',
    square: 'math220:proj_norm math220:normal_eq tag:power',
    root: 'math220:sing_eig tag:round',
    wave: 'tag:fn',
    stairs: 'math220:diag_only math220:pvf_shape math220:span_low',
    perp: 'math220:perp_confuse math220:projW_nonortho math220:quad_diag',
    drop: 'tag:units',
    ring: 'tag:limit',
    arrow: 'math220:onto_11 math220:markov_cols',
    loop: 'emch212:chord math220:steady_norm',
    cols: 'math220:col_rref math220:fourspace_swap math220:det_scalar tag:formula',
    rows: 'math220:row_basis math220:det_rowop math220:cofactor_sign',
    bolt: 'emch212:smuggler tag:const',
    plane: 'math220:span_dim math220:wrong_room',
    twin: 'math220:pair_check tag:copy tag:misread tag:slip tag:decimal',
  };
  const WEARS = {}; Object.keys(PAINT).forEach((g) => PAINT[g].split(' ').forEach((k) => { WEARS[k] = g; }));
  function glyphOf(key) { // a new pack's nemesis without an entry still gets one, always the same
    if (WEARS[key]) return WEARS[key];
    const id = String(key).split(':').slice(1).join(':');
    if (/^tag:/.test(id)) { const n = M.state && M.state() && M.state().nemeses[key]; return WEARS['tag:' + ((n && n.tag) || id.slice(4))] || 'twin'; }
    const l = Object.keys(GLYPH); return l[M.hashStr(key) % l.length];
  }
  const mark = (g, x, y, col) => '<path class="cr-glyph" transform="translate(' + x + ' ' + y + ')" d="' + GLYPH[g] + '" stroke="' + col + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="' + (g === 'half' ? col : 'none') + '"/>';
  // How strong it is: each time you feed it, it grows a level (three at most). Every wound takes one level away again.
  M.creatureLevel = (n) => (!n || n.status === 'defeated' ? 0 : Math.max(0, Math.min(3, (n.captures || 1) - 1) - (n.maxHp - n.hp)));

  // ---------- Families: silhouette, mask, eyes ----------
  // Each returns { back (drawn behind the body), body (path), mask (svg), eyes: [[x, y, rx, ry, rot]], mark: [x, y],
  // cheeks: [[x, y]], crack: path, mc: [x, y] mask centre }
  const FORM = {
    slip(v) { // a small hunched wisp with two nubs
      const w = v.w;
      return { back: '', body: 'M50 21 C70 21 83 35 83 54 C83 70 73 82 61 86 L57 95 L50 89 L43 95 L39 86 C27 82 17 70 17 54 C17 35 30 21 50 21Z',
        nubs: 'M34 29 L28 15 L42 24Z M66 29 L72 15 L58 24Z',
        mask: (c) => '<ellipse cx="50" cy="59" rx="17" ry="15.5" fill="' + c + '"/>',
        eyes: [[43, 58, 5, 3.3, 18], [57, 58, 5, 3.3, -18]], mark: [50, 49.5], cheeks: [[43, 64], [57, 64]], crack: 'M55 44 L52 51 L56 56 L52 63', my: 52, mc: [50, 59] };
    },
    units(v) { // a hood with two long horns
      const h = 4 + v.k * 6;
      return { back: '', body: 'M50 22 C68 22 77 36 77 52 C77 66 72 76 70 80 L80 96 L20 96 L30 80 C28 76 23 66 23 52 C23 36 32 22 50 22Z',
        nubs: 'M39 28 C31 ' + f1(16 - h) + ' 29 ' + f1(6 - h) + ' 34 ' + f1(-4 - h * 0.6) + ' C37 ' + f1(8 - h * 0.5) + ' 42 16 47 23Z M61 28 C69 ' + f1(16 - h) + ' 71 ' + f1(6 - h) + ' 66 ' + f1(-4 - h * 0.6) + ' C63 ' + f1(8 - h * 0.5) + ' 58 16 53 23Z',
        mask: (c) => '<path d="M50 36 C59 36 64 45 64 54 C64 63 58 71 50 75 C42 71 36 63 36 54 C36 45 41 36 50 36Z" fill="' + c + '"/>',
        eyes: [[44.5, 53, 4.4, 2.7, 20], [55.5, 53, 4.4, 2.7, -20]], mark: [50, 43], cheeks: [[44.5, 60], [55.5, 60]], crack: 'M53 37 L50 46 L54 51 L50 58', my: 50, mc: [50, 55] };
    },
    omit(v) { // a ragged shroud; its mask has a piece broken off
      return { back: '', body: 'M50 16 C70 16 80 30 80 48 L80 80 L72 92 L66 84 L58 95 L50 86 L42 95 L34 84 L28 92 L20 80 L20 48 C20 30 30 16 50 16Z',
        mask: (c) => '<path d="M50 29 C61 29 67 38 67 48 C67 52 66.4 55 65.4 57.6 L60 55 L61.5 61 L56.5 60.5 L57.5 66 C55.3 66.8 52.8 67.2 50 67.2 C39 67.2 33 58 33 48 C33 38 39 29 50 29Z" fill="' + c + '"/>',
        eyes: [[43, 46, 3.2, 4.8, 0], [57, 46, 3.2, 4.8, 0]], mark: [50, 36], cheeks: [[43, 54], [57, 54]], crack: 'M47 30 L50 38 L46 43 L49 50', my: 46, mc: [50, 48] };
    },
    swap(v) { // a two-peaked hood; the mask is split: pale on one side, dark on the other
      return { back: '', body: 'M50 28 C45 18 31 15 25 25 C18 36 19 52 21 66 C23 76 28 82 34 86 L30 96 L70 96 L66 86 C72 82 77 76 79 66 C81 52 82 36 75 25 C69 15 55 18 50 28Z',
        mask: (c, dead) => '<circle cx="50" cy="55" r="17.5" fill="' + c + '"/><path d="M50 37.5 L46.5 46 L53 54 L46.5 62 L50 72.5 A17.5 17.5 0 0 0 50 37.5Z" fill="' + (dead ? '#3d3a40' : '#2a1f31') + '"/>',
        eyes: [[42.5, 54, 4.6, 3, 18], [58, 55.5, 4.6, 3, 162]], mark: [42.3, 44.6], cheeks: [[42.5, 61]], crack: 'M44 38 L42 45 L46 50 L42 57', my: 53, mc: [50, 55], side: true };
    },
    method(v) { // broad pauldrons under a helm; it looks out through a visor slit
      const s = 12 + v.k * 6;
      return { back: '', body: 'M33 18 L67 18 C73 18 76 23 76 30 L76 40 L90 50 L86 72 L72 70 L70 96 L30 96 L28 70 L14 72 L10 50 L24 40 L24 30 C24 23 27 18 33 18Z',
        mask: (c, dead) => '<path d="M37 29 L63 29 Q67 29 67 33 L67 56 Q67 64 59 68 L50 72.5 L41 68 Q33 64 33 56 L33 33 Q33 29 37 29Z" fill="' + c + '"/><rect x="36.5" y="42.5" width="27" height="7" rx="3.5" fill="' + (dead ? '#3d3a40' : '#1a1320') + '"/>',
        eyes: [[43.5, 46, 3.6, 2.2, 0], [56.5, 46, 3.6, 2.2, 0]], mark: [50, 35.5], cheeks: [[44, 58], [56, 58]], crack: 'M56 30 L53 37 L57 41', my: 47, mc: [50, 50], visor: true };
    },
    misread(v) { // a tall seer; one eye-hole
      return { back: '', body: 'M50 6 C64 6 72 18 72 34 C72 54 70 70 76 96 L24 96 C30 70 28 54 28 36 C28 18 36 6 50 6Z',
        mask: (c, dead) => '<path d="M50 20 C59 20 64 29 64 38 C64 49 58 56 50 58 C42 56 36 49 36 38 C36 29 41 20 50 20Z" fill="' + c + '"/><circle cx="50" cy="38" r="7.2" fill="' + (dead ? '#3d3a40' : '#1a1320') + '"/>',
        eyes: [[50, 38, 4.6, 4.6, 0]], mark: [50, 26], cheeks: [[50, 50]], crack: 'M56 21 L53 28 L57 32 L54 40', my: 34, mc: [50, 39] };
    },
  };

  // ---------- carving ----------
  const ang = (n, a, b, f) => Array.from({ length: n }, (_, i) => f(((a + ((b - a) * i) / (n - 1)) * Math.PI) / 180, i)).join('');
  // What js/stage.js presses out of a mask and cuts into it. rise: brows, nose, cheeks, chin. cut: the hollows of the eyes and the cheeks. line: thin
  // grooves. A Noh mask has one face, and the shadows on it change with its tilt and the light until it seems to change its mind (Kawai and others, 2013).
  // So these masks get the planes that throw such shadows, and your lantern does the acting.
  const both = (s) => s + '<g transform="translate(100 0) scale(-1 1)">' + s + '</g>', st = (d, w, o) => '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (o ? ' opacity="' + o + '"' : '') + '/>', el = (x, y, rx, ry, r, o) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '"' + (r ? ' transform="rotate(' + r + ' ' + x + ' ' + y + ')"' : '') + ' fill="#fff"' + (o ? ' opacity="' + o + '"' : '') + '/>';
  const face = (o) => ({
    rise: both(st(o.brow, 3) + el(o.ck[0], o.ck[1], 4.6, 2.5, 24, 0.8)) + '<path d="M50 ' + o.nt + ' L' + (50 - o.nw) + ' ' + o.nb + ' Q50 ' + (o.nb + 2.6) + ' ' + (50 + o.nw) + ' ' + o.nb + 'Z" fill="#fff"/>' + st('M50 ' + o.nt + 'V' + (o.nb - 1), 1.8) + el(50, o.chin, 5.4, 2.2, 0, 0.7),
    cut: both(el(50 - o.dx, o.ey + 0.3, o.sx, o.sy) + el(o.ck[0] + 1.4, o.ck[1] + 5, 3.4, 3, 30, 0.55)), line: both(o.line || '') });
  const CARVE = {
    slip: face({ ey: 58, dx: 7, sx: 6.6, sy: 4.5, brow: 'M34.8 54.6 Q40 49.4 47.6 55', nt: 54.5, nb: 65, nw: 2.9, ck: [39, 64.5], chin: 72, line: st('M36.5 50.4 Q41 46.6 46.4 49.6', 0.9) + st('M44.6 69.4 Q42 66.8 43.6 63.6', 0.9) }),
    units: face({ ey: 53, dx: 5.6, sx: 5.4, sy: 4.1, brow: 'M37.4 48.6 Q42.6 46 48.4 51', nt: 49.5, nb: 62.5, nw: 2.4, ck: [40.6, 59.4], chin: 72, line: st('M45.6 41.6 L48 47.4', 0.9) + st('M45.8 66.4 Q43.4 63.4 44.8 60', 0.9) }),
    omit: face({ ey: 46, dx: 7, sx: 4.8, sy: 6.4, brow: 'M35 41.6 Q40 35.6 47.6 39', nt: 44, nb: 56, nw: 2.7, ck: [39.4, 54], chin: 63.6, line: st('M41.4 53.4 Q39.8 58 42 62.6', 1) + st('M44.6 53.6 Q43.8 58 45.6 62.4', 0.8) }),
    swap: face({ ey: 54.6, dx: 7.6, sx: 6, sy: 4.4, brow: 'M35.4 51 Q40.6 45.6 48 50.6', nt: 51, nb: 61.5, nw: 2.6, ck: [39.6, 60.6], chin: 69.4, line: st('M45 65.6 Q42.6 63.4 43.8 60', 0.9) }),
    method: { rise: st('M50 29.5V41M50 51V71', 3.2) + '<rect x="34.8" y="40.6" width="30.4" height="10.8" rx="5.4" fill="none" stroke="#fff" stroke-width="2"/>' + both(el(37.4, 34, 1.2, 1.2) + el(37.4, 58, 1.2, 1.2) + el(43.6, 66, 1.2, 1.2)), cut: '<rect x="36.4" y="42.4" width="27.2" height="7.2" rx="3.6" fill="#fff"/>' + both(st('M54.6 56V65.6M58.4 55.4V63.4M62 55V60', 1.5)), line: both(st('M35.6 32 V55 Q35.6 62.6 42.4 66.2 L48.6 69', 0.8)) },
    misread: { rise: '<circle cx="50" cy="38" r="9.4" fill="none" stroke="#fff" stroke-width="2.4"/>' + st('M50 21V27.6M50 48.6V56.6', 2.8), cut: el(50, 38, 7, 7) + both(el(41.4, 49.4, 2.6, 4.6, -26, 0.7)), line: Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12, c = Math.cos(a), s = Math.sin(a); return st('M' + f1(50 + 11.6 * c) + ' ' + f1(38 + 11.6 * s) + 'L' + f1(50 + 13.4 * c) + ' ' + f1(38 + 13.4 * s), 0.8); }).join('') + both(st('M38.8 27.6 Q36.6 37 40.6 47.6', 0.8)) },
  };
  // The one-eyed mask is a dial. Four engravings, so that two of them side by side are not twins.
  const DIAL = [CARVE.misread.line,
    ang(12, 0, 330, (a, i) => { const q = (r) => f1(50 + r * Math.cos(a)) + ' ' + f1(38 + r * Math.sin(a)); return st('M' + q(11.4) + 'L' + q(i % 3 ? 13 : 16.5), 1.3); }) + both(st('M41 25.6 Q45 22 49 22', 0.8)),
    '<circle cx="50" cy="38" r="12.200" fill="none" stroke="#fff" stroke-width=".9"/>' + st('M50 25.6 A12.4 12.4 0 0 1 50 21M38.4 30 Q36.6 41 42 50.6M61.6 30 Q63.4 41 58 50.6', 1) + both(st('M43.4 52.4 L46 47.8M41 48 L43.6 45', 1)),
    ang(9, 20, 340, (a) => el(f1(50 + 13 * Math.cos(a)), f1(38 + 13 * Math.sin(a)), 1.15, 1.15)) + both(st('M39.6 24.6 Q43.6 20.6 48 21.4', 0.9)) + st('M46 53.4H54', 0.9)];
  // A Warden's brass, behind his mask. Six kinds, and they go round in another order than the six bodies, so no two Wardens of a course look alike.
  // Drawn round (0, 0), the middle of the face.
  const CROWN = [
    () => '<circle r="29.500" fill="none" stroke="#fff" stroke-width="3"/>' + ang(19, -205, 25, (a, i) => st('M' + f1(32.5 * Math.cos(a)) + ' ' + f1(32.5 * Math.sin(a)) + 'L' + f1((i % 2 ? 36 : 40) * Math.cos(a)) + ' ' + f1((i % 2 ? 36 : 40) * Math.sin(a)), i % 2 ? 1.6 : 2.6)),
    () => '<path d="M-33 -27 A40 40 0 1 0 33 -27 A33 33 0 1 1 -33 -27Z" fill="#fff"/>' + el(-33, -30, 2, 2) + el(33, -30, 2, 2),
    () => both(st('M58 -16C68 -20 78 -27 80 -40', 3.4) + st('M68 -21L83 -23M75 -28L88 -33M63 -18L65 -34', 2.6)).replace(/translate\(100 0\)/g, 'translate(100 0)'),
    () => ang(9, -170, -10, (a, i) => { const r = 41 - Math.abs(i - 4) * 1.7, c = Math.cos(a), s = Math.sin(a), w = 3; return '<path d="M' + f1(20 * c - w * s) + ' ' + f1(20 * s + w * c) + 'L' + f1(r * c) + ' ' + f1(r * s) + 'L' + f1(20 * c + w * s) + ' ' + f1(20 * s - w * c) + 'Z" fill="#fff"/>'; }),
    () => [27.5, 33, 38.5].map((r, i) => { const a = ((200 - i * 9) * Math.PI) / 180, x = r * Math.cos(a), y = r * Math.sin(a); return st('M' + f1(x) + ' ' + f1(y) + 'A' + r + ' ' + r + ' 0 0 1 ' + f1(-x) + ' ' + f1(y), 2.8) + el(f1(x), f1(y), 2.3, 2.3) + el(f1(-x), f1(y), 2.3, 2.3); }).join(''),
    () => ang(9, -186, 6, (a, i) => { const d = f1((a * 180) / Math.PI + 90), r = i % 2 ? 31 : 33; return '<g transform="rotate(' + d + ')"><path d="M0 ' + (-r - 8) + 'C4 ' + (-r - 3) + ' 4 ' + (-r + 4) + ' 0 ' + (-r + 9) + 'C-4 ' + (-r + 4) + ' -4 ' + (-r - 3) + ' 0 ' + (-r - 8) + 'Z" fill="#fff"/></g>'; }),
  ];
  function crown(key) { const [c, id] = String(key).split(':'), t = /^warden-(.+)$/.exec(id || ''); if (!t) return ''; const i = Math.max(0, Object.keys(wardens(c)).indexOf(t[1])), k = (i * 5 + Math.floor(i / 6) + (M.hashStr(c) % 6)) % 6; const s = CROWN[k](); return k === 2 ? '<g transform="translate(-50 0)">' + s + '</g>' : s; }

  // The same character in layers, for js/stage.js, which presses it into relief and lights it: the shadow, the shape of the mask,
  // the mask with its paint, the crack, and where the eyes are (in parts of the picture). Same key, same face as M.creature.
  function layers(key, lv) {
    const pf = profile(key), F = FAMILIES[pf.f] || FAMILIES.misread, h = M.hashStr(key), rng = M.makeRng(h ^ 0x2c1b3c6d), hue = F.h + (rng.next() - 0.5) * 22, v = { w: 0.9 + rng.next() * 0.16, k: rng.next(), dead: false, lv };
    const fm = (FORM[pf.f] || FORM.misread)(v); rng.next(); const cheeks = rng.pick(['none', 'none', 'lines', 'dots']), flip = (pf.f === 'omit' || pf.f === 'swap') && (h & 1), S = 1.32 * (1 + lv * 0.055);
    const tf = 'translate(50 ' + fm.my + ') scale(' + (flip ? -S : S) + ' ' + S + ') translate(' + -fm.mc[0] + ' ' + -fm.mc[1] + ')', paint = '#6b625c', W = (d) => '<path d="' + d + '" fill="#fff"/>';
    const cr = crown(key), shards = cr ? '' : [[9, 30, -14], [91, 26, 16], [50, -3, 4]].slice(0, lv).map(([x, y, r]) => '<path transform="translate(' + x + ' ' + y + ') rotate(' + r + ')" d="M-1 -7L4.5 -1L1 7L-4.5 1Z" fill="#fff"/>').join('');
    let mk = fm.mask('#fff'); if (!cr) mk += mark(glyphOf(key), fm.mark[0], fm.mark[1], paint);
    if (!cr && cheeks !== 'none') fm.cheeks.forEach(([x, y]) => { mk += '<circle cx="' + x + '" cy="' + (y + 1.5) + '" r="1.2" fill="' + paint + '"/>'; });
    fm.eyes.forEach((e) => { mk += '<ellipse cx="' + e[0] + '" cy="' + e[1] + '" rx="' + f1(e[2] * 1.12) + '" ry="' + f1(e[3] * 1.25) + '"' + (e[4] ? ' transform="rotate(' + e[4] + ' ' + e[0] + ' ' + e[1] + ')"' : '') + ' fill="#0b0a0c"/>'; });
    const plain = fm.mask('#fff').replace(/fill="#(?!fff")[0-9a-f]{6}"/g, 'fill="#fff"'), rgb = ((a) => { const L = F.l / 100, C = (1 - Math.abs(2 * L - 1)) * (F.s / 100), q = (n) => { const k = (n + a / 30) % 12; return L - (C / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [q(0), q(8), q(4)].map((x) => Math.pow(x, 2.2)); })((hue + 360) % 360);
    const cv = pf.f === 'misread' || !CARVE[pf.f] ? Object.assign({}, CARVE.misread, { line: DIAL[(h >>> 5) & 3] }) : CARVE[pf.f], wide = (0.86 + ((h >>> 9) & 15) / 48).toFixed(3), brass = cr && '<g transform="translate(50 ' + fm.my + ')">' + cr + '</g>', edge = fm.mask('none').replace(/fill="(?:none|#[0-9a-f]{6})"/g, 'fill="none" stroke="#fff" stroke-width="1.5"'), black = (x) => x.replace(/#fff/g, '#000');
    const g = (x) => '<g transform="' + tf + '">' + x + '</g>', at = (x, y) => [((50 + (flip ? -S : S) * (x - fm.mc[0])) + 2) / 104, (fm.my + S * (y - fm.mc[1]) + 8) / 106];
    return { body: (cr ? W('M50 38C80 42 97 68 102 98L-2 98C3 68 20 42 50 38Z') : '') + (cr ? '' : '<g transform="translate(50 0) scale(' + wide + ' 1) translate(-50 0)">') + (fm.nubs ? W(fm.nubs) : '') + W(fm.body) + (cr ? '' : '</g>'), shape: (brass || shards) + g(plain), mask: (brass || shards) + g(mk), rise: g(cv.rise), cut: g(cv.cut), line: g(cv.line + (cr ? '' : mark(glyphOf(key), fm.mark[0], fm.mark[1], '#fff'))), gold: brass ? brass + g(black(plain)) + g(edge) : '', crack: g([[1, fm.crack, 1.9], [0.7, 'M' + (fm.mc[0] - 5) + ' ' + (fm.mc[1] + 4) + 'l-4 3l1.500 4l-5 2.500l1 4M' + (fm.mc[0] - 7.5) + ' ' + (fm.mc[1] + 11) + 'l-5 -1', 1.5], [0.42, 'M' + (fm.mc[0] + 6) + ' ' + (fm.mc[1] + 3) + 'l5 4l-2 4l4.500 5M' + (fm.mc[0] + 9) + ' ' + (fm.mc[1] + 11) + 'l-5 5l1 5M' + (fm.mc[0] - 3) + ' ' + (fm.mc[1] - 8) + 'l-5 -3l-1 -5', 1.4]].reverse().map(([v, d, w]) => { const c = Math.round(255 * v); return '<path d="' + d + '" fill="none" stroke="rgb(' + c + ',' + c + ',' + c + ')" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>'; }).join('')), /* three breaks, brightest first: js/stage.js shows as many as he took */ hue: rgb, face: (fm.my + 8) / 106,
      eyes: fm.eyes.map((e) => { const r = Math.min(e[2], e[3]) * 0.95 * S * (1 + lv * 0.1); return at(e[0], e[1]).concat([r / 104, r / 106]); }) };
  }

  // Large creatures on a page are shown as the same relief that stands in the rooms (js/stage.js). The eyes, the paint and the crack stay
  // drawn, so they can move. Until the picture is ready, and at small sizes, the drawing shows.
  M.dress = function (root) {
    if (!M.stage || !M.stage.portrait) return;
    (root || document).querySelectorAll('svg.creature[data-relief]').forEach((el) => {
      const [k, lv, st, rot, my] = el.dataset.relief.split('|'); el.removeAttribute('data-relief');
      M.stage.portrait(k, +lv, st, (url) => { const bob = el.querySelector('.cr-bob'); if (!bob || el.classList.contains('relief')) return; const i = document.createElementNS('http://www.w3.org/2000/svg', 'image'); i.setAttribute('href', url); i.setAttribute('x', '-2'); i.setAttribute('y', '-8'); i.setAttribute('width', '104'); i.setAttribute('height', '106'); if (+rot) i.setAttribute('transform', 'rotate(' + rot + ' 50 ' + my + ')'); bob.insertBefore(i, bob.firstChild); el.classList.add('relief'); });
    });
  };

  // the family colour of a nemesis (for particles and accents)
  const color = (key, l) => { const F = FAMILIES[profile(key).f] || FAMILIES.misread; return hsl(F.h, F.s, l || F.l); };
  M.art = { FAMILIES, MAP, profile, wardens, color, INK, GLYPH, glyphOf, layers };
  M.creatureState = (n) => (!n ? 'full' : n.status === 'defeated' ? 'dead' : n.hp < n.maxHp ? 'wounded' : 'full');

  // M.creature(key, size, {state, cls, level}) → an inline SVG string. The same key always gives the same face; its level comes
  // from the save, unless one is given.
  M.creature = function (key, size, opts) {
    opts = opts || {};
    const st = opts.state || 'full', dead = st === 'dead', hurt = st === 'wounded';
    const lv = dead ? 0 : opts.level != null ? opts.level : M.creatureLevel(M.state && M.state() && M.state().nemeses[key]);
    const pf = profile(key), F = FAMILIES[pf.f] || FAMILIES.misread;
    const h = M.hashStr(key), rng = M.makeRng(h ^ 0x2c1b3c6d);
    const hue = F.h + (rng.next() - 0.5) * 22;
    const v = { w: 0.9 + rng.next() * 0.16, k: rng.next(), dead, lv, rim: dead ? '#6f7a86' : hsl(hue, F.s, F.l), glow: hsl(hue, F.s, Math.min(78, F.l + 8)) };
    const fm = (FORM[pf.f] || FORM.misread)(v);
    rng.next(); const cheeks = rng.pick(['none', 'none', 'lines', 'dots']);
    const paint = dead ? '#5b5f66' : hsl(hue, F.s, 40); // dark enough to read on the pale mask
    let g = '';
    // shards of the masks it broke hang around a fed one: one for each level
    [[9, 30, -14], [91, 26, 16], [50, -3, 4]].slice(0, lv).forEach(([x, y, r]) => { g += '<path class="cr-shard" transform="translate(' + x + ' ' + y + ') rotate(' + r + ')" d="M-1 -7L4.5 -1L1 7L-4.5 1Z" fill="' + MASK + '" stroke="' + v.rim + '" stroke-width="1.4" stroke-linejoin="round"/>'; });
    // defeated: the shadow fades; the mask is what remains
    g += '<g class="cr-body"' + (dead ? ' opacity=".4"' : '') + '>' + (fm.nubs ? shade(fm.nubs, v) : '') + shade(fm.body, v) + '</g>';
    // the mask
    let mk = fm.mask(dead ? MASK_DEAD : MASK, dead);
    mk += mark(glyphOf(key), fm.mark[0], fm.mark[1], paint);
    if (cheeks !== 'none') fm.cheeks.forEach(([x, y]) => { mk += cheeks === 'lines' ? '<path d="M' + (x - 1.6) + ' ' + y + ' L' + (x - 1.6) + ' ' + (y + 4.5) + ' M' + (x + 1.6) + ' ' + y + ' L' + (x + 1.6) + ' ' + (y + 3.2) + '" stroke="' + paint + '" stroke-width="1.4" stroke-linecap="round"/>' : '<circle cx="' + x + '" cy="' + (y + 1.5) + '" r="1.2" fill="' + paint + '"/>'; });
    fm.eyes.forEach((e, i) => { mk += eye(e[0], e[1], e[2], e[3], e[4], v, hurt && i === fm.eyes.length - 1); });
        if (hurt || dead) mk += '<path class="cr-scar" d="' + fm.crack + (dead ? ' L50 ' + (fm.mc[1] + 14) : '') + '" fill="none" stroke="' + INK + '" stroke-width="' + (dead ? 2.2 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    // the mask is the face of the character: drawn 1.32× and placed high in the hood
    const flip = (pf.f === 'omit' || pf.f === 'swap') && (h & 1); // asymmetric masks come in both hands
    const S = 1.32 * (1 + lv * 0.055), tf = 'translate(50 ' + fm.my + ') scale(' + (flip ? -S : S) + ' ' + S + ')' + (dead ? ' rotate(' + (flip ? -9 : 9) + ')' : '') + ' translate(' + -fm.mc[0] + ' ' + -fm.mc[1] + ')';
    g += '<g class="cr-mask" transform="' + tf + '">' + mk + '</g>';
    const delay = -((h % 4000) / 1000).toFixed(2);
    return '<svg class="creature fam-' + pf.f + ' st-' + st + (opts.cls ? ' ' + opts.cls : '') + '"' + (size >= 50 ? ' data-relief="' + key + '|' + lv + '|' + st + '|' + (dead ? (flip ? -9 : 9) : 0) + '|' + fm.my + '"' : '') + ' viewBox="-2 -8 104 106" width="' + size + '" height="' + size + '" style="--d:' + delay + 's" aria-hidden="true"><g class="cr-bob"' + (dead ? ' opacity=".9"' : '') + '>' + g + '</g></svg>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
