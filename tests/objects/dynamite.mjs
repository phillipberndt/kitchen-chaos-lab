// Dynamite checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests without jitter and stays unlit at room temperature', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('dynamite', 0, -0.2);
    const b = game.add('dynamite', 2, -0.6); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(3);
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    const v = Math.max(...[a, b].map((e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y)));
    return { ok: moved < 0.003 && v < 0.01 && !a.state.lit && !b.state.lit && t.sane() === true, moved, v };
  } },
  { name: 'a candle under the fuse lights it; sparks crawl down, then a bang knocks dominoes over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0.6, -0.5);
    const d = game.add('dynamite', 0, -1.15);
    game.addPin({ x: -0.2, y: -1.15 }); game.addPin({ x: 0.1, y: -1.15 });
    const doms = [1.6, 2.0, -1.4, -1.8].map((x) => game.add('domino', x, -0.4));
    let lit = null, bang = null, fuseHalf = null;
    for (let i = 0; i < 8 * 60 && !d.removed; i++) {
      game.step();
      if (lit === null && d.state.lit) lit = i / 60;
      if (fuseHalf === null && d.state.fuse < 1.5) fuseHalf = i / 60;
    }
    bang = d.removed;
    t.run(2);
    const down = doms.filter((x) => Math.abs(x.parts[0].body.rotation()) > 1).length;
    return { ok: lit !== null && lit < 2 && bang && down >= 3 && t.sane() === true, lit, fuseHalf, bang, down };
  } },
  { name: 'the bang pops a balloon, cracks an egg, blows out a candle; shove capped', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('dynamite', 0, -0.2, { lit: true, fuse: 0.8 });
    const bal = game.add('balloon', -0.9, -1.2);
    const egg = game.add('egg', 0.8, -0.25);
    const c = game.add('candle', -1.8, -0.5);
    game.add('marble', 0.4, -0.25);
    t.run(0.5);
    const before = c.state.lit;
    let maxV = 0;
    for (let i = 0; i < 180; i++) {
      game.step();
      for (const e of game.entities.values()) for (const p of e.parts) if (!p.removed) maxV = Math.max(maxV, Math.hypot(p.body.linvel().x, p.body.linvel().y));
    }
    t.run(2);
    return { ok: !!d.removed && !!bal.removed && egg.state.broken && before && !c.state.lit && maxV < 16 && t.sane() === true,
      boom: !!d.removed, bal: !!bal.removed, egg: egg.state.broken, candle: c.state.lit, maxV };
  } },
  { name: 'heavy things barely move, nothing leaves the room, nothing jitters after', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('sandbag', 1, -0.3);
    const toaster = game.add('toaster', -1.4, -0.56);
    for (let i = 0; i < 6; i++) game.add('domino', -0.6 + i * 0.25, -1.4);
    game.add('book', 0.2, -0.6);
    game.add('dynamite', 0, -0.2, { lit: true, fuse: 0.5 });
    t.run(1);
    const b0 = t.pos(bag);
    t.run(5);
    const all = [...game.entities.values()].length;
    const p = [...game.entities.values()].map((e) => t.pos(e));
    t.run(1);
    const moved = Math.max(...[...game.entities.values()].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    return { ok: t.sane() === true && moved < 0.01 && Math.abs(t.pos(bag).x - b0.x) < 2 && !toaster.removed && all >= 9, moved, bag: t.pos(bag).x - b0.x, all };
  } },
  { name: 'chain reaction: the bang sets off dynamite lying close by', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('dynamite', 0, -0.2, { lit: true, fuse: 0.5 });
    const b = game.add('dynamite', 1.6, -0.2);
    const c = game.add('dynamite', 8, -0.2);
    t.run(0.6);
    const aGone = !!a.removed, bLit = b.state.lit;
    t.run(1.5);
    return { ok: aGone && bLit && !!b.removed && !c.removed && !c.state.lit, aGone, bLit, b: !!b.removed, c: !!c.removed };
  } },
  { name: 'a tap pinches the fuse out; it can be relit and then still goes off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('dynamite', 0, -0.2, { lit: true });
    t.run(1);
    d.def.poke(game, d, d.parts[0], t.pos(d));
    const left = d.state.fuse;
    t.run(4);
    const stayed = !d.removed && !d.state.lit && Math.abs(d.state.fuse - left) < 1e-9;
    game.add('match', 0.2, -0.45, { lit: true }).parts[0].body.setGravityScale(0, true);
    t.run(0.3);
    const relit = d.state.lit;
    t.run(left + 0.5);
    return { ok: stayed && relit && !!d.removed, stayed, relit, left, gone: !!d.removed };
  } },
  { name: 'an ice cube dropped on the lit fuse puts it out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('dynamite', 0, -0.2, { lit: true });
    t.run(0.3);
    const at = game.localToWorld(d.parts[0], { x: 0.5, y: -0.05 });
    game.add('ice', at.x, at.y - 0.6);
    t.run(1);
    return { ok: !d.state.lit && !d.removed, lit: d.state.lit };
  } },
  { name: 'dropped into a running toaster: it lights in the slot and goes off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    const d = game.add('dynamite', 0, -1.6);
    t.run(1);
    const inSlot = game.inSensor(toaster.rt.slot).some((i) => i.entity === d);
    toaster.def.poke(game, toaster);
    let lit = null;
    for (let i = 0; i < 12 * 60 && !d.removed; i++) { game.step(); if (lit === null && d.state.lit) lit = i / 60; }
    t.run(1);
    return { ok: inSlot && lit !== null && !!d.removed && t.sane() === true, inSlot, lit, gone: !!d.removed };
  } },
  { name: 'a lit stick survives a snapshot round trip and still goes off on time', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('dynamite', 0, -0.2, { lit: true });
    t.run(1);
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const d = [...game.entities.values()].find((e) => e.def.kind === 'dynamite');
    const f = d.state.fuse, lit = d.state.lit;
    t.run(f - 0.2);
    const before = !d.removed;
    t.run(0.4);
    return { ok: lit && before && !!d.removed, lit, f, before, gone: !!d.removed };
  } },
  { name: 'sand trickling from a slit sandbag puts the fuse out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('dynamite', 0, -0.2, { lit: true });
    t.run(0.2);
    const at = game.localToWorld(d.parts[0], { x: 0.5, y: -0.1 });
    game.add('sandbag', at.x, -1.6, { hole: { x: 0, y: 0.17 } });
    game.addPin({ x: at.x - 0.3, y: -1.6 }); game.addPin({ x: at.x + 0.3, y: -1.6 });
    t.run(1.5);
    return { ok: !d.state.lit && !d.removed, lit: d.state.lit, gone: !!d.removed };
  } },
  { name: 'ice, sand or water on the far end of the stick (away from the spark) puts the fuse out too', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('dynamite', 0, -0.2, { lit: true });
    t.run(0.2);
    const at = game.localToWorld(d.parts[0], { x: -0.35, y: 0 });
    game.add('ice', at.x, at.y - 0.5);
    t.run(0.6);
    const iceOut = !d.state.lit && !d.removed;
    t.reset();
    const d2 = game.add('dynamite', 0, -0.2, { lit: true });
    t.run(0.2);
    const at2 = game.localToWorld(d2.parts[0], { x: -0.35, y: 0 });
    game.add('sandbag', at2.x, -1.6, { hole: { x: 0, y: 0.17 } });
    game.addPin({ x: at2.x - 0.3, y: -1.6 }); game.addPin({ x: at2.x + 0.3, y: -1.6 });
    t.run(1.5);
    const sandOut = !d2.state.lit && !d2.removed;
    t.reset();
    const d3 = game.add('dynamite', 0, -0.2, { lit: true });
    t.run(0.2);
    const at3 = game.localToWorld(d3.parts[0], { x: -0.35, y: 0 });
    for (let k = 0; k < 3; k++) game.fluid.emit(0, at3.x + (k - 1) * 0.06, at3.y - 0.4, 0, 0);
    t.run(0.6);
    const waterOut = !d3.state.lit && !d3.removed;
    return { ok: iceOut && sandOut && waterOut, iceOut, sandOut, waterOut };
  } },
  { name: 'a tap on an unlit stick does nothing (no shove)', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('dynamite', 0, -0.2);
    t.run(0.5);
    const p0 = t.pos(d), took = d.def.poke(game, d, d.parts[0], t.pos(d));
    t.run(0.5);
    return { ok: took === true && !d.state.lit && Math.hypot(t.pos(d).x - p0.x, t.pos(d).y - p0.y) < 0.01, took };
  } },
];
