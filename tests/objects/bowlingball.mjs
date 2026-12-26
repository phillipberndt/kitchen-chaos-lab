// Bowling ball checks: heavy, rolls on, flattens dominoes, smashes fragile and soft things, lands with a thud.
export const checks = [
  { name: 'rests stably on the floor and on a book', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('bowlingball', 0, -0.3);
    game.add('book', 3, -0.15);
    const b = game.add('bowlingball', 3, -0.62);
    t.run(2);
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    return { ok: moved < 0.01 && t.sane() === true, moved };
  } },
  { name: 'rolls down a ramp and keeps rolling far along the floor', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -6, y: -2.2 }, { x: -3, y: -0.3 }]);
    game.addPin({ x: -5.9, y: -2.14 }); game.addPin({ x: -3.1, y: -0.36 });
    const ball = game.add('bowlingball', -5.6, -2.8);
    t.run(5);
    return { ok: t.pos(ball).x > 2 && t.sane() === true, x: t.pos(ball).x };
  } },
  { name: 'flies off the upturned end of a J-shaped ramp', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const pts = [{ x: 1.5, y: -5.5 }, { x: 0.25, y: -4 }];
    for (let i = 0; i <= 30; i++) { const a = Math.PI + (i / 30) * Math.PI * 0.8; pts.push({ x: -3 - 2 * Math.cos(a), y: -2.6 - 2 * Math.sin(a) }); }
    makeStroke(game, pts);
    for (const i of [0, 17, 32]) game.addPin(pts[i]);
    const ball = game.add('bowlingball', 1.45, -6);
    // Height at the last touch, and the top of its flight after.
    let lastY = null, apex = Infinity;
    for (let i = 0; i < 300; i++) {
      game.step();
      let on = false;
      game.touching(ball.parts[0], () => { on = true; });
      const y = t.pos(ball).y;
      if (t.pos(ball).x < -3.5) { if (on) { lastY = y; apex = Infinity; } else apex = Math.min(apex, y); }
    }
    return { ok: lastY !== null && lastY - apex > 0.15 && t.sane() === true, lastY, apex };
  } },
  { name: 'flattens a domino row and rolls on', fn: () => {
    const { game } = window.kcl;
    const roll = (ball, v) => { ball.parts[0].body.setLinvel({ x: v, y: 0 }, true); ball.parts[0].body.setAngvel(v / 0.3, true); };
    const out = {};
    for (const v of [4, 5]) {
      t.reset();
      const d = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => game.add('domino', 1 + i * 0.5, -0.4));
      const ball = game.add('bowlingball', -2, -0.3);
      t.run(0.5);
      roll(ball, v);
      t.run(6);
      out[v] = { down: d.filter((e) => Math.abs(Math.sin(e.parts[0].body.rotation())) > 0.5).length, x: +t.pos(ball).x.toFixed(1) };
    }
    return { ok: Object.values(out).every((o) => o.down === 8 && o.x > 6) && t.sane() === true, out };
  } },
  { name: 'rolling into a teacup smashes it; into a balloon pops it', fn: () => {
    const { game } = window.kcl;
    const roll = (ball, v) => { ball.parts[0].body.setLinvel({ x: v, y: 0 }, true); ball.parts[0].body.setAngvel(v / 0.3, true); };
    const out = {};
    for (const k of ['teacup', 'balloon']) {
      t.reset();
      const o = game.add(k, 2, k === 'teacup' ? -0.22 : -0.6);
      if (k === 'teacup') o.state.rested = true;
      if (k === 'balloon') game.addPin({ x: 2, y: -0.4 });
      const ball = game.add('bowlingball', -1, -0.3);
      t.run(0.3);
      roll(ball, 4);
      t.run(2);
      out[k] = !!o.removed;
    }
    return { ok: out.teacup && out.balloon && t.sane() === true, out };
  } },
  { name: 'dropped on a balloon it squashes it (heavy thud)', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('balloon', 0, -0.5);
    game.addPin({ x: 0, y: -0.2 });
    t.run(0.3);
    game.add('bowlingball', 0, -3);
    t.run(1.5);
    return { ok: !!b.removed && t.sane() === true, popped: !!b.removed };
  } },
  { name: 'a high drop makes light things nearby hop; it rests unharmed', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('marble', 1, -0.2);
    t.run(0.5);
    const ball = game.add('bowlingball', 0, -4);
    let minY = 0, landed = false;
    for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); if (t.pos(ball).y > -0.35) landed = true; }
    t.run(3);
    return { ok: landed && minY < -0.3 && !ball.removed && t.sane() === true, hop: -0.2 - minY };
  } },
  { name: 'a fan only rolls it slowly (a marble flies off)', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const k of ['bowlingball', 'marble']) {
      t.reset();
      game.add('fan', 4.5, -0.35);
      const o = game.add(k, 3, -0.4);
      t.run(0.3);
      const x0 = t.pos(o).x;
      t.run(2);
      out[k] = +(x0 - t.pos(o).x).toFixed(2);
    }
    return { ok: out.bowlingball < out.marble * 0.3 && out.marble > 1, out };
  } },
];
