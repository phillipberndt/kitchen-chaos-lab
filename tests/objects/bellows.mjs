// Bellows: squashed (a landing, a slammed book, a tap) it puffs a strong gust out of its nozzle, then springs open slowly.
export const checks = [
  { name: 'rests stably, open', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', 0, -0.25);
    t.run(2);
    const p0 = t.pos(b);
    t.run(2);
    const p1 = t.pos(b);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && b.state.open === 1 && b.state.puff === 0 && t.sane() === true, p0, p1 };
  } },
  { name: 'a tap puffs out a candle in front of the nozzle; it springs open again slowly', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', 0, -0.25);
    const c = game.add('candle', 2.2, -0.5);
    t.run(0.5);
    const poked = b.def.poke(game, b, b.parts[0], t.pos(b));
    t.run(0.5);
    const shut = b.state.open < 0.2, lit = c.state.lit;
    t.run(1);
    const opening = b.state.open > 0.2 && b.state.open < 1;
    t.run(2);
    return { ok: poked && shut && lit === false && opening && b.state.open === 1, poked, shut, lit, opening };
  } },
  { name: 'a book dropped on it puffs a balloon away and keeps it shut', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', 0, -0.25);
    const bal = game.add('balloon', 2, -0.6);
    t.run(0.5);
    const x0 = t.pos(bal).x;
    game.add('book', -0.2, -1.6);
    let puffed = false;
    for (let i = 0; i < 120; i++) { game.step(); if (b.state.puff > 0) puffed = true; }
    t.run(4);
    return { ok: puffed && t.pos(bal).x - x0 > 1 && b.state.open < 0.1, puffed, moved: t.pos(bal).x - x0, open: b.state.open };
  } },
  { name: 'its gust topples a domino', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', 0, -0.25);
    const d = game.add('domino', 1.4, -0.4);
    t.run(0.5);
    b.def.poke(game, b, b.parts[0], t.pos(b));
    t.run(2);
    return { ok: Math.abs(d.parts[0].body.rotation()) > 1.2, a: d.parts[0].body.rotation() };
  } },
  { name: 'a fire it fans flares and lights a dynamite fuse beyond it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', 0, -0.25);
    game.add('book', 1.3, -0.15).parts[0].T = 400;
    const d = game.add('dynamite', 2.7, -0.2);
    t.run(0.5);
    const before = d.state.lit;
    b.def.poke(game, b, b.parts[0], t.pos(b));
    t.run(2);
    return { ok: !before && d.state.lit === true, before, lit: d.state.lit };
  } },
  { name: 'it burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', 0, -0.25);
    b.parts[0].T = 400;
    t.run(0.2);
    return { ok: b.parts[0].burn > 0 };
  } },
  { name: 'snapshot keeps it shut', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', 0, -0.25);
    game.add('book', -0.2, -0.8);
    t.run(2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const b2 = [...game.entities.values()].find((e) => e.def.kind === 'bellows');
    t.run(1);
    return { ok: b2.state.open < 0.1 && b2.rt.h < 0.3 && t.sane() === true, open: b2.state.open };
  } },
];
