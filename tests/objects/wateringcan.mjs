// Watering can. Origin a little behind the spout's foot; the rose is at (0.52, -0.13), spout to +x
// (state.dir 1). Each fn runs in the page on its own.
export const checks = [
  { name: 'standing it keeps its water; a tap tips it forward and it sprays out of the rose ahead of it until empty, getting lighter; a tap stands it up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('wateringcan', 0, -0.41), b = c.parts[0].body;
    t.run(1);
    const kept = c.state.water, full = b.mass();
    c.def.poke(game, c, c.parts[0], t.pos(c));
    t.run(1);
    const tipped = b.rotation(), mid = c.state.water;
    t.run(3);
    const p = game.fluid.pool;
    let ahead = 0;
    for (let i = 0; i < p.n; i++) if (p.x[i] > 0.4) ahead++;
    const empty = b.mass();
    c.def.poke(game, c, c.parts[0], t.pos(c));
    t.run(1.5);
    return { ok: kept === 200 && tipped > 0.6 && mid < 180 && c.state.water === 0 && ahead > 150 && empty < full / 3 && Math.abs(b.rotation()) < 0.1 && t.sane() === true, kept, tipped, mid, ahead, full, empty, back: b.rotation() };
  } },
  { name: 'a tap while building turns it round: it then tips and pours to the left', fn: () => {
    const { game, restore, play } = window.kcl;
    game.clear();
    const c0 = game.add('wateringcan', 0, -0.41);
    restore(game.save());
    const c1 = [...game.entities.values()].find((e) => e.def.kind === 'wateringcan');
    c1.def.buildPoke(game, c1, c1.parts[0], t.pos(c1));
    restore(game.save());
    play(); game.paused = true;
    const c = [...game.entities.values()].find((e) => e.def.kind === 'wateringcan');
    t.run(0.5);
    c.def.poke(game, c, c.parts[0], t.pos(c));
    t.run(2);
    const p = game.fluid.pool;
    let left = 0, right = 0;
    for (let i = 0; i < p.n; i++) p.x[i] < -0.4 ? left++ : p.x[i] > 0.4 && right++;
    void c0;
    return { ok: c.state.dir === -1 && c.parts[0].body.rotation() < -0.6 && left > 50 && right < 5, dir: c.state.dir, a: c.parts[0].body.rotation(), left, right };
  } },
  { name: 'empty under the kitchen tap it fills up again and gets heavy', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('wateringcan', 0, -0.41, { water: 0 });
    t.run(0.5);
    const light = c.parts[0].body.mass();
    game.add('tap', -0.45, -2);
    t.run(4);
    return { ok: c.state.water > 150 && c.parts[0].body.mass() > light * 3 && Math.abs(c.parts[0].body.rotation()) < 0.1, water: c.state.water, light, heavy: c.parts[0].body.mass() };
  } },
];
