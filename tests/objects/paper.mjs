// Sheet of paper: flutters down, rides the wind, burns fast, crumples when squashed or tapped.
export const checks = [
  { name: 'rests stably, flat and crumpled', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('paper', 0, -0.2), b = game.add('paper', 2, -0.3, { crumpled: true });
    t.run(3);
    const p0 = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = [a, b].map((e, i) => Math.hypot(t.pos(e).x - p0[i].x, t.pos(e).y - p0[i].y));
    return { ok: moved.every((d) => d < 0.003) && Math.abs(a.parts[0].body.rotation()) < 0.05 && t.sane() === true, moved };
  } },
  { name: 'flutters down much slower than a paper ball falls, and drifts', fn: () => {
    const { game } = window.kcl;
    const fall = (crumpled) => {
      t.reset();
      const p = game.add('paper', 0, -3, { crumpled });
      let n = 0, minA = 0, maxA = 0;
      while (n < 600 && t.pos(p).y < -0.4) { game.step(); n++; const a = p.parts[0].body.rotation(); minA = Math.min(minA, a); maxA = Math.max(maxA, a); }
      return { s: n / 60, x: t.pos(p).x, rock: maxA - minA };
    };
    const sheet = fall(false), ball = fall(true);
    return { ok: sheet.s > 1.5 && sheet.s > 2.5 * ball.s && sheet.rock > 0.3 && Math.abs(sheet.x) < 3, sheet, ball };
  } },
  { name: 'a fan carries it off', fn: () => {
    const { game } = window.kcl;
    const run = (on) => {
      t.reset();
      const fan = game.add('fan', 4.5, -0.35, { on });
      t.run(0.5);
      const p = game.add('paper', 3.5, -1.2);
      t.run(2);
      return t.pos(p).x;
    };
    const on = run(true), off = run(false);
    return { ok: 3.5 - on > 2 && 3.5 - on > 3.5 - off + 1.5 && t.sane() === true, on, off };
  } },
  { name: 'lying on the floor, a fan lifts it and blows it away', fn: () => {
    const { game } = window.kcl;
    const run = (on) => {
      t.reset();
      const fan = game.add('fan', 4.5, -0.35, { on });
      t.run(0.5);
      const p = game.add('paper', 2, -0.05);
      let minY = 0;
      for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(p).y); }
      return { x: +t.pos(p).x.toFixed(2), minY: +minY.toFixed(2) };
    };
    const on = run(true), off = run(false);
    return { ok: 2 - on.x > 2.5 && on.minY < -0.15 && Math.abs(off.x - 2) < 0.05 && t.sane() === true, on, off };
  } },
  { name: 'over a candle it is lifted, then catches fire and burns away fast', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const p = game.add('paper', 0, -2.2);
    let minY = 0, lit = null, gone = null;
    for (let i = 0; i < 360 && gone === null; i++) {
      game.step();
      if (p.removed) { gone = i / 60; break; }
      minY = Math.min(minY, t.pos(p).y);
      if (lit === null && p.parts[0].burn > 0) lit = i / 60;
    }
    return { ok: minY < -2.3 && lit !== null && gone !== null && gone - lit < 1.2, minY, lit, gone };
  } },
  { name: 'a book slammed on it crumples it into a ball', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('paper', 0, -0.1);
    t.run(1);
    const b = game.add('book', 0, -2.5);
    b.state.rested = true;
    t.run(2);
    return { ok: p.state.crumpled === true && !p.removed, crumpled: p.state.crumpled };
  } },
  { name: 'tap crumples it, tapping the ball smooths it flat again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('paper', 0, -0.1);
    t.run(0.5);
    p.def.poke(game, p, p.parts[0], t.pos(p));
    t.run(1);
    const c1 = p.state.crumpled, y1 = t.pos(p).y;
    p.def.poke(game, p, p.parts[0], t.pos(p));
    t.run(1);
    return { ok: c1 && !p.state.crumpled && Math.abs(p.parts[0].body.rotation()) < 0.05 && t.pos(p).y > -0.1 && y1 > -0.2, c1, y1, y2: t.pos(p).y };
  } },
];
