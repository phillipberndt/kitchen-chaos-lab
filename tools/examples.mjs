// Example machines: builds each one with the game's own API, as a player would in build mode, and
// writes its snapshot to src/examples/<name>.json, which the game ships: a first visit (or a sweep
// of an empty room) opens one of them. Rerun after physics changes, then rebuild;
// tests/objects/examples.mjs checks that every example still reaches its finale.
//
// Usage: npx vite build --minify false && node tools/examples.mjs [--only name] [--shots]
//   prints the seconds each example takes to its finale for a few seeds;
//   --shots: tests/out/example-<name>-build.png and -finale.png on a phone-sized screen.
//
// Each example: build() runs in the page in build mode on an empty room, with window.ex's helpers
// (below); finale(find) runs in the page while it runs (find(kind): the entities of that kind)
// and says whether the last thing in the chain has happened.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveDist } from '../tests/serve.mjs';

export const examples = [
  {
    name: 'breakfast',
    idea: 'a domino row on a shelf knocks the champagne bottle, its cork bangs, the clapper hears it and pushes the toaster lever down: toast pops up',
    build: () => {
      const { put, lean, board, tap } = window.ex;
      board([-2.3, -2.8], [0.9, -2.8]);
      const ds = [-2.0, -1.45, -0.9].map((x) => put('domino', x, -3.2));
      lean(ds[0], 0.3);
      tap(put('champagne', 0.2, -3.4)); // lying, neck to the right
      put('clapper', -1.2, -0.3);
      put('toaster', 0.9, -0.6);
      put('bread', 0.9, -1.6);
    },
    finale: (find) => find('bread')[0].parts[0].body.translation().y < -2,
  },
  {
    name: 'rc-car',
    idea: 'a domino falls on the remote, whose click drives the toy car off into the doorbell, which switches the fan on: its wind blows the balloon along a shelf into the cactus',
    build: () => {
      const { put, lean, board } = window.ex;
      const d = put('domino', -2.2, -0.4);
      put('remote', -1.6, -0.2);
      lean(d, 0.35);
      put('toycar', -0.6, -0.2);
      put('doorbell', 1.3, -0.15);
      board([-2.0, -2.6], [1.8, -2.6]);
      put('cactus', -1.7, -3.2);
      put('balloon', 0.2, -3.0);
      put('fan', 1.3, -3.0, { on: false });
    },
    finale: (find) => !find('balloon').length,
  },
  {
    name: 'smash',
    idea: 'the toy train pushes the hammer off its shelf onto the mirror; the crash of glass makes the clapper switch the kettle on, which boils, whistles and blows the pinwheel round with its steam',
    build: () => {
      const { put, board, tap } = window.ex;
      board([-1.3, -2.8], [1.4, -2.8]);
      tap(put('toytrain', 0.7, -3.2)); // facing left
      const h = put('hammer', -0.75, -3.2);
      window.ex.lean(h, -Math.PI / 2); // head first to the shelf's end
      put('mirror', -1.7, -0.5);
      put('clapper', -0.7, -0.3);
      const kettle = tap(put('kettle', 1.6, -0.5)); // off
      const spout = window.kcl.game.localToWorld(kettle.parts[0], { x: -0.56, y: -0.17 });
      put('pinwheel', spout.x - 0.76, -0.73); // its hub up the steam's way
    },
    finale: (find) => Math.abs(find('pinwheel')[0].parts[1].body.angvel()) > 5,
  },
  {
    name: 'geyser',
    idea: "the Newton's cradle knocks a domino row along a shelf, the last domino tips the salt shaker over the shelf's end, its salt pours into the open soda bottle below: a soda geyser",
    build: () => {
      const { put, board, tap } = window.ex;
      board([-3.0, -2.6], [0.75, -2.6]);
      const c = put('cradle', -2.3, -3.3);
      tap(c, { x: -3.3, y: -3.3 }); // its left ball lifted
      [-1.15, -0.6].map((x) => put('domino', x, -3.1));
      put('saltshaker', 0.05, -3.0);
      tap(put('soda', 1.0, -0.8)); // cap off
    },
    finale: (find) => find('soda')[0].state.jet > 0,
  },
  {
    name: 'popcorn',
    idea: 'the fishing rod reels in the party popper\'s string: bang! The clapper switches the microwave on, and the popcorn bag in it puffs up and bursts',
    build: () => {
      const { put, board, tap } = window.ex, g = window.kcl.game;
      board([-2.1, -3.0], [-0.8, -3.0]);
      const rod = put('fishingrod', -1.5, -3.3);
      const popper = put('popper', 1.3, -0.2); // its ring under the rod's tip
      // The hook pulled out to the popper's ring and let go there: it catches the ring.
      const hook = rod.parts[2];
      rod.def.grabbed(g, rod, hook);
      hook.body.setTranslation(popper.parts.at(-1).body.translation(), true);
      g.refresh();
      window.kcl.buildRelease(g, [rod], rod, hook);
      rod.def.buildPoke(g, rod, rod.parts[0]); // reels in as the machine starts
      put('clapper', 2.3, -0.25);
      const mw = put('microwave', -1.5, -0.66);
      put('popcornbag', -1.6, -1.0);
      mw.def.buildPoke(g, mw, mw.parts[1], mw.parts[1].body.translation()); // door shut
    },
    finale: (find) => !find('popcornbag').length,
  },
  {
    name: 'bowling',
    idea: 'a marble rolls down onto the doorbell, whose click flicks the lighter; it lights the candle, which burns through the rope holding the bucket aside: the bucket swings down and bowls a strike',
    build: () => {
      const { put, board, rope, tap } = window.ex, g = window.kcl.game;
      board([-2.4, -5.0], [-1.5, -5.0]);
      board([0.9, -2.15], [2.2, -2.15]);
      const bucket = g.add('bucket', 0.4, -2.6);
      g.refresh();
      const bail = g.localToWorld(bucket.parts[0], { x: 0, y: -0.62 });
      rope([-1.55, -5.0], [bail.x, bail.y]);
      rope([bail.x + 0.02, bail.y], [2.2, -3.5]);
      g.addPin({ x: 2.18, y: -3.49 }); // a tack on the rope's end
      tap(put('candle', 1.3, -2.5)); // out
      put('lighter', 1.8, -2.4);
      board([1.05, -1.55], [1.95, -0.85]);
      put('doorbell', 2.3, -0.3);
      put('marble', 1.2, -1.75);
      board([-2.6, -1.0], [-0.6, -1.0]);
      put('bowlingpins', -1.6, -1.5);
    },
    finale: (find) => find('bowlingpin').some((p) => p.state.strikes > 0),
  },
  {
    name: 'timber',
    idea: 'the tennis ball left in mid-air drops onto a ramp and rolls into a tall cardboard sheet, which falls like a tree onto the whoopee cushion: pfffrt! The clapper switches the hair dryer on, whose hot wind blows the balloon away and pops it',
    build: () => {
      const { put, float, board, cardboard, tap } = window.ex;
      board([3.3, -2.6], [1.2, -1.5]);
      float('tennisball', 3.0, -3.8);
      cardboard([0.95, -0.08], [0.95, -1.95]);
      put('whoopee', -0.5, -0.2);
      put('clapper', -1.45, -0.3);
      tap(put('hairdryer', -2.4, -0.5)); // off
      put('balloon', -3.4, -0.5);
    },
    finale: (find) => !find('balloon').length,
  },
  {
    name: 'splash',
    idea: "a marble rolls into the water pistol's grip; its jet knocks the domino row into the full bucket, which tips over the shelf's end and pours onto a cardboard bridge: soaked, it tears under its marble, which drops onto the desk bell",
    build: () => {
      const { put, board, cardboard, tap } = window.ex;
      board([-3.9, -3.75], [-3.25, -3.35]);
      board([-3.25, -3.3], [-1.9, -3.3]);
      put('marble', -3.7, -4.1);
      put('waterpistol', -2.6, -3.6); // its jet over the lower shelf, at the dominoes' tops
      board([-1.4, -3.0], [1.75, -3.0]);
      [-1.0, -0.45, 0.1].map((x) => put('domino', x, -3.3));
      tap(put('bucket', 0.85, -3.5)); // full; tipped, its mouth sticks out over the shelf's end
      board([1.65, -1.4], [2.05, -1.4]);
      board([3.25, -1.4], [3.65, -1.4]);
      cardboard([1.25, -1.54], [4.05, -1.54]); // a bridge over the two ledges, ends well past them
      put('marble', 2.45, -1.8);
      put('bell', 2.45, -0.3);
    },
    finale: (find) => find('bell')[0].state.ring > 0,
  },
];

/** Helpers for build(), set up in the page. */
function helpers() {
  const { game: g, buildRelease, makeStroke, nextLook } = window.kcl;
  window.ex = {
    /** An object let go at (x, y): it settles as a player's would. */
    put(kind, x, y, state) { const e = g.add(kind, x, y, state); buildRelease(g, [e], e, e.parts[0]); g.refresh(); return e; },
    /** A tap while building (at `at`, by default its middle): how it starts (a bottle laid down, a kettle off). */
    tap(e, at = e.parts[0].body.translation()) { e.def.buildPoke(g, e, e.parts[0], at); buildRelease(g, [e], e, e.parts[0]); g.refresh(); return e; },
    /** Tipped by `a` (rad) where it stands, to start the machine (a leaning domino). */
    lean(e, a) { e.parts[0].body.setRotation(a, true); g.refresh(); },
    /** An object let go high above what is under it: it stays in mid-air and falls once the machine runs. */
    float(kind, x, y, state) { const e = g.add(kind, x, y, state); buildRelease(g, [e], e, e.parts[0], 0); g.refresh(); return e; },
    /** A board drawn from a to b ([x, y]). */
    board(a, b) { const e = makeStroke(g, [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }]); g.refresh(); return e; },
    /** Loose cardboard drawn from a to b: a board held still on once. It stays where drawn and falls once the machine runs. */
    cardboard(a, b) { const e = nextLook(g, window.ex.board(a, b), 0.3)[0]; g.refresh(); return e; },
    /** A rope drawn from a to b: a board held still on twice (cardboard, then rope); its ends tie on to what they are at. */
    rope(a, b) { let e = window.ex.board(a, b); for (let i = 0; i < 2; i++) e = nextLook(g, e, 0.3)[0]; g.refresh(); return e; },
  };
}

/**
 * Runs the example snapshot `snap` from Play for each seed until finale(find), in the page; returns
 * the seconds it took per seed (null: not within 25 s).
 */
export function finaleTimes(snap, finale, seeds) {
  const { game, restore, play } = window.kcl;
  const find = (k) => [...game.entities.values()].filter((e) => e.def.kind === k && !e.removed);
  return seeds.map((seed) => {
    restore({ ...snap, seed });
    play();
    game.paused = true;
    for (let i = 0; i < 25 * 60; i++) { if (finale(find)) return +(i / 60).toFixed(2); game.step(); }
    return null;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const only = arg('--only'), shots = process.argv.includes('--shots');
  const out = path.resolve('tests/out');
  fs.mkdirSync(out, { recursive: true });
  const server = await serveDist();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page.on('pageerror', (e) => console.log('page error:', String(e)));
  for (const x of examples.filter((x) => !only || x.name === only)) {
    // A fresh page each, so nothing left over from the one before changes how it is built.
    await page.goto(server.url);
    await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
    await page.evaluate(helpers);
    const snap = await page.evaluate(`(() => { window.kcl.restore({ v: 1, entities: [], pins: [] }); (${x.build})(); return window.kcl.game.save(); })()`);
    fs.writeFileSync(`src/examples/${x.name}.json`, JSON.stringify(snap) + '\n');
    const times = await page.evaluate(`(${finaleTimes})(${JSON.stringify(snap)}, ${x.finale}, [1, 2, 3, 4])`);
    console.log(`${x.name}: ${snap.entities.length} entities, finale after ${times.map((t) => t ?? 'never').join(' / ')} s`);
    if (!shots) continue;
    await page.evaluate((s) => { window.kcl.showExample(s); window.kcl.game.paused = false; }, snap);
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `example-${x.name}-build.png`) });
    await page.evaluate(`(() => {
      const { game, play } = window.kcl, find = (k) => [...game.entities.values()].filter((e) => e.def.kind === k && !e.removed);
      play(); game.paused = true;
      for (let i = 0; i < 25 * 60 && !(${x.finale})(find); i++) game.step();
      for (let i = 0; i < 30; i++) game.step();
    })()`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `example-${x.name}-finale.png`) });
  }
  await browser.close();
  server.close();
}
