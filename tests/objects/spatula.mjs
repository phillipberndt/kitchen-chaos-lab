// Spatula checks. Its origin is the middle of the blade; the handle rises to the right (+x).
export const checks = [
  { name: 'rests on its blade with the handle up, an egg on the blade', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('spatula', 0, -0.04), egg = game.add('egg', -0.04, -0.3);
    t.run(2);
    const p = t.pos(s), a = s.parts[0].body.rotation();
    t.run(1);
    const moved = Math.hypot(t.pos(s).x - p.x, t.pos(s).y - p.y);
    return { ok: moved < 0.01 && Math.abs(a) < 0.02 && !egg.state.broken && t.sane() === true, moved, a };
  } },
  { name: 'a marble dropped on the handle throws the egg up and forward, turning over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('spatula', 0, -0.04), egg = game.add('egg', -0.04, -0.3);
    t.run(1);
    const y0 = t.pos(egg).y;
    game.add('marble', 0.85, -1.6);
    let top = y0, turn = 0;
    for (let i = 0; i < 150; i++) { game.step(); top = Math.min(top, egg.parts[0].body.translation().y); if (!egg.state.broken) turn = Math.max(turn, egg.parts[0].body.rotation()); }
    const x = t.pos(egg).x;
    return { ok: y0 - top > 1 && x > 2.8 && x < 4.5 && turn > 2 && t.sane() === true, rise: y0 - top, x, turn, flipAt: s.rt.flipAt };
  } },
  { name: 'a tap throws bread just as far; a marble landing on the blade throws nothing', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('spatula', 0, -0.04), bread = game.add('bread', -0.04, -0.5);
    t.run(1);
    s.def.poke(game, s, s.parts[0], t.pos(s));
    t.run(2.5);
    const x = t.pos(bread).x;
    t.reset();
    const s2 = game.add('spatula', 0, -0.04);
    t.run(1);
    game.add('marble', -0.1, -1.6);
    t.run(1.5);
    return { ok: x > 2.5 && x < 5 && s2.rt.flipAt === undefined && t.sane() === true, x, flip: s2.rt.flipAt };
  } },
  { name: 'heats up on a running toaster and glows', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    // Handle clear of the toaster's lever.
    const s = game.add('spatula', -0.55, -1.3);
    t.run(1);
    T.def.poke(game, T);
    t.run(4);
    return { ok: T.state.latched && s.parts[0].T > 100 && t.sane() === true, T: s.parts[0].T, latched: T.state.latched };
  } },
  { name: 'a magnet hung above lifts it off the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('spatula', 0, -0.04);
    t.run(1);
    const m = game.add('magnet', 0, -1.65);
    m.parts.forEach((p) => p.body.setRotation(Math.PI, true));
    game.addPin({ x: -0.27, y: -1.85 }); game.addPin({ x: 0.27, y: -1.85 });
    t.run(2);
    return { ok: t.pos(s).y < -0.6 && t.sane() === true, y: t.pos(s).y };
  } },
];
