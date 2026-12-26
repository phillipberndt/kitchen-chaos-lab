// Pinwheel: spins in wind and over heat; a stroke tacked at its hub turns with it (wind turbine).
const fanSetup = (x = 2.5) => {
  const { game } = window.kcl;
  t.reset();
  game.add('fan', 4.15, -0.35);
  return game.add('pinwheel', x, -0.73);
};
/** Total turn of part `p` over `seconds`, unwrapped. */
const turned = (p, seconds) => {
  const { game } = window.kcl;
  let sum = 0, last = p.body.rotation();
  for (let i = 0; i < seconds * 60; i++) { game.step(); const a = p.body.rotation(), d = a - last; sum += Math.atan2(Math.sin(d), Math.cos(d)); last = a; }
  return sum;
};
const tackArm = (pw, half = 0.9) => {
  const { game, makeStroke } = window.kcl;
  const hub = t.pos(pw, 1);
  const s = makeStroke(game, [{ x: hub.x - half, y: hub.y + 0.05 }, { x: hub.x + half, y: hub.y + 0.05 }], true);
  // A little off the hub, as a finger would drop it.
  game.addPin({ x: hub.x + 0.2, y: hub.y + 0.05 });
  return s;
};

export const checks = [
  { name: 'rests stably, wheel still', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pw = game.add('pinwheel', 2, -0.73);
    t.run(2);
    const p0 = t.pos(pw);
    t.run(2);
    const p1 = t.pos(pw);
    const w = pw.parts[1].body.angvel();
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.002 && Math.abs(w) < 0.05 && Math.abs(pw.parts[0].body.rotation()) < 0.01, p0, p1, w };
  } },
  { name: 'a fan spins it, the downwind way round, and it stays standing', fn: new Function(`
    const pw = (${fanSetup})();
    t.run(2);
    const w = pw.parts[1].body.angvel();
    return { ok: w < -4 && Math.abs(pw.parts[0].body.rotation()) < 0.05, w, a: pw.parts[0].body.rotation() };
  `) },
  { name: 'a candle beside it spins it without burning it; right over the flame it burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0.55, -0.5);
    const pw = game.add('pinwheel', 0, -0.73);
    t.run(3);
    const w = pw.parts[1].body.angvel(), safe = pw.parts[1].burn <= 0;
    game.add('candle', 6, -0.5);
    const hot = game.add('pinwheel', 6, -1.83);
    hot.parts.forEach((p) => p.body.setGravityScale(0, true)); // held there
    let burnt = false;
    for (let i = 0; i < 8 * 60 && !burnt; i++) { game.step(); burnt = hot.removed || hot.parts.some((p) => p.burn > 0); }
    return { ok: w > 2 && safe && burnt, w, safe, burnt };
  } },
  { name: 'a stroke tacked near the hub turns with it in the wind and knocks over a domino beside its foot', fn: new Function(`
    const fanSetup = ${fanSetup}, turned = ${turned}, tackArm = ${tackArm};
    const { game } = window.kcl;
    const run = (arm) => {
      // Far enough from the fan that its wind alone doesn't knock the domino over.
      const pw = fanSetup(-0.5);
      t.run(1);
      const s = arm ? tackArm(pw, 1.0) : null;
      const d = game.add('domino', t.pos(pw, 1).x + 0.4, -0.4);
      const turn = s ? turned(s.parts[0], 4) : (t.run(4), 0);
      return { pw, turn, fell: Math.abs(d.parts[0].body.rotation()) > 0.8, axles: pw.state.axles.length, pins: game.pins.length, a: pw.parts[0].body.rotation() };
    };
    const without = run(false), r = run(true);
    return { ok: !without.fell && r.axles === 1 && r.pins === 0 && r.turn < -3 && r.fell && Math.abs(r.a) < 0.1 && t.sane() === true, ...r, pw: undefined, controlFell: without.fell };
  `) },
  { name: 'the arm stays on the axle across a snapshot', fn: new Function(`
    const pw = (${fanSetup})();
    const turned = ${turned}, tackArm = ${tackArm};
    const { game } = window.kcl;
    t.run(1);
    tackArm(pw, 0.7);
    t.run(1);
    game.load(game.save());
    const p = [...game.entities.values()].find((e) => e.def.kind === 'pinwheel');
    const s = [...game.entities.values()].find((e) => e.def.kind === 'stroke');
    const turn = turned(s.parts[0], 3);
    const hub = t.pos(p, 1), off = game.localToWorld(s.parts[0], p.state.axles[0].b);
    return { ok: turn < -3 && Math.hypot(off.x - hub.x, off.y - hub.y) < 0.03, turn, gap: Math.hypot(off.x - hub.x, off.y - hub.y) };
  `) },
  { name: 'a second tack near the hub on an arm goes onto the axle instead of nailing the arm down', fn: new Function(`
    const pw = (${fanSetup})(-0.5);
    const turned = ${turned}, tackArm = ${tackArm};
    const { game } = window.kcl;
    t.run(1);
    const s = tackArm(pw, 0.7);
    t.run(1);
    const hub = t.pos(pw, 1), m = game.localToWorld(s.parts[0], { x: 0, y: 0 });
    game.addPin({ x: (hub.x + m.x) / 2, y: (hub.y + m.y) / 2 });
    game.step();
    const pins = game.pins.length, turn = turned(s.parts[0], 3);
    return { ok: pins === 0 && turn < -3, pins, turn };
  `) },
  { name: 'two arms crossing at the hub turn together', fn: new Function(`
    const pw = (${fanSetup})(-0.5);
    const turned = ${turned}, tackArm = ${tackArm};
    const { game, makeStroke } = window.kcl;
    t.run(1);
    const a = tackArm(pw, 0.8);
    t.run(0.5);
    const h = t.pos(pw, 1), r = a.parts[0].body.rotation() + Math.PI / 2, c = Math.cos(r), sn = Math.sin(r);
    makeStroke(game, [{ x: h.x - 0.8 * c, y: h.y - 0.8 * sn }, { x: h.x + 0.8 * c, y: h.y + 0.8 * sn }], true);
    game.addPin({ x: h.x + 0.42 * c, y: h.y + 0.42 * sn });
    const turn = turned(a.parts[0], 4);
    return { ok: pw.state.axles.length === 2 && turn < -6 && !(pw.rt.slipUntil > 0) && t.sane() === true, axles: pw.state.axles.length, turn, slip: pw.rt.slipUntil };
  `) },
  { name: 'a lopsided arm with no wind stops rocking within a few seconds', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const pw = game.add('pinwheel', 0, -0.73);
    t.run(1);
    const hub = t.pos(pw, 1);
    makeStroke(game, [{ x: hub.x - 0.2, y: hub.y + 0.05 }, { x: hub.x + 1.0, y: hub.y + 0.05 }], true);
    game.addPin({ x: hub.x + 0.05, y: hub.y + 0.05 });
    t.run(6);
    const w = pw.parts[1].body.angvel();
    return { ok: pw.state.axles.length === 1 && Math.abs(w) < 0.05, w };
  } },
  { name: 'a stroke also tacked to the wall elsewhere just hinges on the hub tack', fn: new Function(`
    const pw = (${fanSetup})(-0.5);
    const { game, makeStroke } = window.kcl;
    t.run(1);
    const hub = t.pos(pw, 1);
    makeStroke(game, [{ x: hub.x - 1.2, y: hub.y + 0.05 }, { x: hub.x + 0.7, y: hub.y + 0.05 }], true);
    game.addPin({ x: hub.x - 1.0, y: hub.y + 0.05 });
    game.addPin({ x: hub.x + 0.2, y: hub.y + 0.05 });
    t.run(3);
    const w = pw.parts[1].body.angvel();
    return { ok: pw.state.axles.length === 0 && game.pins.length === 2 && w < -1 && !(pw.rt.slipUntil > 0), axles: pw.state.axles.length, pins: game.pins.length, w };
  `) },
];
