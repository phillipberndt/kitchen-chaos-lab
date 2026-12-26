// Flashlight: a beam of light (no heat) along it; tap or a click toggles it; a hit on its button too.
export const checks = [
  { name: 'rests stably lying down, beaming about level', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('flashlight', 0, -0.15);
    t.run(3);
    const p0 = t.pos(f);
    t.run(1);
    const p1 = t.pos(f), l = game.lights.find((q) => q.from === f);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && !!l && Math.abs(l.dy) < 0.1 && l.dx > 0.99 && t.sane() === true, p1, l: l && [l.dx, l.dy] };
  } },
  { name: 'its light reaches far along the beam, not beside or behind it, and a book in the way casts a shadow', fn: () => {
    const { game, lightAt } = window.kcl;
    t.reset();
    const f = game.add('flashlight', 0, -0.15);
    t.run(1);
    const y = game.lights[0].y;
    const at5 = lightAt(game, { x: 5, y }), side = lightAt(game, { x: 3, y: y - 1.5 }), behind = lightAt(game, { x: -2, y });
    const b = game.add('book', 2.5, -0.6);
    t.run(1);
    const shaded = lightAt(game, { x: 5, y });
    f.def.poke(game, f);
    t.run(0.1);
    return { ok: at5 > 0.2 && side === 0 && behind === 0 && shaded === 0 && game.lights.length === 0, at5, side, behind, shaded };
  } },
  { name: 'it warms nothing', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('flashlight', 0, -0.15);
    const b = game.add('balloon', 1.5, -0.4);
    b.parts[0].body.setGravityScale(0, true);
    t.run(4);
    return { ok: !b.removed && b.parts[0].T < 25, T: b.parts[0].T };
  } },
  { name: 'a remote switches it like an appliance', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('flashlight', 2, -0.15);
    const r = game.add('remote', 0, -0.15, { facing: 1 });
    t.run(0.5);
    r.def.poke(game, r);
    t.run(0.1);
    return { ok: f.state.on === false, on: f.state.on };
  } },
  { name: 'a marble dropped on its button switches it; one dropped on its head does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('flashlight', 0, -0.15);
    t.run(1);
    const btn = game.localToWorld(f.parts[0], { x: -0.075, y: -0.11 });
    game.add('marble', btn.x, btn.y - 1.2);
    t.run(1.5);
    const off = f.state.on === false;
    t.reset();
    const g = game.add('flashlight', 0, -0.15);
    t.run(1);
    const head = game.localToWorld(g.parts[0], { x: 0.4, y: -0.1 });
    game.add('marble', head.x + 0.05, head.y - 1.2);
    t.run(1.5);
    return { ok: off && g.state.on === true, off, head: g.state.on };
  } },
  { name: 'snapshot keeps it switched off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('flashlight', 0, -0.15);
    f.def.poke(game, f);
    t.run(0.5);
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(0.2);
    return { ok: game.lights.length === 0 };
  } },
];
