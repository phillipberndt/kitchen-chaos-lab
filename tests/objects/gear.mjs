// Gear checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
/** Two gears tacked side by side, teeth touching (the second a bit off, as a finger would put it). */
const pair = (gap = 0) => {
  const { game } = window.kcl;
  t.reset();
  const a = game.add('gear', 0, -2.5), b = game.add('gear', 0.95 + gap, -2.45);
  for (const g of [a, b]) g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Fixed, true);
  game.addPin({ x: 0.1, y: -2.45 });
  game.addPin({ x: 0.9 + gap, y: -2.35 });
  for (const g of [a, b]) g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Dynamic, true);
  game.step();
  return [a, b];
};
/** Total turn of part `p` over `seconds`, unwrapped. */
const turned = (p, seconds) => {
  const { game } = window.kcl;
  let sum = 0, last = p.body.rotation();
  for (let i = 0; i < seconds * 60; i++) { game.step(); const a = p.body.rotation(), d = a - last; sum += Math.atan2(Math.sin(d), Math.cos(d)); last = a; }
  return sum;
};

export const checks = [
  { name: 'rests on the floor without jitter; tacked, it hangs still', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('gear', -1, -0.6), b = game.add('gear', 1.5, -2);
    game.addPin({ x: 1.5, y: -2 });
    t.run(3);
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    const w = Math.max(...[a, b].map((e) => Math.abs(e.parts[0].body.angvel())));
    return { ok: moved < 0.002 && w < 0.01 && t.sane() === true, moved, w };
  } },
  { name: 'a tack off-centre goes into the centre: spun, it turns in place', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('gear', 0, -2);
    g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Fixed, true);
    game.addPin({ x: 0.2, y: -1.85 });
    g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Dynamic, true);
    game.step();
    const local = Math.hypot(game.pins[0].local.x, game.pins[0].local.y);
    g.parts[0].body.setAngvel(5, true);
    t.run(1);
    const c = t.pos(g);
    return { ok: local < 0.01 && Math.hypot(c.x, c.y + 2) < 0.02 && g.parts[0].body.angvel() > 2, local, c, w: g.parts[0].body.angvel() };
  } },
  { name: 'let go in mid-air it hangs still for a tack, then falls', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('gear', 0, -2);
    game.held = g.parts[0];
    game.step();
    game.held = null;
    t.run(1);
    const still = t.pos(g).y;
    t.run(3);
    return { ok: Math.abs(still + 2) < 0.01 && t.pos(g).y > -0.7, still, after: t.pos(g).y };
  } },
  { name: 'two tacked gears whose teeth touch turn each other the other way, teeth in gaps', fn: new Function(`
    const [a, b] = (${pair})();
    const { game } = window.kcl;
    a.parts[0].body.setAngvel(4, true);
    t.run(1);
    const wa = a.parts[0].body.angvel(), wb = b.parts[0].body.angvel();
    // Teeth in gaps: 10 teeth, so a tooth of a points at b and a gap of b points back at a.
    const ca = t.pos(a), cb = t.pos(b), phi = Math.atan2(cb.y - ca.y, cb.x - ca.x);
    const d = 10 * (a.parts[0].body.rotation() + b.parts[0].body.rotation()) - (10 * phi + 10 * (phi + Math.PI) - Math.PI);
    const phase = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    return { ok: wa > 0.5 && Math.abs(wa + wb) < 0.02 && phase < 0.3 && t.sane() === true, wa, wb, phase };
  `) },
  { name: 'a gear tacked a little too far from another slides over until they mesh', fn: new Function(`
    const [a, b] = (${pair})(0.25);
    const d = Math.hypot(t.pos(b).x - t.pos(a).x, t.pos(b).y - t.pos(a).y);
    a.parts[0].body.setAngvel(4, true);
    t.run(0.5);
    return { ok: Math.abs(d - 0.9) < 0.01 && b.parts[0].body.angvel() < -0.5, d, wb: b.parts[0].body.angvel() };
  `) },
  { name: 'a toy car on top runs it like a hamster wheel, turning the next gear, and stays on top', fn: new Function(`
    const [a, b] = (${pair})();
    const turned = ${turned};
    const { game } = window.kcl;
    const car = game.add('toycar', 0, -3.4);
    t.run(1);
    car.def.poke(game, car, car.parts[0]);
    car.def.poke(game, car, car.parts[0]);
    const tb = turned(b.parts[0], 2);
    const c = t.pos(car);
    return { ok: Math.abs(tb) > 3 && Math.abs(c.x) < 0.3 && c.y < -2.8 && t.sane() === true, tb, c, wa: a.parts[0].body.angvel() };
  `) },
  { name: 'a marble lying on a turning gear gets carried off the way it turns', fn: new Function(`
    const pair = ${pair};
    const { game } = window.kcl;
    const trial = (w) => {
      const [a] = pair();
      const m = game.add('marble', 0.02, -3.25);
      for (let i = 0; i < 90; i++) { a.parts[0].body.setAngvel(w, true); game.step(); }
      return t.pos(m).x;
    };
    const left = trial(-2.5), right = trial(2.5);
    return { ok: left < -0.4 && right > 0.4, left, right };
  `) },
  { name: 'marbles dropped on one side turn it like a water wheel', fn: new Function(`
    const [a, b] = (${pair})();
    const { game } = window.kcl;
    let sum = 0, last = b.parts[0].body.rotation();
    for (let i = 0; i < 150; i++) {
      if (i % 30 === 0) game.add('marble', -0.35, -3.6);
      game.step(); const r = b.parts[0].body.rotation(), d = r - last; sum += Math.atan2(Math.sin(d), Math.cos(d)); last = r;
    }
    return { ok: sum > 0.5 && t.sane() === true, sum };
  `) },
  { name: 'a pinwheel turbine arm bats the teeth round', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const fan = game.add('fan', 3.2, -0.35);
    const pw = game.add('pinwheel', 1, -0.73);
    t.run(1);
    const hub = t.pos(pw, 1);
    makeStroke(game, [{ x: hub.x - 1.0, y: hub.y }, { x: hub.x + 1.0, y: hub.y }], true);
    game.addPin({ x: hub.x + 0.05, y: hub.y });
    const g = game.add('gear', hub.x - 1.35, hub.y - 0.3);
    g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Fixed, true);
    game.addPin(t.pos(g));
    g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Dynamic, true);
    let sum = 0, last = g.parts[0].body.rotation();
    for (let i = 0; i < 6 * 60; i++) { game.step(); const a = g.parts[0].body.rotation(), d = a - last; sum += Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); last = a; }
    return { ok: pw.state.axles.length === 1 && sum > 1 && t.sane() === true, axles: pw.state.axles.length, sum };
  } },
  { name: 'over a candle it catches fire', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const g = game.add('gear', 0, -1.6);
    g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Fixed, true);
    game.addPin(t.pos(g));
    g.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Dynamic, true);
    let lit = false;
    for (let i = 0; i < 10 * 60 && !lit; i++) { game.step(); lit = g.removed || g.parts[0].burn > 0; }
    return { ok: lit, lit };
  } },
  { name: 'meshed gears stay meshed across a snapshot', fn: new Function(`
    const [a] = (${pair})();
    const { game } = window.kcl;
    t.run(0.5);
    game.load(game.save());
    const [x, y] = [...game.entities.values()].filter((e) => e.def.kind === 'gear');
    x.parts[0].body.setAngvel(4, true);
    t.run(0.5);
    return { ok: x.parts[0].body.angvel() > 0.5 && Math.abs(x.parts[0].body.angvel() + y.parts[0].body.angvel()) < 0.02 && game.pins.length === 2, wx: x.parts[0].body.angvel(), wy: y.parts[0].body.angvel() };
  `) },
  { name: 'meshed gears turned and left alone come to rest and fall asleep', fn: new Function(`
    const [a, b] = (${pair})();
    a.parts[0].body.setAngvel(3, true);
    t.run(12);
    return { ok: a.parts[0].body.isSleeping() && b.parts[0].body.isSleeping(), a: a.parts[0].body.angvel(), b: b.parts[0].body.angvel() };
  `) },
];
