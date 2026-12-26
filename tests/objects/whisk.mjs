// Whisk: a wind rotor when tacked by its handle, driving meshed wheels; stands on its handle; metal.
/** A whisk with its handle's end at (x, y), balloon up (`a` turns it), tacked there when `tack`. */
const whiskAt = (x, y, tack = true, a = 0) => {
  const { game } = window.kcl;
  const w = game.add('whisk', 0, -3), b = w.parts[0].body;
  b.setTranslation({ x, y }, true);
  b.setRotation(a, true);
  game.world.propagateModifiedBodyPositionsToColliders();
  if (tack) game.addPin({ x, y });
  return w;
};
/** Total turn of part `p` over `seconds`, unwrapped. */
const turned = (p, seconds) => {
  const { game } = window.kcl;
  let sum = 0, last = p.body.rotation();
  for (let i = 0; i < seconds * 60; i++) { game.step(); const a = p.body.rotation(), d = a - last; sum += Math.atan2(Math.sin(d), Math.cos(d)); last = a; }
  return sum;
};
const helpers = `const whiskAt = ${whiskAt}; const turned = ${turned};`;

export const checks = [
  { name: 'lying, it rests tilted on its balloon and handle end', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('whisk', 0, -0.3);
    t.run(2);
    const p0 = t.pos(w);
    t.run(2);
    const p1 = t.pos(w), a = w.parts[0].body.rotation();
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.002 && Math.abs(Math.abs(a) - Math.PI / 2) < 0.3 && t.sane() === true, p1, a };
  } },
  { name: 'tacked by its handle in a fan\'s wind it spins round the tack, the downwind way', fn: new Function(`${helpers}
    const { game } = window.kcl;
    t.reset();
    game.add('fan', 3, -0.35);
    const w = whiskAt(1.0, -1.4);
    t.run(0.5);
    const turn = turned(w.parts[0], 4);
    return { ok: turn < -4 * Math.PI && t.pos(w).x === 1.0, turn };
  `) },
  { name: 'a tack on the handle goes to its end', fn: new Function(`${helpers}
    const { game } = window.kcl;
    t.reset();
    const w = whiskAt(0, -2, false);
    game.addPin(game.localToWorld(w.parts[0], { x: 0.03, y: -0.4 }));
    t.run(0.2);
    const q = game.pins.find((q) => q.part === w.parts[0]);
    return { ok: !!q && Math.hypot(q.local.x, q.local.y) < 0.02, local: q?.local };
  `) },
  { name: 'spun by a fan it turns a meshed pulley: the basket lifts a marble', fn: new Function(`${helpers}
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 1.8, y: -3.0 }, { x: 3.4, y: -3.0 }]);
    game.add('fan', 2.6, -3.35);
    const pu = game.add('pulley', 0.6 - 1.45, -3.7);
    game.addPin(t.pos(pu));
    const b = t.pos(pu, 1), m = game.add('marble', b.x, b.y - 0.1);
    // Tacked a little too far out: it slides over to mesh.
    whiskAt(0.75, -3.65);
    t.run(0.5);
    const y0 = t.pos(m).y;
    let top = y0;
    for (let i = 0; i < 4 * 60; i++) { game.step(); top = Math.min(top, m.parts[0].body.translation().y); }
    return { ok: top < y0 - 0.8 && t.sane() === true, y0, top };
  `) },
  { name: 'turned by a tap, it drives a meshed gear the other way', fn: new Function(`${helpers}
    const { game } = window.kcl;
    t.reset();
    const w = whiskAt(0, -2.5);
    const g = game.add('gear', 1.45, -2.5);
    game.addPin(t.pos(g));
    t.run(0.3);
    w.def.poke(game, w, w.parts[0], { x: -0.5, y: -3.5 });
    game.step();
    const ww = w.parts[0].body.angvel(), gw = g.parts[0].body.angvel();
    return { ok: Math.abs(ww) > 2 && gw * ww < 0 && Math.abs(gw) > 2, ww, gw };
  `) },
  { name: 'stood on its handle it stays up in a fan\'s wind and twirls', fn: new Function(`${helpers}
    const { game } = window.kcl;
    t.reset();
    const w = whiskAt(0, -0.01, false);
    t.run(1);
    game.add('fan', 2, -0.35);
    t.run(3);
    const a = w.parts[0].body.rotation();
    return { ok: Math.abs(a) < 0.2 && Math.abs(w.rt.twirl) > 5, a, twirl: w.rt.twirl };
  `) },
  { name: 'stood on its handle, a toppling domino knocks it over', fn: new Function(`${helpers}
    const { game } = window.kcl;
    t.reset();
    const w = whiskAt(0, -0.01, false);
    const d = game.add('domino', -0.6, -0.4);
    t.run(0.5);
    d.parts[0].body.setAngvel(6, true);
    t.run(3);
    const a = w.parts[0].body.rotation();
    return { ok: Math.abs(Math.sin(a)) > 0.8, a };
  `) },
  { name: 'metal: the magnet pulls it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('whisk', 0, -0.3);
    game.add('magnet', 1.6, -0.4);
    const x0 = t.pos(w).x;
    t.run(3);
    return { ok: t.pos(w).x > x0 + 0.5, x0, x: t.pos(w).x };
  } },
];
