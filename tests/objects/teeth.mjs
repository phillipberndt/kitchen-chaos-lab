// Chattering teeth: tap winds it, it chatters and hops along, nudging what it bumps; its bite snaps string and pops balloons.
export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', 0, -0.27);
    t.run(1);
    const p0 = t.pos(e);
    t.run(2);
    const p1 = t.pos(e);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.abs(e.parts[0].body.rotation()) < 0.02, p0, p1 };
  } },
  { name: 'one tap: chatters and hops along for 4 s, upright, then stops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', 0, -0.27);
    t.run(0.5);
    e.def.poke(game, e);
    let lift = 0, maxTilt = 0, end = -1;
    const y0 = t.pos(e).y;
    for (let i = 0; i < 6 * 60; i++) {
      game.step();
      lift = Math.max(lift, y0 - t.pos(e).y);
      maxTilt = Math.max(maxTilt, Math.abs(e.parts[0].body.rotation()));
      if (end < 0 && !(e.state.wind > 0)) end = i / 60;
    }
    const x = t.pos(e).x;
    t.run(1);
    return { ok: end > 3.8 && end < 4.2 && x > 1.5 && lift > 0.05 && maxTilt < 0.6 && Math.abs(t.pos(e).x - x) < 0.05 && t.sane() === true, end, x, lift, maxTilt };
  } },
  { name: 'taps while building wind it up to 12 s; a tap while it runs turns it round', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', 0, -0.27);
    for (let i = 0; i < 4; i++) e.def.buildPoke(game, e);
    const full = e.state.wind;
    t.run(1.5);
    const x1 = t.pos(e).x;
    e.def.poke(game, e);
    t.run(1.5);
    const x2 = t.pos(e).x;
    return { ok: full === 12 && e.state.dir === -1 && x1 > 0.5 && x2 < x1 - 0.5, full, x1, x2 };
  } },
  { name: 'it heads for a domino row next to it and knocks it over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', 0, -0.27);
    const d = [-0.9, -1.5, -2.1, -2.7].map((x) => game.add('domino', x, -0.4));
    t.run(0.5);
    e.def.poke(game, e);
    t.run(5);
    return { ok: d.every((x) => Math.abs(Math.sin(x.parts[0].body.rotation())) > 0.5) && t.sane() === true, a: d.map((x) => x.parts[0].body.rotation()) };
  } },
  { name: 'it nudges a marble it bumps', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', 0, -0.27);
    const m = game.add('marble', 0.9, -0.2);
    t.run(0.5);
    e.def.poke(game, e);
    t.run(3);
    return { ok: t.pos(m).x > 1.6, m: t.pos(m) };
  } },
  { name: 'its bite snaps a string hanging across its way', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('string', 1.8, -0.4);
    game.addPin(t.pos(s, 0)); game.addPin(t.pos(s, 15));
    const e = game.add('teeth', 0, -0.27);
    t.run(1);
    e.def.poke(game, e);
    t.run(4);
    return { ok: s.parts.some((p) => p.removed) && t.sane() === true, removed: s.parts.filter((p) => p.removed).length };
  } },
  { name: 'it bites a balloon in its way and pops it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', 0, -0.27);
    const b = game.add('balloon', 1.3, -0.4);
    t.run(1);
    e.def.poke(game, e);
    t.run(4);
    return { ok: !!b.removed, b: b.removed ? null : t.pos(b) };
  } },
  { name: 'a fan turns its key: wound up, it hops off downwind', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 1.4, -0.35);
    const e = game.add('teeth', 0.2, -0.27);
    t.run(2);
    const wound = e.state.wind;
    fan.state.on = false;
    t.run(2);
    return { ok: wound > 1 && e.state.dir === -1 && t.pos(e).x < -0.5, wound, x: t.pos(e).x };
  } },
  { name: 'snapshot while running keeps its wind and way', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', 0, -0.27);
    e.def.buildPoke(game, e); e.def.buildPoke(game, e);
    e.state.dir = -1;
    t.run(2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const e2 = [...game.entities.values()].find((o) => o.def.kind === 'teeth');
    const left = e2.state.wind, x = t.pos(e2).x;
    t.run(1);
    return { ok: left > 5.5 && left < 6.1 && e2.state.dir === -1 && t.pos(e2).x < x - 0.3, left };
  } },
  { name: 'wound up next to a ketchup bottle, it bites it and the bottle squirts', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const e = game.add('teeth', -0.6, -0.3), k = game.add('ketchup', 0.1, -0.4);
    t.run(0.5);
    e.state.wind = 6;
    t.run(4);
    return { ok: k.state.left < 5, left: k.state.left };
  } },
];
