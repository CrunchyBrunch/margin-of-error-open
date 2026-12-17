# Margin of Error — art kit: shadow masks

This page is the style guide for the game's characters. The code is `js/art.js`. The workbench is
`docs/gallery.html`: it draws every nemesis in every state and size. Open it after every art change.

## History

| Round | Look | Verdict |
|---|---|---|
| 3 | Cartoon sigils: googly eye, grin, bandage, sweat drop | "Too silly" |
| 4 | Red predators: slit pupil, fangs, spider legs, blood | "Too scary"; all 94 were one red spiked template, so none was memorable |
| 5a | Sticker monsters with a text badge on the belly | "Terrible": the badge read as a price tag, every face was the same, generic clip-art |
| 5b | **Shadow masks** (chosen by the player) | — |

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
6. **Individuals inside a family.** A painted mark on the forehead (dot, two dots, bar, chevron, triangle, ring,
   moon, none), cheek lines or dots, proportions, horn length, hue ±11°, and a mirrored mask for the asymmetric
   families. All deterministic from the nemesis key.
7. **The error's symbol lives in words, not on the art.** Each nemesis has a mark such as `4π` or `|v|²`. It shows
   as a chip beside its name in the bestiary sheet.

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

## Motion

- Idle: one-shot actions on a slow timer (glare = the eyes narrow, look = the irises move, lurch, twitch).
  Nothing loops while you study. Measure with `node tests/power.js`.
- Defeat (≈ 1.4 s): the wounded nemesis → a white strike and a flash → a shake → it pops in its own colour →
  the cold mask rises inside a green seal. Reduced motion shows the trophy only.

## Adding a nemesis

1. Add the misconception to its pack (`name`, `tell`, `fix`, `kcs`).
2. Add one line to `MAP` in `js/art.js`: `'course:id': ['family', 'mark']`. Without it, the kit picks a family
   from the tell's wording.
3. Open `docs/gallery.html`, type the key in "Try a new nemesis", and check 22, 48 and 170 px.
