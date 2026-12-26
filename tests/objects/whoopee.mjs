// Whoopee cushion: something landing on it (or a tap) lets the air out: a gust, a loud raspberry; it refills slowly.
export const checks = [
  { name: 'rests stably, full', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('whoopee', 0, -0.17);
    t.run(2);
    const p0 = t.pos(w);
    t.run(2);
    const p1 = t.pos(w);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && w.state.air === 1 && w.state.puff === 0 && t.sane() === true, p0, p1 };
  } },
  { name: 'a marble dropped on it lets the air out with a loud raspberry; it refills in a few seconds and goes again', fn: () => {
    const { game, sound } = window.kcl;
    t.reset();
    const w = game.add('whoopee', 0, -0.17);
    t.run(0.5);
    const m = game.add('marble', -0.1, -1.5);
    let minAir = 1;
    for (let i = 0; i < 60; i++) { game.step(); minAir = Math.min(minAir, w.state.air); }
    game.remove(m);
    t.run(3.5);
    const refilled = w.state.air === 1;
    const again = w.def.poke(game, w, w.parts[0], t.pos(w));
    return { ok: minAir === 0 && refilled && again && w.state.puff > 0 && sound.LOUD.raspberry >= 0.5, minAir, refilled, again };
  } },
  { name: 'a tap on a flat one does nothing until it is full again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('whoopee', 0, -0.17);
    t.run(0.5);
    w.def.poke(game, w, w.parts[0], t.pos(w));
    t.run(0.8);
    const flat = w.state.air < 0.5, second = w.def.poke(game, w, w.parts[0], t.pos(w));
    return { ok: flat && second === false && w.state.puff === 0, flat, second };
  } },
  { name: 'a book dropped on it: the clapper switches a fan on; its gust blows out a candle; the book keeps it flat', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('whoopee', 0, -0.17);
    const fan = game.add('fan', -3, -0.35, { on: false });
    game.add('clapper', -1.8, -0.25);
    const candle = game.add('candle', 1.6, -0.5);
    t.run(0.5);
    game.add('book', 0, -1.5);
    t.run(1);
    const fanOn = fan.state.on, lit = candle.state.lit;
    t.run(5);
    return { ok: fanOn && lit === false && w.state.air < 0.5, fanOn, lit, air: w.state.air };
  } },
  { name: 'its gust blows a balloon away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('whoopee', 0, -0.17);
    const b = game.add('balloon', 1.3, -0.6);
    t.run(0.3);
    const x0 = t.pos(b).x;
    w.def.poke(game, w, w.parts[0], t.pos(w));
    t.run(1);
    return { ok: t.pos(b).x - x0 > 0.5, moved: t.pos(b).x - x0 };
  } },
  { name: 'something sharp bursts it for good, with a bang', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('cactus', 0, -0.5);
    const w = game.add('whoopee', 0, -2);
    t.run(2);
    const torn = w.state.torn;
    t.run(4);
    return { ok: torn && w.state.air === 0 && w.def.poke(game, w, w.parts[0], t.pos(w)) === false && !!window.kcl.sound.LOUD.balloon, torn };
  } },
  { name: 'over a running toaster it rises a bit, then the heat bursts it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    t.run(0.5);
    T.def.poke(game, T);
    t.run(2);
    const w = game.add('whoopee', 0, -1.4);
    t.run(0.3);
    const y0 = t.pos(w).y;
    let minY = y0, tornAt = null;
    for (let i = 0; i < 4 * 60 && tornAt === null; i++) { game.step(); minY = Math.min(minY, w.parts[0].body.translation().y); if (w.state.torn) tornAt = i / 60; }
    return { ok: y0 - minY > 0.05 && tornAt !== null, rose: y0 - minY, tornAt };
  } },
  { name: 'snapshot keeps it flat and torn', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('whoopee', 0, -0.17);
    w.state.torn = true; w.state.air = 0;
    t.run(0.2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const w2 = [...game.entities.values()].find((e) => e.def.kind === 'whoopee');
    t.run(1);
    return { ok: w2.state.torn && w2.state.air === 0 && w2.rt.h < 0.15 && t.sane() === true, h: w2.rt.h };
  } },
];
