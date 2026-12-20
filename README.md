# Aurora Courier — Ring Runner Skies

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Z66372/flight-game-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Z66372/flight-game-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A golden-hour mail run over a sleepy archipelago: thread your little
courier plane through glowing rings strung between the islands, keep
the post dry, and put her down gently on runway 36 before the light goes.

Built for the make.fun best-flight-game bounty:
https://make.fun/bounty/best-flight-game-20261219-1200

## Taking off

The game is plain static files — no build step, no network, no account.
Either of these gets you airborne:

- Open `game/index.html` in a desktop browser, straight off disk.
- Or serve the folder and visit the printed address:

  ```sh
  node serve.ts
  # then open http://localhost:8080/game/index.html
  ```

  (`PORT=9000 node serve.ts` if 8080 is busy on your machine.)

## Controls

| Input | What it does |
| --- | --- |
| `W` / `S` | Pitch the nose down / up |
| `A` / `D` | Bank left / right, and turn with the bank |
| `Shift` / `Ctrl` | Throttle up / down (mouse wheel works too) |
| `C` | Swap between cockpit and chase camera |
| `T` | Toggle mouse steering |
| `P` | Pause |
| `H` | Help overlay |
| `R` | Restart the course |
| `M` | Mute / unmute |

## The three courses

1. **Morning Post** — six wide rings and a light breeze: the gentle
   circuit to learn the aeroplane and the landing on.
2. **Lantern Run** — nine rings with a real crosswind drifting you off
   the line between gates.
3. **Aurora Express** — twelve narrow rings in gusting wind, the full
   archipelago run before the light goes.

Pick any course on the title screen; your best score on each is kept
there between visits.

## Scoring

- Each ring you thread is worth points, and passing near its centre
  earns a precision bonus over merely scraping through the edge.
- The landing is graded too: a soft touchdown on the centreline, at a
  sensible speed, adds a healthy bonus, while arriving too fast or
  too hard bounces you and dents the hull.
- Beating the par time and bringing the aeroplane home undamaged both
  add their own bonuses to the final tally.

## What's in the repo

- `game/` — the game itself: `index.html` plus its scripts and styles
  under `game/src/`. This is the folder that gets handed in.
- `screenshots/` — four stills from the game, title screen first.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/`
  to the output directory and writes `dossier.json` beside them
  (`MAKEFUN_OUTPUT_DIR=out node main.ts` to try it locally).
- `serve.ts` — the tiny local server described above.
- `vendor/` — the bounty's dossier builder, used by `main.ts`.
- `shots.json` — which in-game views the screenshots were taken from.
- `LICENSE` — the licence for this entry.

Clear skies, and mind the crosswind.
