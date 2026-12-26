// Water pistol. Origin in the middle of its box; muzzle at (0.43, -0.03), facing +x (state.dir 1);
// it stands on its grip and pump with its origin 0.25 above the floor. Each fn runs in the page on its own.
export const checks = [
  { name: 'stands level; a tap squirts a jet a few units ahead; five squirts empty it, then a tap only clicks', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('waterpistol', -3, -0.26), b = g.parts[0].body;
    t.run(1);
    const level = b.rotation();
    g.def.poke(game, g, g.parts[0], t.pos(g));
    t.run(0.45);
    const p = game.fluid.pool;
    let far = 0;
    for (let i = 0; i < p.n; i++) if (p.x[i] > -1) far++;
    const one = 200 - g.state.water;
    for (let k = 0; k < 6; k++) { g.def.poke(game, g, g.parts[0], t.pos(g)); t.run(0.6); }
    const n = game.fluid.pool.n;
    g.def.poke(game, g, g.parts[0], t.pos(g));
    t.run(0.5);
    return { ok: Math.abs(level) < 0.02 && far > 20 && one >= 38 && one <= 42 && g.state.water === 0 && game.fluid.pool.n <= n && Math.abs(t.pos(g).x + 3) < 0.3 && t.sane() === true, level, far, one, left: g.state.water };
  } },
  { name: 'the jet knocks a domino over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('waterpistol', -2, -0.26), d = game.add('domino', -0.6, -0.41);
    t.run(0.5);
    g.def.poke(game, g, g.parts[0], t.pos(g));
    t.run(2);
    return { ok: Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.9, a: d.parts[0].body.rotation() };
  } },
  { name: 'a marble rolling into its back fires it; one rolling into its front does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const back = game.add('waterpistol', 0, -0.26), front = game.add('waterpistol', 6, -0.26);
    const m1 = game.add('marble', -1.5, -0.21), m2 = game.add('marble', 7.5, -0.21);
    t.run(0.3);
    m1.parts[0].body.setLinvel({ x: 4, y: 0 }, true);
    m2.parts[0].body.setLinvel({ x: -4, y: 0 }, true);
    t.run(1);
    return { ok: back.state.water < 200 && front.state.water === 200, back: back.state.water, front: front.state.water };
  } },
  { name: 'a tap while building turns it round; empty, lying under the kitchen tap it fills up again', fn: () => {
    const { game, restore, play } = window.kcl;
    game.clear();
    game.add('waterpistol', 0, -0.26, { water: 0 });
    restore(game.save());
    const g0 = [...game.entities.values()].find((e) => e.def.kind === 'waterpistol');
    g0.def.buildPoke(game, g0, g0.parts[0], t.pos(g0));
    game.add('tap', -0.4, -2);
    restore(game.save());
    play(); game.paused = true;
    const g = [...game.entities.values()].find((e) => e.def.kind === 'waterpistol');
    t.run(3);
    return { ok: g.state.dir === -1 && g.state.water > 100, dir: g.state.dir, water: g.state.water };
  } },
];
