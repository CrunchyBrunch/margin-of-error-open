/* Margin of Error — audio. A live-arranged lo-fi score and in-key sound effects, all synthesized with Web Audio (no files).

   One theme, many arrangements (the single-theme approach of games like Balatro): every course plays the same
   melody, re-harmonized in its own key, mode and tempo. Game state changes the arrangement, never the song:
   layers fade in and out on the beat (vertical layering), grooves switch on the next beat, and effects land on
   the music's 16th-note grid, pitched to the chord that is sounding.

   Evidence the design follows (see README, Sound):
   - Lyrics hurt concurrent reading and problem solving; instrumental music costs little or nothing.
   - Slow, sad music slowed processing in one study; a moderate, positive groove did not. So: 84–96 BPM, warm major
     and dorian colours, no minor-key dirges.
   - Changing-state sound (a melody) disrupts working memory more than steady-state sound (the irrelevant-sound
     effect). So while you solve, the melody drops out and the groove simplifies to a predictable pulse.
     The theme returns between problems. Mock exams stay near-silent, like the exam room.
   - A dive goes under the ground. The deeper you are, the more rock lies between you and the band: the treble goes, the
     echo grows, water drips between rooms. Surfacing opens it all again. Drips never sound while you solve.
   - Gauntlets are a short special event: a driving double-time arrangement that builds over the three items.

   Signal chain: instruments → layer gains → sidechain pump → mix → tape wow → tone → music volume → duck → master.
   The same engine renders offline (tests/music.js) so levels and arrangement can be checked without ears. */
(function (G) {
  'use strict';
  const M = G.MOE;

  const MODES = {
    ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10],
  };
  // A and B: 4 chords each, 2 bars per chord, as scale degrees of the course mode.
  const COURSES = {
    d_dorian: { root: 50, mode: 'dorian', bpm: 88, swing: 0.17, A: [0, 3, 2, 6], B: [2, 1, 0, 3] },   // D dorian: Dm9 G9 Fmaj9 Cmaj9 | Fmaj9 Em9 Dm9 G9
    a_aeolian: { root: 45, mode: 'aeolian', bpm: 84, swing: 0.2, A: [5, 4, 3, 0], B: [3, 6, 2, 4] },   // A aeolian: Fmaj9 Em7 Dm9 Am9 | Dm9 G9 Cmaj9 Em7
    e_lydian: { root: 52, mode: 'lydian', bpm: 94, swing: 0.12, A: [0, 1, 5, 4], B: [5, 2, 1, 4] },    // E lydian: Emaj9 F#9 C#m9 Bmaj9 | C#m9 G#m9 F#9 Bmaj9
    math220: { root: 48, mode: 'ionian', bpm: 90, swing: 0.15, A: [0, 5, 1, 4], B: [3, 2, 5, 1] },  // C ionian: Cmaj9 Am9 Dm9 G9 | Fmaj9 Em7 Am9 Dm9
    g_dorian: { root: 55, mode: 'dorian', bpm: 96, swing: 0.14, A: [0, 3, 6, 2], B: [3, 0, 1, 6] },  // G dorian: Gm9 C9 Fmaj9 Bbmaj9 | C9 Gm9 Am9 Fmaj9
    emch212: { root: 47, mode: 'aeolian', bpm: 86, swing: 0.18, A: [0, 5, 3, 4], B: [5, 2, 3, 6] }, // B aeolian: Bm9 Gmaj9 Em9 F#m7 | Gmaj9 Dmaj9 Em9 A9
  };
  // A course you bring yourself has no key of its own yet: it borrows one, always the same.
  const KEYS = Object.keys(COURSES), keyOf = (id) => COURSES[id] || COURSES[id && M.hashStr ? KEYS[M.hashStr('key' + id) % KEYS.length] : 'emch212'];
  // Layer levels per scene. lp = keys low-pass (Hz). groove = drum/bass pattern. comp = keyboard rhythm.
  const SCENES = {
    home: { keys: 1, pad: 0.3, bass: 1, drums: 0.8, lead: 0.9, counter: 0.75, arp: 0, tension: 0, strings: 0.6, crackle: 0.7, lp: 2600, groove: 'lofi', comp: 'lofi' },
    solve: { keys: 0.75, pad: 0.65, bass: 0.8, drums: 0.5, lead: 0, counter: 0, arp: 0, tension: 0, strings: 0.45, crackle: 0.5, lp: 1300, groove: 'soft', comp: 'hold' },
    ambush: { keys: 0.6, pad: 0.75, bass: 0.9, drums: 0.6, lead: 0, counter: 0, arp: 0, tension: 0.7, strings: 0, crackle: 0.45, lp: 850, groove: 'half', comp: 'hold' },
    gauntlet: { keys: 0.8, pad: 0.35, bass: 1.05, drums: 1, lead: 0, counter: 0, arp: 0.55, tension: 0, strings: 0, crackle: 0.25, lp: 3200, groove: 'drive', comp: 'stab' },
    feedback: { keys: 1, pad: 0.3, bass: 1, drums: 0.8, lead: 1, counter: 0.6, arp: 0, tension: 0, strings: 0.5, crackle: 0.6, lp: 2800, groove: 'lofi', comp: 'lofi' },
    debrief: { keys: 1, pad: 0.35, bass: 1, drums: 0.9, lead: 1, counter: 0.85, arp: 0, tension: 0, strings: 0.8, crackle: 0.6, lp: 3400, groove: 'lofi', comp: 'lofi' },
    boss: { keys: 0, pad: 0.18, bass: 0, drums: 0, lead: 0, counter: 0, arp: 0, tension: 0, strings: 0, crackle: 0.35, lp: 650, groove: 'none', comp: 'none' },
  };
  // Under the ground, between rooms: the band is far above you, the theme echoes, water drips.
  // One hit left: the drone comes up, a heartbeat takes the place of the drums, the bass stays on one note. Still no melody, because you are solving.
  SCENES.last = { keys: 0.52, pad: 0.89, bass: 0.96, drums: 0.82, lead: 0, counter: 0, arp: 0, tension: 1, strings: 0.4, crackle: 0.3, lp: 1150, groove: 'heart', comp: 'hold' };
  SCENES.shaft = { keys: 0.8, pad: 0.65, bass: 0.7, drums: 0.3, lead: 0.8, counter: 0.5, arp: 0, tension: 0, strings: 0.5, crackle: 0.2, lp: 1900, groove: 'half', comp: 'hold', drips: 0.045 };
  // All lamps are out: no band at all, only the dark and one match.
  SCENES.dark = { keys: 0, pad: 0.3, bass: 0, drums: 0, lead: 0, counter: 0, arp: 0, tension: 0.14, strings: 0, crackle: 0.3, lp: 600, groove: 'none', comp: 'none', drips: 0.06 };
  SCENES.home.wind = 1; SCENES.debrief.wind = 0.5; // night air over the campus
  const LAYERS = ['wind', 'keys', 'pad', 'bass', 'drums', 'lead', 'counter', 'arp', 'tension', 'strings', 'crackle'];

  // Drum grooves, one bar of 16ths. X 1.0 · x .75 · o .5 · - .28 · ? ghost (.35, 45% of the time)
  const GROOVES = {
    lofi: [
      { k: 'X......x..X.....', s: '....X.......X..?', h: 'x.o.x.o.x.o.x.o?', oh: '..............?.', sh: 'o-o-o-o-o-o-o-o-' },
      { k: 'X.....x...X..x..', s: '....X..?....X...', h: 'x.o.x.o.x.o?x.o.', oh: '', sh: 'o-o-o-o-o-o-o-o-' },
    ],
    lofiFill: { k: 'X......x..X.....', s: '....X.......X?xX', h: 'x.o.x.o.x.o.x...', oh: '', sh: 'o-o-o-o-o-o-o-o-' },
    soft: [{ k: 'o.........-.....', r: '............-...', sh: '-.-.-.-.-.-.-.-.' }],
    heart: [{ k: 'X.x.....X.o.....', s: '................', h: '-...-...-...-...' }],
    half: [{ k: 'X...............', s: '........x.......', h: '-.-.-.-.-.-.-.-.' }],
    drive: [{ k: 'X...x...X...x...', s: '....X.......X...', h: 'xoxoxoxoxoxoxoxo', oh: '..o...o...o...o.' }],
    driveFill: { k: 'X...x...X...x...', s: '....X.......XxXX', h: 'xoxoxoxoxoxoxoxo', oh: '..o...o.........' },
    none: [{}],
  };
  const VEL = { X: 1, x: 0.75, o: 0.5, '-': 0.28 };
  // Bass, one bar: [step, note, length in 16ths, velocity]. R root · 5 fifth · O octave · A approach to next chord
  const BASS = {
    lofi: [[0, 'R', 5, 0.95], [10, 'R', 3, 0.7], [14, 'A', 2, 0.55]],
    soft: [[0, 'R', 14, 0.75]],
    half: [[0, 'R', 15, 0.8]],
    heart: [[0, 'R', 5, 0.9], [8, 'R', 5, 0.7]],
    drive: [[0, 'R', 1.6, 1], [2, 'R', 1.6, 0.6], [4, 'O', 1.6, 0.8], [6, 'R', 1.6, 0.6], [8, 'R', 1.6, 0.9], [10, '5', 1.6, 0.6], [12, 'O', 1.6, 0.8], [14, 'A', 1.6, 0.7]],
    none: [],
  };
  // Keyboard comping over a 2-bar chord: [step, length in 16ths, velocity]
  const COMP = {
    lofi: [[[0, 10, 0.85], [10, 6, 0.6], [16, 12, 0.75], [28, 4, 0.5]], [[0, 14, 0.85], [14, 2, 0.5], [16, 6, 0.7], [22, 10, 0.65]], [[0, 6, 0.8], [6, 10, 0.62], [18, 14, 0.75]]],
    hold: [[[0, 30, 0.62]]],
    stab: [[[0, 2, 0.8], [6, 2, 0.55], [10, 2, 0.7], [16, 2, 0.8], [22, 2, 0.55], [26, 2, 0.7], [30, 2, 0.5]]],
    none: [[]],
  };
  // The theme. Notes are [step in a 2-bar phrase, scale steps above the chord root, length in 16ths]:
  // 0 root · 2 third · 4 fifth · 6 seventh · 8 ninth; odd numbers are passing tones. Because the theme is written
  // relative to the chord, it re-harmonizes itself in every course and mode.
  const THEME = {
    M: [[2, 4, 2], [4, 6, 2], [6, 8, 6], [14, 7, 2], [16, 6, 4], [20, 4, 7]],
    M2: [[2, 4, 2], [4, 6, 2], [6, 8, 3], [9, 9, 1], [10, 10, 4], [16, 8, 4], [20, 6, 4], [26, 4, 3], [29, 3, 2]],
    CAD: [[2, 8, 2], [4, 7, 2], [6, 6, 3], [10, 4, 2], [12, 3, 2], [14, 2, 2], [16, 1, 3], [20, 4, 10]],
    R: [[8, 4, 2], [10, 6, 2], [12, 7, 6], [22, 6, 2], [24, 4, 6]],
    R2: [[8, 7, 2], [10, 8, 2], [12, 9, 4], [16, 8, 2], [18, 6, 6], [26, 4, 4]],
    CAD2: [[0, 2, 4], [4, 4, 4], [8, 6, 4], [12, 8, 8], [24, 7, 6]],
  };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const mod = (a, n) => ((a % n) + n) % n;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  function settings() {
    const S = M.state && M.state(), s = (S && S.settings) || {};
    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
    return { sound: s.sound !== false, music: s.music !== false, musicVol: num(s.musicVol, 0.6), sfxVol: num(s.sfxVol, 0.8) };
  }
  const has = (id) => !!(M.progress && M.progress.unlocked(id));
  const leadId = () => (M.progress ? M.progress.lead() : 'rhodes');

  // ======================================================================================================
  // Engine: one per AudioContext (the live one, or an OfflineAudioContext for rendering checks).
  // ======================================================================================================
  function Engine(ctx, opt) {
    opt = opt || {};
    const E = { ctx, mood: { scene: 'home', course: 'emch212', ambush: false, intensity: 0 }, streak: 0, chord: [50, 53, 57, 60], onBeat: null };
    const course = () => keyOf(E.mood.course);
    const sceneName = () => (E.mood.scene === 'solve' && E.mood.ambush ? (E.mood.intensity >= 3 ? 'last' : 'ambush') : SCENES[E.mood.scene] ? E.mood.scene : 'home');

    // ---------- buffers ----------
    function noiseBuf(sec, kind) {
      const rate = ctx.sampleRate, len = Math.floor(rate * sec), b = ctx.createBuffer(1, len, rate), d = b.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        else if (kind === 'crackle') { d[i] = (Math.random() < 0.00035 ? w * (0.4 + Math.random() * 0.6) : 0) + w * 0.012; }
        else d[i] = w;
      }
      return b;
    }
    function impulse(sec, decay) {
      const rate = ctx.sampleRate, len = Math.floor(rate * sec), b = ctx.createBuffer(2, len, rate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
      return b;
    }
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const filt = (type, f, q, to) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q != null) x.Q.value = q; if (to) x.connect(to); return x; };
    const osc = (type, f, t) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); return o; };
    const lfo = (f, amt, target) => { const o = ctx.createOscillator(); o.frequency.value = f; const g = gain(amt); o.connect(g); g.connect(target); o.start(); return { o, g }; };

    // ---------- graph ----------
    const master = gain(0.9);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.knee.value = 6; limiter.ratio.value = 8; limiter.attack.value = 0.003; limiter.release.value = 0.2;
    const analyser = ctx.createAnalyser(); analyser.fftSize = 1024; E.analyser = analyser;
    master.connect(limiter); limiter.connect(analyser); analyser.connect(ctx.destination);
    const verb = ctx.createConvolver(); verb.buffer = impulse(2.6, 2.8);
    const verbIn = gain(1); const verbTone = filt('lowpass', 3800, 0.5, master);
    const verbHp = filt('highpass', 220, 0.5, verbTone);
    verbIn.connect(verb); verb.connect(verbHp);

    // music: mix → tape wow (modulated delay) → tone → volume → duck → master (+ reverb send)
    const mix = gain(1);
    const wow = ctx.createDelay(0.05); wow.delayTime.value = 0.012;
    lfo(0.55, 0.0011, wow.delayTime); lfo(5.3, 0.00005, wow.delayTime);
    const lowShelf = filt('lowshelf', 140, null); lowShelf.gain.value = 2;
    const highShelf = filt('highshelf', 9000, null); highShelf.gain.value = -2.5;
    const musicVol = gain(opt.offline ? 0.95 * 0.36 : 0); const duck = gain(1); // offline: default volume
    mix.connect(wow); wow.connect(lowShelf); lowShelf.connect(highShelf); const rock = filt('lowpass', 16000, 0.5); highShelf.connect(rock); rock.connect(musicVol); musicVol.connect(duck); duck.connect(master); // rock: what lies between you and the band
    const musicVerb = gain(0.32, verbIn); duck.connect(musicVerb);
    const dripVerb = gain(2.2, mix); // drips go through the music volume, so the slider and the mute still rule them
    E.musicVol = musicVol; E.duck = duck;

    const L = {};
    LAYERS.forEach((k) => { L[k] = gain(0); });
    // sidechain pump: chords and pads breathe with the kick
    const pump = gain(1, mix);
    const keysLP = filt('lowpass', 2600, 0.6, L.keys); L.keys.connect(pump);
    const keysPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const keysIn = gain(1); if (keysPan) { keysIn.connect(keysPan); keysPan.connect(keysLP); lfo(0.21, 0.32, keysPan.pan); } else keysIn.connect(keysLP);
    const padLP = filt('lowpass', 900, 0.4, L.pad); L.pad.connect(pump); lfo(0.045, 240, padLP.frequency);
    const stringsLP = filt('lowpass', 1900, 0.5, L.strings); L.strings.connect(pump);
    L.bass.connect(mix);
    const bassLP = filt('lowpass', 700, 0.7, L.bass);
    const drumsIn = gain(1);
    const shaper = ctx.createWaveShaper();
    { const n = 1024, c = new Float32Array(n), k = 1.8; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } shaper.curve = c; }
    const drumsLP = filt('lowpass', 12000, 0.5, L.drums); drumsIn.connect(shaper); shaper.connect(drumsLP); L.drums.connect(mix);
    const leadIn = gain(1); const leadTrem = gain(1, L.lead); leadIn.connect(leadTrem); L.lead.connect(mix);
    const trem = lfo(5.2, 0, leadTrem.gain);
    const echo = ctx.createDelay(1); const echoFb = gain(0.36); const echoLP = filt('lowpass', 2400, 0.5); const echoOut = gain(0, L.lead);
    leadIn.connect(echo); echo.connect(echoLP); echoLP.connect(echoFb); echoFb.connect(echo); echoLP.connect(echoOut);
    const counterIn = filt('lowpass', 2600, 0.5, L.counter); L.counter.connect(mix);
    const arpLP = filt('lowpass', 1200, 4, L.arp); L.arp.connect(mix);
    L.tension.connect(mix); L.crackle.connect(mix);
    const leadVerb = gain(0.35, verbIn); L.lead.connect(leadVerb);
    const counterVerb = gain(0.4, verbIn); L.counter.connect(counterVerb);

    // sfx
    const sfxBus = gain(opt.offline ? 1.15 : 0, master); const sfxWet = gain(opt.offline ? 1.15 : 0, verbIn);
    E.sfxBus = sfxBus; E.sfxWet = sfxWet;
    const white = noiseBuf(2, 'white');

    // ---------- continuous voices: pad, tension drone, room tone, vinyl ----------
    const padVoices = [];
    for (let i = 0; i < 4; i++) {
      const g = gain(0.085 - i * 0.01, padLP);
      const a = osc('sawtooth', 220, 0), b = osc('triangle', 220, 0);
      a.detune.value = -7 + i * 2; b.detune.value = 6 - i;
      lfo(0.06 + i * 0.027, 0.02, g.gain);
      a.connect(g); b.connect(g); a.start(); b.start(); padVoices.push([a, b]);
    }
    const tensionF = filt('lowpass', 520, 0.5, L.tension); const tensionTrem = gain(0.55, tensionF); lfo(0.35, 0.4, tensionTrem.gain);
    // The tension drone is heard only in ambushes: its oscillators exist only then (each running oscillator costs CPU even at zero gain).
    let tensionVoices = [], tensionStop = null;
    function tensionOn(on, t) {
      if (on) {
        if (tensionStop) { clearTimeout(tensionStop); tensionStop = null; }
        if (tensionVoices.length) return;
        const r = chord ? bassRoot(chord) : 45;
        tensionVoices = [-12, 1, 6].map((semi) => { const o = osc('sawtooth', mtof(r + semi), t); const g = gain(0.045, tensionTrem); o.connect(g); o.start(t); return { o, g, semi }; });
      } else if (tensionVoices.length && !tensionStop && !opt.offline) {
        tensionStop = setTimeout(() => { tensionStop = null; tensionVoices.forEach((x) => { try { x.o.stop(); x.o.disconnect(); x.g.disconnect(); } catch (e) { /* stopped */ } }); tensionVoices = []; }, 4000); // after the fade-out
      }
    }
    { const air = ctx.createBufferSource(); air.buffer = noiseBuf(5, 'brown'); air.loop = true; const af = filt('lowpass', 380, 0.5); const ag = gain(0.1, L.crackle); air.connect(af); af.connect(ag); air.start(); }
    { const cr = ctx.createBufferSource(); cr.buffer = noiseBuf(6.3, 'crackle'); cr.loop = true; const cf = filt('bandpass', 2600, 0.5); const cg = gain(0.11, L.crackle); cr.connect(cf); cf.connect(cg); cr.start(); }

    { const wd = ctx.createBufferSource(); wd.buffer = noiseBuf(7, 'white'); wd.loop = true; const wf = filt('bandpass', 420, 0.8), wg = gain(0.02, L.wind); wd.connect(wf); wf.connect(wg); lfo(0.07, 170, wf.frequency); lfo(0.11, 0.011, wg.gain); wd.start(); L.wind.connect(mix); }

    E._nodes = { verb, verbIn, padVoices, tension: () => tensionVoices, L, mix, wow };
    // ---------- harmony ----------
    const K = () => course();
    const scale = () => MODES[K().mode];
    const degSemi = (d) => scale()[mod(d, 7)] + 12 * Math.floor(d / 7); // semitones above the tonic
    function chordAt(songBar) {
      const k = K(), sec = mod(songBar, 16) < 8 ? k.A : k.B;
      const deg = sec[Math.floor(mod(songBar, 8) / 2)];
      const rootS = degSemi(deg);
      const iv = (o) => degSemi(deg + o) - rootS; // interval above chord root for a scale-step offset
      return { deg, rootPc: mod(k.root + rootS, 12), iv, ninthOk: iv(8) === 14, maj3: iv(2) === 4 };
    }
    // Rootless 4-note voicing (3 5 7 9, or 3 5 7 8ve when the 9th would clash), closest to the previous one.
    function voiceLead(ch, prev) {
      const ivs = [2, 4, 6, ch.ninthOk ? 8 : 7].map((o) => ch.iv(o));
      const pcs = ivs.map((x) => mod(ch.rootPc + x, 12));
      const opts = pcs.map((pc) => { const r = []; for (let m = 50; m <= 76; m++) if (mod(m, 12) === pc) r.push(m); return r; });
      let best = null, bestS = 1e9;
      const rec = (i, acc) => {
        if (i === 4) {
          const s = acc.slice().sort((a, b) => a - b);
          if (s[3] - s[0] > 14 || s[0] < 52 || s[3] > 76) return;
          for (let j = 1; j < 4; j++) if (s[j] === s[j - 1] || (s[j] - s[j - 1] < 2 && s[j - 1] < 60)) return;
          let sc = prev ? s.reduce((t, n, j) => t + Math.abs(n - prev[j]), 0) : Math.abs(s[0] - 58) * 2;
          sc += Math.abs((s[0] + s[3]) / 2 - 64) * 0.3;
          if (sc < bestS) { bestS = sc; best = s; }
          return;
        }
        opts[i].forEach((m) => { acc.push(m); rec(i + 1, acc); acc.pop(); });
      };
      rec(0, []);
      return best || [55, 59, 62, 65];
    }
    // Chord with root, in the register the sound effects were tuned for (for cn()).
    function sfxChord(ch) {
      const t = [0, 2, 4, 6].map((o) => ch.rootPc + ch.iv(o));
      let base = t[0]; while (base > 55) base -= 12; while (base < 44) base += 12;
      const out = [base];
      for (let i = 1; i < 4; i++) { let n = t[i] + (base - t[0]); while (n <= out[i - 1]) n += 12; while (n - 12 > out[i - 1]) n -= 12; out.push(n); }
      return out;
    }
    function bassRoot(ch) { let m = 36 + ch.rootPc; while (m < 38) m += 12; while (m > 49) m -= 12; return m; }
    // Map a theme phrase onto a chord: MIDI notes in the lead register, avoiding clashes on long notes.
    function phrase(motif, ch, prevLast) {
      const base = 60 + mod(ch.rootPc - 60, 12);
      let notes = motif.map(([st, off, len]) => {
        let o = off;
        const pcIv = mod(ch.iv(o), 12);
        if (pcIv === 1) o -= 1; // never a minor 9th over the root
        else if (pcIv === 5 && ch.maj3 && len >= 3) o -= 1; // no held 4th over a major third
        return { st, m: base + ch.iv(o), len, v: rand(0.72, 0.9) };
      });
      const lo = Math.min(...notes.map((n) => n.m)), hi = Math.max(...notes.map((n) => n.m));
      let shift = 0;
      if (prevLast != null) { const d = notes[0].m - prevLast; if (d > 7) shift = -12; else if (d < -7) shift = 12; }
      if (hi + shift > 86) shift -= 12;
      if (lo + shift < 58) shift += 12;
      notes.forEach((n) => { n.m += shift; });
      return notes;
    }

    // ---------- instruments ----------
    function envGain(t, a, peak, tc, end, rel, to) {
      const g = gain(0, to);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
      if (tc) g.gain.setTargetAtTime(0.0001, t + a, tc);
      if (end != null) g.gain.setTargetAtTime(0.0001, Math.max(end, t + a + 0.01), rel || 0.08);
      return g;
    }
    function stopAll(nodes, at) { nodes.forEach((n) => { n.start(n._t); n.stop(at); }); }
    // electric piano: 1:1 FM body, octave bark and a short tine ping
    function epiano(t, m, dur, vel, out) {
      const f = mtof(m), end = t + dur, stop = end + 0.6;
      const g = envGain(t, 0.004, 0.12 * vel, 0.9 + Math.max(0, 72 - m) * 0.035, end, 0.12, out);
      const car = osc('sine', f, t), md = osc('sine', f, t), mg = gain(0);
      mg.gain.setValueAtTime(f * (0.8 + 1.4 * vel) * (m > 74 ? 0.55 : 1), t); mg.gain.setTargetAtTime(f * 0.15, t, 0.25);
      md.connect(mg); mg.connect(car.frequency); car.connect(g);
      const bark = osc('sine', f * 2, t), bg = envGain(t, 0.003, 0.035 * vel, 0.22, null, null, out); bark.connect(bg);
      const ping = osc('sine', f * 6.98, t), pg = envGain(t, 0.001, 0.014 * vel, 0.03, null, null, out); ping.connect(pg);
      [car, md, bark, ping].forEach((o) => { o._t = t; }); stopAll([car, md, bark, ping], stop);
    }
    let lastLeadF = 0;
    const LEADS = {
      rhodes(t, m, dur, v, out) { epiano(t, m, dur, v * 1.15, out); },
      vibes(t, m, dur, v, out) {
        const f = mtof(m), g = envGain(t, 0.003, 0.13 * v, 1.1, t + dur + 0.25, 0.3, out);
        const a = osc('sine', f, t), b = osc('sine', f * 4, t), bg = envGain(t, 0.002, 0.018 * v, 0.25, null, null, out);
        a.connect(g); b.connect(bg); a._t = b._t = t; stopAll([a, b], t + dur + 1.6);
      },
      glass(t, m, dur, v, out) {
        const f = mtof(m), g = envGain(t, 0.002, 0.1 * v, 0.7, t + dur + 0.2, 0.25, out);
        const c = osc('sine', f, t), md = osc('sine', f * 3.5, t), mg = gain(0);
        mg.gain.setValueAtTime(f * 1.6, t); mg.gain.setTargetAtTime(f * 0.1, t, 0.35);
        md.connect(mg); mg.connect(c.frequency); c.connect(g);
        const o2 = osc('sine', f * 2, t), g2 = envGain(t, 0.002, 0.02 * v, 0.4, null, null, out); o2.connect(g2);
        c._t = md._t = o2._t = t; stopAll([c, md, o2], t + dur + 1.4);
      },
      analog(t, m, dur, v, out) {
        const f = mtof(m), end = t + dur;
        const lp = filt('lowpass', 900, 3); lp.frequency.setValueAtTime(700 + 2600 * v, t); lp.frequency.setTargetAtTime(1100, t, 0.18);
        const g = gain(0, out); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075 * v, t + 0.012); g.gain.setTargetAtTime(0.055 * v, t + 0.012, 0.2); g.gain.setTargetAtTime(0.0001, end, 0.07);
        lp.connect(g);
        const from = lastLeadF && Math.abs(Math.log2(lastLeadF / f)) < 1 ? lastLeadF : f;
        [-7, 7].forEach((dt) => { const o = osc('sawtooth', from, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045); o.detune.value = dt; o.connect(lp); o._t = t; stopAll([o], end + 0.5); });
        const sq = osc('square', from / 2, t); sq.frequency.exponentialRampToValueAtTime(f / 2, t + 0.045); const sg = gain(0.3); sq.connect(sg); sg.connect(lp); sq._t = t; stopAll([sq], end + 0.5);
      },
      celesta(t, m, dur, v, out) {
        const f = mtof(m + 12), g = envGain(t, 0.002, 0.09 * v, 0.5, t + dur, 0.2, out);
        const a = osc('sine', f, t), b = osc('sine', f * 2, t), c = osc('triangle', f * 4, t), bg = envGain(t, 0.002, 0.015 * v, 0.15, null, null, out);
        a.connect(g); b.connect(bg); c.connect(bg); a._t = b._t = c._t = t; stopAll([a, b, c], t + dur + 1.2);
      },
    };
    function lead(t, m, dur, v) { const id = leadId(); (LEADS[id] || LEADS.rhodes)(t, m, dur, v, leadIn); lastLeadF = mtof(m); }
    function soft(t, m, dur, v, out) { // counter-melody: breathy sine + triangle
      const f = mtof(m), g = gain(0, out);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * v, t + 0.06); g.gain.setTargetAtTime(0.04 * v, t + 0.06, 0.5); g.gain.setTargetAtTime(0.0001, t + dur, 0.18);
      const a = osc('sine', f, t), b = osc('triangle', f, t), bg = gain(0.35); a.connect(g); b.connect(bg); bg.connect(g);
      a._t = b._t = t; stopAll([a, b], t + dur + 1);
    }
    function bassNote(t, m, dur, v) {
      const f = mtof(m), end = t + dur;
      const g = gain(0, bassLP); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.17 * v, t + 0.008); g.gain.setTargetAtTime(0.12 * v, t + 0.01, 0.25); g.gain.setTargetAtTime(0.0001, end, 0.05);
      const a = osc('sine', f, t), b = osc('triangle', f * 2, t), bg = gain(0.45); a.connect(g); b.connect(bg); bg.connect(g);
      a._t = b._t = t; stopAll([a, b], end + 0.4);
    }
    function noiseHit(t, dur, o, out) {
      const src = ctx.createBufferSource(); src.buffer = white;
      const f = filt(o.type || 'bandpass', o.f || 1000, o.q || 1);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.a || 0.002) + dur);
      const g = gain(0, out); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.a || 0.002)); g.gain.setTargetAtTime(0.0001, t + (o.a || 0.002), dur / 3);
      src.connect(f); f.connect(g); src.start(t, Math.random() * 1.5); src.stop(t + (o.a || 0.002) + dur * 2.5);
      return g;
    }
    function pumpAt(t, depth) { pump.gain.setTargetAtTime(1 - depth, t, 0.006); pump.gain.setTargetAtTime(1, t + 0.035, 0.09); }
    const DR = {
      k(t, v) {
        const o = osc('sine', 150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
        const g = gain(0, drumsIn); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        o.connect(g); o.start(t); o.stop(t + 0.45);
        noiseHit(t, 0.006, { f: 2600, q: 0.8, gain: 0.12 * v }, drumsIn);
        pumpAt(t, 0.32 * v * E.cur.drums);
      },
      s(t, v) {
        const n = noiseHit(t, 0.16, { f: 1900, q: 0.6, gain: 0.3 * v }, drumsIn);
        const sv = gain(0.25, verbIn); n.connect(sv);
        const o = osc('triangle', 195, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.08);
        const g = envGain(t, 0.001, 0.22 * v, 0.03, null, null, drumsIn); o.connect(g); o.start(t); o.stop(t + 0.25);
      },
      r(t, v) { const o = osc('sine', 1650, t); const g = envGain(t, 0.001, 0.1 * v, 0.008, null, null, drumsIn); o.connect(g); o.start(t); o.stop(t + 0.08); noiseHit(t, 0.02, { f: 3000, q: 1.5, gain: 0.05 * v }, drumsIn); },
      h(t, v) { noiseHit(t, 0.045, { type: 'highpass', f: 6500, q: 0.7, gain: 0.2 * v }, drumsIn); },
      oh(t, v) { noiseHit(t, 0.24, { type: 'highpass', f: 6200, q: 0.7, gain: 0.12 * v }, drumsIn); },
      sh(t, v) { noiseHit(t, 0.05, { f: 5600, q: 1.3, a: 0.012, gain: 0.13 * v }, drumsIn); },
      crash(t, v) { const n = noiseHit(t, 1.3, { type: 'highpass', f: 4800, q: 0.5, a: 0.004, gain: 0.07 * v }, drumsIn); const sv = gain(0.4, verbIn); n.connect(sv); },
    };

    // ---------- arrangement state ----------
    E.cur = Object.assign({}, SCENES.home);
    E.curName = 'home';
    let pending = true, step = 0, nextT = 0, stepDur = 60 / 88 / 4, formStart = 0, voicing = null, chord = null, nextChord = null;
    let leadNotes = [], counterNotes = [], compPat = [], lastLeadNote = null, lastCounter = 66;
    let tc = 0.6;

    function targetScene() {
      const name = sceneName(), s = Object.assign({}, SCENES[name]);
      if (!has('counter')) s.counter = 0;
      if (!has('strings')) s.strings = 0;
      return { name, s };
    }
    function applyScene(t, fast) {
      const { name, s } = targetScene();
      const enteringGauntlet = name === 'gauntlet' && E.curName !== 'gauntlet';
      E.cur = s; E.curName = name;
      const k = fast || enteringGauntlet ? 0.06 : tc;
      const lamps = E.mood.lamps == null ? 1 : E.mood.lamps, thin = { drums: 0.45 + 0.55 * lamps, strings: lamps, counter: lamps }; // as your lamps go out, the band thins
      LAYERS.forEach((l) => L[l].gain.setTargetAtTime((s[l] || 0) * (thin[l] == null ? 1 : thin[l]), t, k));
      { const d = (E.mood.depth || 0) * (name === 'gauntlet' || name === 'ambush' || name === 'last' ? 0.45 : 1); rock.frequency.setTargetAtTime(Math.min(16000, 16000 * Math.pow(0.042, d) * Math.pow(2, 1.3 * (E.mood.glow || 0))), t, fast ? 0.05 : E.mood.glow < 0 ? 0.12 : 0.6); musicVerb.gain.setTargetAtTime(0.32 + 0.42 * d, t, fast ? 0.05 : 0.7); } // deeper is darker and wider
      tensionOn(s.tension > 0.01 && !E.silent, t); // no drone while music is muted
      keysLP.frequency.setTargetAtTime(s.lp, t, k);
      const inten = E.mood.intensity || 0;
      arpLP.frequency.setTargetAtTime(name === 'gauntlet' ? 1500 + 1700 * inten : 1200, t, 0.3);
      bassLP.frequency.setTargetAtTime(name === 'gauntlet' ? 1100 : 700, t, 0.3);
      const id = leadId();
      trem.g.gain.setTargetAtTime(id === 'vibes' ? 0.28 : 0, t, 0.1);
      echoOut.gain.setTargetAtTime(has('echo') ? 0.42 : 0, t, 0.2);
      echo.delayTime.setValueAtTime(stepDur * 3, t);
    }
    E.setMood = function (m, instant) {
      const prev = E.mood;
      E.mood = { scene: m.scene || 'home', course: m.course || prev.course, ambush: !!m.ambush, intensity: m.intensity || 0, depth: Math.max(0, Math.min(1, m.depth || 0)), glow: m.glow || 0, lamps: m.lamps == null ? 1 : m.lamps, fire: m.fire || 0 };
      if (E.mood.course !== prev.course) E.courseChanged = true;
      pending = true;
      if (instant) applyScene(ctx.currentTime, true);
    };
    E.refresh = function () { pending = true; };

    function newChord(songBar, t) {
      chord = chordAt(songBar);
      nextChord = chordAt(songBar + 2);
      const first = !voicing;
      voicing = voiceLead(chord, voicing);
      E.chord = sfxChord(chord);
      padVoices.forEach((pv, i) => pv.forEach((o) => (first ? o.frequency.setValueAtTime(mtof(voicing[i]), t) : o.frequency.setTargetAtTime(mtof(voicing[i]), t, 0.12))));
      const r = bassRoot(chord);
      tensionVoices.forEach((x) => x.o.frequency.setTargetAtTime(mtof(r + x.semi), t, 0.3));
      compPat = pick(COMP[E.cur.comp] || COMP.none);
      // theme
      const sb = mod(songBar, 16), seg = Math.floor(mod(sb, 8) / 2), pass = Math.floor((songBar) / 16) % 4, inA = sb < 8;
      let motif = inA ? (pass % 2 ? [THEME.M, THEME.M2, THEME.M, THEME.CAD] : [THEME.M, THEME.M, THEME.M2, THEME.CAD])[seg] : [THEME.R, THEME.R2, THEME.R, THEME.CAD2][seg];
      E.breakdown = pass === 2 && inA;
      leadNotes = phrase(motif, chord, lastLeadNote);
      lastLeadNote = leadNotes[leadNotes.length - 1].m;
      // grace notes on some long notes
      const inScale = (m) => scale().includes(mod(m - K().root, 12));
      leadNotes = leadNotes.flatMap((n) => (n.len >= 4 && n.st >= 1 && Math.random() < 0.22 ? [{ st: n.st - 0.25, m: inScale(n.m - 1) ? n.m - 1 : n.m - 2, len: 0.25, v: n.v * 0.55 }, n] : [n]));
      // counter-melody: guide tones (3rd, then 7th), nearest to the previous one
      const g3 = 60 + mod(chord.rootPc + chord.iv(2) - 60, 12), g7 = 60 + mod(chord.rootPc + chord.iv(6) - 60, 12);
      const near = (m) => { let best = m; [-12, 0, 12].forEach((d) => { if (Math.abs(m + d - lastCounter) < Math.abs(best - lastCounter) && m + d >= 62 && m + d <= 77) best = m + d; }); return best; };
      const c1 = near(g3); lastCounter = c1; const c2 = near(g7); lastCounter = c2;
      counterNotes = [{ st: 0, m: c1, len: 14 }, { st: 16, m: c2, len: 14 }];
      E.counterOn = !inA || pass >= 2;
      // strings swell
      if (E.cur.strings > 0.01 && !E.silent) voicing.slice(1).forEach((m, i) => {
        const f = mtof(m + 12), dur = stepDur * 31;
        const g = gain(0, stringsLP); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.7); g.gain.setTargetAtTime(0.0001, t + dur - 0.3, 0.35);
        [-9, 8].forEach((dt) => { const o = osc('sawtooth', f, t); o.detune.value = dt + i; o.connect(g); o._t = t; stopAll([o], t + dur + 1.5); });
      });
    }

    // One drop of water somewhere in the shaft: a falling blip, almost all echo.
    function drip(t) {
      const f = mtof(pick(voicing || [62, 65, 69, 72]) + 24) * rand(0.98, 1.02), o = osc('sine', f * 1.5, t), g = envGain(t, 0.002, rand(0.012, 0.035), 0.035, null, null, null), p = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1);
      if (p.pan) p.pan.value = rand(-0.8, 0.8); o.frequency.exponentialRampToValueAtTime(f, t + 0.035); o.connect(g); g.connect(p); const wet = gain(0.9), dry = gain(0.25); p.connect(wet); p.connect(dry); wet.connect(dripVerb); dry.connect(mix); o._t = t; stopAll([o], t + 0.4);
    }
    function playRow(row, pos, fn, t, extra) {
      if (!row) return;
      const c = row[pos]; if (!c || c === '.') return;
      if (c === '?') { if (Math.random() < 0.45) fn(t + rand(-0.004, 0.006), 0.35 * (extra || 1)); return; }
      fn(t + (fn === DR.k ? 0 : rand(-0.004, 0.005)), (VEL[c] || 0.5) * rand(0.88, 1.04) * (extra || 1));
    }

    function scheduleStep(s, t) {
      const pos = s % 16, bar = Math.floor(s / 16);
      if (pos === 0) {
        stepDur = 60 / K().bpm / 4;
        if (E.courseChanged) { E.courseChanged = false; formStart = bar; chord = null; lastLeadNote = null; }
      }
      if (pos % 4 === 0) {
        if (pending) { pending = false; applyScene(t); }
        if (E.onBeat && !opt.offline) { const d = Math.max(0, (t - ctx.currentTime) * 1000); const b = pos / 4; setTimeout(() => E.onBeat && E.onBeat(b, bar), d); }
      }
      const songBar = bar - formStart;
      if (pos === 0 && (mod(songBar, 2) === 0 || !chord)) newChord(songBar - mod(songBar, 2), t);
      if (E.silent) return; // music muted: keep time and harmony for the effects, build no notes (saves CPU)
      const segPos = mod(songBar, 2) * 16 + pos;
      const tt = pos % 2 === 1 ? t + K().swing * stepDur * (E.curName === 'gauntlet' ? 0.3 : 1) : t;
      const cur = E.cur, name = E.curName, inten = E.mood.intensity || 0;

      if (cur.drips && Math.random() < cur.drips) drip(tt);
      if (E.mood.fire && Math.random() < 0.42) for (let i = 0, n = Math.random() < 0.2 ? 3 : 1; i < n; i++) noise(tt + rand(0, 0.11), rand(0.004, 0.016), { f: rand(900, 4200), q: rand(1.2, 4), gain: rand(0.02, 0.075), wet: 0.15, pan: rand(-0.35, 0.35) }); // wood that burns
      // drums
      if (cur.drums > 0.01 && cur.groove !== 'none') {
        let pat;
        const lastBar = mod(songBar, 8) === 7;
        if (cur.groove === 'lofi') pat = lastBar ? GROOVES.lofiFill : GROOVES.lofi[mod(songBar, 2)];
        else if (cur.groove === 'drive') pat = inten >= 2 && mod(songBar, 4) === 3 ? GROOVES.driveFill : GROOVES.drive[0];
        else pat = (GROOVES[cur.groove] || GROOVES.none)[0];
        playRow(pat.k, pos, DR.k, tt); playRow(pat.s, pos, DR.s, tt); playRow(pat.r, pos, DR.r, tt); playRow(pat.h, pos, DR.h, tt);
        if (cur.groove !== 'drive' || inten >= 1) playRow(pat.oh, pos, DR.oh, tt);
        if (cur.groove !== 'lofi' || has('shaker')) playRow(pat.sh, pos, DR.sh, tt, cur.groove === 'lofi' ? 0.8 : 1);
        if (pos === 0 && mod(songBar, 8) === 0 && (name === 'gauntlet' || name === 'debrief') && bar > 0) DR.crash(t, 0.8);
        if (name === 'gauntlet' && inten >= 2 && pos === 0 && mod(songBar, 4) === 3) noiseHit(t, stepDur * 16, { f: 400, to: 6000, q: 1.2, a: stepDur * 14, gain: 0.05 }, mix);
      }
      // bass
      if (cur.bass > 0.01) (BASS[cur.groove] || []).forEach(([st, n, len, v]) => {
        if (st !== pos) return;
        const r = bassRoot(chord);
        let m = n === 'R' ? r : n === '5' ? r + 7 : n === 'O' ? r + 12 : null;
        if (n === 'A') m = mod(songBar, 2) === 1 ? bassRoot(nextChord) - 1 : r + 7;
        if (m > 52) m -= 12;
        bassNote(tt, m, len * stepDur * 0.95, v * rand(0.9, 1));
      });
      // keys
      if (cur.keys > 0.01) compPat.forEach(([st, len, v]) => {
        if (st !== segPos) return;
        const vv = v * rand(0.85, 1.02);
        voicing.forEach((m, i) => epiano(tt + i * rand(0.006, 0.012), m, len * stepDur * 0.96, vv * (i === 3 ? 0.9 : 1), keysIn));
      });
      // theme
      if (cur.lead > 0.01 && !E.breakdown) leadNotes.forEach((n) => {
        const st = Math.floor(n.st), frac = n.st - st;
        if (st !== segPos) return;
        lead(tt + frac * stepDur + rand(-0.006, 0.008), n.m, Math.max(0.06, n.len * stepDur * 0.92), n.v);
      });
      // counter-melody
      if (cur.counter > 0.01 && (E.counterOn || E.breakdown)) counterNotes.forEach((n) => { if (n.st === segPos) soft(tt, n.m, n.len * stepDur, 0.9, counterIn); });
      // gauntlet arpeggio
      if (cur.arp > 0.01 && (inten >= 1 || pos % 2 === 0)) {
        const tones = voicing.concat(voicing.map((m) => m + 12));
        const seq = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 2, 3];
        const m = tones[seq[pos]] + (inten >= 2 && mod(songBar, 2) === 1 ? 12 : 0);
        const f = mtof(m), g = envGain(tt, 0.002, (pos % 4 === 0 ? 0.075 : 0.05), 0.05, tt + stepDur * 0.8, 0.03, arpLP);
        const a = osc('sawtooth', f, tt), b = osc('square', f * 1.002, tt), bg = gain(0.4); a.connect(g); b.connect(bg); bg.connect(g);
        a._t = b._t = tt; stopAll([a, b], tt + stepDur + 0.2);
      }
    }

    E.start = function (t0) { nextT = t0; step = 0; formStart = 0; chord = null; pending = true; };
    E.schedule = function (until) {
      if (nextT < ctx.currentTime - 0.05) nextT = ctx.currentTime + 0.05; // resumed after a pause: don't play catch-up
      while (nextT < until) { scheduleStep(step, nextT); nextT += stepDur; step++; }
    };
    // next point on the 16th grid at or after `after`, on a multiple of `div` 16ths
    E.grid = function (div, after) {
      div = div || 1; after = after == null ? ctx.currentTime + 0.012 : after;
      let j = Math.floor((nextT - after) / stepDur), t = nextT - j * stepDur, idx = step - j;
      while (mod(idx, div) !== 0) { t += stepDur; idx++; }
      return t;
    };
    E.stepDur = () => stepDur;
    E.audible = () => E.cur.drums > 0.01;

    // ---------- effects ----------
    function route(node, o) {
      let n = node;
      if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; n.connect(p); n = p; }
      n.connect(o.out || sfxBus);
      if (o.wet && !o.out) { const w = gain(o.wet); n.connect(w); w.connect(sfxWet); }
    }
    function env(g, t, a, peak, d) { g.gain.value = 0; /* a source can start a sample before its envelope: at full volume that was a click */ g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    function voice(f, t, dur, o) {
      o = o || {};
      const a = o.a || 0.004;
      const car = ctx.createOscillator(); car.type = o.type || 'sine'; car.frequency.setValueAtTime(f, t);
      if (o.to) car.frequency.exponentialRampToValueAtTime(o.to, t + a + dur);
      if (o.detune) car.detune.value = o.detune;
      if (o.fm) {
        const md = ctx.createOscillator(); md.frequency.value = f * o.fm;
        const mg = ctx.createGain(); mg.gain.setValueAtTime(f * (o.idx || 1), t); mg.gain.exponentialRampToValueAtTime(f * 0.01, t + Math.min(dur, 0.6));
        md.connect(mg); mg.connect(car.frequency); md.start(t); md.stop(t + a + dur + 0.05);
      }
      const g = ctx.createGain(); env(g, t, a, o.gain || 0.1, dur);
      let src = car;
      if (o.lp) { const lp = filt('lowpass', o.lp, null); car.connect(lp); src = lp; }
      src.connect(g); route(g, o);
      car.start(t); car.stop(t + a + dur + 0.05);
    }
    function noise(t, dur, o) {
      o = o || {};
      const src = ctx.createBufferSource(); src.buffer = white; src.loop = true;
      const f = filt(o.type || 'bandpass', o.f || 1000, o.q || 1); f.frequency.setValueAtTime(o.f || 1000, t);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.a || 0.003) + dur);
      const g = ctx.createGain(); env(g, t, o.a || 0.003, o.gain || 0.05, dur);
      src.connect(f); f.connect(g); route(g, o);
      src.start(t, Math.random()); src.stop(t + (o.a || 0.003) + dur + 0.05);
    }
    const cn = (i, oct) => { const c = E.chord; return mtof(c[mod(i, 4)] + 12 * ((oct || 0) + Math.floor(i / 4))); };
    const sn = (k, oct) => { const kk = K(), sc = MODES[kk.mode]; return mtof(kk.root + sc[mod(k, 7)] + 12 * ((oct || 0) + Math.floor(k / 7))); };
    function thump(t, g) { voice(130, t, 0.45, { to: 40, gain: g || 0.3 }); noise(t, 0.06, { type: 'lowpass', f: 900, gain: (g || 0.3) * 0.35 }); }
    function duckMusic(level, hold, t) {
      const now = t || ctx.currentTime;
      duck.gain.cancelScheduledValues(now); duck.gain.setTargetAtTime(level, now, 0.05); duck.gain.setTargetAtTime(1, now + hold, 0.7);
    }
    const clampI = (i) => Math.max(0, Math.min(7, i | 0));
    const SFX = {
      ui(t) { noise(t, 0.02, { f: 2600, q: 1.4, gain: 0.035 }); voice(cn(3, 2), t, 0.05, { type: 'triangle', gain: 0.018, detune: rand(-8, 8) }); },
      select(t, k) { voice(sn((+k || 0) * 2, 2), t, 0.16, { type: 'triangle', gain: 0.05, lp: 3200, wet: 0.25 }); noise(t, 0.015, { f: 3000, q: 2, gain: 0.025 }); },
      chip(t, n) {
        n = Math.max(1, Math.min(3, n || 1));
        for (let i = 0; i < n; i++) {
          const tm = t + i * 0.065;
          noise(tm, 0.03, { f: rand(2800, 3600), q: 6, gain: 0.11, pan: rand(-0.15, 0.15) });
          voice(rand(1750, 1950) + i * 140, tm, 0.045, { type: 'triangle', gain: 0.035 });
          voice(380 + i * 30, tm, 0.06, { gain: 0.05 });
        }
      },
      submit(t) { noise(t, 0.14, { f: 450, to: 2600, q: 1.1, a: 0.1, gain: 0.05 }); },
      // wins climb the chord as the streak grows
      win(t, chips) {
        const n = chips >= 2 ? 4 : 3, b = Math.min(E.streak, 6);
        for (let i = 0; i < n; i++) voice(cn(b + i, 2), t + i * 0.07, 0.9, { fm: 2, idx: 0.5, gain: 0.095, wet: 0.35, pan: -0.3 + i * 0.2 });
      },
      win3(t) {
        const b = Math.min(E.streak, 6);
        for (let i = 0; i < 6; i++) voice(cn(b + i, 2), t + i * 0.055, 1.1, { fm: 2, idx: 0.6, gain: 0.07, wet: 0.45, pan: -0.45 + i * 0.18 });
        voice(cn(b, 4), t + 0.34, 1.6, { fm: 3, idx: 0.3, gain: 0.035, wet: 0.6 });
        noise(t + 0.05, 0.7, { type: 'highpass', f: 6500, a: 0.15, gain: 0.025, wet: 0.5 });
        voice(cn(0, -1), t, 0.6, { gain: 0.12 });
        duckMusic(0.55, 0.9, t);
      },
      lose(t) {
        voice(cn(2, 1), t, 0.4, { type: 'triangle', lp: 1300, gain: 0.07, wet: 0.2 });
        voice(cn(1, 1), t + 0.15, 0.55, { type: 'triangle', lp: 1100, gain: 0.065, wet: 0.2 });
      },
      lose3(t) {
        thump(t, 0.2);
        noise(t, 0.45, { type: 'lowpass', f: 650, gain: 0.06 });
        voice(cn(0, -1), t, 1.1, { type: 'sawtooth', lp: 420, gain: 0.07 });
        voice(cn(0, -1) * Math.pow(2, 1 / 12), t + 0.02, 1.1, { type: 'sawtooth', lp: 420, gain: 0.06 });
        voice(cn(2, 1), t + 0.2, 0.7, { type: 'triangle', lp: 900, gain: 0.05, wet: 0.3 });
        duckMusic(0.35, 1.2, t);
      },
      reveal(t) { voice(cn(2, 2), t, 0.7, { fm: 2, idx: 0.4, gain: 0.05, wet: 0.5 }); voice(cn(3, 2), t + 0.09, 0.9, { fm: 2, idx: 0.4, gain: 0.05, wet: 0.5 }); },
      spawn(t) {
        noise(t, 0.05, { f: 220, to: 1900, q: 2.2, a: 1.0, gain: 0.12 });
        thump(t + 1.02, 0.42);
        const r = E.chord[0];
        [-12, -11, -6].forEach((s, i) => voice(mtof(r + s), t + 1.0, 2.4, { type: 'sawtooth', lp: 520, a: 0.02, gain: 0.06 - i * 0.01 }));
        voice(mtof(r + 30), t + 1.04, 2.2, { fm: 1.41, idx: 1.2, gain: 0.04, wet: 0.7 });
        duckMusic(0.2, 3, t);
      },
      defeat(t) {
        noise(t, 1.0, { type: 'highpass', f: 5500, a: 0.2, gain: 0.03, wet: 0.6 });
        for (let i = 0; i < 9; i++) voice(cn(i, 1), t + i * 0.055, 1.2, { fm: 2, idx: 0.5, gain: 0.06, wet: 0.45, pan: -0.5 + i * 0.12 });
        for (let i = 0; i < 4; i++) voice(cn(i, 1), t + 0.5, 2.6, { type: 'triangle', a: 0.35, lp: 2400, gain: 0.045, wet: 0.5 });
        voice(cn(0, -1), t + 0.5, 1.4, { gain: 0.1 });
        duckMusic(0.3, 2.4, t);
      },
      wound(t) { voice(cn(0, 2) * 1.414, t, 0.8, { fm: 1.41, idx: 1.4, gain: 0.06, wet: 0.4 }); noise(t, 0.08, { f: 1800, q: 3, gain: 0.06 }); },
      gauntlet(t) {
        thump(t, 0.24); thump(t + stepDur * 2, 0.18);
        noise(t - stepDur * 4 > ctx.currentTime ? t - stepDur * 4 : t, stepDur * 4, { f: 500, to: 5200, q: 1.4, a: stepDur * 3.5, gain: 0.05 });
        voice(cn(0, 1), t, 0.55, { type: 'sawtooth', to: cn(0, 2), lp: 1800, a: 0.1, gain: 0.04, wet: 0.3 });
        for (let i = 0; i < 4; i++) voice(cn(i, 2), t + i * stepDur, 0.25, { type: 'square', lp: 2600, gain: 0.03, pan: -0.3 + i * 0.2 });
      },
      gsweep(t) { SFX.win3(t); for (let i = 0; i < 8; i++) voice(cn(i, 2), t + 0.4 + i * stepDur * 0.5, 0.5, { fm: 2, idx: 0.4, gain: 0.04, wet: 0.5, pan: -0.5 + i * 0.14 }); },
      pip(t, k) { voice(cn(+k || 0, 2), t, 0.35, { fm: 2, idx: 0.4, gain: 0.05, wet: 0.3 }); },
      start(t) {
        noise(t, 0.12, { f: 300, to: 2200, q: 1, a: 0.45, gain: 0.05 });
        for (let i = 0; i < 4; i++) voice(cn(i, 1), t + 0.42 + i * 0.045, 1.4, { fm: 2, idx: 0.4, gain: 0.055, wet: 0.45, pan: -0.3 + i * 0.2 });
      },
      debrief(t) {
        for (let i = 0; i < 5; i++) voice(cn(i, 1), t + i * 0.12, 1.8, { fm: 2, idx: 0.45, gain: 0.055, wet: 0.5, pan: -0.4 + i * 0.2 });
        voice(cn(0, -1), t, 1.6, { gain: 0.09 });
      },
      // debrief ledger: each line one step higher up the scale
      tally(t, k) { voice(sn((+k || 0) + 4, 2), t, 0.32, { fm: 2, idx: 0.45, gain: 0.055, wet: 0.3, pan: -0.25 + ((+k || 0) % 5) * 0.12 }); noise(t, 0.02, { f: 4200, q: 3, gain: 0.03 }); },
      total(t) { for (let i = 0; i < 4; i++) voice(cn(i, 2), t + i * 0.03, 0.9, { fm: 2, idx: 0.5, gain: 0.05, wet: 0.45, pan: -0.3 + i * 0.2 }); voice(cn(0, 0), t, 0.5, { gain: 0.08 }); },
      feat(t) { voice(cn(0, 3), t, 1.2, { fm: 3.5, idx: 0.7, gain: 0.05, wet: 0.6 }); voice(cn(2, 3), t + 0.12, 1.4, { fm: 3.5, idx: 0.7, gain: 0.045, wet: 0.6 }); noise(t, 0.5, { type: 'highpass', f: 7000, a: 0.08, gain: 0.02, wet: 0.5 }); },
      rankup(t) {
        noise(t, 0.6, { f: 300, to: 6000, q: 1.2, a: 0.55, gain: 0.05 });
        const t1 = t + 0.6;
        thump(t1, 0.35);
        for (let i = 0; i < 9; i++) voice(cn(i, 1), t1 + i * 0.045, 1.6, { fm: 2, idx: 0.55, gain: 0.06, wet: 0.5, pan: -0.5 + i * 0.12 });
        for (let i = 0; i < 4; i++) voice(cn(i, 1), t1 + 0.4, 2.8, { type: 'triangle', a: 0.3, lp: 3000, gain: 0.045, wet: 0.55 });
        voice(cn(0, 4), t1 + 0.42, 2.2, { fm: 3, idx: 0.3, gain: 0.03, wet: 0.7 });
        noise(t1, 1.4, { type: 'highpass', f: 6000, a: 0.25, gain: 0.03, wet: 0.6 });
        duckMusic(0.35, 2.2, t1);
      },
      unlock(t) { for (let i = 0; i < 3; i++) voice(cn(i * 2, 2), t + i * 0.1, 1.6, { fm: 2.5, idx: 0.6, gain: 0.05, wet: 0.6 }); },
      preview(t, id) {
        const ch = chord || chordAt(0);
        const fn = LEADS[id] || LEADS.rhodes; const sd = stepDur;
        [[0, 4, 2], [2, 6, 2], [4, 8, 6]].forEach(([st, off, len]) => fn(t + st * sd, 60 + mod(ch.rootPc - 60, 12) + ch.iv(off), len * sd, 0.85, sfxBus));
      },
      // a doorway answers your lantern; a line of the solution lights
      hover(t, i) { voice(cn(clampI(i), 1), t, 0.7, { type: 'triangle', a: 0.03, lp: 1500, gain: 0.014, wet: 0.7 }); },
      line(t, i) { voice(cn(clampI(i), 1), t, 1.1, { fm: 2, idx: 0.5, gain: 0.06, wet: 0.45, pan: -0.2 + 0.1 * clampI(i) }); if (!i) voice(cn(0, 0), t, 1.4, { type: 'triangle', lp: 900, gain: 0.05, wet: 0.3 }); },
      // the campus bell, once, as you leave the surface
      toll(t) { const f = cn(0, 0); [[0.5, 0.05, 5], [1, 0.07, 4], [1.19, 0.035, 3], [1.5, 0.03, 2.6], [2, 0.04, 2.2], [2.74, 0.02, 1.4], [3.76, 0.012, 0.9]].forEach(([q, v, d]) => voice(f * q, t, d, { gain: v, a: 0.003, wet: 0.7 })); noise(t, 0.05, { f: 2400, q: 1.2, gain: 0.03, wet: 0.5 }); noise(t + 0.5, 0.9, { f: 320, to: 1300, q: 0.7, a: 0.4, gain: 0.03, wet: 0.4 }); },
      // a Warden falls and a beacon catches: the bell again, and the chord opens upward
      beacon(t) { SFX.toll(t); for (let i = 0; i < 8; i++) voice(cn(i, 1), t + 0.25 + i * 0.09, 2.2, { fm: 2, idx: 0.5, gain: 0.05, wet: 0.6, pan: -0.5 + i * 0.14 }); for (let i = 0; i < 4; i++) voice(cn(i, 1), t + 0.95, 3.4, { type: 'triangle', a: 0.6, lp: 2600, gain: 0.04, wet: 0.6 }); duckMusic(0.4, 2, t); },
      // a drop down the shaft: air rising past you, then the ground
      fall(t) { noise(t, 0.75, { f: 260, to: 1500, q: 0.7, a: 0.32, gain: 0.045, wet: 0.3 }); voice(cn(0, 1), t, 0.8, { to: cn(0, -1), type: 'triangle', lp: 900, gain: 0.05, wet: 0.35 }); thump(t + 0.72, 0.16); },
      // the rope runs: air rising past you, a wheel turning far above, and the ground. s: how long
      drop(t, s) { const d = Math.max(0.8, +s || 2); noise(t + 0.1, d, { f: 210, to: 1700, q: 0.6, a: d * 0.85, gain: 0.06, wet: 0.35 }); voice(cn(0, 1), t + 0.12, d, { to: cn(0, -1), type: 'triangle', lp: 800, a: 0.2, gain: 0.045, wet: 0.4 }); for (let i = 0; i < 7; i++) noise(t + 0.12 + d * Math.pow(i / 7, 0.72), 0.03, { f: 1500 - i * 90, q: 5, gain: 0.03, wet: 0.5, pan: i % 2 ? 0.25 : -0.25 }); thump(t + d + 0.02, 0.15); },
      // and up again: the air gets lighter
      climb(t, s) { const d = Math.max(0.8, +s || 2); noise(t, d, { f: 900, to: 2600, q: 0.6, a: d * 0.4, gain: 0.035, wet: 0.45 }); voice(cn(0, 0), t, d + 0.6, { to: cn(0, 1), type: 'triangle', lp: 1100, a: d * 0.5, gain: 0.05, wet: 0.5 }); },
      // three steps on stone, away from you
      steps(t) { for (let i = 0; i < 3; i++) { const q = t + 0.02 + i * 0.21, g = 0.5 - i * 0.11; noise(q, 0.07, { type: 'lowpass', f: 420 - i * 50, gain: g, wet: 0.35, pan: i % 2 ? 0.14 : -0.14 }); noise(q + 0.02, 0.035, { f: 1900, q: 1.4, gain: g * 0.22, wet: 0.5, pan: i % 2 ? 0.14 : -0.14 }); } },
      // one drop on still water
      drop1(t) { const f = cn(2, 3); voice(f * 1.6, t, 0.09, { to: f, gain: 0.05, wet: 0.9 }); voice(f, t + 0.05, 0.9, { gain: 0.022, wet: 0.9 }); },
      spark(t) { noise(t, 0.6, { type: 'highpass', f: 5200, a: 0.35, gain: 0.02, wet: 0.6 }); voice(cn(2, 2), t + 0.02, 0.7, { to: cn(2, 3), a: 0.3, gain: 0.02, wet: 0.6 }); },
      // a lamp goes out: a breath, and a dull glass note
      // the room holds its breath between the bet and the verdict: s is how long
      hold(t, s) { const d = Math.max(0.2, +s || 0.3); noise(t, d + 0.05, { type: 'bandpass', f: 380, to: 1500, q: 0.8, a: d * 0.95, gain: 0.11, wet: 0.3 }); },
      // stone struck by light, and something large leaning in
      strike(t) { thump(t, 0.15); noise(t, 0.16, { f: 1500, q: 1.6, gain: 0.05, wet: 0.35 }); noise(t + 0.05, 0.3, { type: 'highpass', f: 3800, a: 0.01, gain: 0.014, wet: 0.3 }); voice(cn(0, 2) * 1.414, t + 0.02, 0.7, { fm: 1.41, idx: 1.4, gain: 0.04, wet: 0.45 }); },
      loom(t) { voice(cn(0, -1), t, 1.5, { type: 'sawtooth', lp: 240, a: 0.25, gain: 0.09, wet: 0.35 }); voice(cn(0, -1) * 1.06, t + 0.04, 1.4, { type: 'sawtooth', lp: 220, a: 0.3, gain: 0.07, wet: 0.35 }); noise(t, 1.0, { type: 'lowpass', f: 260, a: 0.35, gain: 0.05, wet: 0.4 }); },
      lampout(t) { noise(t, 0.3, { type: 'lowpass', f: 1800, to: 260, a: 0.01, gain: 0.05, wet: 0.35 }); voice(cn(1, 2), t + 0.02, 0.5, { fm: 3.1, idx: 0.9, gain: 0.028, wet: 0.5 }); },
      drawer(t) { noise(t, 0.16, { f: 900, to: 420, q: 0.9, a: 0.04, gain: 0.035 }); },
      nope(t) { voice(cn(0, 1), t, 0.07, { type: 'square', lp: 1400, gain: 0.03 }); voice(cn(0, 1), t + 0.1, 0.09, { type: 'square', lp: 1200, gain: 0.03 }); },
      chime(t) { voice(cn(0, 2), t, 1.6, { fm: 3.5, idx: 0.8, gain: 0.07, wet: 0.5 }); voice(cn(2, 2), t + 0.25, 1.8, { fm: 3.5, idx: 0.8, gain: 0.06, wet: 0.5 }); },
    };
    E.SFX = SFX;
    E.sfx = function (name, arg, t) { const f = SFX[name]; if (f) f(t, arg); };
    E.level = function () {
      const d = E._td || (E._td = new Float32Array(analyser.fftSize));
      analyser.getFloatTimeDomainData(d);
      let s = 0; for (let i = 0; i < d.length; i += 2) s += d[i] * d[i];
      return Math.sqrt(s / (d.length / 2));
    };
    E.info = () => ({ bpm: K().bpm, scene: E.curName, bar: Math.floor(step / 16) - formStart, chord: E.chord.slice(), voicing: voicing && voicing.slice(), lead: leadId(), breakdown: !!E.breakdown });
    return E;
  }

  // ======================================================================================================
  // Live wrapper
  // ======================================================================================================
  // Effects that land on the music grid (in 16ths). UI clicks stay instant.
  const QUANT = { win: 1, win3: 1, lose: 1, lose3: 1, reveal: 1, debrief: 2, gsweep: 2, gauntlet: 4, rankup: 4, total: 1, beacon: 2 };
  const A = { ready: false, mood: { scene: 'home', course: null, ambush: false, intensity: 0 }, chord: [50, 53, 57, 60], beatFns: [] };
  M.audio = A;
  let ctx = null, E = null, schedTimer = null, failed = false;

  function applyVolumes(instant) {
    if (!E) return;
    const s = settings(), now = ctx.currentTime, k = instant ? 0.01 : 0.2;
    const mv = s.sound && s.music ? 0.95 * s.musicVol * s.musicVol : 0;
    E.silent = mv < 1e-4;
    const sv = s.sound ? 1.8 * s.sfxVol * s.sfxVol : 0;
    E.musicVol.gain.setTargetAtTime(mv, now, k);
    E.sfxBus.gain.setTargetAtTime(sv, now, k);
    E.sfxWet.gain.setTargetAtTime(sv, now, k);
  }
  function build() {
    const AC = G.AudioContext || G.webkitAudioContext;
    if (!AC) { failed = true; return false; }
    try { ctx = new AC({ latencyHint: 'interactive', sampleRate: 32000 }); } catch (e) { try { ctx = new AC(); } catch (e2) { failed = true; return false; } }
    A.ctx = ctx;
    E = Engine(ctx); A._E = E; // A._E: debug and tests only
    E.onBeat = (b, bar) => A.beatFns.forEach((fn) => { try { fn(b, bar); } catch (e) { /* ignore */ } });
    if (A.mood.course) E.setMood(A.mood, true);
    applyVolumes(true);
    A.ready = true;
    return true;
  }
  // With no music, a running AudioContext still renders the whole graph (reverb, noise beds) every 3 ms.
  // Suspend it once effects have been quiet for a while; the next effect resumes it.
  const IDLE_MS = 12000;
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    if (E.silent && Date.now() - (A.lastSfx || 0) > IDLE_MS) { stopScheduler(); ctx.suspend().catch(() => {}); return; }
    E.schedule(ctx.currentTime + 0.3);
    A.chord = E.chord;
  }
  function startScheduler() { if (!schedTimer) { tick(); schedTimer = setInterval(tick, 50); } }
  function stopScheduler() { clearInterval(schedTimer); schedTimer = null; }
  function started() {
    if (!ctx || ctx.state !== 'running') return;
    if (!A.begun) { A.begun = true; E.start(ctx.currentTime + 0.08); }
    startScheduler();
  }
  function unlock() {
    if (failed || !settings().sound) return;
    if (!ctx && !build()) return;
    if (ctx.state !== 'running' && E.silent && A.begun) return; // music off: effects wake the context themselves
    if (ctx.state !== 'running') {
      ctx.resume().then(started, () => {});
      try { const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.start(0); } catch (e) { /* ignore */ }
    } else started();
  }
  if (typeof addEventListener === 'function') {
    ['pointerdown', 'keydown', 'touchend'].forEach((ev) => addEventListener(ev, unlock, { capture: true, passive: true }));
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) { stopScheduler(); ctx.suspend().catch(() => {}); } else if (settings().sound) ctx.resume().then(started, () => {});
    });
  }

  // ---------- public API ----------
  A.setMood = function (m) {
    const prev = A.mood;
    const next = { scene: m.scene || 'home', course: m.course || prev.course, ambush: !!m.ambush, intensity: m.intensity || 0, depth: m.depth || 0, glow: m.glow || 0, lamps: m.lamps == null ? 1 : m.lamps, fire: m.fire || 0 };
    if (next.scene === prev.scene && next.course === prev.course && next.ambush === prev.ambush && next.intensity === prev.intensity && next.depth === prev.depth && next.glow === prev.glow && next.lamps === prev.lamps && next.fire === (prev.fire || 0)) return;
    A.mood = next;
    if (E) E.setMood(next);
  };
  A.setStreak = function (n) { if (E) E.streak = Math.max(0, n | 0); };
  A.refresh = function () { if (E) E.refresh(); };
  A.apply = function () {
    const s = settings();
    if (!s.sound) { if (ctx && ctx.state === 'running') { applyVolumes(); setTimeout(() => { if (!settings().sound && ctx.state === 'running') { stopScheduler(); ctx.suspend().catch(() => {}); } }, 400); } return; }
    if (!ctx) { unlock(); return; }
    applyVolumes(); E.refresh();
    if (ctx.state !== 'running') ctx.resume().then(started, () => {});
  };
  A.level = function () { return ctx && ctx.state === 'running' ? E.level() : 0; };
  A.musicPlaying = function () { return !!(ctx && ctx.state === 'running' && E && !E.silent && A.begun); };
  A.onBeat = function (fn) { A.beatFns.push(fn); return () => { A.beatFns = A.beatFns.filter((f) => f !== fn); }; };
  // ms until the next grid point (div in 16ths); 0 when no music is playing
  A.untilGrid = function (div) {
    if (!ctx || ctx.state !== 'running' || !A.begun || !settings().music) return 0;
    return Math.max(0, (E.grid(div) - ctx.currentTime) * 1000);
  };
  A.gridMs = function (div) { return E ? E.stepDur() * (div || 1) * 1000 : 0; };
  A.debug = function () { return Object.assign({ state: ctx ? ctx.state : 'none', mood: A.mood, rms: A.level(), music: E ? E.musicVol.gain.value : 0, sfx: E ? E.sfxBus.gain.value : 0 }, E ? E.info() : {}); };
  // Render the score offline (for tests/music.js and the README's level checks). Returns an AudioBuffer.
  A.renderOffline = function (o) {
    o = o || {};
    const OAC = G.OfflineAudioContext || G.webkitOfflineAudioContext;
    const sr = o.rate || 44100, sec = o.seconds || 20;
    const octx = new OAC(2, Math.ceil(sr * sec), sr);
    const e = Engine(octx, { offline: true });
    e.setMood({ scene: o.scene || 'home', course: o.course || 'emch212', ambush: !!o.ambush, intensity: o.intensity || 0, depth: o.depth || 0 }, true);
    e.start(0.02);
    e.schedule(sec);
    (o.sfx || []).forEach(([name, at, arg]) => e.sfx(name, arg, at));
    return octx.startRendering();
  };
  A.COURSES = COURSES; A.SCENES = SCENES;

  M.sfx = function (name, arg) {
    const s = settings();
    if (!s.sound || failed) return;
    A.lastSfx = Date.now();
    try {
      if (!ctx) unlock();
      if (!ctx) return;
      if (ctx.state !== 'running') ctx.resume().then(started, () => {});
      let t = ctx.currentTime + 0.01;
      if (QUANT[name] && A.begun && s.music && E.audible()) t = E.grid(QUANT[name], t);
      E.sfx(name, arg, t);
      if (M.scene) setTimeout(() => M.scene.kick(name), Math.max(0, (t - ctx.currentTime) * 1000));
    } catch (e) { /* audio unavailable */ }
  };
})(typeof window !== 'undefined' ? window : globalThis);
