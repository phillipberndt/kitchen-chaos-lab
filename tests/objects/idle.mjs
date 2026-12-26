// The running machine's sleep (Game.asleep, Game.idle): it may only stop stepping where nothing
// would have happened anyway. Each machine runs twice from Play, once stepped all the way (game.step)
// and once through game.advance, which sleeps when the machine is idle, with a wake (input that
// changes nothing) every few seconds; both must end in the same state. A difference is an object
// that said it was idle while something was still to happen (ObjectDef.idle).
import { examples } from '../../tools/examples.mjs';

/** Runs snapshot `snap` both ways for `seconds` (in the page); { ok, slept, diff }. */
function same(snap, seconds) {
  const { game, restore, play } = window.kcl, STEP = 1 / 60, n = Math.round(seconds * 60), WAKE = 4 * 60;
  // rt's plain values, but the wall-clock stamps (performance.now()) of short squash animations.
  const WALL = ['squeezed', 'pressedAt', 'jiggle', 'spunAt', 'wiggle'];
  const prim = (o) => Object.entries(o).filter(([k, v]) => !WALL.includes(k) && (v === null || typeof v !== 'object' && typeof v !== 'function')).sort();
  // (Ids of things made while it runs depend on what ran before; a time stamp of this step or the last reads "now".)
  const state = () => {
    const out = [], now = (v) => !Number.isInteger(v) && (Math.abs(v - game.time) < 1e-6 || Math.abs(v - game.time + STEP) < 1e-6);
    const json = (o) => JSON.stringify(o, (_, v) => typeof v === 'number' && now(v) ? 'now' : v);
    for (const e of [...game.entities.values()].sort((a, b) => a.id - b.id)) {
      out.push(`${e.def.kind} ${json(e.state)} ${json(prim(e.rt))}`);
      for (const p of e.parts) {
        if (p.removed) { out.push(`${e.def.kind} gone`); continue; }
        const t = p.body.translation(), v = p.body.linvel();
        out.push(`${e.def.kind} ${[t.x, t.y, p.body.rotation(), v.x, v.y, p.body.angvel(), p.T, p.burn, p.wet ?? 0].join(' ')}`);
      }
    }
    const f = game.fluid.pool;
    out.push(`fluid ${f.n} ${f.asleep} ${Array.from(f.x.subarray(0, f.n)).join(',')} ${Array.from(f.y.subarray(0, f.n)).join(',')}`);
    out.push(`seed ${game.seed}`);
    return out;
  };
  const start = () => { restore(snap); play(); game.paused = false; };
  start();
  for (let i = 0; i < n; i++) { game.step(); game.render(); }
  const a = state();
  start();
  let slept = 0;
  for (let i = 0; i < n; i++) {
    if (i % WAKE === 0) game.wake();
    if (game.asleep) slept++;
    game.advance(STEP);
    game.render();
  }
  const b = state();
  game.paused = true;
  const diff = a.map((x, i) => x === b[i] ? null : [x.slice(0, 300), (b[i] ?? '').slice(0, 300)]).filter((d) => d).slice(0, 3);
  return { ok: !diff.length && a.length === b.length, slept: +(slept / n).toFixed(2), diff };
}

/** A room built in the page by `build` (with window.kcl's API, in build mode), as a snapshot. */
function built(build) {
  const { game, restore, buildRelease } = window.kcl;
  restore({ v: 1, entities: [], pins: [] });
  /** Let go at (x, y) as a player would, then tapped `taps` times while building (switched on, wound, filled). */
  const put = (kind, x, y, taps = 0, state) => {
    const e = game.add(kind, x, y, state);
    buildRelease(game, [e], e, e.parts[0]);
    game.refresh();
    for (let i = 0; i < taps && e.def.buildPoke; i++) { e.def.buildPoke(game, e, e.parts[0], e.parts[0].body.translation()); buildRelease(game, [e], e, e.parts[0]); game.refresh(); }
    return e;
  };
  build(put, game);
  return game.save();
}

/** Every object kind, a few at a time side by side, as they come and tapped once while building (switched on, wound, lit). */
function census(group) {
  const kinds = [...window.kcl.registry.keys()].filter((k) => k !== 'stroke' && k !== 'rope').sort();
  return kinds.slice(group * 6, group * 6 + 6);
}

const GROUPS = 22;

/** Machines that run by themselves and come to rest after a while: clocks, heat, water and sand (put(kind, x, y, taps, state), in the page). */
const machines = {
  'toast pops and the toaster cools': (put) => { put('toaster', 0, -0.6, 1); put('bread', 0, -1.6); },
  'a kettle boils on a toaster': (put) => { put('toaster', 0, -0.6); put('kettle', 0, -1.6, 0, { water: 90 }); },
  'an egg timer rings into dominoes': (put) => { put('eggtimer', -2.4, -0.33, 1); [0.6, 1.2, 1.8, 2.4].map((x) => put('domino', x - 1.8, -0.4)); },
  'an alarm clock rings': (put) => put('alarmclock', 0, -0.4, 1),
  'a bucket tipped over soaks paper, cardboard and a sponge': (put, game) => {
    put('bucket', -1, -0.5, 2); put('paper', 0.6, -0.1); put('sponge', 1.8, -0.2); put('domino', 2.8, -0.4);
    window.kcl.nextLook(game, window.kcl.makeStroke(game, [{ x: 3.5, y: -0.1 }, { x: 5, y: -0.1 }]), 0.3);
  },
  'a full bucket with a duck in it': (put) => { put('bucket', 0, -0.5, 1); put('duck', 0, -1.4); },
  'a full bucket on a seesaw': (put, game) => { const s = put('seesaw', 0, -0.25); const hi = game.localToWorld(s.parts[1], { x: 0.48, y: -0.5 }); put('bucket', hi.x, hi.y - 0.2, 1); },
  'an ice cube melts on a toaster': (put) => { put('toaster', 0, -0.6); put('ice', 0, -1.5); },
  'a slit sandbag empties onto a candle': (put) => { put('candle', 0, -0.3); put('sandbag', 0, -2, 0, { hole: { x: 0, y: 0.3 } }); },
  'popcorn in the microwave': (put) => { put('microwave', 0, -0.6, 1); put('popcornbag', 0, -0.6); },
  'the coffee maker brews into a cup': (put) => { put('coffeemaker', 0, -0.6); put('teacup', 0.3, -0.2); },
  'a candle burns paper on a shelf above it': (put, game) => { window.kcl.makeStroke(game, [{ x: -1, y: -1.2 }, { x: 1, y: -1.2 }]); put('candle', 0, -0.3); put('paper', 0, -1.4); },
  'a book on the scale': (put) => { put('scale', 0, -0.2); put('book', 0, -0.8); },
  'wound teeth chatter off a shelf': (put) => put('teeth', 0, -0.3, 1),
  'a spinning top': (put) => put('top', 0, -0.4, 1),
  'a yo-yo, soda and a slinky': (put) => { put('yoyo', -3, -0.3, 1); put('soda', 0, -0.4, 1); put('slinky', 3, -0.2, 1); },
};

export const checks = [
  ...examples.map((x) => ({
    name: `sleep: ${x.name} ends as it does stepped all the way`,
    fn: `(${same})(window.kcl.examples['./examples/${x.name}.json'], 60)`,
  })),
  ...[false, true].flatMap((tap) => Array.from({ length: GROUPS }, (_, g) => ({
    name: `sleep: objects ${g * 6 + 1}-${g * 6 + 6}${tap ? ', tapped while building,' : ''} end as they do stepped all the way`,
    fn: `(() => {
      const kinds = (${census})(${g});
      if (!kinds.length) return true;
      const snap = (${built})((put) => kinds.forEach((k, i) => put(k, -12 + i * 5, -1.5, ${+tap})));
      return { ...(${same})(snap, 30), kinds };
    })()`,
  }))),
  ...Object.entries(machines).map(([name, build]) => ({
    name: `sleep: ${name} ends as stepped all the way`,
    fn: `(${same})((${built})(${build}), 60)`,
  })),
  { name: 'sleep: an egg timer counting down with nothing moving keeps the machine awake', fn: `(() => {
    const { game, play } = window.kcl;
    const snap = (${built})((put) => put('eggtimer', 0, -0.4, 1));
    window.kcl.restore(snap); play(); game.paused = false;
    const timer = [...game.entities.values()].find((e) => e.def.kind === 'eggtimer');
    let asleepWhileCounting = 0, still = 0, slept = false;
    for (let i = 0; i < 30 * 60; i++) {
      if (timer.state.t > 0 && timer.parts[0].body.isSleeping()) { still++; if (game.asleep) asleepWhileCounting++; }
      game.advance(1 / 60);
      if (game.asleep) { slept = true; break; }
    }
    game.paused = true;
    return { ok: still > 60 && !asleepWhileCounting && slept && !(timer.state.t > 0) && !(timer.state.ring > 0), still, asleepWhileCounting, slept };
  })()` },
];
