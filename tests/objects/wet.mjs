// What water does to the things it meets (systems.ts): it puts flames out, soaks paper and
// cardboard soggy, and boils off in heat. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'water puts out small flames: a candle, a lit match, a lighter, a dynamite fuse, a firework fuse', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const [kind, state] of [['candle', {}], ['match', { lit: true }], ['lighter', { lit: true }], ['dynamite', { lit: true, fuse: 3 }], ['firework', { lit: true }]]) {
      t.reset();
      const e = game.add(kind, 0, -0.3, state);
      t.run(0.1);
      const f = game.emitters.find((em) => em.part && e.parts.includes(em.part));
      if (!f || !e.state.lit) { out[kind] = 'not lit'; continue; }
      // A dribble right onto the flame.
      let off = -1;
      for (let i = 0; i < 90 && off < 0; i++) { if (i % 2 === 0) game.fluid.emit(0, f.x, f.y - 0.5, 0, 2); game.step(); if (!e.state.lit) off = i / 60; }
      out[kind] = off;
    }
    return { ok: Object.values(out).every((v) => typeof v === 'number' && v >= 0 && v < 1) && t.sane() === true, out };
  } },
  { name: 'a running tap over a lit candle puts it out, though the flame boils some of the water off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5);
    t.run(0.3);
    const f = game.emitters[0];
    game.add('tap', -0.275, f.y - 2.5);
    let off = -1;
    for (let i = 0; i < 180 && off < 0; i++) { game.step(); if (!c.state.lit) off = i / 60; }
    return { ok: off > 0 && off < 1.5, off };
  } },
  { name: 'a lit candle right beside a full bucket stays lit: the water behind the tin does not reach the flame', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('bucket', 0, -0.45, { full: true });
    const c = game.add('candle', 0.55, -0.3);
    t.run(3);
    return { ok: c.state.lit === true && game.fluid.pool.live > 30, lit: c.state.lit, water: game.fluid.pool.live };
  } },
  { name: 'water on a burning domino puts it out and it does not burn up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('domino', 0, -0.4);
    d.parts[0].T = 500;
    t.run(0.2);
    const was = d.parts[0].burn > 0;
    game.add('tap', -0.275, -2.5);
    t.run(1);
    return { ok: was && d.parts[0].burn <= 0 && !d.removed, was, burn: d.parts[0].burn };
  } },
  { name: 'soaked paper over a candle goes dark, does not burn until it has dried, then burns', fn: () => {
    const { game, RAPIER } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.4);
    t.run(0.2);
    const f = game.emitters[0];
    const paper = (wet) => {
      const p = game.add('paper', 0, f.y - 0.6);
      p.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      p.parts[0].wet = wet;
      return p;
    };
    const p = paper(1);
    game.step();
    const dark = p.parts[0].view.tint !== 0xffffff;
    let burn = -1;
    for (let i = 0; i < 600 && burn < 0; i++) { game.step(); if (p.removed || p.parts[0].burn > 0) burn = i / 60; }
    game.remove(p);
    const q = paper(0);
    let dry = -1;
    for (let i = 0; i < 300 && dry < 0; i++) { game.step(); if (q.removed || q.parts[0].burn > 0) dry = i / 60; }
    return { ok: dark && burn > 2 && burn < 8 && dry >= 0 && dry < 0.5, dark, burn, dry };
  } },
  { name: 'water soaks paper soggy; out of the water it dries again by itself, slowly', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('paper', 0, -0.1);
    t.run(0.5);
    for (let i = 0; i < 120; i++) { game.fluid.emit(0, -0.1 + (i % 3) * 0.1, -0.8, 0, 2); if (i % 3 === 2) game.step(); }
    t.run(1);
    const wet = p.parts[0].wet ?? 0;
    game.fluid.clear();
    t.run(5);
    const later = p.parts[0].wet ?? 0;
    return { ok: wet > 0.4 && later < wet - 0.05 && later > 0.1, wet, later };
  } },
  { name: 'a soggy paper plane does not glide', fn: () => {
    const { game } = window.kcl;
    const fly = (wet) => {
      t.reset();
      const p = game.add('paperplane', 0, -4);
      p.parts[0].body.setLinvel({ x: 4, y: 0 }, true);
      for (let i = 0; i < 240 && t.pos(p).y < -0.4; i++) { if (wet) p.parts[0].wet = 1; game.step(); }
      return t.pos(p).x;
    };
    const dry = fly(false), wet = fly(true);
    return { ok: dry > 5 && wet < dry - 3, dry, wet };
  } },
  { name: 'a soaked cardboard bridge tears under a marble and drops it; without a weight it holds, and so does a dry one', fn: () => {
    const { game, makeStroke } = window.kcl;
    const bridge = (marble, tap) => {
      t.reset();
      makeStroke(game, [{ x: -2.0, y: -2.0 }, { x: -1.6, y: -2.0 }]);
      makeStroke(game, [{ x: 0.4, y: -2.0 }, { x: 0.8, y: -2.0 }]);
      const b = makeStroke(game, [{ x: -2.4, y: -2.14 }, { x: 1.2, y: -2.14 }], true);
      const m = marble ? game.add('marble', -0.6, -2.41) : null;
      if (tap) game.add('tap', -1.4 - 0.275, -4);
      t.run(5);
      return { torn: b.removed, marble: m && +t.pos(m).y.toFixed(2) };
    };
    const soaked = bridge(true, true), empty = bridge(false, true), dry = bridge(true, false);
    return { ok: soaked.torn && soaked.marble > -1 && !empty.torn && !dry.torn && dry.marble < -2 && t.sane() === true, soaked, empty, dry };
  } },
  { name: 'a running toaster boils the water poured into its slots off in steam; a cold one keeps it', fn: () => {
    const { game } = window.kcl;
    const pour = (on) => {
      t.reset();
      const to = game.add('toaster', 0, -0.56);
      if (on) { to.state.latched = true; to.state.timer = 6; to.state.armed = false; }
      const tap = game.add('tap', -0.275, -2.6);
      const slot = () => game.fluid.count(0, to.parts[0], { x: 0, y: -0.35, hx: 0.5, hy: 0.25 });
      t.run(1);
      tap.state.on = false;
      const was = slot();
      t.run(4);
      return [was, slot()];
    };
    const hot = pour(true), cold = pour(false);
    return { ok: hot[0] > 30 && hot[1] < hot[0] * 0.25 && cold[1] >= cold[0], hot, cold };
  } },
  { name: 'a running microwave boils the water in it away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('microwave', 0, -0.6, { open: false });
    t.run(0.5);
    const c = game.localToWorld(m.parts[0], { x: -0.25, y: 0 });
    for (let i = 0; i < 60; i++) game.fluid.emit(0, c.x - 0.3 + (i % 6) * 0.1, c.y - Math.floor(i / 6) * 0.05, 0, 0);
    t.run(0.5);
    const before = game.fluid.pool.live;
    m.def.poke(game, m, m.parts[0], game.localToWorld(m.parts[0], { x: 0.7, y: 0 }));
    t.run(3);
    return { ok: m.state.on && before > 40 && game.fluid.pool.live < 5, before, after: game.fluid.pool.live, on: m.state.on };
  } },
];
