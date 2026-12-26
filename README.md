# Kitchen Chaos Lab

Build Rube Goldberg machines from everyday objects in a 2D physics sandbox. No goals: set up
something silly, press play, and watch it go.

Runs in any browser from static files; touch first, mouse works too.

**[Play it here](https://phillipberndt.github.io/kitchen-chaos-lab/)**

## Playing

You build with the world standing still, then run it.

- **Building**: nothing moves while you build. Things stay exactly where you put them: let go of
  one just above something (about a fingertip) and it sits down straight onto it; let go higher, it
  stays in mid-air and falls once the machine runs. Paused, things let go stay where they are too.
- **▶ Play** runs the machine. You can still poke and drag things while it runs, and **pause** it
  to look. **■ Stop** always puts everything back exactly as you built it, so you can tweak and
  run it again.
- **Object column** (left edge): up to ten objects to drag into the room, as many as fit
  the screen height. Dominoes come as a row of
  five, marbles as three. Taking one empties its slot (a tap puts it in the middle of the view), and a
  few seconds after it is let go a new object pops in. Drop something on any slot to put it away: it is gone and
  the slot keeps what it shows (dragged back onto its own still-empty slot, it goes back in). The
  round button with circular arrows under the slots shuffles new objects into all of them. No
  object is in two slots. The column hides while the machine runs.
- **One finger on an object**: drag it. A second finger (or the mouse wheel) turns it. A tap sets
  how it starts while you build (candle lit or out, fan, hair dryer, lamp, kettle and vacuum on or
  off, the toaster's switch on or off or its lever down, mousetrap set, soda cap on or off, alarm
  clock time, a bucket full of water, laid on its side or standing empty); while it runs a tap pokes it (toaster lever and switch, appliances on and off,
  scissors, toy car, remote control, desk bell, ...). Appliances need no power: they come switched
  on (all but the microwave, which comes switched off), and on, they work.
- **One finger on empty space**: draw a board, nailed to the wall at both ends: ramps and shelves
  need no tacks. A finger that lands just off an object and holds still for a moment takes the
  object instead (it wiggles; touch only), and lifting it there does nothing; one that lands just right of the
  column's slots or around the tack tray takes from there. **Hold a finger still on a drawing** for a moment (a ring fills around the
  finger; lift or move before it is full to keep it as it is) to turn it into loose
  cardboard (it wobbles), a real object that falls and tips: a stool with one leg falls over. Hold
  again for a rope along it: its ends tie on to what they are at (a shelf, a bucket by its bail, a
  nail), it is threaded on what it is drawn through (a knot shows each), and a tack on it pins it
  there. Building, a rope that is tied fast stays tied when dragged: only what the finger has moves, the
  rest lies between it and the knots and tacks, and a bucket it runs through takes it along as far as it
  reaches. Hold once more to nail it back as a board. Ends that touch another drawing glue to it.
- **Thumbtacks**: drag one from the tray (the cork button) onto loose cardboard or an object: a dashed
  line leads from the tray to it, and what it would pin wiggles and gets a ring at the spot (over
  nothing it fades). The first time the game opens, and on a tap on the tray, a tack hops out
  towards the room and back. One tack makes a hinge,
  two hold it in place. Drag a tack away to remove it. A tack on a board goes back to the tray,
  unless the board crosses a pinwheel's hub: then it becomes the pinwheel's arm.
- **Two fingers on empty space**: pan and zoom. Mouse: right-drag pans, wheel zooms.
- **Undo drawing**, **camera** (snapshots of the machine as built appear as Polaroids at the top,
  the last 30; swipe to scroll, tap to restore, long-press to delete; the ⏪ one undoes the last
  clear or restored photo), **share** (a link with the whole machine in it), **home** (back to the
  starting view), **broom** (back to the starting room, an empty one; swept again, an example machine), **speaker** (sound
  on/off, remembered). The room is saved as built, and always opens in build mode. The first visit, or
  one to a room left empty, opens one of a few example machines at random, framed to show all of it.
- **Toaster**: a tap on its rocker switch (bottom left) turns it on or off; a tap anywhere else
  pushes the lever. Off, the lever pops straight back up; on, it heats, toasts and pops after a
  while. Levers win when a finger lands right on them (not on the body of a fallen appliance).
- **Hidden guides** (`src/assists.ts`, `src/build.ts` and the objects): appliances and candles
  stand upright when picked up; other dragged objects keep their angle unless they
  hang on something; bread above a toaster drops into the slot, a kettle lands on a toaster, an egg or dynamite lands on a flame, nearly upright
  things straighten up, and a tack dropped just off cardboard still pins it. These guides win over staying in mid-air:
  bread let go high above a toaster still drops into its slot. Something you carry that gets stuck behind
  another object passes through objects until it is free. A knocked-over lamp or an upside-down mousetrap that rocks
  where it lies comes to rest (`src/rest.ts`).

## Objects

127 everyday things, each in `src/objects/<kind>.ts`; `OBJECTS.md` lists what each one does and
what it reacts to, plus the ones still planned. They interact through shared systems (heat, fire,
wind and hot wind, light, loud sounds, clicks, hits, metal, sharp, air-filled, squash) and a few specific gags (scissors in a
running toaster short it, a magnet loses its pull in a candle flame, a Mentos turns a soda bottle
into a rocket, a sandbag on a seesaw is a catapult). Sound is synthesized (`src/sound.ts`), so
there are no audio files.

## Developing

```sh
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # builds, then runs headless checks in Chromium; screenshots in tests/out/
npm run clumsy     # clumsy-player playtests (below)
npm run build      # static site in dist/
npm run package    # the same, plus dist/kitchen-chaos-lab.zip of it: unzip into any static host
```

The build is an installable app (`public/manifest.webmanifest`, icons from `tools/icons.mjs`) that
works offline: `sw.js` is the service worker, and `vite.config.ts` writes it into `dist/` with the
list of the build's files to cache. `.github/workflows/pages.yml` builds every push to the default
branch and publishes it on GitHub Pages (once: Settings > Pages > Source: GitHub Actions).

`tests/clumsy.mjs` builds small machines (breakfast, balloon over the toaster, domino row, marble
ramp, fan vs. candle, snipping a clothesline, the build-mode flow) with sloppy touch input on a phone-sized screen, many
times with different random sloppiness, and prints how often each works and at which step it
fails. A low rate points at a UX problem. `--seeds N`, `--only <name>`, `--shots` (screenshot
failures), `-v` (steps of failed runs). Add a scenario for each new object or combination.
The example machines (`src/examples/*.json`, ordinary snapshots) are built by
`tools/examples.mjs` with the game's own API: rerun it after physics changes (`npx vite build --minify false && node
tools/examples.mjs --shots`); `tests/objects/examples.mjs` checks each still reaches its finale.
Per-object checks live in `tests/objects/<kind>.mjs`, clumsy scenarios in `tests/clumsy/`, and
`tests/fuzz/` drops random combinations of objects to find crashes, jitter and runaway physics.
Physics randomness goes through `game.random()` (seeded, saved in snapshots), never `Math.random`.

Code map:

- `src/game.ts`: world, entities (an object = parts, each one rigid body + view), pins, snapshots.
  A running machine that has been idle for 2 s (`Game.idle`: every body asleep, nothing warming,
  burning, drying, ringing or counting down) sleeps (`game.asleep`): no steps until input wakes it.
  An object that changes without a body moving (a timer, a running motor) says when it is idle
  (`ObjectDef.idle`); `tests/objects/idle.mjs` checks that a sleep never changes how a machine ends.
- `src/main.ts`: wiring, the frame loop, build and run (play remembers the built state, stop
  loads it back). To save battery the loop draws only when the picture can change (a step, input,
  the camera, or an object whose `render` returns true while it moves by the clock) and stops
  while nothing will; `kcl.poke()` starts it again after a test changes the room from the console.
- `src/build.ts`: build mode, where the world stands still: what letting go does there (guides,
  then settling straight down). Objects take part with `buildPoke` (a tap while building) and
  `released` (their let-go guides).
- `src/column.ts`: the object column, its random picks and sets.
- `src/systems.ts`: heat, fire, hot air, wind and light. Objects take part by declaring a
  material and emitters/winds/lights; no object knows about another. A wind stops at the first
  fixed thing on its middle line (a nailed board, a wall). Light: `lights()` returns
  glows (candle, match; everything burning glows by itself) and beams (lamp, flashlight);
  `lightAt(game, p, e)` says how much falls on `e` at p, with shadows: whatever solid is in between blocks it.
  A beam that shines on an object with `bend` (mirror, magnifying glass) goes on from there as the
  beam `bend` returns, a few times at most; aimed clicks bounce the same way.
- Wireless switching (no cords): an appliance (`appliance: true`) switches like a tap when it gets
  a **click** (`src/clicks.ts`): `aimClick` finds the first appliance in a beam (the remote),
  `nearestAppliance` the closest one within a radius (doorbell, scale, clapper), `click` sends it
  with a faint red beam. **Loud sounds** (`LOUD` in `src/sound.ts`: bangs, pops, the bell, the
  gong, a ringing alarm) reach every object's `hear(game, e, noise)` on the next step, sound on
  or off (the clapper). **Hits**: whatever runs hard into a part (it loses over about 1.2 units/s
  there, an impact you'd hear) calls that object's `hit(game, e, part, at, speed, by)`; a switch
  checks `at` against where it is and flips (the toaster's switch, the flashlight's button).
- `src/objects/<kind>.ts`: one file per object. Copy a small one (`basics.ts`) to start.
- `src/sound.ts`: synthesized sound effects, no audio files. `sfx(name, { x, y, strength })` for a
  one-shot, `hum(key, name, opts)` every step for a loop (fan, fire). Impacts come from `Game.impacts`
  (set `material.sound` for wood, metal, soft, glass); `tests/sound.mjs` renders every sound to
  `tests/out/sounds/*.wav` and checks levels.
- `src/fluid/`: water and sand, particles that only exist while the machine runs (game.fluid; every
  Play starts without any, Stop takes them away): `pbf.ts` steps them in the game's step, coupled
  both ways to the bodies (they push, float and weigh things down; `material.floats`, wood and balls, floats
  however heavy the game makes it), `render.ts` draws them. Only
  objects make them: water from the kitchen tap, a full bucket or kettle tipped over, a melting ice
  cube, the watering can, the water pistol, a squeezed sponge and the coffee maker; sand from a slit
  sandbag. Water is capped at 5000 particles: past that,
  the oldest floor puddles dry up. Objects use `emit` (let one out), `count` / `remove` (in a box on
  a part), `follow` (what is in a box goes along with the part), `near` (around a point) and
  `touched` (what ran into a part in the last step). Once they all lie still, they sleep until a body
  near them moves or something adds, takes or pushes one. What they do to the rest is in `systems.ts`:
  sand and water put out fire, water soaks paper and cardboard (`material.soaks`; `soggy(part)`:
  limp, won't burn, cardboard tears under a weight) and heat (`heatAt`, hot winds) boils it off.
- `src/rope.ts`: string and rope segments (`objects/string.ts`: string, and the rope a drawing turns into). `src/strokes.ts`: drawing. `src/input.ts`: gestures.
- `src/sprites/`: SVG sprites in the style of `art/STYLE.md` (reference sheet `art/reference.png`).
  `node tools/sheet.cjs <dir>` renders a contact sheet to check new sprites against it.
