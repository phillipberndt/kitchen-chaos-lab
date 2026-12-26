// Hair dryer: hot wind out of the nozzle (to the left).
const setup = () => {
  const { game } = window.kcl;
  t.reset();
  const d = game.add('hairdryer', 2, -0.46, { on: false });
  t.run(0.5);
  d.state.on = true;
  return d;
};

export const checks = [
  { name: 'stands still at rest, off and running', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('hairdryer', 0, -0.46, { on: false });
    t.run(2);
    const p0 = t.pos(d);
    t.run(2);
    const p1 = t.pos(d), v = d.parts[0].body.linvel();
    d.state.on = true;
    t.run(1);
    const p2 = t.pos(d);
    t.run(3);
    const p3 = t.pos(d), a = d.parts[0].body.rotation();
    const still = Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.01 && Math.hypot(v.x, v.y) < 0.01;
    const runningStill = Math.hypot(p3.x - p2.x, p3.y - p2.y) < 0.02 && Math.abs(a) < 0.05;
    return { ok: still && runningStill && game.winds.length === 1, p0, p1, p2, p3, a };
  } },
  { name: 'toasts bread from afar', fn: new Function(`
    const d = (${setup})();
    const { game } = window.kcl;
    const b = game.add('bread', 0.3, -0.45);
    t.run(5);
    return { ok: b.state.toast > 0.4, toast: b.state.toast, T: b.parts[0].T };
  `) },
  { name: 'blows a balloon away sideways and pops it', fn: new Function(`
    const d = (${setup})();
    const { game } = window.kcl;
    const b = game.add('balloon', 0.9, -0.5);
    const x0 = t.pos(b).x;
    let minX = x0;
    for (let i = 0; i < 4 * 60 && !b.removed; i++) { game.step(); if (!b.removed) minX = Math.min(minX, b.parts[0].body.translation().x); }
    return { ok: !!b.removed && x0 - minX > 1.5, popped: !!b.removed, moved: x0 - minX };
  `) },
  { name: 'blows out a candle', fn: new Function(`
    const d = (${setup})();
    const { game } = window.kcl;
    const c = game.add('candle', 0.4, -0.5);
    t.run(0.3);
    const lit0 = c.state.lit;
    d.def.poke(game, d); t.run(0.1); c.state.lit = true; d.def.poke(game, d); // off and on again
    t.run(1.5);
    return { ok: !c.state.lit, lit: c.state.lit, lit0 };
  `) },
  { name: 'tap switches it off', fn: new Function(`
    const d = (${setup})();
    const { game } = window.kcl;
    d.def.poke(game, d);
    t.run(0.1);
    return { ok: game.winds.length === 0 && d.state.on === false };
  `) },
];
