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

  // Every built-in nemesis: its family, and its mark (the symbol of its error, shown in its bestiary sheet).
  // First drafted by Kiro, reviewed by hand.
  const MAP = {
    'math220:pvf_shape': ['omit', '+tv'], 'math220:free_basic': ['swap', 'free'], 'math220:col_rref': ['misread', 'Col'], 'math220:det_scalar': ['misread', 'cⁿ'],
    'math220:det_rowop': ['misread', 'R⇄R'], 'math220:cofactor_sign': ['omit', '+−+'], 'math220:inv_formula': ['swap', 'A⁻¹'], 'math220:matmul_order': ['swap', 'AB'],
    'math220:transpose_order': ['swap', 'BᵀAᵀ'], 'math220:eig_sign': ['slip', 'λI'], 'math220:diag_order': ['swap', 'PDP'], 'math220:proj_norm': ['method', 'u·u'],
    'math220:projW_nonortho': ['method', '⊥?'], 'math220:normal_eq': ['method', 'AᵀA'], 'math220:sing_eig': ['omit', '√λ'], 'math220:span_dim': ['misread', 'dim'],
    'math220:onto_11': ['misread', '1-1'], 'math220:coord_dir': ['swap', '[x]B'], 'math220:quad_cross': ['swap', 'b/2'], 'math220:quad_diag': ['method', '±λ'],
    'math220:steady_norm': ['omit', 'Σ=1'], 'math220:fourspace_swap': ['swap', 'Nul'], 'math220:perp_confuse': ['misread', 'W⊥'], 'math220:markov_cols': ['swap', 'Pᵀ'],
  };
  // Personal nemeses ("name it to hunt it") take their family from the tag.
  const TAG = { slip: ['slip', '2+2'], formula: ['method', 'f( )'], units: ['units', 'u?'], misread: ['misread', '?'], blank: ['misread', '…'] };
  // A new pack's nemesis without a MAP entry is classified from its tell, so it is still on-model.
  const RULES = [['units', /unit|convert|conversion|reference|\bft\b|metre|meter|btu|kw\b|°f|kelvin|per hour/i], ['omit', /forget|forgets|drops|omit|ignores|skips|missing|leaves out|without/i],
    ['swap', /swap|invert|flip|upside|sign|revers|transpos|order|doubl|half|mirror|backwards/i], ['slip', /arithmetic|slip|round|count|decimal|add(s|ing)? /i],
    ['method', /uses .* (instead|when)|wrong (formula|law|method|pair)|average/i]];
  function profile(key) {
    const parts = String(key).split(':'), course = parts[0], id = parts.slice(1).join(':');
    if (MAP[key]) return { f: MAP[key][0], g: MAP[key][1] };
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
    const r = Math.max(1.3, Math.min(rx, ry) * (dim ? 0.55 : 0.85));
    return '<g class="cr-eye">' + s + '<g class="cr-pupil"><circle cx="' + cx + '" cy="' + cy + '" r="' + f1(r) + '" fill="' + v.glow + '"' + (dim ? ' opacity=".6"' : '') + '/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + f1(r * 0.42) + '" fill="#fff" opacity="' + (dim ? 0.5 : 0.9) + '"/></g></g>';
  }
  // the painted mark on a mask: small, in the family colour, unique per nemesis
  function mark(kind, x, y, col) {
    const st = ' stroke="' + col + '" stroke-width="1.8" stroke-linecap="round" fill="none"';
    switch (kind) {
      case 'dot': return '<circle cx="' + x + '" cy="' + y + '" r="1.9" fill="' + col + '"/>';
      case 'dots': return '<circle cx="' + (x - 3) + '" cy="' + y + '" r="1.5" fill="' + col + '"/><circle cx="' + (x + 3) + '" cy="' + y + '" r="1.5" fill="' + col + '"/>';
      case 'bar': return '<path d="M' + x + ' ' + (y - 3.5) + ' L' + x + ' ' + (y + 2.5) + '"' + st + '/>';
      case 'chev': return '<path d="M' + (x - 3.5) + ' ' + (y - 2) + ' L' + x + ' ' + (y + 1.8) + ' L' + (x + 3.5) + ' ' + (y - 2) + '"' + st + ' stroke-linejoin="round"/>';
      case 'tri': return '<path d="M' + x + ' ' + (y - 3) + ' L' + (x + 3) + ' ' + (y + 2.2) + ' L' + (x - 3) + ' ' + (y + 2.2) + 'Z" fill="' + col + '"/>';
      case 'ring': return '<circle cx="' + x + '" cy="' + y + '" r="2.4"' + st + '/>';
      case 'moon': return '<path d="M' + (x + 1.5) + ' ' + (y - 3) + ' A3.2 3.2 0 1 0 ' + (x + 1.5) + ' ' + (y + 3) + ' A2.4 2.4 0 1 1 ' + (x + 1.5) + ' ' + (y - 3) + 'Z" fill="' + col + '"/>';
      default: return '';
    }
  }
  const MARKS = ['dot', 'dots', 'bar', 'chev', 'tri', 'ring', 'moon', 'none'];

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
        eyes: [[42.5, 54, 4.6, 3, 18], [58, 55.5, 4.6, 3, 162]], mark: [42, 45], cheeks: [[42.5, 61]], crack: 'M44 38 L42 45 L46 50 L42 57', my: 53, mc: [50, 55], side: true };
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

  // the family colour of a nemesis (for particles and accents)
  const color = (key, l) => { const F = FAMILIES[profile(key).f] || FAMILIES.misread; return hsl(F.h, F.s, l || F.l); };
  M.art = { FAMILIES, MAP, profile, color, INK };
  M.creatureState = (n) => (!n ? 'full' : n.status === 'defeated' ? 'dead' : n.hp < n.maxHp ? 'wounded' : 'full');

  // M.creature(key, size, {state, cls}) → an inline SVG string. Deterministic per key.
  M.creature = function (key, size, opts) {
    opts = opts || {};
    const st = opts.state || 'full', dead = st === 'dead', hurt = st === 'wounded';
    const pf = profile(key), F = FAMILIES[pf.f] || FAMILIES.misread;
    const h = M.hashStr(key), rng = M.makeRng(h ^ 0x2c1b3c6d);
    const hue = F.h + (rng.next() - 0.5) * 22;
    const v = { w: 0.9 + rng.next() * 0.16, k: rng.next(), dead, rim: dead ? '#6f7a86' : hsl(hue, F.s, F.l), glow: hsl(hue, F.s, Math.min(78, F.l + 8)) };
    const fm = (FORM[pf.f] || FORM.misread)(v);
    const markKind = rng.pick(MARKS), cheeks = rng.pick(['none', 'none', 'lines', 'dots']);
    const paint = dead ? '#5b5f66' : hsl(hue, F.s, F.l - 4);
    let g = '';
    // defeated: the shadow fades; the mask is what remains
    g += '<g class="cr-body"' + (dead ? ' opacity=".4"' : '') + '>' + (fm.nubs ? shade(fm.nubs, v) : '') + shade(fm.body, v) + '</g>';
    // the mask
    let mk = fm.mask(dead ? MASK_DEAD : MASK, dead);
    mk += mark(markKind, fm.mark[0], fm.mark[1], paint);
    if (cheeks !== 'none') fm.cheeks.forEach(([x, y]) => { mk += cheeks === 'lines' ? '<path d="M' + (x - 1.6) + ' ' + y + ' L' + (x - 1.6) + ' ' + (y + 4.5) + ' M' + (x + 1.6) + ' ' + y + ' L' + (x + 1.6) + ' ' + (y + 3.2) + '" stroke="' + paint + '" stroke-width="1.4" stroke-linecap="round"/>' : '<circle cx="' + x + '" cy="' + (y + 1.5) + '" r="1.2" fill="' + paint + '"/>'; });
    fm.eyes.forEach((e, i) => { mk += eye(e[0], e[1], e[2], e[3], e[4], v, hurt && i === fm.eyes.length - 1); });
        if (hurt || dead) mk += '<path class="cr-scar" d="' + fm.crack + (dead ? ' L50 ' + (fm.mc[1] + 14) : '') + '" fill="none" stroke="' + INK + '" stroke-width="' + (dead ? 2.2 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    // the mask is the face of the character: drawn 1.32× and placed high in the hood
    const flip = (pf.f === 'omit' || pf.f === 'swap') && (h & 1); // asymmetric masks come in both hands
    const S = 1.32, tf = 'translate(50 ' + fm.my + ') scale(' + (flip ? -S : S) + ' ' + S + ')' + (dead ? ' rotate(' + (flip ? -9 : 9) + ')' : '') + ' translate(' + -fm.mc[0] + ' ' + -fm.mc[1] + ')';
    g += '<g class="cr-mask" transform="' + tf + '">' + mk + '</g>';
    const delay = -((h % 4000) / 1000).toFixed(2);
    return '<svg class="creature fam-' + pf.f + ' st-' + st + (opts.cls ? ' ' + opts.cls : '') + '" viewBox="-2 -8 104 106" width="' + size + '" height="' + size + '" style="--d:' + delay + 's" aria-hidden="true"><g class="cr-bob"' + (dead ? ' opacity=".9"' : '') + '>' + g + '</g></svg>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
