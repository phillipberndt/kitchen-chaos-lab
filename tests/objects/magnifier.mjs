// Magnifying glass: a beam through its lens focuses into a hot spot behind it.
export const checks = [
  { name: 'flashlight light through the lens sets paper behind it alight; without the lens it does not', fn: () => {
    const { game } = window.kcl;
    const run = (lens) => {
      t.reset();
      game.add('flashlight', -2.5, -0.15);
      if (lens) game.add('magnifier', -0.3, -0.3);
      const paper = game.add('paper', 0.4, -0.05);
      t.run(3);
      return paper.removed || paper.parts[0].burn > 0;
    };
    const lit = run(true), plain = run(false);
    return { ok: lit && !plain, lit, plain };
  } },
  { name: 'the spot lights a match and pops a popcorn bag; light still goes on past the lens', fn: () => {
    const { game, lightAt } = window.kcl;
    t.reset();
    game.add('flashlight', -2.5, -0.15);
    game.add('magnifier', -0.3, -0.3);
    const m = game.add('match', 0.4, -0.05);
    m.parts[0].body.setRotation(Math.PI, true); // head towards the lens
    t.run(0.3);
    const past = lightAt(game, { x: 2, y: -0.15 });
    t.run(2);
    const lit = m.state.lit;
    t.reset();
    game.add('flashlight', -2.5, -0.15);
    game.add('magnifier', -0.3, -0.3);
    const bag = game.add('popcornbag', 0.5, -0.3);
    t.run(8);
    return { ok: lit && past > 0.1 && bag.removed, lit, past, bag: bag.removed };
  } },
  { name: 'no light, no spot; out of the beam, no spot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('flashlight', -2.5, -0.15);
    const l = game.add('magnifier', -0.3, -1.5);
    l.parts[0].body.setGravityScale(0, true);
    t.run(0.5);
    const off = !l.rt.focus;
    l.parts[0].body.setTranslation({ x: -0.3, y: -0.3 }, true);
    t.run(0.3);
    const on = !!l.rt.focus;
    f.def.poke(game, f);
    t.run(0.3);
    return { ok: off && on && !l.rt.focus && game.emitters.length === 0, off, on };
  } },
  { name: 'a mirror can send the beam through it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('flashlight', 0, -2.4);
    f.parts[0].body.setRotation(Math.PI / 2, true);
    f.parts[0].body.setGravityScale(0, true);
    game.add('mirror', 0, -0.5);
    const l = game.add('magnifier', 1.3, -0.4);
    l.parts[0].body.setGravityScale(0, true);
    t.run(0.5);
    return { ok: !!l.rt.focus, focus: l.rt.focus };
  } },
  { name: 'a lens off the middle of a lamp cone still focuses, and the spot stays by the beam on a long shelf', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const lamp = game.add('lamp', 0, -0.1);
    t.run(0.5);
    const c = game.lights.find((l) => l.from === lamp);
    const along = 1.2, side = 0.4, nx = -c.dy, ny = c.dx;
    const l = game.add('magnifier', c.x + c.dx * along + nx * side, c.y + c.dy * along + ny * side);
    l.parts[0].body.setGravityScale(0, true);
    t.run(0.2);
    const lamped = !!l.rt.focus;
    t.reset();
    makeStroke(game, [{ x: -6, y: -1 }, { x: 0.5, y: -1 }]);
    const f = game.add('flashlight', -3, -2.6);
    f.parts[0].body.setGravityScale(0, true);
    f.parts[0].body.setRotation(0.6, true);
    const g = game.add('magnifier', -1.5, -1.57);
    g.parts[0].body.setGravityScale(0, true);
    t.run(0.3);
    const b = game.lights.find((q) => q.from === f), fo = g.rt.focus;
    const lens = t.pos(g), off = fo && Math.abs(-(fo.spot.x - lens.x) * b.dy + (fo.spot.y - lens.y) * b.dx);
    return { ok: lamped && !!fo && off < 0.4, lamped, off, spot: fo && fo.spot };
  } },
  { name: 'clicks do not go through the lens', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('magnifier', 0, -0.3);
    return l.def.bend(game, l, { x: -2, y: -0.3, dx: 1, dy: 0, len: 6, width: 0.4, spread: 0.15, strength: 0 }) === null;
  } },
];
