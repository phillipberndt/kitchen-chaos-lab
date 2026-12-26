// Coffee maker checks: heats its plate, fills its tank from a tap, drips hot water into a cup on the plate.
export const checks = [
  { name: 'water from a tap fills its tank; on and hot it drips hot water into a cup on its plate, which steams', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const cm = game.add('coffeemaker', 0, -0.7), cup = game.add('teacup', -0.25, -0.42), tap = game.add('tap', -0.1, -2.6);
    t.run(3);
    tap.def.poke(game, tap);
    const tank = cm.rt.tank;
    t.run(3);
    return { ok: tank > 100 && cm.rt.tank < tank - 20 && cup.rt.filled > 20 && cup.parts[0].T > 60 && t.sane() === true, tank, now: cm.rt.tank, cup: cup.rt.filled, T: cup.parts[0].T };
  } },
  { name: 'without water it just heats: a cup on the plate warms, nothing drips; switched off, no heat', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const cm = game.add('coffeemaker', 0, -0.7), cup = game.add('teacup', -0.25, -0.42);
    t.run(4);
    const T = cup.parts[0].T, n = game.fluid.pool.n;
    t.reset();
    game.add('coffeemaker', 0, -0.7, { on: false });
    const cold = game.add('teacup', -0.25, -0.42);
    t.run(4);
    return { ok: T > 60 && n === 0 && cold.parts[0].T < 25 && game.emitters.length === 0, T, n, cold: cold.parts[0].T };
  } },
  { name: 'a tap or a click switches it; off, its tank stays full and nothing drips', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const cm = game.add('coffeemaker', 0, -0.7, { on: false }), tap = game.add('tap', -0.1, -2.6);
    t.run(2);
    tap.def.poke(game, tap);
    t.run(1);
    const full = cm.rt.tank;
    t.run(2);
    const still = cm.rt.tank;
    const remote = game.add('remote', -2.5, -0.15);
    remote.def.poke(game, remote, remote.parts[0], remote.parts[0].body.translation());
    t.run(4);
    return { ok: full > 100 && still === full && cm.state.on && cm.rt.tank < full, full, still, on: cm.state.on, after: cm.rt.tank };
  } },
  { name: 'building: a cup let go in the gap over the plate, or just beside it, sits down on the plate under the spout', fn: () => {
    const { game, restore, buildRelease } = window.kcl;
    game.clear();
    game.add('coffeemaker', 0, -0.7);
    restore(game.save());
    const c = [...game.entities.values()].find((e) => e.def.kind === 'coffeemaker');
    const out = [];
    for (const at of [{ x: -0.3, y: -0.9 }, { x: -0.8, y: -0.85 }]) {
      const cup = game.add('teacup', at.x, at.y);
      buildRelease(game, [cup], cup, cup.parts[0]);
      out.push(game.worldToLocal(c.parts[0], cup.parts[0].body.translation()));
      game.remove(cup);
    }
    // Saucer bottom 0.2 below the cup's middle, on the plate's top (0.5).
    return { ok: game.building && out.every((q) => Math.abs(q.x + 0.25) < 0.02 && Math.abs(q.y - 0.3) < 0.03), out };
  } },
];
