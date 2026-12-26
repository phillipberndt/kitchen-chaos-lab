// Conveyor belt: carries what lies on it sideways (or a little uphill), taps switch it and pick its direction.
export const checks = [
  { name: 'rests stably, switched on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('conveyor', 0, -0.3);
    t.run(1);
    const p0 = t.pos(c);
    t.run(2);
    const p1 = t.pos(c);
    return { ok: c.state.on && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.abs(c.parts[0].body.rotation()) < 0.01 && p1.y > -0.33, p0, p1 };
  } },
  { name: 'carries a marble along at a steady pace, off its end', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('conveyor', 0, -0.3);
    const m = game.add('marble', -0.6, -0.65);
    t.run(0.5);
    const x0 = t.pos(m).x;
    t.run(0.25);
    const x1 = t.pos(m).x, vx = (x1 - x0) / 0.25;
    t.run(1.5);
    const x2 = t.pos(m).x, y2 = t.pos(m).y;
    return { ok: vx > 1.7 && vx < 2.3 && x2 > 1.2 && y2 > -0.25 && Math.abs(t.pos(c).x) < 0.05, vx, x2, y2 };
  } },
  { name: 'switched off, what lies on it stays put', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('conveyor', 0, -0.3, { on: false });
    const m = game.add('marble', 0.3, -0.65);
    t.run(2);
    return { ok: Math.abs(t.pos(m).x - 0.3) < 0.05, x: t.pos(m).x };
  } },
  { name: 'a domino rides it standing up and drops off the left end when it runs left', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('conveyor', 0, -0.3, { dir: -1 });
    const d = game.add('domino', 0.6, -0.85);
    t.run(0.6);
    const a = d.parts[0].body.rotation(), x = t.pos(d).x;
    t.run(1.5);
    return { ok: Math.abs(a) < 0.15 && x < 0.1 && t.pos(d).x < -1, a, x, end: t.pos(d) };
  } },
  { name: 'tacked tilted up 15°, it carries a book uphill', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = -0.26;
    const c = game.add('conveyor', 0, -1.5);
    c.parts[0].body.setRotation(a, true);
    const at = (x) => ({ x: x * Math.cos(a), y: -1.5 + x * Math.sin(a) });
    game.addPin(at(-0.5)); game.addPin(at(0.5));
    const top = (x) => ({ x: x * Math.cos(a) + 0.35 * Math.sin(a), y: -1.5 + x * Math.sin(a) - 0.35 * Math.cos(a) });
    const b = game.add('book', top(-0.5).x, top(-0.5).y);
    b.parts[0].body.setRotation(a, true);
    t.run(0.5);
    const y0 = t.pos(b).y;
    t.run(0.4);
    const y1 = t.pos(b).y;
    return { ok: y1 < y0 - 0.15 && t.sane() === true, y0, y1, x: t.pos(b).x };
  } },
  { name: 'a ramp-style tilt down still carries at belt speed, not faster', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = 0.26;
    const c = game.add('conveyor', 0, -1.5);
    c.parts[0].body.setRotation(a, true);
    const at = (x) => ({ x: x * Math.cos(a), y: -1.5 + x * Math.sin(a) });
    game.addPin(at(-0.5)); game.addPin(at(0.5));
    const m = game.add('marble', -0.7, -1.95 - 0.7 * Math.sin(a));
    t.run(0.5);
    const p0 = t.pos(m);
    t.run(0.2);
    const p1 = t.pos(m), v = Math.hypot(p1.x - p0.x, p1.y - p0.y) / 0.2;
    return { ok: v > 1.6 && v < 2.4, v };
  } },
  { name: 'taps: middle switches it, an end turns it that way, the end it runs to stops it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('conveyor', 0, -0.3), p = c.parts[0];
    const tap = (x) => c.def.poke(game, c, p, { x, y: -0.4 });
    const seen = [];
    tap(0); seen.push([c.state.on, c.state.dir]);
    tap(0); seen.push([c.state.on, c.state.dir]);
    tap(-0.8); seen.push([c.state.on, c.state.dir]);
    tap(-0.8); seen.push([c.state.on, c.state.dir]);
    tap(0.9); seen.push([c.state.on, c.state.dir]);
    const want = [[false, 1], [true, 1], [true, -1], [false, -1], [true, 1]];
    return { ok: JSON.stringify(seen) === JSON.stringify(want), seen };
  } },
  { name: 'the remote control switches it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('conveyor', 0, -0.3);
    const r = game.add('remote', 2, -0.12);
    r.state.facing = -1;
    t.run(0.5);
    r.def.poke(game, r);
    return { ok: c.state.on === false, on: c.state.on };
  } },
  { name: 'snapshot keeps on and direction', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('conveyor', 0, -0.3, { dir: -1, on: false });
    t.run(0.3);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const c = [...game.entities.values()].find((e) => e.def.kind === 'conveyor');
    return { ok: c.state.dir === -1 && c.state.on === false, s: c.state };
  } },
];
