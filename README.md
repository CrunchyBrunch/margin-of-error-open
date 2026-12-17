# Margin of Error

A study game. You solve exam-style problems on paper, **bet your confidence** in each answer, and a recognized mistake
becomes a **nemesis** that comes back later in a new form.

This edition has one course: first-course linear algebra (32 skills, 24 named errors).

## Play

Double-click `index.html`. For offline use and installing, run `python -m http.server 8765` and open
<http://localhost:8765>.

Progress stays in your browser. Use **Stats → Export save** to back it up.

## How it works

- **Answer, then bet.** Hunch +10/0, Sure +20/−20, Certain +30/−60. Honest bets score best.
- **Nemeses.** If your wrong answer matches a known error, that error returns after 3 hours. Beat it twice.
- **Gauntlets.** Three look-alike problems. Feedback waits until all three are in.
- **Mock exam.** Timed and sealed until the end.

## Where the problems come from

Numbers are random. Wording and true/false statements were written for this project. Nothing here is copied from an exam,
homework, quiz or course handout. Please keep it that way: do not add course materials in issues or pull requests.

## Test

```
node tests/verify.js
```

The test checks that every generated problem grades its own key as correct, that known errors are detected, and that no
file refers to course materials.

## Known limits

- The game tests; it does not teach yet.
- Readiness is an estimate. No learning gain has been measured.
- The exam date is fixed in the course pack, so the home screen shows a finished exam.
- Written answers are self-marked.
