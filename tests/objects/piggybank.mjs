// Piggy bank and its coins. Each fn runs in the page, so each defines its helper kinds(k) there.
export const checks = [
  { name: 'rests stably; pushed, it rocks, rolls a little and settles upright', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    const pig = game.add('piggybank', 0, -0.34);
    t.run(2);
    const p0 = t.pos(pig);
    t.run(1);
    const still = Math.hypot(t.pos(pig).x - p0.x, t.pos(pig).y - p0.y) < 0.005;
    pig.parts[0].body.setLinvel({ x: 2, y: 0 }, true);
    let tilt = 0;
    for (let i = 0; i < 180; i++) { game.step(); tilt = Math.max(tilt, Math.abs(pig.parts[0].body.rotation())); }
    t.run(2);
    const dx = t.pos(pig).x - p0.x, a = pig.parts[0].body.rotation();
    return { ok: still && !pig.removed && tilt > 0.1 && Math.abs(dx) < 1.5 && Math.abs(a) < 0.15 && t.sane() === true, still, tilt, dx, a };
  } },
  { name: 'a low drop survives; a high drop smashes it into pink shards and coins that roll out', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    const low = game.add('piggybank', -4, -1.3), high = game.add('piggybank', 2, -3);
    t.run(1.2);
    const shards = kinds('shard'), coins = kinds('coin');
    const spread = Math.max(...coins.map((c) => Math.abs(t.pos(c).x - 2)));
    return { ok: !low.removed && high.removed && shards.length >= 5 && shards.every((s) => s.state.look === 'pig') && coins.length >= 4 && coins.length <= 6
      && coins.every((c) => c.def.material.metal) && spread > 1 && t.sane() === true, low: !low.removed, shards: shards.length, coins: coins.length, spread };
  } },
  { name: 'coins roll, then fall flat and stay; the shards fade away', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    game.add('piggybank', 0, -3);
    t.run(10);
    const coins = kinds('coin'), p = coins.map((c) => t.pos(c));
    t.run(1);
    const moved = Math.max(...coins.map((c, i) => Math.hypot(t.pos(c).x - p[i].x, t.pos(c).y - p[i].y)));
    return { ok: coins.length >= 4 && coins.every((c) => c.state.flat) && moved < 0.01 && kinds('shard').length === 0 && t.sane() === true,
      coins: coins.length, flat: coins.filter((c) => c.state.flat).length, moved };
  } },
  { name: 'a marble rolling into it only rocks it; a bowling ball rolling into it smashes it', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    const a = game.add('piggybank', 0, -0.34), b = game.add('piggybank', 8, -0.34);
    const m = game.add('marble', -2, -0.2), ball = game.add('bowlingball', 6, -0.4);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: 5, y: 0 }, true);
    ball.parts[0].body.setLinvel({ x: 4, y: 0 }, true); ball.parts[0].body.setAngvel(10, true);
    t.run(2);
    return { ok: !a.removed && b.removed && kinds('coin').length >= 4, marble: !a.removed, ball: b.removed, bx: t.pos(ball).x };
  } },
  { name: 'a slammed book or dynamite next to it smashes it', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    const a = game.add('piggybank', 0, -0.34), b = game.add('piggybank', 6, -0.34);
    t.run(0.5);
    const book = game.add('book', 0, -1.6); book.state.rested = true;
    game.add('dynamite', 7.2, -0.2, { lit: true, fuse: 0.3 });
    t.run(1.5);
    return { ok: a.removed && b.removed, book: a.removed, dynamite: b.removed };
  } },
  { name: 'the magnet pulls a coin', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('coin', 0, -0.1, { flat: true });
    t.run(0.5);
    const m = game.add('magnet', 0, -1.4); m.parts.forEach((p) => p.body.setRotation(Math.PI, true));
    game.addPin({ x: -0.27, y: -1.6 }); game.addPin({ x: 0.27, y: -1.6 });
    t.run(2);
    return { ok: t.pos(c).y < -0.8, y: t.pos(c).y };
  } },
  { name: 'a tap stands a flat coin up and rolls it away from the finger', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('coin', 0, -0.05, { flat: true });
    t.run(0.5);
    c.def.poke(game, c, c.parts[0], { x: -0.1, y: -0.05 });
    t.run(0.5);
    const up = !c.state.flat, x = t.pos(c).x;
    t.run(6);
    return { ok: up && x > 0.5 && c.state.flat && t.pos(c).x > 2 && t.sane() === true, up, x, end: t.pos(c).x };
  } },
  { name: 'coins rolling out of a smashed pig knock over dominoes', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    const pig = game.add('piggybank', 0, -0.34);
    const d = [1.6, 2.1, 2.6].map((x) => game.add('domino', x, -0.4));
    t.run(0.5);
    pig.def.squash(game, pig);
    t.run(3);
    const down = d.filter((o) => Math.abs(Math.sin(o.parts[0].body.rotation())) > 0.5).length;
    return { ok: pig.removed && down === 3, down, coins: kinds('coin').map((c) => +t.pos(c).x.toFixed(2)) };
  } },
  { name: 'coins survive a snapshot round trip', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    game.add('piggybank', 0, -3);
    t.run(10);
    const n = kinds('coin').length, flat = kinds('coin').filter((c) => c.state.flat).length;
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(1);
    return { ok: n > 0 && kinds('coin').length === n && kinds('coin').filter((c) => c.state.flat).length === flat && t.sane() === true, n, flat };
  } },
];
