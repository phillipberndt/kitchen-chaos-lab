export const checks = [
  { name: 'rests flat and on its end without jitter', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const flat = game.add('book', 0, -0.2);
    const end = game.add('book', 2, -0.6); end.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(3);
    const v = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) + Math.abs(e.parts[0].body.angvel());
    const a = Math.abs(Math.cos(end.parts[0].body.rotation()));
    return { ok: v(flat) < 0.01 && v(end) < 0.01 && a < 0.05 && flat.state.slam === 0 && t.sane() === true, flat: v(flat), end: v(end), a };
  } },
  { name: 'a row of books on end topples like dominoes', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bs = [];
    for (let i = 0; i < 5; i++) { const b = game.add('book', -2 + i * 0.75, -0.55); b.parts[0].body.setRotation(Math.PI / 2, true); bs.push(b); }
    t.run(1);
    bs[0].parts[0].body.applyImpulse({ x: 0.6, y: 0 }, true);
    bs[0].parts[0].body.applyTorqueImpulse(0.3, true);
    t.run(4);
    const down = bs.map((b) => Math.abs(Math.cos(b.parts[0].body.rotation())) > 0.5);
    return { ok: down.slice(0, 4).every(Boolean) && t.sane() === true, down };
  } },
  { name: 'dropped book slams: its whoosh blows out a candle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 1.6, -0.5);
    t.run(0.5);
    game.add('book', 0, -1.6);
    t.run(1.5);
    return { ok: !c.state.lit, lit: c.state.lit };
  } },
  { name: 'a book set down gently does not slam', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 1.3, -0.5);
    const b = game.add('book', 0, -0.25);
    let slam = 0; for (let i = 0; i < 90; i++) { game.step(); slam = Math.max(slam, b.state.slam); }
    return { ok: c.state.lit && slam === 0, lit: c.state.lit, slam };
  } },
  { name: 'dropped on a balloon, it squashes it: pop', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bal = game.add('balloon', 0, -0.6);
    t.run(0.3);
    game.add('book', 0, -2.5);
    t.run(2);
    return { ok: !!bal.removed };
  } },
  { name: 'dropped on a puffed popcorn bag, it bursts it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('popcornbag', 0, -0.5, { puff: 0.5 });
    t.run(0.5);
    game.add('book', 0, -2.5);
    t.run(1.5);
    const pieces = [...game.entities.values()].filter((e) => e.def.kind === 'popcorn').length;
    return { ok: !!bag.removed && pieces > 0, removed: !!bag.removed, pieces };
  } },
  { name: 'a flat popcorn bag just gets sat on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bag = game.add('popcornbag', 0, -0.25);
    t.run(0.5);
    game.add('book', 0, -2.5);
    t.run(1.5);
    return { ok: !bag.removed && t.sane() === true };
  } },
  { name: 'burns slowly over a candle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const b = game.add('book', 0, -1.25);
    game.addPin({ x: -0.4, y: -1.25 }); game.addPin({ x: 0.4, y: -1.25 });
    let lit = null;
    for (let i = 0; i < 30 * 60 && lit === null; i++) { game.step(); if (b.parts[0].burn > 0) lit = i / 60; }
    if (lit === null) return { ok: false, why: 'never caught fire', T: b.parts[0].T };
    t.run(10);
    return { ok: lit > 1.5 && !b.removed && b.parts[0].burn > 0, lit };
  } },
];
