# Margin of Error

![A masked Warden stands in a stone hall. A candle, a hand lantern and a great lamp light up in front of him, one after the other.](docs/moe-loop.webp)

*You solve it on paper. You bet how sure you are. Every mistake puts on a mask, and it comes back for you.*

## Play

**[Play in your browser](https://crunchybrunch.github.io/margin-of-error-open/)**, or keep your own copy:

1. **[Download the game](https://github.com/CrunchyBrunch/margin-of-error-open/archive/refs/heads/main.zip)**
2. Unpack the zip. On Windows: right-click it, then *Extract All*.
3. Double-click `index.html`. Press **Dive**.

You need Chrome or Edge on a computer, and paper. There is nothing to install and no account. The game works offline. Your answers and your files never leave your computer.

## One night

A campus stands on the hill. Under every course there is a shaft, and what you have not learned yet lives down there, in the dark.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/pictures/doors.webp" alt="Three stone doorways, with a problem behind each"><br><b>Choose a way down.</b> The light in a doorway is how well you know what is behind it.</td>
<td width="50%" valign="top"><img src="docs/pictures/bet.webp" alt="A Dynamics problem with a chalk drawing and two answers filled in, and three lamps to choose from"><br><b>Your bet is your light.</b> Hunch, Sure or Certain. The honest bet earns the most.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/pictures/mask.webp" alt="A wrong answer on a brass scale, the line that broke, and a new nemesis called The Flat Earther"><br><b>Every mistake puts on a mask.</b> Find the line that broke and light it again. The mask is back in three hours, with new numbers.</td>
<td width="50%" valign="top"><img src="docs/pictures/warden.webp" alt="A carved mask with violet eyes and a crown of brass spikes in a dark hall"><br><b>The Warden waits at the bottom.</b> He is made of what you missed. Beat him, and you come up under the stars.</td>
</tr>
</table>

## What is in it

- **Dynamics.** 23 skills, from a braking car to a rolling cylinder. This is the course in the trailer.
- **Your answer runs.** Say 46 m, and a flag stands at 46 m. Then the chalk car drives, and it stops at your flag or it does not. Every number you hand in, in every course, also gets a brass scale: a light runs along it and stops at the truth.
- **Linear algebra.** 32 skills, and three lessons that start from zero: span, independence, basis.
- **67 mistakes with a name.** The Flat Earther used N = mg on a slope. The Free Lunch multiplied by the efficiency.
- **Your own course.** Drop your slides, PDFs or notes on any screen. The game cuts questions from your own lines, without an AI. About one in three is poor. One click throws it out.
- **A score that plays live.** The music is written in code. It sinks as you go down and opens when you light a line.

Calculations come with new numbers each time. Your progress stays in your browser: **Stats → Export save** makes a copy.

The rules, the keys, and how to bring a course in: **[the guide](docs/GUIDE.md)**.

## What it cannot promise

- It is a study game. Nobody has measured yet if it raises grades.
- You mark your own written answers against the key ideas.
- There is no phone version. The window must be at least 840 px wide.
- Without a fast graphics card, the rooms are plain. The game is the same.

## Where the problems come from

All problems in this repository were written for the game. None is copied from an exam, homework, quiz, textbook or handout. Please keep it that way: do not put course material into issues or pull requests. If you find a wrong key, open an issue with the question and your numbers.

## Under the floor

Plain JavaScript. No build step and no packages, except Mozilla's PDF reader in `vendor/`.

```
node tests/run.js              # the rules, the problems, the graders. About 20 seconds
node tests/run.js --browser    # and the game itself, in a real browser. About 5 minutes
```

[How it looks and sounds, and why](docs/ART.md) · [The format of a course](docs/UNIT-FORMAT.md)

Designed and playtested by [CrunchyBrunch](https://github.com/CrunchyBrunch). AI coding agents wrote most of the code.

**Licence.** [GPL-3.0](LICENSE). Play it, change it and share it, and keep what you share open. The PDF reader in `vendor/` is Mozilla's, under Apache-2.0. © 2026 CrunchyBrunch.
