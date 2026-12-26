// Egg checks.
export const checks = [
  { name: 'rests stably, whole and as a splat', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('egg', 0, -0.25), b = game.add('egg', 2, -0.6);
    b.parts[0].body.setRotation(Math.PI / 2, true);
    const c = game.add('egg', 4, -0.3, { broken: true });
    t.run(3);
    const p = [a, b, c].map((e) => t.pos(e));
    t.run(2);
    const moved = Math.max(...[a, b, c].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    return { ok: moved < 0.01 && !a.state.broken && !b.state.broken && t.sane() === true, moved };
  } },
  { name: 'a gentle drop survives, a high drop splats', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const low = game.add('egg', 0, -0.6), high = game.add('egg', 2, -2.5);
    t.run(2);
    return { ok: !low.state.broken && high.state.broken && t.sane() === true, low: !!low.state.broken, high: !!high.state.broken };
  } },
  { name: 'the yolk glues a rolling marble down', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const egg = game.add('egg', 1, -0.3, { broken: true });
    t.run(0.5);
    const m = game.add('marble', -1, -0.2);
    m.parts[0].body.setLinvel({ x: 4, y: 0 }, true);
    t.run(3);
    const x = t.pos(m).x;
    return { ok: Math.abs(x - 1) < 0.5 && egg.state.glue.some((g) => g.other === m.id) && t.sane() === true, x, glue: egg.state.glue.length };
  } },
  { name: 'scissors crack it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const egg = game.add('egg', 0, -0.25);
    t.run(0.5);
    game.add('scissors', 0.1, -0.8);
    t.run(1.5);
    return { ok: !!egg.state.broken, broken: !!egg.state.broken };
  } },
  { name: 'cracked into a running toaster, it fries, lets go and pops out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    t.run(0.5);
    T.def.poke(game, T);
    t.run(0.5);
    const egg = game.add('egg', 0.3, -2.6);
    t.run(0.1); egg.state.rested = true;
    // Let go above the hot toaster, a bit off to the side: it lines up and drops into the slot.
    game.held = egg.parts[0]; t.run(0.02); game.held = null;
    let maxRise = 0, y0 = null;
    for (let i = 0; i < 8 * 60; i++) {
      game.step();
      if (egg.state.fried && y0 === null) y0 = egg.parts[0].body.translation().y;
      if (y0 !== null) maxRise = Math.max(maxRise, y0 - egg.parts[0].body.translation().y);
    }
    return { ok: egg.state.broken && egg.state.fried && maxRise > 0.4 && t.sane() === true, broken: egg.state.broken, fried: egg.state.fried, cook: egg.state.cook, maxRise };
  } },
  { name: 'a splat on a shelf over a candle fries', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    makeStroke(game, [{ x: -1, y: -1.5 }, { x: 1, y: -1.5 }]);
    game.addPin({ x: -0.9, y: -1.5 }); game.addPin({ x: 0.9, y: -1.5 });
    const egg = game.add('egg', 0, -1.8, { broken: true });
    t.run(8);
    return { ok: !!egg.state.fried, cook: egg.state.cook, T: egg.parts[0].T };
  } },
  { name: 'a whole egg over a candle goes hard-boiled and bounces instead of breaking', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const candle = game.add('candle', 0, -0.5);
    const egg = game.add('egg', 0, -1.4);
    for (let i = 0; i < 8 * 60 && !egg.state.boiled; i++) { egg.parts[0].body.setTranslation({ x: 0, y: -1.4 }, true); egg.parts[0].body.setLinvel({ x: 0, y: 0 }, true); game.step(); }
    egg.parts[0].body.setTranslation({ x: 2, y: -3 }, true);
    t.run(3);
    return { ok: !!egg.state.boiled && !egg.state.broken && t.sane() === true, boiled: egg.state.boiled, broken: egg.state.broken, lit: candle.state.lit };
  } },
  { name: 'a fan blows an egg off a shelf and it splats', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const fan = game.add('fan', 3, -1.55, { on: false });
    makeStroke(game, [{ x: 0.5, y: -1.15 }, { x: 3.6, y: -1.15 }]);
    game.addPin({ x: 0.6, y: -1.15 }); game.addPin({ x: 3.5, y: -1.15 });
    const egg = game.add('egg', 1.6, -1.45);
    t.run(1);
    fan.state.on = true;
    t.run(4);
    return { ok: !!egg.state.broken && t.pos(egg).x < 0.6 && t.sane() === true, broken: egg.state.broken, x: t.pos(egg).x };
  } },
  { name: 'a glued splat survives a snapshot round trip', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const egg = game.add('egg', 0, -0.3, { broken: true });
    const m = game.add('marble', 0.1, -0.6);
    t.run(1.5);
    const before = egg.state.glue.length;
    game.load(JSON.parse(JSON.stringify(game.save())));
    const e2 = [...game.entities.values()].find((e) => e.def.kind === 'egg');
    t.run(1);
    return { ok: before >= 2 && e2.state.broken && e2.state.glue.length === before && t.sane() === true, before, after: e2.state.glue.length };
  } },
];
