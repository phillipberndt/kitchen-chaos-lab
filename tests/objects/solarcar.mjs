// Solar car: drives while light falls on its panel, stops in the dark or a shadow; a tap turns it round.
export const checks = [
  { name: 'in the dark it stands still', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('solarcar', 0, -0.3);
    t.run(1);
    const x0 = t.pos(c).x;
    t.run(3);
    return { ok: Math.abs(t.pos(c).x - x0) < 0.02 && Math.abs(c.parts[0].body.rotation()) < 0.05 && t.sane() === true, dx: t.pos(c).x - x0 };
  } },
  { name: 'in a flashlight beam it drives off, and stops when the beam fades out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('flashlight', -1.5, -0.15);
    const c = game.add('solarcar', 0.5, -0.3);
    t.run(1);
    const x1 = t.pos(c).x;
    t.run(6);
    const x2 = t.pos(c).x;
    t.run(2);
    return { ok: x1 > 0.7 && x2 > 4 && x2 < 8 && Math.abs(c.parts[0].body.linvel().x) < 0.05 && Math.abs(t.pos(c).x - x2) < 0.05 && t.sane() === true, x1, x2, x3: t.pos(c).x };
  } },
  { name: 'a book standing in the beam casts a shadow: it stands still until the book is gone', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('flashlight', -1.5, -0.15);
    const b = game.add('book', -0.3, -0.6);
    b.parts[0].body.setRotation(Math.PI / 2, true);
    const c = game.add('solarcar', 0.6, -0.3);
    t.run(2);
    const still = Math.abs(t.pos(c).x - 0.6) < 0.05;
    b.parts[0].body.setTranslation({ x: -0.3, y: -3 }, true);
    t.run(1);
    return { ok: still && t.pos(c).x > 1, still, x: t.pos(c).x };
  } },
  { name: 'by a candle it creeps along; under a lamp it drives out of the light and stops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', -0.6, -0.5);
    const c = game.add('solarcar', 0.2, -0.3);
    t.run(1);
    const crept = t.pos(c).x - 0.2;
    t.reset();
    const L = game.add('lamp', 0, -0.1);
    t.run(0.5);
    const l = game.lights[0];
    const spot = { x: l.x + l.dx * 2, y: l.y + l.dy * 2 };
    const d = game.add('solarcar', spot.x, -0.3);
    t.run(0.5);
    const lit = Math.abs(t.pos(d).x - spot.x) > 0.05;
    t.run(6);
    void L;
    const x = t.pos(d).x;
    t.run(1);
    return { ok: crept > 0.1 && lit && Math.abs(t.pos(d).x - x) < 0.02 && t.sane() === true, crept, lit, x };
  } },
  { name: 'tap turns it round', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('flashlight', -1.5, -0.15);
    const c = game.add('solarcar', 1, -0.3);
    t.run(0.7);
    const x0 = t.pos(c).x;
    c.def.poke(game, c);
    t.run(0.8);
    return { ok: x0 > 1.3 && t.pos(c).x < x0 - 0.5 && c.state.dir === -1, x0, x: t.pos(c).x };
  } },
];
