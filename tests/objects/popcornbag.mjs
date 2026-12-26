export const checks = [
  { name: 'rests flat at room temperature, does not puff', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('popcornbag', 0, -0.3);
    t.run(4);
    const v = bag.parts[0].body.linvel();
    return { ok: bag.state.puff === 0 && Math.hypot(v.x, v.y) < 0.01 && t.sane() === true, puff: bag.state.puff };
  } },
  { name: 'in a running toaster it puffs up and bursts into popcorn that flies up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    const bag = game.add('popcornbag', 0, -1.6);
    t.run(1);
    const inSlot = game.inSensor(T.rt.slot).some((x) => x.entity === bag);
    T.def.poke(game, T);
    let at = null, puffed = 0;
    for (let i = 0; i < 6 * 60 && at === null; i++) { game.step(); if (!bag.removed) puffed = bag.state.puff; else at = i / 60; }
    const ps = [...game.entities.values()].filter((e) => e.def.kind === 'popcorn');
    let top = 0;
    for (let i = 0; i < 40; i++) { game.step(); for (const p of ps) if (!p.removed) top = Math.max(top, -p.parts[0].body.translation().y); }
    t.run(4);
    return { ok: inSlot && at !== null && ps.length === 12 && top > 2 && t.sane() === true, inSlot, at, puffed, n: ps.length, top };
  } },
  { name: 'held over a candle it bursts', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const bag = game.add('popcornbag', 0, -1.4); game.addPin({ x: 0, y: -1.4 });
    let n = 0;
    for (let i = 0; i < 6 * 60 && !n; i++) { game.step(); n = [...game.entities.values()].filter((e) => e.def.kind === 'popcorn').length; }
    return { ok: !!bag.removed && n === 12, n };
  } },
  { name: 'the burst knocks over nearby dominoes', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = [game.add('domino', -0.8, -0.4), game.add('domino', 0.8, -0.4)];
    const bag = game.add('popcornbag', 0, -0.3, { puff: 0.99 });
    t.run(0.5);
    bag.parts[0].T = 200;
    t.run(3);
    const down = d.map((x) => Math.abs(Math.sin(x.parts[0].body.rotation())) > 0.5);
    return { ok: !!bag.removed && down.every(Boolean), down };
  } },
  { name: 'a fan blows the popcorn across the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 2, -0.35);
    const ps = []; for (let i = 0; i < 6; i++) ps.push(game.add('popcorn', 0.6 - i * 0.25, -0.1));
    t.run(2);
    const xs = ps.map((p) => p.parts[0].body.translation().x);
    return { ok: xs.every((x) => x < -1.5) && t.sane() === true, xs: xs.map((x) => +x.toFixed(2)) };
  } },
  { name: 'popcorn burns quickly in fire', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const p = game.add('popcorn', 0, -1.15); game.addPin({ x: 0, y: -1.15 });
    t.run(4);
    return { ok: !!p.removed };
  } },
  { name: 'a half-puffed bag survives a snapshot with its size', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('popcornbag', 0, -0.4, { puff: 0.6 });
    t.run(1);
    const h0 = bag.parts[0].body.collider(0).shape.halfExtents.y;
    game.load(JSON.parse(JSON.stringify(game.save())));
    const b2 = [...game.entities.values()].find((e) => e.def.kind === 'popcornbag');
    const h1 = b2.parts[0].body.collider(0).shape.halfExtents.y;
    t.run(1);
    return { ok: Math.abs(h0 - h1) < 1e-6 && b2.state.puff === 0.6 && t.sane() === true, h0, h1, puff: b2.state.puff };
  } },
];
