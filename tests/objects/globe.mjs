// Desk globe checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'stands still, sphere on its axle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('globe', 0, -0.05);
    t.run(1);
    const p = t.pos(g, 1);
    t.run(2);
    const moved = Math.hypot(t.pos(g, 1).x - p.x, t.pos(g, 1).y - p.y);
    return { ok: moved < 0.005 && !g.state.off && Math.abs(g.parts[0].body.rotation()) < 0.01, moved };
  } },
  { name: 'a tap spins it the way the tapped side goes down; it keeps spinning, then winds down', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('globe', 0, -0.05);
    t.run(1);
    const c = t.pos(g, 1);
    g.def.poke(game, g, g.parts[1], { x: c.x - 0.3, y: c.y });
    game.step();
    const w0 = g.parts[1].body.angvel();
    t.run(3);
    const w3 = g.parts[1].body.angvel();
    t.run(12);
    const w15 = g.parts[1].body.angvel();
    return { ok: w0 < -5 && w3 < -2 && Math.abs(w15) < 0.3 && Math.hypot(t.pos(g).x, t.pos(g).y + 0.04) < 0.05, w0, w3, w15 };
  } },
  { name: 'spinning, it throws a marble dropped on its top off the way the top goes, onto a desk bell', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('globe', 0, -0.05);
    const bell = game.add('bell', 1.6, -0.25);
    t.run(1);
    g.parts[1].body.setAngvel(9, true);
    const m = game.add('marble', 0.05, -2.2);
    let rang = 0;
    for (let i = 0; i < 150; i++) { game.step(); rang = Math.max(rang, bell.state.ring); }
    return { ok: rang > 0 && t.sane() === true, rang, m: t.pos(m) };
  } },
  { name: 'a fan blowing at its lower half spins it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('globe', 0, -0.05);
    game.add('fan', 1.7, -0.4);
    t.run(3);
    return { ok: Math.abs(g.parts[1].body.angvel()) > 3 && Math.abs(t.pos(g).x) < 0.1, w: g.parts[1].body.angvel(), x: t.pos(g).x };
  } },
  { name: 'a marble rolling off a ramp onto a spinning globe goes on over it one way, and is thrown back the other', fn: () => {
    const { game, makeStroke } = window.kcl;
    const r = {};
    for (const w of [10, -10]) {
      t.reset();
      makeStroke(game, [{ x: -3, y: -1.8 }, { x: -0.7, y: -1.1 }]);
      const g = game.add('globe', 0, -0.05);
      t.run(1);
      g.parts[1].body.setAngvel(w, true);
      const m = game.add('marble', -2.7, -1.95);
      t.run(2.5);
      r[w] = t.pos(m).x;
    }
    return { ok: r[10] > 0.8 && r[-10] < -0.8, r };
  } },
  { name: 'tipped over, the sphere comes off its stand and rolls as a ball', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('globe', 0, -0.05);
    t.run(1);
    g.parts[1].body.setLinvel({ x: 5, y: 0 }, true);
    t.run(3);
    const s = t.pos(g), b = t.pos(g, 1);
    return { ok: g.state.off && b.y > -0.5 && Math.hypot(b.x - s.x, b.y - s.y) > 0.5 && t.sane() === true, off: g.state.off, s, b };
  } },
  { name: 'lifted off while building, the sphere settles alone; let go at the meridian it goes back on its axle', fn: () => {
    const { game, play, stop } = window.kcl;
    t.reset();
    stop();
    game.clear();
    const g = game.add('globe', 0, -0.05);
    game.refresh();
    const ball = g.parts[1], stand0 = t.pos(g);
    g.def.grabbed(game, g, ball);
    const alone = g.def.dragsAlone(game, g, ball);
    ball.body.setTranslation({ x: 2, y: -1.5 }, true);
    ball.body.setRotation(0.1, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    window.kcl.assistRelease(game, g, ball);
    const stays = g.def.released(game, g);
    const lying = t.pos(g, 1), stand1 = t.pos(g);
    g.def.grabbed(game, g, ball);
    ball.body.setTranslation({ x: 0.15, y: -1.1 }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    g.def.released(game, g);
    const back = !g.state.off && Math.hypot(t.pos(g, 1).x, t.pos(g, 1).y + 0.96) < 0.02;
    play();
    return { ok: alone && stays && Math.abs(lying.y + 0.4) < 0.03 && Math.hypot(stand1.x - stand0.x, stand1.y - stand0.y) < 0.01 && back, alone, stays, lying, stand1, back };
  } },
  { name: 'a tap on it spinning flicks it on from the spin it had (taking hold of it stops it)', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('globe', 0, -0.05), b = g.parts[1].body;
    t.run(1);
    b.setAngvel(8, true);
    const c = t.pos(g, 1);
    g.def.grabbed(game, g, g.parts[1]);
    b.setAngvel(0, true);
    g.def.poke(game, g, g.parts[1], { x: c.x + 0.3, y: c.y });
    return { ok: b.angvel() > 14, w: b.angvel() };
  } },
  { name: 'let go while building just above its axle, the sphere comes down on it and goes back on, as running', fn: () => {
    const { game, play, stop } = window.kcl;
    t.reset();
    stop();
    game.clear();
    const g = game.add('globe', 0, -0.05);
    game.refresh();
    const ball = g.parts[1], c = t.pos(g, 1);
    g.def.grabbed(game, g, ball);
    ball.body.setTranslation({ x: c.x, y: c.y - 0.55 }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    g.def.released(game, g);
    const built = !g.state.off;
    play();
    const g2 = game.entities.get(g.id);
    return { ok: built && !g2.state.off, off: g2.state.off, ball: t.pos(g2, 1) };
  } },
  { name: 'paused, the sphere is taken off its stand alone; let go elsewhere, it is off when it goes on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const g = game.add('globe', 0, -0.05), ball = g.parts[1];
    t.run(1);
    const alone = g.def.dragsAlone(game, g, ball);
    g.def.grabbed(game, g, ball);
    ball.body.setTranslation({ x: 2, y: -1 }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    g.rt.wasHeld = true;
    t.run(1);
    return { ok: alone && g.state.off && Math.hypot(t.pos(g).x, t.pos(g).y + 0.04) < 0.05 && t.pos(g, 1).x > 1.5, off: g.state.off, stand: t.pos(g), ball: t.pos(g, 1) };
  } },
  { name: 'a tap while building sets it to start spinning as the machine runs', fn: () => {
    const { game, play, stop } = window.kcl;
    t.reset();
    stop();
    game.clear();
    const g = game.add('globe', 0, -0.05);
    game.refresh();
    const c = t.pos(g, 1);
    g.def.buildPoke(game, g, g.parts[1], { x: c.x + 0.3, y: c.y });
    const set = g.state.spin;
    play(); game.paused = true;
    game.step();
    const w = game.entities.get(g.id).parts[1].body.angvel();
    stop();
    const g2 = [...game.entities.values()].find((e) => e.def.kind === 'globe');
    g2.def.buildPoke(game, g2, g2.parts[1], { x: c.x + 0.3, y: c.y });
    const unset = g2.state.spin;
    play();
    return { ok: set > 0 && w > 5 && unset === 0, set, w, unset };
  } },
];
