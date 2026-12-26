export const checks = [
  { name: 'rests on the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('mentos', 0, -0.3);
    t.run(3);
    const v = m.parts[0].body.linvel();
    return { ok: Math.hypot(v.x, v.y) < 0.01 && Math.abs(m.parts[0].body.angvel()) < 0.01 && t.sane() === true };
  } },
  { name: 'rolls down a ramp into an open bottle lying at its foot: rocket', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3.5, y: -1.4 }, { x: -1.1, y: -0.35 }]);
    game.addPin({ x: -3.3, y: -1.3 }); game.addPin({ x: -1.4, y: -0.48 });
    const b = game.add('soda', 0, -0.25, { open: true }); b.parts[0].body.setRotation(-Math.PI / 2, true); // neck to the left, at the ramp
    const m = game.add('mentos', -3.2, -1.8);
    let x = 0;
    for (let i = 0; i < 8 * 60; i++) { game.step(); x = Math.max(x, b.parts[0].body.translation().x); }
    return { ok: m.removed && x > 8 && t.sane() === true, x, gone: !!m.removed };
  } },
  { name: 'let go above a closed bottle it pops the cap and goes in', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.6);
    const m = game.add('mentos', 0.5, -2);
    t.run(0.2);
    const took = b.def.catchRelease(game, b, m);
    return { ok: took && m.removed && b.state.open && b.state.mega && b.state.jet > 1 };
  } },
  { name: 'not taken by an empty bottle or from far away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.6, { soda: 0.05, open: true }), c = game.add('soda', 3, -0.6);
    const m = game.add('mentos', 0, -1.4), far = game.add('mentos', 5.5, -1.4);
    t.run(0.2);
    return { ok: !b.def.catchRelease(game, b, m) && !c.def.catchRelease(game, c, far) && !m.removed && !far.removed };
  } },
  { name: 'burns over a candle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const m = game.add('mentos', 0, -1.15); game.addPin({ x: 0, y: -1.15 });
    t.run(6);
    return { ok: !!m.removed };
  } },
];
