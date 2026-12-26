// Space heater: a strong heat source on the floor; a tap toggles it.
const setup = () => {
  const { game } = window.kcl;
  t.reset();
  return game.add('spaceheater', 0, -0.6);
};

export const checks = [
  { name: 'stands still, warms up running and cools down switched off', fn: new Function(`
    const h = (${setup})();
    const { game } = window.kcl;
    const p0 = t.pos(h);
    t.run(3);
    const hot = h.parts[0].T, p1 = t.pos(h), em = game.emitters.length;
    h.def.poke(game, h);
    t.run(4);
    const cold = h.parts[0].T;
    return { ok: hot > 500 && em === 2 && cold < 100 && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.02 && !h.state.on, hot, cold, em };
  `) },
  { name: 'melts ice and pops popcorn beside it, lights a candle on top', fn: new Function(`
    const h = (${setup})();
    const { game } = window.kcl;
    const ice = game.add('ice', -1.3, -0.21), bag = game.add('popcornbag', 1.2, -0.3), c = game.add('candle', 0.1, -1.7, { lit: false });
    t.run(10);
    return { ok: !!ice.removed && !!bag.removed && c.state.lit, ice: ice.state.size, bag: bag.state.puff, lit: c.state.lit };
  `) },
  { name: 'lights paper and bursts a lighter close by', fn: new Function(`
    const h = (${setup})();
    const { game } = window.kcl;
    const paper = game.add('paper', 0.95, -0.3), lighter = game.add('lighter', -0.85, -0.32);
    let lit = false;
    for (let i = 0; i < 5 * 60; i++) { game.step(); lit ||= !paper.removed && paper.parts[0].burn > 0; }
    return { ok: lit && !!lighter.removed, lit, lighter: !!lighter.removed };
  `) },
  { name: 'lifts a balloon on its hot air', fn: new Function(`
    const h = (${setup})();
    const { game } = window.kcl;
    const b = game.add('balloon', 0, -2);
    let top = 0;
    for (let i = 0; i < 3 * 60 && !b.removed; i++) { game.step(); top = Math.min(top, b.parts[0].body.translation().y); }
    return { ok: top < -4, top };
  `) },
  { name: 'switched off it heats nothing', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    game.add('spaceheater', 0, -0.6, { on: false });
    const bag = game.add('popcornbag', 0.85, -0.3);
    t.run(4);
    return { ok: game.emitters.length === 0 && bag.parts[0].T < 25, T: bag.parts[0].T };
  `) },
];
