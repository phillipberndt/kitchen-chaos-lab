// Building blocks checks: a set dropped comes apart on landing, the stacking guide builds towers that stand still, towers
// topple, wind and fire work on them, a falling block rings the lid.

export const checks = [
  { name: 'a set dropped from a height comes apart, and the blocks rest', fn: () => {
    const { game } = window.kcl;
    // Helpers for the checks in this file (they share the page).
    /** Holds `e` at (x, y), then lets go of it the way a finger does (no flick). */
    window.letGoAt = (e, x, y, angle = 0) => {
      const p = e.parts[0];
      game.held = p;
      p.body.setTranslation({ x, y }, true); p.body.setRotation(angle, true);
      p.body.setLinvel({ x: 0, y: 0 }, true); p.body.setAngvel(0, true);
      game.step();
      p.body.setTranslation({ x, y }, true); p.body.setLinvel({ x: 0, y: 0 }, true);
      game.held = null;
      e.rt.letGo = { v: { x: 0, y: 0 }, time: game.time };
      window.kcl.assistRelease(game, e, p);
      game.step();
    };
    window.blocks = () => [...game.entities.values()].filter((e) => e.def.kind === 'block');

    const out = [];
    for (const seed of [1, 2, 3, 4]) {
      t.reset();
      game.seed = seed * 7919;
      game.add('blocks', 0, -3);
      t.run(8);
      const bs = blocks(), before = bs.map((b) => t.pos(b));
      t.run(1);
      const moved = Math.max(...bs.map((b, i) => Math.hypot(t.pos(b).x - before[i].x, t.pos(b).y - before[i].y)));
      out.push({ n: bs.length, minX: +Math.min(...bs.map((b) => t.pos(b).x)).toFixed(2), moved: +moved.toFixed(4), shapes: bs.map((b) => b.state.shape).sort().join() });
    }
    return { ok: out.every((o) => o.n === 5 && o.moved < 0.01 && o.shapes === 'arch,cube,cube,cube,tri') && t.sane() === true, out };
  } },
  { name: 'a set dropped comes apart on landing; tapped, it comes apart too', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('blocks', 2, -1.5);
    t.run(2);
    const dropped = s.removed && blocks().length === 5;
    t.reset();
    const s2 = game.add('blocks', 2, -0.402);
    t.run(0.05);
    s2.def.poke(game, s2, s2.parts[0], { x: 2, y: -0.4 });
    t.run(2);
    return { ok: dropped && s2.removed && blocks().length === 5 && t.sane() === true, dropped };
  } },
  { name: 'stacking guide: blocks let go a bit off above another sit squarely on it, a tower of five stands still', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const base = game.add('block', 0, -0.2, { shape: 'cube', color: 'red' });
    t.run(0.5);
    const tower = [base];
    const offs = [0.25, -0.3, 0.2, -0.22];
    offs.forEach((dx, i) => {
      const b = game.add('block', 3, -0.2, { shape: i === 3 ? 'tri' : 'cube', color: 'blue' });
      t.run(0.2);
      letGoAt(b, dx, -0.9 - i * 0.4 - 0.6, 0.3 * (i % 2 ? 1 : -1));
      t.run(1);
      tower.push(b);
    });
    t.run(3);
    const xs = tower.map((b) => +t.pos(b).x.toFixed(3)), ys = tower.map((b) => +t.pos(b).y.toFixed(3));
    const p0 = tower.map((b) => t.pos(b));
    t.run(2);
    const still = tower.every((b, i) => Math.hypot(t.pos(b).x - p0[i].x, t.pos(b).y - p0[i].y) < 0.003);
    const level = tower.every((b) => Math.abs(Math.sin(2 * b.parts[0].body.rotation())) < 0.02);
    return { ok: xs.every((x) => Math.abs(x) < 0.02) && ys[4] < -1.5 && still && level && t.sane() === true, xs, ys, still, level };
  } },
  { name: 'a bridge: the arch let go over two cubes sits on both', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('block', -0.31, -0.2, { shape: 'cube', color: 'red' });
    const b = game.add('block', 0.31, -0.2, { shape: 'cube', color: 'blue' });
    t.run(0.5);
    const arch = game.add('block', 3, -0.4, { shape: 'arch' });
    t.run(0.3);
    letGoAt(arch, 0.18, -1.6, 0.2);
    t.run(2);
    const archAt = t.pos(arch), archA = arch.parts[0].body.rotation();
    const onBoth = Math.abs(t.pos(arch).x) < 0.02 && Math.abs(t.pos(arch).y + 0.7) < 0.03 && Math.abs(arch.parts[0].body.rotation()) < 0.02;
    void a; void b;
    return { ok: onBoth && t.sane() === true, archAt, archA };
  } },
  { name: 'a domino falling into a tower topples it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tower = [0, 1, 2, 3, 4].map((i) => game.add('block', 0.5, -0.2 - 0.4 * i - 0.001 * i, { shape: 'cube', color: 'yellow' }));
    t.run(2);
    const stood = tower.every((b) => Math.abs(t.pos(b).x - 0.5) < 0.01);
    const d = game.add('domino', 0.0, -0.4);
    d.parts[0].body.applyImpulseAtPoint({ x: d.parts[0].body.mass() * 2, y: 0 }, game.localToWorld(d.parts[0], { x: 0, y: -0.35 }), true);
    t.run(4);
    const top = Math.min(...tower.map((b) => t.pos(b).y));
    return { ok: stood && top > -0.9 && t.sane() === true, stood, top };
  } },
  { name: 'a knocked tower tips over, a cube on a shelf just above it stays put', fn: () => {
    const { game, RAPIER } = window.kcl;
    t.reset();
    // Not addStatic: that puts it in every world to come.
    const shelf = game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.6, 0.05).setTranslation(1.1, -1.55).setCollisionGroups(game.ground.collider(0).collisionGroups()).setFriction(0.8), game.ground);
    const tower = [0, 1].map((i) => game.add('block', 0.5, -0.2 - 0.4 * i - 0.001 * i, { shape: 'cube', color: 'red' }));
    const above = game.add('block', 0.8, -1.8, { shape: 'cube', color: 'blue' });
    t.run(2);
    const x0 = t.pos(above).x;
    const d = game.add('domino', 0.0, -0.4);
    d.parts[0].body.applyImpulseAtPoint({ x: d.parts[0].body.mass() * 2, y: 0 }, game.localToWorld(d.parts[0], { x: 0, y: -0.35 }), true);
    let knocked = false;
    for (let i = 0; i < 240; i++) { game.step(); if (game.time - (tower[1].rt.knocked ?? -99) < 0.1) knocked = true; }
    const moved = Math.abs(t.pos(above).x - x0);
    game.world.removeCollider(shelf, false);
    return { ok: knocked && moved < 0.02 && t.sane() === true, knocked, moved };
  } },
  { name: 'a fan blows a tower over; a candle sets a block on fire', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tower = [0, 1, 2, 3].map((i) => game.add('block', 1.5, -0.2 - 0.4 * i, { shape: 'cube', color: 'red' }));
    t.run(1);
    game.add('fan', 3.2, -0.35);
    t.run(4);
    const top = Math.min(...tower.map((b) => t.pos(b).y));
    t.reset();
    game.add('candle', 0, -0.5);
    const b = game.add('block', 0, -1.5, { shape: 'cube', color: 'blue' });
    const s = game.add('block', -0.9, -1.5, { shape: 'cube', color: 'blue' });
    const stroke = window.kcl.makeStroke(game, [{ x: -1.2, y: -1.25 }, { x: 0.4, y: -1.25 }]);
    game.addPin({ x: -1.1, y: -1.25 }); game.addPin({ x: 0.3, y: -1.25 });
    let burnt = false;
    for (let i = 0; i < 20 * 60 && !burnt; i++) { game.step(); if (b.parts[0].burn > 0 || b.removed) burnt = true; }
    void s; void stroke;
    return { ok: top > -0.9 && burnt && t.sane() === true, top, burnt };
  } },
  { name: 'a block falling on a pot lid rings it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const lid = game.add('potlid', 0, -0.08);
    t.run(1);
    const before = lid.rt.rings ?? 0;
    game.add('block', 0.1, -1.8, { shape: 'cube', color: 'red' });
    t.run(1.5);
    return { ok: (lid.rt.rings ?? 0) > before && t.sane() === true, rings: lid.rt.rings };
  } },
  { name: 'saved blocks keep loading', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('blocks', -1, -0.402);
    game.add('block', 1, -0.3, { shape: 'arch' });
    t.run(1);
    const snap = game.save();
    game.load(JSON.parse(JSON.stringify(snap)));
    t.run(1);
    const kinds = [...game.entities.values()].map((e) => `${e.def.kind}:${e.state.shape ?? ''}`).sort().join();
    return { ok: kinds === 'block:arch,blocks:' && t.sane() === true, kinds };
  } },
];
