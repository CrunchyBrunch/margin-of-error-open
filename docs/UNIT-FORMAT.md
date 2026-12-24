# Unit format `moe-unit/1`

One JSON file is one topic: its skills, problems, common mistakes and sources. It holds no code. The game reads formulas as text, so a file
from an AI or a friend cannot run anything. The rules for an AI are in `F.RULES` in [forge.js](../js/forge.js), and the game puts them into every brief.

```json
{ "format": "moe-unit/1",
  "course": { "id": "emch212", "code": "E MCH 212", "title": "Dynamics" },
  "unit": { "id": "w02", "name": "Motion along a line", "order": 2 },
  "sources": [ { "id": "s1", "name": "L02 notes.pdf" } ],
  "units": { "sabin": "ft^2" },
  "mistakes": { "forgot_half": { "name": "The Missing Half", "tell": "What went wrong", "fix": "What to do next time" } },
  "lookalikes": [ { "name": "Three that look alike", "skills": ["a", "b", "c"] } ],
  "skills": [ { "id": "braking", "name": "Braking distance", "weight": 1, "plan": { "q": "…", "a": "…" }, "problems": [ … ] } ] }
```

## Problems

Every problem has `id`, `type`, `prompt`, and should have `cite: { source, page, quote }`.

| Type | Fields |
|---|---|
| `calc` | `given`, `lines`, `ask`, `require`, `traps`, `example`, `idea`, `figure`, `act` |
| `concept` | `model`, `ideas: [{ text, kw }]`, `need` |
| `judge` | `answer` (true or false), `reason`, `mistake` |
| `choice` | `options`, `answer` (from 0), `why`, `wrong: { "1": "mistake_id" }` |
| `recall` | `term`. Self-marked cards of versions before 3.3 |
| `note`, `law`, `printed` | Cut from the notes by the game itself ([notes.js](../js/notes.js)): a sentence with one term, a formula, a worked example with its printed result. An AI should not write these |

A calculation:

```json
{ "id": "stop", "type": "calc", "prompt": "A car moves at {v0} and brakes at {a}. How far does it go?",
  "given": { "v0": { "range": [10, 35, 1], "unit": "m/s", "name": "v₀" }, "a": { "pick": [4, 5, 6], "unit": "m/s^2", "name": "a" } },
  "lines": [ { "id": "t", "f": "v0 / a", "unit": "s", "label": "Time to stop", "why": "v = 0 at the end" },
             { "id": "d", "f": "v0 * t - a * t^2 / 2", "unit": "m", "label": "Distance" } ],
  "ask": ["d"], "require": ["t > 1"], "traps": [ { "ask": "d", "f": "v0 * t", "mistake": "forgot_half" } ],
  "example": { "given": { "v0": 20, "a": 5 }, "answers": { "d": 40 }, "quoted": false } }
```

- A constant is a given with `value`: `"g": { "value": 9.81, "unit": "m/s^2" }`.
- Formulas: `+ - * / ^ ( )`, `sqrt ln log exp abs min max`, `sind cosd tand asind acosd atand atan2d` (degrees), `sin cos tan` (radians), `rad() deg()`, `pi`.
- `"extra": true` on a given marks a distractor. `"empirical": true` on a line skips its unit check and says so to the reviewer.
- `figure`: `{ "type": "incline", "angle": "th" }`. Types: incline, projectile, wheel, rod, collision, pulley, curve. A still sketch.
- `act`: a sketch that runs your answer ([act.js](../js/act.js)). It takes the place of `figure`. Optional: without it, or with a name the game does not know, the problem simply has no moving sketch. See below.

### A sketch that runs

```json
"act": { "scene": "track", "body": "car", "x": "v0*tau - a*tau^2/2", "T": "t", "D": "d", "from": 0, "v0": "v0", "note": ["a"] }
```

Every value is a number or a formula over the names of the problem. `tau` is the time that runs. Before the hand-in the scene gets only the givens, so it cannot show the answer.
`"cause": 1` says that the asked number goes **in** (a launch speed, a bank angle): the world then runs with the player's number. Without it the asked number comes **out**, and is planted as a flag.

| Scene | Main fields | Used for |
|---|---|---|
| `track` | `x`, `T`, `D` or `S` (a given distance), `V` (speed at the end), `x2`, `from` (skid marks), `P`, `th`, `body`: car, police, train, sled, cart, boat, crate | motion along a line, pushing, skidding |
| `projectile` | `th`, `v0`, `h`, `R`, `H`, `T`, `S` | flight |
| `incline` | `th`, `a`, `P`, `h`, `up`, `even`, `body` | slopes, rolling |
| `curve`, `bank`, `crest` | `rho`, `v`, `an`, `at`, `a`, `th`, `N` | curves from above, from behind, over a hill |
| `pulley` | `kind`: table, drum; `ma`, `mb`, `m`, `a` | blocks on ropes |
| `spring`, `swing`, `coaster`, `lift`, `wall` | `x`, `k`, `L`, `th`, `V`, `h1`, `h2`, `J` | energy, impulse |
| `collide` | `ma`, `mb`, `va`, `vb0`, `va2`, `vb2`, `stick` | collisions |
| `spin`, `roll`, `ladder`, `polar`, `ships`, `river` | see the table in [emch212.js](../js/packs/emch212.js) | rotation, plane motion, relative motion |

Look at all of them in `docs/acts.html`.

## What the checker does

| Test | Result if it fails |
|---|---|
| The quote is in the source text | Blocked |
| Every name is known, every given is used and told | Blocked |
| Dimensions agree on each line, and so do conversion factors | Blocked |
| At least 5 % of 240 random sets meet the conditions | Blocked |
| The worked example is reproduced | Blocked |
| A trap differs from the key and names a described mistake | Blocked |
| The game's own grader accepts the key | Blocked |
| A second solver agrees (optional) | Blocked until you settle it |
| There is a source, an example, an example printed in the source | A note for you |

Command line: `node tools/unit.js check topic.unit.json topic.text.json`.
