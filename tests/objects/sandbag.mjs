// Sandbag checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests without jitter, flat and on its side', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('sandbag', 0, -0.3);
    const b = game.add('sandbag', 2, -0.5); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(3);
    const v = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) + Math.abs(e.parts[0].body.angvel());
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(Math.hypot(t.pos(a).x - p[0].x, t.pos(a).y - p[0].y), Math.hypot(t.pos(b).x - p[1].x, t.pos(b).y - p[1].y));
    return { ok: v(a) < 0.01 && v(b) < 0.01 && moved < 0.003 && a.state.sand === 1 && t.sane() === true, a: v(a), b: v(b), moved };
  } },
  { name: 'heavy, and dropped it lands with a thud and no bounce', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('sandbag', 0, -0.3);
    t.run(1);
    const book = game.add('book', 3, -0.2);
    bag.parts[0].body.setTranslation({ x: 0, y: -3 }, true);
    let landed = false, up = 0, slump = 0;
    for (let i = 0; i < 120; i++) {
      game.step();
      const y = t.pos(bag).y;
      if (y > -0.3) landed = true;
      if (landed) up = Math.max(up, -0.25 - y);
      slump = Math.max(slump, bag.rt.slump);
    }
    const m = bag.parts[0].body.mass(), mb = book.parts[0].body.mass();
    return { ok: m > 3 * mb && landed && up < 0.03 && slump > 0.3, m, mb, up, slump };
  } },
  { name: 'dropped on a balloon it squashes it: pop', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bal = game.add('balloon', 0, -0.6);
    t.run(0.3);
    game.add('sandbag', 0, -2.5);
    t.run(1.5);
    return { ok: !!bal.removed };
  } },
  { name: 'scissors snipping it slit it: sand trickles out, it gets lighter', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('sandbag', 0, -0.3);
    const sc = game.add('scissors', 0.55, -0.4);
    t.run(1);
    const m0 = bag.parts[0].body.mass();
    sc.def.poke(game, sc);
    t.run(0.5);
    const hole = !!bag.state.hole;
    let grains = 0;
    for (let i = 0; i < 60; i++) { game.step(); grains = Math.max(grains, game.fluid.pool.n); }
    t.run(5);
    const m1 = bag.parts[0].body.mass();
    return { ok: hole && grains > 100 && bag.state.sand === 0 && m1 < m0 * 0.15 && !bag.removed && t.sane() === true, hole, grains, sand: bag.state.sand, m0, m1 };
  } },
  { name: 'an emptied sack sags onto the floor: its bottom stays down, what lies on it comes down too', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('sandbag', 0, -0.3, { hole: { x: 0.28, y: 0.1 }, sand: 0.05 });
    const m = game.add('marble', 0, -0.8);
    t.run(0.5);
    const y0 = t.pos(m).y;
    t.run(2);
    game.render();
    const c = bag.parts[0].body.collider(0), sack = bag.rt.sack, by = t.pos(bag).y;
    const bottom = c.translation().y + c.halfExtents().y + c.roundRadius(), spriteBottom = by + sack.y + sack.height / 2;
    // (It may sit on its own spilt sand: the bottom is measured from the body, where a full sack's is.)
    return { ok: bag.state.sand === 0 && Math.abs(bottom - by - 0.25) < 0.01 && Math.abs(spriteBottom - bottom) < 0.01 && t.pos(m).y - y0 > 0.1 && t.sane() === true, bottom, spriteBottom, drop: t.pos(m).y - y0 };
  } },
  { name: 'scissors just lying against it do not cut it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('sandbag', 0, -0.3);
    game.add('scissors', 0.3, -0.75);
    t.run(3);
    return { ok: !bag.state.hole, hole: bag.state.hole };
  } },
  { name: 'sand from a slit bag puts out the candle under it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5);
    t.run(0.3);
    const lit0 = c.state.lit;
    const bag = game.add('sandbag', 0.1, -1.8, { hole: { x: 0, y: 0.17 } });
    game.addPin({ x: -0.25, y: -1.8 }); game.addPin({ x: 0.35, y: -1.8 });
    t.run(2);
    return { ok: lit0 && !c.state.lit && bag.state.sand < 1, lit0, lit: c.state.lit, sand: bag.state.sand };
  } },
  { name: 'sand smothers a burning domino', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('domino', 0, -0.4); d.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(0.5);
    d.parts[0].T = 500;
    game.step();
    const burning = d.parts[0].burn > 0;
    const bag = game.add('sandbag', 0, -1.6, { hole: { x: 0, y: 0.17 } });
    game.addPin({ x: -0.3, y: -1.6 }); game.addPin({ x: 0.3, y: -1.6 });
    t.run(2.5);
    return { ok: burning && !d.removed && d.parts[0].burn === 0, burning, removed: !!d.removed, burn: d.parts[0].burn };
  } },
  { name: 'fire burns a hole in it, it leaks, then burns away and spills its sand', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('sandbag', 0, -1.4);
    game.addPin({ x: -0.3, y: -1.4 }); game.addPin({ x: 0.3, y: -1.4 });
    game.add('candle', 0, -0.5);
    let lit = null, hole = null;
    for (let i = 0; i < 40 * 60 && !bag.removed; i++) {
      game.step();
      if (lit === null && bag.parts[0].burn > 0) lit = i / 60;
      if (hole === null && bag.state.hole) hole = i / 60;
    }
    const sand = game.fluid.pool.n;
    return { ok: lit !== null && hole !== null && !!bag.removed && sand > 100 && t.sane() === true, lit, hole, removed: !!bag.removed, sand };
  } },
  { name: 'a slit, half-empty bag survives a snapshot round trip and keeps leaking', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('sandbag', 0, -0.3, { hole: { x: 0.28, y: 0.1 }, sand: 0.5 });
    t.run(0.5);
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const bag = [...game.entities.values()].find((e) => e.def.kind === 'sandbag');
    const m = bag.parts[0].body.mass(), s0 = bag.state.sand;
    t.run(1);
    return { ok: !!bag.state.hole && bag.state.sand < s0 && bag.parts[0].body.mass() < m && t.sane() === true, s0, s1: bag.state.sand, m };
  } },
  { name: 'slit, it pours all its sand out as fine grains that heap up under the hole and stay', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('sandbag', 0, -1.6, { hole: { x: 0, y: 0.17 } });
    game.addPin({ x: -0.3, y: -1.6 }); game.addPin({ x: 0.3, y: -1.6 });
    t.run(10);
    const p = game.fluid.pool;
    let n = 0, top = 0, close = 0;
    for (let i = 0; i < p.n; i++) if (p.kind[i] === 1) { n++; top = Math.min(top, p.y[i]); if (Math.abs(p.x[i]) < 1.5) close++; }
    // A heap: higher than a single layer, most of it under the bag (fine sand runs out wide).
    return { ok: bag.state.sand === 0 && n === 900 && top < -0.2 && close > 0.5 * n && t.sane() === true, n, top, close };
  } },
];
