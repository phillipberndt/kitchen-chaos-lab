// Alarm clock: tap to set (4 s per tap, up to 12), rings and rattles across the table, heat sets it off.
export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('alarmclock', 0, -0.36);
    t.run(2);
    const p0 = t.pos(c);
    t.run(2);
    const p1 = t.pos(c), v = c.parts[0].body.linvel();
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.hypot(v.x, v.y) < 0.01 && Math.abs(c.parts[0].body.rotation()) < 0.02 && p1.y > -0.4, p0, p1 };
  } },
  { name: 'one tap: rings after 4 s, rattles about, stops by itself and stays upright', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('alarmclock', 0, -0.36);
    t.run(1);
    c.def.poke(game, c);
    let start = -1, end = -1, maxDx = 0;
    const x0 = t.pos(c).x;
    for (let i = 0; i < 12 * 60; i++) {
      game.step();
      if (c.state.ring > 0 && start < 0) start = i / 60;
      if (start >= 0 && end < 0 && c.state.ring <= 0) end = i / 60;
      maxDx = Math.max(maxDx, Math.abs(t.pos(c).x - x0));
    }
    const a = c.parts[0].body.rotation();
    return { ok: start > 3.8 && start < 4.3 && end - start > 3.5 && end - start < 4.5 && maxDx > 0.3 && Math.cos(a) > 0.95 && t.sane() === true, start, end, maxDx, a };
  } },
  { name: 'taps add time up to 12 s; a tap while ringing stops it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('alarmclock', 0, -0.36);
    for (let i = 0; i < 4; i++) c.def.poke(game, c);
    const full = c.state.t;
    c.state.t = 0.1;
    t.run(0.5);
    const ringing = c.state.ring > 0;
    c.def.poke(game, c);
    t.run(0.5);
    return { ok: full === 12 && ringing && c.state.ring === 0 && c.state.t === 0, full, ringing, ring: c.state.ring };
  } },
  { name: 'a candle under it sets it off (fire alarm)', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    makeStroke(game, [{ x: -0.8, y: -1.4 }, { x: 0.8, y: -1.4 }]);
    game.addPin({ x: -0.7, y: -1.4 }); game.addPin({ x: 0.7, y: -1.4 });
    const c = game.add('alarmclock', 0, -1.85);
    let at = -1;
    for (let i = 0; i < 8 * 60 && at < 0; i++) { game.step(); if (c.state.ring > 0) at = i / 60; }
    return { ok: at > 0.5 && c.state.t === 0, at, T: c.parts[0].T };
  } },
  { name: 'ringing, it rattles over to a domino and knocks it down', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('alarmclock', 0, -0.36);
    const d = game.add('domino', 1.0, -0.4);
    t.run(1);
    c.state.t = 0.1;
    t.run(5);
    return { ok: Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.8 && t.sane() === true, a: d.parts[0].body.rotation(), clock: t.pos(c) };
  } },
  { name: 'ringing jolts a marble lying against it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('alarmclock', 0, -0.36);
    const m = game.add('marble', -0.6, -0.2);
    t.run(1);
    const m0 = t.pos(m);
    c.state.t = 0.1;
    let lift = 0;
    for (let i = 0; i < 3 * 60; i++) { game.step(); lift = Math.max(lift, m0.y - t.pos(m).y); }
    return { ok: lift > 0.02 || Math.abs(t.pos(m).x - m0.x) > 0.3, lift, m0, m1: t.pos(m) };
  } },
  { name: 'snapshot while ticking keeps the countdown', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('alarmclock', 0, -0.36);
    c.def.poke(game, c); c.def.poke(game, c);
    t.run(2);
    const s = JSON.parse(JSON.stringify(game.save()));
    game.load(s);
    const c2 = [...game.entities.values()].find((e) => e.def.kind === 'alarmclock');
    const left = c2.state.t;
    t.run(left + 0.2);
    return { ok: left > 5.5 && left < 6.1 && c2.state.ring > 0, left };
  } },
];
