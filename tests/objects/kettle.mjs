// Kettle: boils, whistles, shoots steam out of its spout (up and to the left), clicks off.
const setup = () => {
  const { game } = window.kcl;
  t.reset();
  const k = game.add('kettle', 0, -0.43, { on: false });
  t.run(0.5);
  k.state.on = true;
  return k;
};

export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const k = game.add('kettle', 0, -0.43, { on: false });
    t.run(2);
    const p0 = t.pos(k);
    t.run(2);
    const p1 = t.pos(k), v = k.parts[0].body.linvel();
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.01 && Math.hypot(v.x, v.y) < 0.01 && Math.abs(k.parts[0].body.rotation()) < 0.02, p0, p1 };
  } },
  { name: 'boils, steams, then switches itself off; tap starts it again', fn: new Function(`
    const k = (${setup})();
    const { game } = window.kcl;
    let firstJet = -1, lastJet = -1;
    for (let i = 0; i < 10 * 60; i++) { game.step(); if (game.winds.length) { if (firstJet < 0) firstJet = i / 60; lastJet = i / 60; } }
    const off = k.state.on === false && game.winds.length === 0;
    k.def.poke(game, k);
    let again = false;
    for (let i = 0; i < 4 * 60 && !again; i++) { game.step(); again = game.winds.length > 0; }
    return { ok: firstJet > 2 && firstJet < 5 && lastJet - firstJet > 3 && off && again, firstJet, lastJet, off, again };
  `) },
  { name: 'steam knocks over a domino', fn: new Function(`
    const k = (${setup})();
    const { game } = window.kcl;
    // Steam leaves the spout at (-0.56, -0.6) heading up-left; a domino stands in it on a tacked
    // shelf that ends left of where the steam's middle line crosses it (a board in it would shelter the domino).
    window.kcl.makeStroke(game, [{ x: -2.3, y: -1.2 }, { x: -1.35, y: -1.2 }]);
    game.addPin({ x: -2.2, y: -1.2 }); game.addPin({ x: -1.45, y: -1.2 });
    const d = game.add('domino', -1.55, -1.7);
    t.run(1.5);
    const a0 = d.parts[0].body.rotation();
    t.run(7);
    const a1 = d.parts[0].body.rotation();
    return { ok: Math.abs(a0) < 0.1 && Math.abs(Math.sin(a1)) > 0.5, a0, a1, sane: t.sane() };
  `) },
  { name: 'steam blows out a candle next to the spout', fn: new Function(`
    const k = (${setup})();
    const { game } = window.kcl;
    const c = game.add('candle', -1, -0.5);
    t.run(2);
    const lit0 = c.state.lit;
    t.run(3);
    return { ok: lit0 && !c.state.lit, lit0, lit: c.state.lit, water: k.state.water };
  `) },
  { name: 'boils switched off on a running toaster', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    const k = game.add('kettle', 0, -1.6, { on: false });
    t.run(1.5);
    const onTop = t.pos(k).y < -1.3;
    T.def.poke(game, T);
    let jet = false;
    for (let i = 0; i < 8 * 60 && !jet; i++) { game.step(); jet = game.winds.length > 0; }
    return { ok: onTop && jet && !k.state.on, onTop, jet, water: k.state.water, T: k.parts[0].T, sane: t.sane() };
  } },
  { name: 'on outside heat it boils dry after a while, and boils again once cooled', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const k = game.add('kettle', 0, -0.43, { on: false });
    t.run(0.5);
    // Standing on something hot (a candle, a toaster that keeps running), switched off.
    let first = -1, last = -1;
    for (let i = 0; i < 20 * 60; i++) {
      k.parts[0].T = 150;
      game.step();
      if (game.winds.length) { if (first < 0) first = i / 60; last = i / 60; }
    }
    const dry = k.state.dry === true && game.winds.length === 0;
    t.run(8); // off the heat, it cools down
    let again = false;
    for (let i = 0; i < 10 * 60 && !again; i++) { k.parts[0].T = 150; game.step(); again = game.winds.length > 0; }
    return { ok: first > 0 && last - first > 7 && last - first < 9 && dry && again, first, last, dry, again };
  } },
  { name: 'let go beside and above a knocked-over toaster, it sits down on top of it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    T.parts.forEach((p) => p.body.setRotation(-0.9, true));
    const k = game.add('kettle', 0.9, -2, { on: false });
    t.run(0.05);
    game.held = k.parts[0]; game.step(); game.held = null;
    t.run(2);
    const kp = t.pos(k), tp = t.pos(T);
    const ka = k.parts[0].body.rotation(), ta = T.parts[0].body.rotation();
    return { ok: Math.abs(kp.x - tp.x) < 0.1 && kp.y < tp.y - 0.9 && Math.abs(ka) < 0.05 && Math.abs(ta) < 0.05, kp, tp, ka, ta };
  } },
  { name: 'let go on a shelf above a toaster, it stays on the shelf', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('toaster', 0, -0.56);
    makeStroke(game, [{ x: -1.2, y: -2 }, { x: 1.2, y: -2 }]);
    game.addPin({ x: -1.1, y: -2 }); game.addPin({ x: 1.1, y: -2 });
    const k = game.add('kettle', 0.2, -2.6, { on: false });
    t.run(1);
    const y0 = t.pos(k).y;
    game.held = k.parts[0]; game.step(); game.held = null;
    t.run(2);
    return { ok: Math.abs(t.pos(k).y - y0) < 0.05, y0, y: t.pos(k).y };
  } },
  { name: 'snapshot while boiling restores boiling', fn: new Function(`
    const k = (${setup})();
    const { game } = window.kcl;
    t.run(4.5);
    const s = JSON.parse(JSON.stringify(game.save()));
    const before = { water: k.state.water, jet: game.winds.length };
    game.load(s);
    t.run(0.2);
    const k2 = [...game.entities.values()].find((e) => e.def.kind === 'kettle');
    return { ok: before.jet === 1 && k2.state.water >= 100 && game.winds.length === 1 && k2.state.on && t.sane() === true, before };
  `) },
  { name: 'let go well beside the toaster (but within the guide\'s reach), it still sits down on it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    const k = game.add('kettle', 1.4, -2, { on: false });
    t.run(0.05);
    game.held = k.parts[0]; game.step(); game.held = null;
    t.run(2);
    const kp = t.pos(k), tp = t.pos(T);
    return { ok: Math.abs(kp.x - tp.x) < 0.1 && kp.y < tp.y - 0.9, kp, tp };
  } },
  { name: 'knocked over onto its spout side it pours its water out of the spout, then is empty and no longer boils; upright it pours nothing', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const up = game.add('kettle', 3, -0.43, { on: false });
    const k = game.add('kettle', 0, -0.8, { on: false });
    k.parts[0].body.setRotation(-Math.PI / 2, true);
    t.run(0.3);
    // The spout, which points down to the left lying like this: the water lands left of it.
    const o = game.localToWorld(k.parts[0], { x: -0.56, y: -0.17 });
    t.run(2.5);
    const f = game.fluid.pool, n = f.n, left = Array.from(f.x.subarray(0, f.n)).filter((x) => x < o.x + 0.1).length, nearUp = game.fluid.near(0, 3, -0.5, 1.5);
    t.run(1);
    const more = game.fluid.pool.n;
    // Empty: switched on it heats, but never reaches the boil.
    k.def.poke(game, k); t.run(8);
    return { ok: n >= 35 && n <= 40 && more === n && left > 30 && nearUp === 0 && game.winds.length === 0 && k.state.water < 100 && t.sane() === true, n, left, nearUp, more, water: k.state.water };
  } },
  { name: 'poured empty and stood up under the kitchen tap, the water falling on its lid fills it again, and it boils again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const k = game.add('kettle', 0, -0.43, { on: false });
    k.rt.left = 0;
    const tap = game.add('tap', -0.275, -2.6);
    t.run(3);
    const filled = k.rt.left;
    game.remove(tap);
    k.def.poke(game, k);
    t.run(5);
    return { ok: filled >= 35 && game.winds.length > 0 && t.sane() === true, filled, winds: game.winds.length };
  } },
];
