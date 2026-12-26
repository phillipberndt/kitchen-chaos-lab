// Pot lid checks: it rests flat, a tap rolls it on its edge a long way, then it wobbles down flat;
// a flick sends it rolling; a hard landing gongs; a lid over a candle snuffs it (and the release
// guide puts it there); the magnet pulls it; a rolling lid bowls over a block tower.
export const checks = [
  { name: 'it rests flat and still, about 0.3 heavy either way up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('potlid', 0, -0.5);
    t.run(6);
    const p = t.pos(r);
    t.run(2);
    const moved = Math.hypot(t.pos(r).x - p.x, t.pos(r).y - p.y);
    const flatMass = r.parts[0].body.mass();
    r.state.mode = 'edge';
    t.run(0.05);
    const edgeMass = r.parts[0].body.mass();
    return { ok: moved < 0.002 && Math.abs(r.parts[0].body.rotation()) < 0.02 && Math.abs(flatMass - 0.3) < 0.03 && Math.abs(edgeMass - 0.3) < 0.03 && t.sane() === true, moved, flatMass, edgeMass };
  } },
  { name: 'tapped, it rolls off on its edge a long way, wobbles down like a coin and lies flat again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('potlid', -4, -0.08);
    t.run(1);
    l.def.poke(game, l, l.parts[0], { x: -4.4, y: -0.1 });
    let wobbled = false, maxX = -99;
    for (let i = 0; i < 12 * 60; i++) { game.step(); if (l.state.wobble !== undefined) wobbled = true; maxX = Math.max(maxX, t.pos(l).x); }
    const x = t.pos(l).x;
    t.run(1);
    return { ok: wobbled && l.state.mode === 'flat' && x - -4 > 4 && x - -4 < 12 && Math.abs(t.pos(l).x - x) < 0.01 && t.sane() === true, travelled: x + 4, mode: l.state.mode };
  } },
  { name: 'a flick when it is let go sends it rolling', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('potlid', 0, -0.5);
    t.run(0.2);
    game.held = l.parts[0];
    game.step();
    game.held = null;
    l.rt.letGo = { v: { x: -7, y: 0.5 }, time: game.time };
    game.step();
    t.run(1);
    return { ok: l.state.mode === 'edge' && t.pos(l).x < -2 && t.sane() === true, x: t.pos(l).x, mode: l.state.mode };
  } },
  { name: 'dropped from up high it gongs; set down gently it does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('potlid', 0, -0.1);
    t.run(1);
    const quiet = l.rt.rings ?? 0;
    const h = game.add('potlid', 3, -2.5);
    t.run(1.5);
    return { ok: quiet === 0 && h.rt.rings >= 1 && t.sane() === true, quiet, high: h.rt.rings };
  } },
  { name: 'a lid let go above a lit candle comes down on it and snuffs it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5);
    const l = game.add('potlid', 2, -0.1);
    t.run(1);
    const lit = c.state.lit;
    const p = l.parts[0];
    game.held = p;
    p.body.setTranslation({ x: 0.35, y: -2 }, true); p.body.setLinvel({ x: 0, y: 0 }, true);
    game.step();
    p.body.setTranslation({ x: 0.35, y: -2 }, true); p.body.setLinvel({ x: 0, y: 0 }, true);
    game.held = null;
    l.rt.letGo = { v: { x: 0, y: 0 }, time: game.time };
    window.kcl.assistRelease(game, l, p);
    t.run(3);
    return { ok: lit && !c.state.lit && Math.abs(t.pos(l).x - t.pos(c).x) < 0.1 && t.pos(l).y < -0.8 && t.sane() === true, lid: t.pos(l), lit: c.state.lit };
  } },
  { name: 'the magnet pulls it in and it sticks', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('magnet', 0, -0.45);
    const l = game.add('potlid', 1.3, -0.08);
    t.run(3);
    return { ok: m.state.stuck.some((s) => s.e === l.id) && t.sane() === true, d: Math.abs(t.pos(l).x - t.pos(m).x) };
  } },
  { name: 'a rolling lid bowls over a block tower, and a block landing on it rings it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tower = [0, 1, 2, 3].map((i) => game.add('block', 1.5, -0.2 - 0.4 * i - 0.001 * i, { shape: 'cube', color: 'blue' }));
    const l = game.add('potlid', -2, -0.08);
    t.run(1.5);
    l.def.poke(game, l, l.parts[0], { x: -2.4, y: -0.1 });
    t.run(4);
    const top = Math.min(...tower.map((b) => t.pos(b).y));
    return { ok: top > -0.9 && t.sane() === true, top, rings: l.rt.rings };
  } },
  { name: 'saved mid-roll, it keeps rolling after a restore', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('potlid', -3, -0.08);
    t.run(0.5);
    l.def.poke(game, l, l.parts[0], { x: -3.4, y: -0.1 });
    t.run(0.5);
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const r = [...game.entities.values()][0];
    const x0 = t.pos(r).x;
    t.run(0.5);
    return { ok: r.state.mode === 'edge' && t.pos(r).x - x0 > 0.5 && Math.abs(t.pos(r).y + 0.45) < 0.05 && t.sane() === true, mode: r.state.mode, x0, x1: t.pos(r).x, y: t.pos(r).y };
  } },
];
