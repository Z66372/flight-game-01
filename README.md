# Aurora Courier — Ring Runner Skies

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

1. **First Post** — a gentle circuit over the home islands. Wide rings,
   forgiving spacing, and a long final approach to learn the landing on.
2. **Harbour Hops** — lower and tighter: rings threaded between masts,
   cranes and rooftops, with the sun in your eyes on the homeward leg.
3. **The Long Dusk** — the full archipelago at last light. The longest
   chain of rings, the narrowest gates, and a crosswind on final that
   makes runway 36 earn its keep.

Finish a course to unlock the next; your best scores stay on the
title screen.

## Scoring

- Each ring you thread cleanly is worth points, and consecutive rings
  without a miss build a streak multiplier — one clipped gate resets it.
- Passing near a ring's centre earns a precision bonus over merely
  scraping through its edge.
- The landing is graded too: a soft touchdown on the centreline, at a
  sensible speed, is worth a healthy chunk of the total, while arriving
  sideways or far too fast costs you.
- Time matters, but only a little — a tidy, unhurried run beats a
  frantic one that misses gates.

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
