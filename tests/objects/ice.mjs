export const checks = [
  { name: 'rests stably and does not melt at room temperature', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const i = game.add('ice', 0, -0.4);
    t.run(3);
    const v = i.parts[0].body.linvel();
    return { ok: !i.removed && i.state.size === 1 && Math.hypot(v.x, v.y) < 0.01 && t.sane() === true, size: i.state.size, v };
  } },
  { name: 'slippery: the same shove sends it skidding much further than a domino', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const i = game.add('ice', 0, -0.25);
    t.run(0.5);
    i.parts[0].body.setLinvel({ x: 3, y: 0 }, true);
    // Same shove for the domino lying flat: it stops almost at once.
    const d = game.add('domino', -3, -0.12); d.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(0.3);
    d.parts[0].body.setLinvel({ x: 3, y: 0 }, true);
    const x0 = t.pos(i).x, d0 = t.pos(d).x;
    t.run(0.6);
    const slid = t.pos(i).x - x0, dslid = t.pos(d).x - d0;
    return { ok: slid > 1 && dslid < slid / 2, slid, dslid };
  } },
  { name: 'melts away over a candle, steaming', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const i = game.add('ice', 0, -1.6);
    i.parts[0].body.setGravityScale(0, true);
    t.run(1.5);
    const mid = i.state.size;
    t.run(5);
    return { ok: mid < 0.9 && !!i.removed, mid, gone: !!i.removed };
  } },
  { name: 'dropped onto a candle it puts the flame out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5);
    t.run(0.5);
    const i = game.add('ice', 0.1, -2.2);
    t.run(2);
    return { ok: !c.state.lit && !i.removed && t.sane() === true, lit: c.state.lit, size: i.state.size };
  } },
  { name: 'a lit match touching ice goes out with a hiss', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('ice', 0, -0.21);
    const m = game.add('match', -0.5, -0.6, { lit: true });
    t.run(1.5);
    return { ok: !m.state.lit && !m.state.spent, lit: m.state.lit };
  } },
  { name: 'ice in a running toaster keeps it cool for a while, then sizzles away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    const i = game.add('ice', 0.1, -1.2);
    t.run(1.5);
    const inSlot = game.inSensor(T.rt.slot).some((x) => x.entity === i);
    T.def.poke(game, T); t.run(3);
    const cool = T.parts[0].T;
    for (let k = 0; k < 20 * 60 && !i.removed; k++) { game.step(); if (!T.state.latched) T.def.poke(game, T); }
    return { ok: inSlot && cool < 200 && !!i.removed, inSlot, cool, gone: !!i.removed };
  } },
  { name: 'snapshot keeps a half-melted cube small', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const i = game.add('ice', 0, -0.3); i.state.size = 0.6; t.run(0.5);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const i2 = [...game.entities.values()].find((e) => e.def.kind === 'ice');
    t.run(1);
    const h = i2.parts[0].body.collider(0).halfExtents();
    return { ok: Math.abs(h.x - 0.21 * 0.6) < 0.01 && Math.abs(t.pos(i2).y + h.y) < 0.05, h, y: t.pos(i2).y };
  } },
  { name: 'melts in a hair dryer\'s hot wind', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('hairdryer', 2, -0.46, { on: false });
    // A book behind the cube keeps the wind from blowing it out of the blast.
    game.add('book', -0.3, -0.15);
    const i = game.add('ice', 0.5, -0.21);
    t.run(0.5);
    d.state.on = true;
    let gone = -1;
    for (let k = 0; k < 10 * 60 && gone < 0; k++) { game.step(); if (i.removed) gone = k / 60; }
    return { ok: gone > 0.5, gone, size: i.state.size };
  } },
  { name: 'melting on a running toaster it drips water as it goes, the toaster boils some off, a small puddle of real water is left once it is gone', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const ts = game.add('toaster', 0, -0.56);
    t.run(0.5);
    ts.def.poke(game, ts);
    const i = game.add('ice', 0.45, -1.4);
    t.run(1.5);
    let mid = -1;
    for (let k = 0; k < 30 * 60 && !i.removed; k++) { game.step(); if (mid < 0 && i.state.size < 0.7) mid = game.fluid.pool.n; }
    t.run(2);
    const f = game.fluid.pool, n = f.n, xs = Array.from(f.x.subarray(0, n));
    return { ok: !!i.removed && mid > 1 && mid < 14 && n >= 4 && n < 16 && xs.every((x) => Math.abs(x) < 3) && t.sane() === true, gone: !!i.removed, mid, n };
  } },
];
