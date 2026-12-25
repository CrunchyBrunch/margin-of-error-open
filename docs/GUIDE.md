# The guide

You do not need this page to play. It is here for the evening when you want to know why.

- [A dive](#a-dive)
- [The bet](#the-bet)
- [Nemeses](#nemeses)
- [Your own course](#your-own-course)
- [Your progress](#your-progress)
- [Other ways to practise](#other-ways-to-practise)
- [Keys and controller](#keys-and-controller)
- [What the numbers mean](#what-the-numbers-mean)
- [Known limits](#known-limits)

## A dive

A map of rooms leads down to a **Warden**. Every door is a problem that is worth your time now, so there is no wrong choice.

| Room | What waits there |
|---|---|
| Plain room | One problem |
| Den | A nemesis that is due |
| Echo | Something you missed on this dive, with new numbers |
| Vault | A harder version. Solve it for a lens |
| Trial | Three look-alikes. All three stay sealed until the last one is in |
| Hollow | No problem. Relight lamps, study, or look for a lens |

You carry three lamps, two on a short dive. An answer that earns less than half the credit puts one out. When all are out, you get one match.

**Lenses** bend one rule for one dive. There are ten. The ones you have met are in the journal: the small book at the top right, or **J**.

**After a miss** the solution stops at the line that broke. Choose the version that is right. The others are what a single slip would write, and one of them may be yours.

**Stuck?** opens a hint, a blank and the solution. A blank costs nothing and hunts nobody: the skill comes back after a night.

## The bet

You say how much of the credit you expect. That is also how you hand the answer in.

| Bet | All right | Half right | None | Best if you expect |
|---|---|---|---|---|
| Hunch | +10 | +5 | 0 | less than two thirds |
| Sure | +20 | 0 | −20 | two thirds or more |
| Certain | +30 | −15 | −60 | four fifths or more |

The pay is a straight line in your credit, so the honest bet is always the best one. A bet never costs a lamp. The idea comes from [certainty-based marking](https://www.ucl.ac.uk/biosciences/lapt) at UCL.

**Then your answer runs.** For about a second nothing says right or wrong. In Dynamics the chalk drawing moves: a number that comes out is a flag, and the world stops at it or it does not. A number that goes in, such as a launch speed, drives the world. Every other number is a notch on a brass scale, and a light stops at the truth. For a choice, the light walks from option to option. Any key ends the wait.

A wrong unit on a right number costs a quarter of that step. A later step that follows correctly from your own wrong number still earns most of its credit.

## Nemeses

Each numeric problem knows the answers that common mistakes produce. If yours matches one, that mistake becomes a named nemesis.

- It is due after **three hours**, on a new problem where the same mistake is possible.
- Beat it twice to bring it down. The second time comes after a night.
- A week later it tries once more, without a warning. Pass that, and its mask is sealed.
- A miss that matches nothing can be named by you. It comes back too.

## Your own course

Drop files on any screen: PDF, PowerPoint, Word, web pages, text, a calendar feed (`.ics`), or a zip of all of them. They are read in your browser and go nowhere.

1. **At once:** the game finds definitions, formulas and worked examples in your notes and turns them into questions. It never rewords your lines. **Bad question?** removes one for good and gives back what it cost you.
2. **If you want problems with changing numbers:** open the course, pick a topic, and copy the brief. Paste it into an AI you use, copy its reply, and press **Ctrl+V** in the game. This step sends your notes to that AI, so check that your course allows it. The game checks units, examples and quotes, and you approve what plays. The format is in [UNIT-FORMAT.md](UNIT-FORMAT.md).
3. **If your files change during the term:** let the game watch a folder, with one sub-folder per course.

Scans, handwriting and sketches are not read. The game lists the files it could not use.

**Exam dates** make the sky count down and steer what comes next. Dynamics and your own courses keep them on their page under **Courses**. For linear algebra, press **Add one** on the home screen.

**Put away** takes a course off the home screen. It keeps everything, and nothing in it hunts you.

## Your progress

It is stored in this browser, for this address. The website, a double-clicked file and `localhost` are three addresses, so pick one and stay with it.

- **Stats → Export save** makes a file. To bring it back, drop that file on any screen.
- One copy a day is kept for a week: **Stats → Earlier copies**.
- Only one window writes your save. A second one asks first.
- To update, unpack the new version and open it the same way as before. Export your save first, to be safe.

To install it as an app with its own window, run a small server in the folder and open the address in Chrome or Edge:

```
python -m http.server 8765 --bind 127.0.0.1
```

Keep the `--bind` part. Without it, everyone on the same network can read the folder.

<http://localhost:8765>

## Other ways to practise

All on the home screen, under **Other ways to practise**.

- **Check what you know:** one problem per skill, no nemeses.
- **Straight run:** a mixed set of problems, without the map.
- **Pick a drill:** five problems on one skill.
- **Mock exam:** timed and sealed until the end.
- **Pre-exam brief:** one page to print, made of the mistakes you really made.
- **Lessons** in linear algebra, for span, independence and basis: under **Skills**, in the panel of the skill, or after a missed problem.

## Keys and controller

| Key | Does |
|---|---|
| Enter | Next empty box, then on to the lamps |
| 1 2 3 | Bet and hand in. At the doors: choose one |
| A to D | Choose an answer |
| Esc | Pause |
| J | Journal (Alt+J while you type) |
| F | Formula sheet |
| M | Music on or off |

Type a unit right after the number: `2.5 m`.

Any standard gamepad works. D-pad moves, **A** presses and opens a keypad on an answer box, **B** goes back, **X** goes on, **LB** and **RB** change the bet. It never bets for you.

Sound, music and motion have switches under **Stats → Settings**. The game also follows your system's "reduce motion".

## What the numbers mean

- **Proven** needs two wins after a gap, one of them overnight, on two kinds of problem where they exist, without a hint.
- **Fresh for** comes from the FSRS forgetting curve that Anki uses. It was fitted to flashcards, so treat the date as a guide.
- **The exam estimate** counts only what you have tried. A topic you never opened is "not measured", never "failed". Below half measured, there is no estimate.
- The estimate is sealed when the exam starts. Enter your real score later, and the game shows its own margin of error.

## Known limits

- Tested in Edge and Chromium on Windows 11. Other systems should work, and nobody has checked them.
- Whether it helps you learn has not been measured.
- Questions cut from notes are uneven. About one in three is poor.
- The estimate is a model, not a promise.
- Written answers are marked by you. The game only points out an idea that you ticked without words for it.
