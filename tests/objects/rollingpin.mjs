// Rolling pin checks.
export const checks = [
  { name: 'rolls down a ramp and on along the floor a long way, then stops', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -10, y: -2.2 }, { x: -7, y: -0.05 }]);
    const p = game.add('rollingpin', -9.3, -2.3);
    t.run(15);
    const x = t.pos(p).x, v = Math.hypot(p.parts[0].body.linvel().x, p.parts[0].body.linvel().y);
    return { ok: x > 5 && v < 0.05 && Math.abs(p.parts[0].body.rotation()) < 0.05 && t.sane() === true, x, v };
  } },
  { name: 'a tap rolls it away from the finger', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('rollingpin', 0, -0.2);
    t.run(0.5);
    p.def.poke(game, p, p.parts[0], { x: 0.6, y: -0.2 });
    t.run(5);
    return { ok: t.pos(p).x < -3 && t.pos(p).x > -9 && t.sane() === true, x: t.pos(p).x };
  } },
  { name: 'rolling over soft things flattens them and rolls on: bread, egg, whoopee, balloon', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const kind of ['bread', 'egg', 'whoopee', 'balloon']) {
      t.reset();
      const o = game.add(kind, 1, kind === 'balloon' ? -0.6 : -0.3);
      const p = game.add('rollingpin', -1.5, -0.2);
      t.run(0.5);
      p.parts[0].body.setLinvel({ x: 3.5, y: 0 }, true);
      t.run(2);
      out[kind] = { past: t.pos(p).x > 1.5, done: kind === 'bread' ? o.state.flat : kind === 'egg' ? o.state.broken : kind === 'whoopee' ? o.state.air < 0.9 : !!o.removed };
    }
    return { ok: Object.values(out).every((r) => r.past && r.done) && t.sane() === true, out };
  } },
  { name: 'knocks a row of five dominoes over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const ds = [0, 1, 2, 3, 4].map((i) => game.add('domino', 1 + i * 0.5, -0.4));
    const p = game.add('rollingpin', -1.5, -0.2);
    t.run(0.5);
    p.parts[0].body.setLinvel({ x: 3, y: 0 }, true);
    t.run(3);
    const down = ds.filter((d) => Math.abs(d.parts[0].body.rotation()) > 0.7).length;
    return { ok: down === 5 && t.sane() === true, down };
  } },
  { name: 'burns in a flame', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const p = game.add('rollingpin', 0, -1.4);
    game.addPin(t.pos(p));
    let burnt = false;
    for (let i = 0; i < 60 * 20 && !burnt; i++) { game.step(); burnt = p.parts[0].burn > 0 || !!p.removed; }
    return { ok: burnt && t.sane() === true, burnt };
  } },
  { name: 'rolling into a teacup it smashes it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('teacup', 1.5, -0.3), p = game.add('rollingpin', -1, -0.25);
    t.run(0.5);
    p.parts[0].body.setLinvel({ x: 3, y: 0 }, true);
    t.run(2);
    return { ok: c.removed, removed: c.removed };
  } },
];
