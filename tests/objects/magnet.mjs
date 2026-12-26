// The magnet in these checks: poles up is rotation 0, on its side with poles left is -π/2,
// hanging upside down (poles down) is π. A pinned magnet (two tacks) stands in for a held one.
// Checks run in the page one by one (serialized), so each defines its helpers on window: turn(e, a),
// speed(e) = fastest untagged part.
export const checks = [
  { name: 'rests stably, poles up and on its side, no jitter', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const a = game.add('magnet', -3, -0.45), b = game.add('magnet', 3, -0.45); // out of each other's reach turn(b, -Math.PI / 2);
    t.run(2);
    const y0 = [t.pos(a).y, t.pos(b).y]; t.run(1);
    const still = Math.abs(t.pos(a).y - y0[0]) < 0.002 && Math.abs(t.pos(b).y - y0[1]) < 0.002 && speed(a) < 0.01 && speed(b) < 0.01;
    return { ok: still && Math.abs(a.parts[0].body.rotation()) < 0.05, y0, rot: a.parts[0].body.rotation() };
  } },
  { name: 'yanks keys up off the floor through the air', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const k = game.add('keys', 0, -0.2);
    t.run(1);
    const m = game.add('magnet', 0, -1.65); turn(m, Math.PI);
    game.addPin({ x: -0.27, y: -1.85 }); game.addPin({ x: 0.27, y: -1.85 });
    t.run(2);
    return { ok: t.pos(k).y < -0.9 && m.state.stuck.length === 1, keysY: t.pos(k).y, stuck: m.state.stuck };
  } },
  { name: 'drags scissors off a table', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -1.0 }, { x: 0, y: -1.0 }]);
    game.addPin({ x: -1.8, y: -1.0 }); game.addPin({ x: -0.2, y: -1.0 });
    const s = game.add('scissors', -0.9, -1.2);
    t.run(1);
    const m = game.add('magnet', 1.4, -1.2); turn(m, -Math.PI / 2);
    game.addPin({ x: 1.6, y: -1.47 }); game.addPin({ x: 1.6, y: -0.93 });
    t.run(4);
    return { ok: t.pos(s).x > 0.2 && m.state.stuck.length === 1 && t.sane() === true, x: t.pos(s).x };
  } },
  { name: 'slides over to a toaster, sticks to it and rests', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const to = game.add('toaster', 0, -0.56);
    const m = game.add('magnet', 1.8, -0.45); turn(m, -Math.PI / 2);
    t.run(5);
    const x0 = t.pos(m).x; t.run(1);
    return { ok: x0 < 1.4 && m.state.stuck.length === 1 && Math.abs(t.pos(m).x - x0) < 0.003 && speed(m) < 0.02 && speed(to) < 0.02, x0, v: speed(m) };
  } },
  { name: 'a candle under it makes it drop the keys; cooled down it pulls again', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const m = game.add('magnet', 0, -2.2); turn(m, Math.PI);
    game.addPin({ x: -0.27, y: -2.4 }); game.addPin({ x: 0.27, y: -2.4 });
    const k = game.add('keys', 0.1, -1.6);
    t.run(2);
    const held = t.pos(k).y;
    const c = game.add('candle', 0, -0.5);
    let drop = null;
    for (let i = 0; i < 10 * 60 && drop === null; i++) { game.step(); if (!m.state.stuck.length) drop = i / 60; }
    t.run(1);
    const fell = t.pos(k).y;
    game.remove(c);
    m.parts[0].T = 40; // cooled
    k.parts[0].body.setTranslation({ x: 0.1, y: -1.2 }, true);
    t.run(1.5);
    return { ok: held < -1.5 && drop > 0.2 && drop < 5 && fell > -1.3 && m.state.stuck.length === 1, held, drop, fell };
  } },
  { name: 'carried, it takes the keys along but tears off a toaster; dragged keys come off', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const m = game.add('magnet', -2, -0.45);
    const k = game.add('keys', -2, -1.2);
    t.run(1);
    const stuck = m.state.stuck.length;
    // Carry the magnet up and to the right, poles up (as a finger would).
    game.held = m.parts[0];
    for (let i = 0; i < 90; i++) { m.parts[0].body.setLinvel({ x: 2, y: -1 }, true); m.parts[0].body.setAngvel(0, true); game.step(); }
    const along = Math.hypot(t.pos(k).x - t.pos(m).x, t.pos(k).y - t.pos(m).y);
    // Pull the keys off by dragging them.
    game.held = k.parts[0];
    t.run(0.1);
    const off = m.state.stuck.every((s) => s.e !== k.id);
    game.held = null;
    // A magnet stuck on a toaster, carried away, comes off it.
    t.reset();
    const m2 = game.add('magnet', 1.8, -0.45); turn(m2, -Math.PI / 2);
    const to = game.add('toaster', 0, -0.56);
    t.run(3);
    const onToaster = m2.state.stuck.some((s) => s.e === to.id);
    game.held = m2.parts[0];
    for (let i = 0; i < 30; i++) { m2.parts[0].body.setLinvel({ x: 3, y: -2 }, true); game.step(); }
    game.held = null;
    const torn = !m2.state.stuck.length && t.pos(m2).x - t.pos(to).x > 2;
    return { ok: stuck === 1 && along < 0.8 && onToaster && torn && off && t.sane() === true, stuck, along, onToaster, torn, off };
  } },
  { name: 'a snapshot keeps the keys stuck', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const m = game.add('magnet', 0, -2.2); turn(m, Math.PI);
    game.addPin({ x: -0.27, y: -2.4 }); game.addPin({ x: 0.27, y: -2.4 });
    game.add('keys', 0.1, -1.6);
    t.run(2);
    const s = JSON.parse(JSON.stringify(game.save()));
    t.reset();
    game.load(s);
    t.run(2);
    const m2 = [...game.entities.values()].find((e) => e.def.kind === 'magnet'), k2 = [...game.entities.values()].find((e) => e.def.kind === 'keys');
    return { ok: m2.state.stuck.length === 1 && t.pos(k2).y < -1.5, stuck: m2.state.stuck, y: t.pos(k2).y };
  } },
  { name: 'two magnets stick together by one joint and rest', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const a = game.add('magnet', -0.7, -0.45), b = game.add('magnet', 0.7, -0.45);
    turn(a, Math.PI / 2); turn(b, -Math.PI / 2);
    t.run(4);
    const x0 = [t.pos(a).x, t.pos(b).x]; t.run(2);
    const creep = Math.max(Math.abs(t.pos(a).x - x0[0]), Math.abs(t.pos(b).x - x0[1]));
    const joints = a.state.stuck.length + b.state.stuck.length;
    return { ok: joints === 1 && creep < 0.003 && speed(a) < 0.02 && speed(b) < 0.02, joints, creep };
  } },
  { name: 'a ringing alarm clock shakes itself off', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const m = game.add('magnet', 0, -2.2); turn(m, Math.PI);
    game.addPin({ x: -0.27, y: -2.4 }); game.addPin({ x: 0.27, y: -2.4 });
    const c = game.add('alarmclock', 0.05, -1.4);
    t.run(2);
    const held = m.state.stuck.some((s) => s.e === c.id);
    c.state.ring = 3;
    t.run(1);
    return { ok: held && !m.state.stuck.length && t.pos(c).y > -0.6, held, y: t.pos(c).y };
  } },
  { name: 'carried next to a toaster, it does not grab it', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    game.add('toaster', 0, -0.56);
    t.run(1);
    const m = game.add('magnet', 1.6, -0.6); turn(m, -Math.PI / 2);
    game.held = m.parts[0];
    let sticks = 0;
    for (let i = 0; i < 180; i++) {
      const p = m.parts[0].body.translation();
      m.parts[0].body.setLinvel({ x: (1.25 - p.x) * 8, y: (-0.6 - p.y) * 8 }, true);
      game.step();
      sticks += m.state.stuck.length;
    }
    game.held = null;
    return { ok: sticks === 0, sticks };
  } },
  { name: 'a driving toy car tears off', fn: () => {
    window.turn ??= (e, a) => e.parts.forEach((p) => p.body.setRotation(a, true)); window.speed ??= (e) => Math.max(...e.parts.filter((p) => !p.removed && !p.tag).map((p) => Math.hypot(p.body.linvel().x, p.body.linvel().y)));
    const { game } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0, -0.3);
    const m = game.add('magnet', -0.85, -0.45); turn(m, Math.PI / 2);
    t.run(2);
    const stuck = m.state.stuck.some((s) => s.e === car.id), x0 = t.pos(car).x;
    car.state.wind = 3; car.state.dir = 1;
    t.run(2);
    return { ok: stuck && t.pos(car).x - x0 > 2, stuck, dx: t.pos(car).x - x0 };
  } },
];
