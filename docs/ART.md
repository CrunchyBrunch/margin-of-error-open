# Margin of Error: look, sound and story

## The world

**A campus stands on the hill at night. Under every course there is a shaft. What you have not learned yet lives down there, in
the dark. You go down with a lantern, and the lantern is your confidence. The exam is dawn.**

Everything on screen and in the speakers has to be a sentence of that story. If a new thing does not fit, change the thing.

| In the world | What it means | Where |
|---|---|---|
| Lantern light | Your bet: a stub of candle, a hand lantern, a great lamp. Lighting one hands the answer in | on the ledge under every problem, and through the whole room |
| The slate | The problem. Smooth and dark, because you read on it | every problem, lessons, study |
| Chalk on the slate | The problem as a drawing. After your bet it moves | problems with a sketch |
| A flag in the chalk | The number you said. The world stops at it, or does not | the same |
| The brass rule | Your number is a notch, the light stops at the truth | every number you hand in |
| The plinth under a door | What is behind it | doors |
| Glowing veins, lit doorways, lit lamps on a level | What you know | home, doors, skills |
| Dark rock, black doorways | What you have not tried | the same places |
| Lamps in the bar | Misses you can still afford in this dive | top of a dive |
| The Warden in his hollow | The misses of this dive | bottom of the shaft |
| Shadow masks | Your recurring mistakes | nemeses, ambushes |
| The Warden's eye | He knows you are there: it follows your pointer, and never while you solve | home, the bottom, the end of a dive |
| A dark line of a solution | The step that broke | after a miss |
| A dark word in a line of your notes | Something your own lecture says. What you write stands in it at once, and the right word lights it | rooms cut from your notes |
| New ground, opening level by level | A course that just came in | after an import |
| Stars | Finished sessions. Gold for a beaten Warden | home, and the end of a dive, where the new one lights |
| Lit windows on campus | Your rank | the same places |
| A field journal in lantern light | What you found. Brass and glass on warm paper; a ring in pencil where nothing is yet | the top right corner, on campus and in a dive |
| The rope | The way between the campus and the rooms. Down past your levels, up past what you raised | before and after a dive |
| Crystal, still water, three pillars | A vault, an echo, a trial | behind those doors, and at their foot |
| A flame in a bowl | One sealed answer of a trial: low while it is sealed, then high or out | trials |
| The sky turning red, then light | The exam is less than three days away | home |

**The trip.** `js/trip.js` joins the campus and the rooms without a cut. Down is dark and narrow, up ends in open sky. It shows only what is true. It covers a page that has
already changed, so it can never cost an answer. Under three seconds, any key ends it, and it is shorter the second time. The end of a dive is a picture first and numbers second.

**Rooms.** `js/stage.js` carves a room once and then only moves the light. Seven kinds: doors, cave, bottom, hollow, crystal, water, pillars. Rules:
one light tells the story of the screen; whatever stands in the room is lit by it and throws a shadow; the words win over the picture, so
slate and plinth never take the full light (`tests/stage.js` measures it); nothing is drawn while you solve. A new kind of room is a new
`K` in `CARVE` (each kind is its own small program, built beside the page) and a line in `describe()` in `js/scene.js`.

**The sketch** (`js/act.js`). The physics is never wrong, only your number is. A number that comes out is a flag. A number that goes in drives the world, and the view follows it if it
runs away. Chalk is pale and has no colour until the end; then amber is right and red is yours. It is drawn once when the problem comes up, and it is still while you solve. Few words: what is given, and one
question mark for what is asked. Workbench: `docs/acts.html`.

**One idea for every course.** Your answer is planted, and the light goes to the truth: along a brass rule to a number, from option to option to a choice, along a line of notes to a word, and through a
drawing where a thing can move. A new kind of question gets its own sentence of this kind, or it gets the plain verdict. Never a second idea.

**The wait.** Between the bet and the verdict everything that knows the result keeps its old face: lamps, points, the Warden's strength, the solution, the light, the music, and the size of the slate
(`hush()` in `js/ui.js`). `tests/act.js` compares a right and a wrong answer in the middle of the wait, and they must look the same. Any key ends it.

**Carving.** A mask is one face, and the light makes the expression. So a mask gets a brow, a nose, cheeks and hollow eyes (`CARVE` in `js/art.js`), and the lantern moves the shadows on it. Still no mouth.
A Warden also wears brass behind his mask, one of six kinds (`CROWN`), and no two in a course look alike. Each hit opens one more break, and his own light leaks out. His strength is a row of shards.
Workbench: `docs/masks.html`.

**Bodies.** A Warden or a nemesis in a room is its own mask from this page, pressed into relief. So a new mask needs no second drawing. A Warden wears the family of the errors
on his level (`wardens()` in `js/art.js`), and two in a row never share one. With one hit left he steps closer. He
never walks. He rises, leans in, recoils and falls (`ACT` in `js/scene.js`), and the light does the rest.

**Surfaces.** Things you press are brass or cut stone with an edge, and they give way. No soft cards with a hairline.

**The journal** (`js/book.js`, `css/book.css`). The one bright thing in the game, because it is paper under your lantern. So it opens only when you ask, and the paper is
darker than real paper. All ten places are on one spread, always in the same order. An empty place shows no name and no number. The lens you came for stands in
the light. A new kind of thing to find gets a sentence of its own in `LENSES`, one sentence, and its price in `cost`. The choice screen, the bar and the book all read it there.

**On and put away.** A course that is on wears its own colour. A course that is put away is grey, smaller and lower. There are two words for it, *Put away* and *Bring back*,
and nothing else means the same: no archive, no reopen, no retire.

**Voice.** One short line over the doors, from what really just happened (`SAY` in `js/descent.js`). It never says what is not true.

**Colour.** Amber is light. It marks what you know, what you bet and the one thing to do next, and nothing else. Crimson is a nemesis or a
miss. Green is only a tick and the key. Text is the pale of the masks (`#f0e9dd`), on charcoal, not on blue. A course's own hue shows only
where courses are compared.

**Type.** The serif italic is the voice of the world: places, names, events, verdicts. The plain display face is the voice of the tools:
buttons, labels, numbers. Problems use the reading face.

**Sound.** One band, one theme, a key for each course. At home it plays over the campus with a little wind. In a dive the music sinks: more
rock, less treble, more echo, and water drips between rooms. It thins as your lamps go out. It closes when you miss and opens when you light the
line. Surfacing opens it again. While you solve there is no melody and no drip.

**One clock.** While music plays, the lines of a verdict resolve on its 16th notes, and the verdict, the chord and the ring of light land
together (`beat()` in `js/ui.js`).

**One move.** Each screen asks for one thing, in amber. If a second amber thing appears, one of them is wrong. Nothing covers a verdict. A screen without a real
choice does not exist: the game goes on by itself.

**Motion.** Something moves because you did something. Nothing loops while you solve. With motion off, every scene jumps to its end state.

# The masks

This page is the style guide for the game's characters. The code is `js/art.js`. The workbench is
`docs/gallery.html`: it draws every nemesis in every state and size. Open it after every art change.

## The idea

Every nemesis is a shadow wearing a mask. The shadow is dark with a thin rim of light, so it reads on the dark UI.
The pale mask is the face and the most visible shape at every size. The eyes glow in the family colour.
There is nothing else: no mouth, no limbs, no text. The mood is eerie and quiet, not gory and not cute.

## Principles (from established character design)

1. **Silhouette first.** Each family has its own outline (hunched wisp, horned hood, ragged shroud, two-peaked
   hood, armoured knight, tall seer).
2. **Shape language carries meaning.** The mask tells the kind of mistake:
   an omission's mask has a piece broken off; a swap's mask is split pale/dark (two-faced);
   a wrong method looks through a knight's visor slit; a misreading has one eye-hole (one view).
3. **One focal point.** The mask is drawn large (1.32×) and high in the hood. Everything else is a dark shape.
4. **Read at 22 px.** A pale shape with two coloured dots survives the skill tree's 22 px nodes.
5. **Limited palette.** Shadow `#0c0912`, mask `#ece4d8`, ink `#120d18`, one family colour for rim, eyes and paint.
   Family hues avoid the UI's meaning colours (green = correct, amber = bounty).
6. **Individuals inside a family.** A painted glyph on the forehead (see below), cheek lines or dots, proportions,
   horn length, hue ±11°, and a mirrored mask for the asymmetric families. All deterministic from the nemesis key.
7. **The error's symbol lives in words, not on the art.** Each nemesis has a mark such as `4π` or `|v|²`. It shows
   as a chip beside its name in the bestiary sheet. The glyph is a picture of the error, never a letter or a number:
   an hourglass for "flipped", a ring with a gap for "left out", a staircase for "pivots". There are 23. Several
   enemies can share one, so family, hue and glyph together make the individual. At 48 px it is a coloured touch, at
   96 px you can read it, and at 22 px only the silhouette and the colour are left.

## Families

| Kind of error | Family | Silhouette | Mask | Colour (HSL) |
|---|---|---|---|---|
| Slip: arithmetic, counting, rounding | Wisp | Small hunched blob, two nubs, flame tail | Round, slanted eyes | 24 95 % 62 % orange |
| Units: wrong unit, conversion, reference | Horned | Hood with two long horns | Narrow, pointed chin | 268 85 % 72 % violet |
| Omission: drops a term, factor or step | Shroud | Ragged sheet, tattered hem | Oval with a piece broken off | 190 85 % 66 % cyan |
| Swap: flips, inverts, doubles, wrong order | Two-face | Two-peaked hood | Split pale/dark, eyes mismatched | 326 90 % 68 % pink |
| Wrong method or formula | Knight | Helm and pauldrons | Visor with a glowing slit | 2 90 % 64 % red |
| Misreading or false belief | Seer | Tall, narrow robe | One eye-hole | 50 95 % 60 % yellow |

## States

| State | Change | Reads as |
|---|---|---|
| Full | Eyes lit | Watching you |
| Wounded | A crack runs down the mask; one eye dims; tilted −4° | Hurt, still there |
| Defeated | The shadow fades to 40 %; the mask turns cold grey, cracks through, tilts; eyes go dark | What remains is the mask: a trophy |

## Strength

`M.creatureLevel(n)` goes from 0 to 3. Each time you feed a nemesis it gains a level: one shard of a broken mask beside
it, a bigger mask, wider eyes. Each wound takes a level away and cracks the mask. The gallery's "Fed, then hurt" row
shows all of them.

## Motion

- Idle: one-shot actions on a slow timer (glare = the eyes narrow, look = the irises move, lurch, twitch).
  Nothing loops while you study. `tests/e2e.js` checks it.
- Defeat (≈ 1.1 s): one strike. The mask splits along it, the two halves fall apart, and the cold mask stays inside a
  green seal. No shake, no flash, no pop. Reduced motion shows the trophy only.

## Adding a nemesis

1. Add the misconception to its pack (`name`, `tell`, `fix`, `kcs`).
2. Add one line to `MAP` in `js/art.js`: `'course:id': ['family', 'mark']`. Without it, the kit picks a family
   from the tell's wording.
3. Add its key to one glyph in `PAINT` in `js/art.js`. Without it, the kit picks one, always the same.
4. Open `docs/gallery.html`, type the key in "Try a new nemesis", and check 22, 48 and 170 px.
