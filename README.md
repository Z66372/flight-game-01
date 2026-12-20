# Aurora Courier — Ring Runner Skies

A golden-hour flight game built for the make.fun
"Make the best flight game" bounty:
https://make.fun/bounty/best-flight-game-20261219-1200

You fly the evening mail run over a stylised archipelago in a little
coral-and-cream courier plane. Thread the glowing rings in order —
dead-centre hits earn a bonus — then line up and land northbound on
runway 36 at Aurora Field. Three courses (Morning Post, Lantern Run,
Aurora Express) add more rings, tighter gates and a stronger
crosswind. Chase view and a fully instrumented cockpit view, stall
and terrain warnings, a judged landing (softness, speed, centreline),
score breakdown, best scores, and synthesized WebAudio engine, wind
and chimes. All art is canvas vector drawing — no image or audio
assets, no libraries, fully offline.

## Play

Open `game/index.html` in a desktop browser (fully offline, no
network requests), or serve it:

```sh
node serve.ts        # then open http://localhost:8080
```

Controls:

- `W`/`S` or `↑`/`↓` — climb / descend
- `A`/`D` or `←`/`→` — bank and turn (level out to fly straight)
- `Shift`/`Ctrl` (or mouse wheel) — throttle up / down
- `C` — chase / cockpit view (lit altimeter, airspeed, horizon,
  heading and climb gauges)
- `T` — mouse steering on/off
- `P`/`Esc` — pause, `H` — help, `R` — restart, `M` — mute
- `1`–`3` on the title screen — pick a course, `Enter` — take off

The HUD always shows altitude, airspeed, a heading compass strip,
score, timer, throttle, hull, a minimap and a marker for the next
ring (or the runway, once the rings are done).

## Layout

- `game/` — the playable static game (`index.html` + `src/` modules:
  `world.js` archipelago/courses, `flight.js` flight model and
  scoring, `render.js` pseudo-3D scene/plane/HUD, `cockpit.js`
  instrument panel, `audio.js` synthesized sound, `main.js`
  input/flow/screens, `style.css` overlay cards)
- `screenshots/` — title, chase view, cockpit view and course-complete
  screens (real renders via `?shot=title|chase|cockpit|complete`)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via
  `vendor/makefun-game.ts`
- `serve.ts` — tiny static server for local play
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

MIT licensed; see `LICENSE`.
