// Light bulb: a knock makes it glow for a moment (a light source), a hard hit shatters it with a loud pop.
// Each fn runs in the page, so each defines its helper kinds(k) there.
export const checks = [
  { name: 'rests stably, standing and lying on its side, dark', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bulb', 0, -0.32), c = game.add('bulb', 2, -0.2);
    c.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(2);
    const p0 = [t.pos(b), t.pos(c)];
    t.run(2);
    const moved = Math.max(...[b, c].map((e, i) => Math.hypot(t.pos(e).x - p0[i].x, t.pos(e).y - p0[i].y)));
    return { ok: moved < 0.005 && !b.removed && !c.removed && b.def.lights(game, b).length === 0 && t.sane() === true, moved, glow: b.state.glow };
  } },
  { name: 'a marble rolling into it makes it glow for a moment without breaking it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bulb', 0, -0.2);
    const m = game.add('marble', -1.5, -0.2);
    t.run(1);
    m.parts[0].body.setLinvel({ x: 2.5, y: 0 }, true); m.parts[0].body.setAngvel(12, true);
    let lit = 0;
    for (let i = 0; i < 60; i++) { game.step(); lit = Math.max(lit, b.def.lights(game, b)[0]?.strength ?? 0); }
    t.run(2);
    return { ok: !b.removed && lit > 0.3 && b.def.lights(game, b).length === 0, lit, removed: b.removed };
  } },
  { name: 'a solar car next to it drives while it glows', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bulb', 0, -0.2);
    const car = game.add('solarcar', 1, -0.3);
    const m = game.add('marble', -1.5, -0.2);
    t.run(1);
    const x0 = t.pos(car).x;
    m.parts[0].body.setLinvel({ x: 3, y: 0 }, true); m.parts[0].body.setAngvel(15, true);
    t.run(4);
    const x1 = t.pos(car).x;
    t.run(2);
    return { ok: !b.removed && x1 - x0 > 0.5 && Math.abs(t.pos(car).x - x1) < 0.05, dx: x1 - x0, after: t.pos(car).x - x1 };
  } },
  { name: 'a low drop makes it flash; a high drop shatters it into sharp glass shards', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    const low = game.add('bulb', -3, -0.5), high = game.add('bulb', 3, -2.5);
    let flash = 0;
    for (let i = 0; i < 90; i++) { game.step(); flash = Math.max(flash, low.state.glow); }
    const s = kinds('shard');
    return { ok: !low.removed && flash > 0.3 && high.removed && s.length >= 4 && s.every((e) => e.state.look === 'glass' && e.def.material.sharp) && t.sane() === true,
      low: !low.removed, flash, high: high.removed, shards: s.length };
  } },
  { name: 'a slammed book shatters it, and the clapper hears the pop and switches the fan on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bulb', 0, -0.2);
    const c = game.add('clapper', 2.5, -0.25);
    const fan = game.add('fan', 4, -0.35, { on: false });
    t.run(0.5);
    const book = game.add('book', 0, -1.4); book.state.rested = true;
    t.run(1);
    return { ok: b.removed && fan.state.on, removed: b.removed, fan: fan.state.on };
  } },
  { name: 'a fast marble shatters it; its shards pop a balloon', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bulb', 0, -0.2);
    const bal = game.add('balloon', 0.7, -0.6);
    const m = game.add('marble', -2, -0.2);
    t.run(1);
    m.parts[0].body.setLinvel({ x: 7, y: 0 }, true); m.parts[0].body.setAngvel(35, true);
    t.run(1.5);
    return { ok: b.removed && !!bal.removed, bulb: b.removed, balloon: !!bal.removed };
  } },
  { name: 'over a candle it warms up and glows faintly', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    makeStroke(game, [{ x: -0.7, y: -1.5 }, { x: 0.7, y: -1.5 }]);
    game.addPin({ x: -0.6, y: -1.5 }); game.addPin({ x: 0.6, y: -1.5 });
    const b = game.add('bulb', 0, -1.75);
    t.run(1);
    b.state.glow = 0;
    t.run(10);
    const l = b.def.lights(game, b)[0]?.strength ?? 0;
    return { ok: !b.removed && l > 0.05 && l < 0.4, T: b.parts[0].T, light: l };
  } },
  { name: 'a tap makes it flash; a flashlight beam bounced off a mirror onto it makes it glow faintly', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bulb', 0, -0.3);
    t.run(0.5);
    b.def.poke(game, b);
    t.run(0.1);
    const tapped = game.lights.find((l) => l.from === b)?.strength ?? 0;
    t.reset();
    const f = game.add('flashlight', 0, -2.4);
    f.parts[0].body.setRotation(Math.PI / 2, true);
    f.parts[0].body.setGravityScale(0, true);
    game.add('mirror', 0, -0.5, { tilt: Math.PI / 4 });
    const c = game.add('bulb', 1.6, -0.3);
    t.run(1);
    const lit = game.lights.find((l) => l.from === c)?.strength ?? 0;
    return { ok: tapped > 0.5 && lit > 0.05 && lit < 0.35 && !c.removed, tapped, lit };
  } },
];
