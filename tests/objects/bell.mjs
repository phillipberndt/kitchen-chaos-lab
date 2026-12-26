// Desk bell: rings when something lands on it or on a tap; the ding shakes what is near.
export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bell', 0, -0.25);
    t.run(2);
    const p0 = t.pos(b);
    t.run(2);
    const p1 = t.pos(b), v = b.parts[0].body.linvel();
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.hypot(v.x, v.y) < 0.01 && Math.abs(b.parts[0].body.rotation()) < 0.02 && p1.y > -0.3, p0, p1 };
  } },
  { name: 'a tap rings it for about a second', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bell', 0, -0.25);
    t.run(0.5);
    b.def.poke(game, b);
    let n = 0;
    for (let i = 0; i < 120; i++) { game.step(); if (b.state.ring > 0) n++; }
    return { ok: n > 50 && n < 65, frames: n };
  } },
  { name: 'a marble dropped on it rings it once and stays put', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bell', 0, -0.25);
    t.run(0.5);
    game.add('marble', 0.02, -1.5);
    let rings = 0, was = 0;
    for (let i = 0; i < 4 * 60; i++) { game.step(); if (b.state.ring > was + 0.5) rings++; was = b.state.ring; }
    return { ok: rings === 1 && t.sane() === true, rings };
  } },
  { name: 'the ding topples a domino standing next to it, away from the bell', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bell', 0, -0.25);
    const d = game.add('domino', 0.75, -0.4);
    t.run(1);
    b.def.poke(game, b);
    t.run(2);
    const a = d.parts[0].body.rotation();
    return { ok: Math.abs(Math.sin(a)) > 0.8 && t.pos(d).x > 0.8, a, x: t.pos(d).x };
  } },
  { name: 'the ding leaves things further than 1 unit alone', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bell', 0, -0.25);
    const d = game.add('domino', 1.6, -0.4);
    t.run(1);
    const p0 = t.pos(d);
    b.def.poke(game, b);
    t.run(1);
    const p1 = t.pos(d);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.002 && Math.abs(d.parts[0].body.rotation()) < 0.01, p0, p1 };
  } },
  { name: 'a domino row through a bell keeps going', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const left = [-2.4, -1.85, -1.3, -0.75].map((x) => game.add('domino', x, -0.4));
    game.add('bell', 0, -0.25);
    const right = [0.75, 1.3, 1.85].map((x) => game.add('domino', x, -0.4));
    t.run(0.5);
    const p = left[0].parts[0].body;
    p.applyImpulseAtPoint({ x: 0.15, y: 0 }, { x: p.translation().x, y: p.translation().y - 0.35 }, true);
    t.run(5);
    const down = (d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.25;
    return { ok: right.every(down) && t.sane() === true, right: right.map((d) => d.parts[0].body.rotation()) };
  } },
  { name: 'marble on the bell, ding, a domino falls onto the remote: the fan comes on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 1.5, -0.35, { on: false });
    t.run(0.3);
    game.add('bell', -2, -0.25);
    game.add('domino', -1.3, -0.4);
    const r = game.add('remote', -0.6, -0.15);
    t.run(0.5);
    game.add('marble', -2, -2);
    t.run(3);
    return { ok: fan.state.on === true && r.state.facing === 1 && t.sane() === true, on: fan.state.on };
  } },
  { name: 'a book left on it holds it down: taps only clack until it is lifted', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bell', 0, -0.25);
    t.run(0.5);
    const book = game.add('book', 0, -1.2);
    t.run(1.5);
    const pressed = b.state.pressed;
    b.state.ring = 0;
    b.def.poke(game, b);
    const silent = b.state.ring === 0;
    game.remove(book);
    t.run(0.3);
    b.def.poke(game, b);
    return { ok: pressed && silent && !b.state.pressed && b.state.ring > 0.5, pressed, silent, ring: b.state.ring };
  } },
  { name: 'let go a bit off the middle of a gap between two dominoes, it comes down in the middle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('domino', -0.85, -0.4); game.add('domino', 0.85, -0.4);
    const b = game.add('bell', 0.35, -1.5);
    t.run(0.3);
    game.held = b.parts[0];
    game.step();
    game.held = null;
    t.run(1.5);
    return { ok: Math.abs(t.pos(b).x) < 0.05 && Math.abs(b.parts[0].body.rotation()) < 0.05, x: t.pos(b).x };
  } },
  { name: 'metal: the magnet pulls it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bell', 0, -0.25);
    game.add('magnet', 1.4, -0.3);
    t.run(0.3);
    const x0 = t.pos(b).x;
    t.run(2);
    return { ok: t.pos(b).x - x0 > 0.2, x0, x1: t.pos(b).x };
  } },
  { name: 'restored from a snapshot it stays quiet and stays pressed', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('bell', 0, -0.25);
    game.add('marble', 0, -0.8);
    game.add('bell', 3, -0.25);
    game.add('book', 3, -1.2);
    t.run(2);
    game.add('domino', 0.75, -0.5); // after the marble's ding
    t.run(1.5);
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const bells = () => [...game.entities.values()].filter((e) => e.def.kind === 'bell').sort((a, b) => t.pos(a).x - t.pos(b).x);
    const domino = [...game.entities.values()].find((e) => e.def.kind === 'domino');
    let rang = 0, unpressed = 0;
    for (let i = 0; i < 120; i++) {
      game.step();
      const [a, b] = bells();
      rang = Math.max(rang, a.state.ring, b.state.ring);
      if (!b.state.pressed) unpressed++;
    }
    const tilt = Math.abs(domino.parts[0].body.rotation());
    return { ok: rang === 0 && unpressed === 0 && tilt < 0.1 && t.sane() === true, rang, unpressed, tilt };
  } },
];
