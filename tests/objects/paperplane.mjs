// Paper plane: glides when let go in the air, rides wind and thermals, burns fast, crumples nose-first.
// (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests stably, flat and crumpled', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('paperplane', 0, -0.3), b = game.add('paperplane', 2, -0.3, { crumpled: true });
    t.run(3);
    const p0 = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = [a, b].map((e, i) => Math.hypot(t.pos(e).x - p0[i].x, t.pos(e).y - p0[i].y));
    return { ok: moved.every((d) => d < 0.003) && !a.state.crumpled && t.sane() === true, moved };
  } },
  { name: 'flicked and let go in the air it glides much further than a paper ball thrown alike flies', fn: () => {
    const { game } = window.kcl;
    const fly = (crumpled) => {
      t.reset();
      const p = game.add('paperplane', 0, -2, { crumpled });
      game.held = p.parts[0];
      for (let i = 0; i < 12; i++) { p.parts[0].body.setLinvel({ x: 6, y: 0 }, true); game.step(); }
      game.held = null;
      let x = null;
      for (let i = 0; i < 300 && x === null; i++) { game.step(); if (t.pos(p).y > -0.35) x = t.pos(p).x; }
      return { x, crumpled: p.state.crumpled };
    };
    const plane = fly(false), ball = fly(true);
    return { ok: plane.x > 7 && plane.x > ball.x + 3 && !plane.crumpled, plane, ball };
  } },
  { name: 'let go in mid-air without a flick it still glides off nose first; laid on the floor it stays', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('paperplane', 0, -2.5);
    p.parts[0].body.setRotation(Math.PI, true); // nose left
    game.held = p.parts[0]; game.step(); game.held = null;
    for (let i = 0; i < 240; i++) game.step();
    const q = game.add('paperplane', 4, -0.15);
    t.run(1);
    const x0 = t.pos(q).x;
    game.held = q.parts[0]; game.step(); game.held = null;
    t.run(2);
    return { ok: t.pos(p).x < -4 && Math.abs(t.pos(q).x - x0) < 0.05, glided: t.pos(p).x, placed: t.pos(q).x - x0 };
  } },
  { name: 'a fan carries it downwind (head into the wind it hangs in the air)', fn: () => {
    const { game } = window.kcl;
    const run = (on) => {
      t.reset();
      const fan = game.add('fan', 4.5, -0.35, { on });
      t.run(0.5);
      const p = game.add('paperplane', 3.4, -0.75);
      let air = 0;
      for (let i = 0; i < 180; i++) { game.step(); if (t.pos(p).y < -0.3) air++; }
      return { x: 3.4 - t.pos(p).x, air: air / 60 };
    };
    const on = run(true), off = run(false);
    return { ok: on.x > 1.5 && on.air > off.air * 1.8 && t.sane() === true, on, off };
  } },
  { name: 'the warm air over a running toaster lifts it: it glides much further than over a cold one', fn: () => {
    const { game } = window.kcl;
    const run = (hot) => {
      t.reset();
      const toaster = game.add('toaster', 0, -0.56);
      t.run(0.5);
      if (hot) toaster.def.poke(game, toaster);
      t.run(2);
      const p = game.add('paperplane', -0.8, -2.4);
      p.parts[0].body.setLinvel({ x: 2, y: 0 }, true);
      let minY = 0;
      for (let i = 0; i < 240; i++) { game.step(); minY = Math.min(minY, t.pos(p).y); }
      return { x: t.pos(p).x, minY, burnt: !!p.removed };
    };
    const hot = run(true), cold = run(false);
    return { ok: !hot.burnt && hot.x > cold.x + 2 && hot.minY < -2.45, hot, cold };
  } },
  { name: 'a candle flame sets it alight and it is gone in under 2 s', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const p = game.add('paperplane', 0, -1.2);
    let lit = null;
    for (let i = 0; i < 180 && !p.removed; i++) { game.step(); if (!p.removed && lit === null && p.parts[0].burn > 0) lit = i / 60; }
    return { ok: lit !== null && lit < 0.5 && !!p.removed, lit };
  } },
  { name: 'held in the hot blast of a hair dryer it catches fire; let go, it flies off burning', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const dryer = game.add('hairdryer', 4.5, -0.5);
    t.run(0.5);
    const p = game.add('paperplane', 3.2, -0.75);
    p.parts[0].body.setRotation(Math.PI, true); // nose downwind
    game.held = p.parts[0];
    for (let i = 0; i < 60; i++) { p.parts[0].body.setTranslation({ x: 3.2, y: -0.75 }, true); p.parts[0].body.setLinvel({ x: 0, y: 0 }, true); game.step(); }
    game.held = null;
    let litAt = p.parts[0].burn > 0 ? 0 : null, minX = 3.2, litY = -0.75, litX = 3.2;
    for (let i = 0; i < 300 && !p.removed; i++) {
      game.step();
      if (p.removed) break;
      minX = Math.min(minX, t.pos(p).x);
      if (litAt === null && p.parts[0].burn > 0) { litAt = i / 60; litY = t.pos(p).y; litX = t.pos(p).x; }
    }
    return { ok: litAt !== null && minX < 2 && !!p.removed, litAt, minX, litX, litY, gone: !!p.removed };
  } },
  { name: 'nose-first into a wall it crumples into a ball; a gliding landing does not', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 3, y: -3.5 }, { x: 3, y: -0.1 }]);
    game.addPin({ x: 3, y: -3.3 }); game.addPin({ x: 3, y: -0.4 });
    const p = game.add('paperplane', 0, -2);
    p.parts[0].body.setLinvel({ x: 12, y: 0 }, true);
    p.parts[0].body.setRotation(-0.14, true);
    t.run(2);
    const q = game.add('paperplane', -6, -1.5);
    q.parts[0].body.setLinvel({ x: -7, y: 0 }, true);
    q.parts[0].body.setRotation(Math.PI + 0.14, true);
    t.run(3);
    const snap = game.save();
    game.load(snap);
    const again = [...game.entities.values()].filter((e) => e.def.kind === 'paperplane').map((e) => e.state.crumpled && e.rt.ball.visible && e.parts[0].body.collider(0).shape.radius > 0);
    return { ok: p.state.crumpled && !q.state.crumpled && again.filter(Boolean).length === 1 && t.sane() === true, p: p.state.crumpled, q: q.state.crumpled, again };
  } },
  { name: 'flicked hard straight up it stalls and comes down without crumpling', fn: () => {
    const { game } = window.kcl;
    const out = [];
    for (const deg of [90, 70, 50]) {
      t.reset();
      const p = game.add('paperplane', 0, -1), q = p.parts[0], a = -deg * Math.PI / 180;
      q.body.setRotation(a, true);
      game.held = q;
      for (let i = 0; i < 6; i++) { q.body.setLinvel({ x: 12 * Math.cos(a), y: 12 * Math.sin(a) }, true); game.step(); }
      p.rt.letGo = { v: { x: 20 * Math.cos(a), y: 20 * Math.sin(a) }, time: game.time };
      game.held = null;
      let minY = 0;
      for (let i = 0; i < 600; i++) { game.step(); minY = Math.min(minY, t.pos(p).y); }
      out.push({ deg, minY: +minY.toFixed(1), crumpled: p.state.crumpled });
    }
    return { ok: out.every((r) => r.minY < -3 && !r.crumpled) && t.sane() === true, out };
  } },
  { name: 'lying on the floor in front of a running fan, it is blown off; with the fan off it stays', fn: () => {
    const { game } = window.kcl;
    const run = (on) => {
      t.reset();
      const fan = game.add('fan', 4.5, -0.35, { on });
      const p = game.add('paperplane', 2.5, -0.15);
      t.run(0.3);
      const x0 = t.pos(p).x;
      let minY = 0;
      for (let i = 0; i < 180; i++) { game.step(); minY = Math.min(minY, t.pos(p).y); }
      return { dx: +(t.pos(p).x - x0).toFixed(2), minY: +minY.toFixed(2) };
    };
    const on = run(true), off = run(false);
    return { ok: on.dx < -0.8 && on.minY < -0.2 && Math.abs(off.dx) < 0.05 && t.sane() === true, on, off };
  } },
  { name: 'a finger that stops before letting go throws nothing; one still moving flicks', fn: async () => {
    const { game, input, cam } = window.kcl;
    t.reset();
    cam.x = 0; cam.y = -2; cam.zoom = 1;
    const p = game.add('paperplane', 0, -2);
    const canvas = document.querySelector('canvas'), s = cam.scale(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const ev = (x, y) => ({ clientX: innerWidth / 2 + x * s, clientY: innerHeight / 2 + y * s, pointerId: 8, pointerType: 'touch', button: 0, bubbles: true });
    const flick = async (pause) => {
      p.parts[0].body.setTranslation({ x: 0, y: -2 }, true); game.world.propagateModifiedBodyPositionsToColliders();
      canvas.dispatchEvent(new PointerEvent('pointerdown', ev(0, 0)));
      for (let i = 1; i <= 8; i++) { await sleep(16); window.dispatchEvent(new PointerEvent('pointermove', ev(i * 0.4, 0))); }
      if (pause) await sleep(pause);
      window.dispatchEvent(new PointerEvent('pointerup', ev(3.2, 0)));
      const v = p.rt.letGo?.v ?? { x: 0, y: 0 };
      p.rt.letGo = undefined;
      return +Math.hypot(v.x, v.y).toFixed(1);
    };
    const moving = await flick(0), t0 = performance.now(), paused = await flick(200), took = performance.now() - t0;
    return { ok: moving > 0.3 && paused === 0, moving, paused, took };
  } },
];
