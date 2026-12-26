// Sponge checks: soaks up water and gets heavier, lets it out when squeezed or tapped, bounces nothing, dries in heat.
// (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'soaks up the water of a tap over it up to its limit, heavier: on the scale it trips the needle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const sc = game.add('scale', 0, -0.15), sp = game.add('sponge', 0, -0.45);
    game.add('tap', -0.275, -2.6);
    game.add('flashlight', 2, -0.15, { on: false });
    const dry = sp.parts[0].body.mass();
    t.run(3);
    const fl = [...game.entities.values()].find((e) => e.def.kind === 'flashlight');
    return { ok: sp.rt.water === 150 && sp.parts[0].body.mass() > dry + 1.4 && fl.state.on && t.sane() === true, water: sp.rt.water, dry, wet: sp.parts[0].body.mass(), w: sc.state.w };
  } },
  { name: 'a tap on a wet sponge lets water out of its sides, a book put on it squeezes it dry', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const sp = game.add('sponge', 0, -0.15), tap = game.add('tap', -0.275, -2.6);
    t.run(3);
    tap.def.poke(game, tap);
    t.run(1.5);
    const wet = sp.rt.water, n0 = game.fluid.pool.n;
    sp.def.poke(game, sp, sp.parts[0]);
    t.run(1);
    const tapped = sp.rt.water, out = game.fluid.pool.n - n0;
    tap.def.poke(game, tap);
    t.run(3);
    tap.def.poke(game, tap);
    t.run(1.5);
    const again = sp.rt.water;
    game.add('book', 0, -1.2);
    t.run(1.5);
    return { ok: wet === 150 && tapped < 10 && out > 100 && again > 100 && sp.rt.water < 1, wet, tapped, out, again, book: sp.rt.water };
  } },
  { name: 'bounces nothing: a marble dropped on it stays, an egg dropped on it stays whole', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('sponge', 0, -0.15);
    const m = game.add('marble', 0, -2);
    let hit = false, top = 0;
    for (let i = 0; i < 120; i++) { game.step(); const y = m.parts[0].body.translation().y; hit ||= y > -0.5; if (hit) top = Math.min(top, y); }
    const egg = game.add('egg', 0.1, -2.5);
    t.run(2);
    return { ok: hit && top > -0.6 && !egg.state.broken && !egg.removed, top, broken: egg.state.broken };
  } },
  { name: 'heat dries a wet sponge, and wet it does not burn', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('spaceheater', 0, -0.6);
    const sp = game.add('sponge', 1.0, -0.15);
    t.run(0.1);
    sp.rt.water = 60;
    t.run(4);
    const mid = sp.rt.water, burning = sp.parts[0].burn > 0;
    t.run(8);
    return { ok: mid < 60 && mid > 0 && !burning && sp.rt.water < mid, mid, end: sp.rt.water, T: sp.parts[0].T };
  } },
];
