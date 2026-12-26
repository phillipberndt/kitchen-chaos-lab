// Umbrella: tap opens/closes; open it is a parachute, a sail in wind and a hot-air balloon over a toaster.
const fanSetup = () => {
  const { game } = window.kcl;
  t.reset();
  const fan = game.add('fan', 4.5, -0.35);
  return fan;
};

export const checks = [
  { name: 'rests stably, closed and open', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('umbrella', 2, -0.8), b = game.add('umbrella', 5, -1.2);
    b.def.poke(game, b);
    t.run(3);
    const p0 = [t.pos(a), t.pos(b)];
    t.run(2);
    const p1 = [t.pos(a), t.pos(b)];
    const moved = p0.map((p, i) => Math.hypot(p.x - p1[i].x, p.y - p1[i].y));
    const v = [a, b].map((e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y));
    return { ok: moved.every((d) => d < 0.005) && v.every((s) => s < 0.01) && t.sane() === true, moved, v };
  } },
  { name: 'tap opens and closes it; open stays open across a snapshot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const u = game.add('umbrella', 3, -0.8);
    t.run(1);
    const w0 = u.parts[0].body.collider(0).shape.vertices.length;
    u.def.poke(game, u);
    const w1 = u.parts[0].body.collider(0).shape.vertices.length;
    t.run(1);
    const snap = game.save();
    game.load(snap);
    const v = [...game.entities.values()].find((e) => e.def.kind === 'umbrella');
    const open = v.state.open && v.parts[0].body.collider(0).shape.vertices.length === w1 && v.rt.openView.visible;
    v.def.poke(game, v);
    return { ok: w1 > w0 && open && !v.state.open && !v.rt.openView.visible && v.rt.closedView.visible, w0, w1, open };
  } },
  { name: 'open, it floats down canopy up; closed, it drops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const o = game.add('umbrella', 4, -10), c = game.add('umbrella', 8, -10);
    o.def.poke(game, o);
    let to = null, tc = null, maxTilt = 0;
    for (let i = 0; i < 600; i++) {
      game.step();
      if (to === null) maxTilt = Math.max(maxTilt, Math.abs(o.parts[0].body.rotation()));
      if (to === null && t.pos(o).y > -1.5) to = i / 60;
      if (tc === null && t.pos(c).y > -1.5) tc = i / 60;
    }
    return { ok: to > 5 && tc < 1.2 && maxTilt < 0.3, open: to, closed: tc, maxTilt };
  } },
  { name: 'open, a fan blows it much further than closed', fn: new Function(`
    const fanSetup = ${fanSetup};
    const { game } = window.kcl;
    const run = (open) => {
      fanSetup();
      const u = window.kcl.game.add('umbrella', 3, -1.0);
      if (open) u.def.poke(game, u);
      t.run(5);
      return 3 - t.pos(u).x;
    };
    const open = run(true), closed = run(false);
    return { ok: open > 2.5 && open > closed * 2 && t.sane() === true, open, closed };
  `) },
  { name: 'open over a hot toaster it rises like a hot-air balloon', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 8, -0.56);
    t.run(0.5);
    toaster.def.poke(game, toaster);
    t.run(2);
    const u = game.add('umbrella', 8, -2.2), c = game.add('umbrella', 11, -2.2);
    u.def.poke(game, u); c.def.poke(game, c);
    let minY = 0;
    for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(u).y); }
    return { ok: toaster.state.latched && minY < -2.8 && t.pos(c).y > -1.5, rose: -2.2 - minY, cold: t.pos(c).y };
  } },
];
