// Egg timer: tap to wind (4 s per tap, up to 12), rings and jumps, shoving its neighbours; heat makes it run fast.
export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('eggtimer', 0, -0.33);
    t.run(1);
    const p0 = t.pos(e);
    t.run(2);
    const p1 = t.pos(e);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.abs(e.parts[0].body.rotation()) < 0.02 && p1.y > -0.36, p0, p1 };
  } },
  { name: 'one tap: rings after 4 s for a couple of seconds, jumps, ends upright', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('eggtimer', 0, -0.33);
    t.run(0.5);
    e.def.poke(game, e);
    const y0 = t.pos(e).y;
    let at = -1;
    for (let i = 0; i < 6 * 60 && at < 0; i++) { game.step(); if (e.state.ring > 0) at = i / 60; }
    let lift = 0, end = -1;
    for (let i = 0; i < 5 * 60; i++) { game.step(); lift = Math.max(lift, y0 - t.pos(e).y); if (end < 0 && e.state.ring <= 0) end = i / 60; }
    const a = e.parts[0].body.rotation();
    return { ok: at > 3.8 && at < 4.2 && end > 2 && end < 3 && lift > 0.2 && Math.cos(a) > 0.95 && t.sane() === true, at, end, lift, a };
  } },
  { name: 'taps wind it up to 12 s; a tap while it rings stops it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('eggtimer', 0, -0.33);
    for (let i = 0; i < 4; i++) e.def.poke(game, e);
    const full = e.state.t;
    e.state.t = 0.05;
    t.run(0.3);
    const ringing = e.state.ring > 0;
    e.def.poke(game, e);
    t.run(0.3);
    return { ok: full === 12 && ringing && e.state.ring === 0 && e.state.t === 0, full, ringing };
  } },
  { name: 'its ring knocks over a domino standing next to it, away from it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('eggtimer', 0, -0.33);
    const d = game.add('domino', 0.5, -0.4);
    t.run(0.5);
    e.state.t = 0.05;
    t.run(2.5);
    const a = d.parts[0].body.rotation();
    return { ok: Math.abs(Math.sin(a)) > 0.8 && t.pos(d).x > 0.5 && t.sane() === true, a, d: t.pos(d) };
  } },
  { name: 'its ring sends a marble next to it rolling away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('eggtimer', 0, -0.33);
    const m = game.add('marble', -0.55, -0.2);
    t.run(0.5);
    const x0 = t.pos(m).x;
    e.state.t = 0.05;
    t.run(1);
    return { ok: t.pos(m).x < x0 - 0.4, x0, x1: t.pos(m).x };
  } },
  { name: 'warmed over a candle it runs fast and rings early', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    makeStroke(game, [{ x: -0.8, y: -1.4 }, { x: 0.8, y: -1.4 }]);
    game.addPin({ x: -0.7, y: -1.4 }); game.addPin({ x: 0.7, y: -1.4 });
    const e = game.add('eggtimer', 0, -1.8);
    for (let i = 0; i < 3; i++) e.def.poke(game, e);
    let at = -1;
    for (let i = 0; i < 12 * 60 && at < 0; i++) { game.step(); if (e.state.ring > 0) at = i / 60; }
    return { ok: at > 0.5 && at < 8, at, T: e.parts[0].T };
  } },
  { name: 'snapshot while ticking keeps the countdown', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('eggtimer', 0, -0.33);
    e.def.poke(game, e); e.def.poke(game, e);
    t.run(2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const e2 = [...game.entities.values()].find((o) => o.def.kind === 'eggtimer');
    const left = e2.state.t;
    t.run(left + 0.2);
    return { ok: left > 5.5 && left < 6.1 && e2.state.ring > 0, left };
  } },
];
