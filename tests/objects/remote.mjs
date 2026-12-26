// Remote control: tap (or something landing on its buttons) toggles the appliance it points at.
const rig = () => {
  const { game } = window.kcl;
  t.reset();
  const fan = game.add('fan', 1, -0.35, { on: false });
  t.run(0.3);
  return { fan };
};

export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('remote', 0, -0.15);
    t.run(2);
    const p0 = t.pos(r);
    t.run(2);
    const p1 = t.pos(r), v = r.parts[0].body.linvel();
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.hypot(v.x, v.y) < 0.01 && Math.abs(r.parts[0].body.rotation()) < 0.02 && t.sane() === true, p0, p1 };
  } },
  { name: 'a tap switches the fan it points at on, and off again', fn: new Function(`
    const { fan } = (${rig})();
    const { game } = window.kcl;
    const r = game.add('remote', -1.5, -0.15, { facing: 1 });
    t.run(0.5);
    r.def.poke(game, r);
    t.run(0.2);
    const on = fan.state.on;
    t.run(0.5);
    r.def.poke(game, r);
    t.run(0.2);
    return { ok: on && !fan.state.on, on, off: !fan.state.on };
  `) },
  { name: 'pointing away, it turns round to the fan behind it', fn: new Function(`
    const { fan } = (${rig})();
    const { game } = window.kcl;
    const r = game.add('remote', -2, -0.15);
    t.run(0.5);
    r.def.poke(game, r);
    t.run(0.2);
    return { ok: fan.state.on && r.state.facing === 1, on: fan.state.on, facing: r.state.facing };
  `) },
  { name: 'out of range nothing happens, the beam fizzles', fn: new Function(`
    const { fan } = (${rig})();
    const { game } = window.kcl;
    const r = game.add('remote', 16, -0.15);
    t.run(0.5);
    r.def.poke(game, r);
    t.run(0.1);
    return { ok: !fan.state.on, on: fan.state.on };
  `) },
  { name: 'picks the appliance it points at, not the nearest one behind', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const lamp = game.add('lamp', -3, -0.6);
    const kettle = game.add('kettle', 1.5, -0.5);
    lamp.state.on = false; kettle.state.on = false;
    const r = game.add('remote', 0, -0.15);
    t.run(0.5);
    r.def.poke(game, r);
    t.run(0.1);
    return { ok: lamp.state.on && !kettle.state.on, lamp: lamp.state.on, kettle: kettle.state.on };
  } },
  { name: 'beamed at the toaster, its lever goes down and the bread toasts', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    t.run(0.3);
    const b = game.add('bread', 0, -1.2);
    const r = game.add('remote', 3, -0.15);
    t.run(1);
    r.def.poke(game, r);
    t.run(1);
    const latched = toaster.state.latched;
    t.run(3);
    return { ok: latched === true && b.state.toast > 0.15, latched, toast: b.state.toast };
  } },
  { name: 'a domino falling on its buttons switches the fan on, which blows the candle out', fn: new Function(`
    const { fan } = (${rig})();
    const { game } = window.kcl;
    const c = game.add('candle', -2, -0.5);
    const r = game.add('remote', 3, -0.15);
    const d = game.add('domino', 2.3, -0.4);
    t.run(0.5);
    const p = d.parts[0].body;
    p.applyImpulseAtPoint({ x: 0.15, y: 0 }, { x: p.translation().x, y: p.translation().y - 0.35 }, true);
    t.run(1.5);
    const on = fan.state.on;
    t.run(3);
    const lit = c.state.lit;
    return { ok: on && lit === false && t.sane() === true, on, lit, cstate: c.state };
  `) },
  { name: 'a marble resting on its buttons presses once, not every step', fn: new Function(`
    const { fan } = (${rig})();
    const { game } = window.kcl;
    const r = game.add('remote', 3, -0.15);
    t.run(0.5);
    game.add('marble', 3, -0.7);
    t.run(3);
    return { ok: fan.state.on === true, on: fan.state.on };
  `) },
  { name: 'it burns over a candle', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    makeStroke(game, [{ x: -0.8, y: -1.3 }, { x: 0.8, y: -1.3 }]);
    game.addPin({ x: -0.7, y: -1.3 }); game.addPin({ x: 0.7, y: -1.3 });
    const r = game.add('remote', 0, -1.5);
    let burnt = false;
    for (let i = 0; i < 20 * 60 && !burnt; i++) { game.step(); burnt = r.removed || r.parts[0].burn > 0; }
    return { ok: burnt, T: r.parts[0].T };
  } },
  { name: 'snapshot keeps which way it faces', fn: new Function(`
    const { fan } = (${rig})();
    const { game } = window.kcl;
    const r = game.add('remote', -2, -0.15);
    t.run(0.3);
    r.def.poke(game, r);
    t.run(0.5);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const r2 = [...game.entities.values()].find((e) => e.def.kind === 'remote');
    const f2 = [...game.entities.values()].find((e) => e.def.kind === 'fan');
    t.run(1);
    const on = f2.state.on;
    r2.def.poke(game, r2);
    t.run(0.1);
    return { ok: r2.state.facing === 1 && on && !f2.state.on, facing: r2.state.facing, on };
  `) },
  { name: 'lying on a vacuum it switches the fan it points at, not the vacuum', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const v = game.add('vacuum', 0, -0.43, { on: false });
    const fan = game.add('fan', 2.8, -0.35, { on: false });
    t.run(0.3);
    const r = game.add('remote', 0.4, -1.0, { facing: 1 });
    t.run(1);
    const onIt = t.pos(r).y < -0.8;
    r.def.poke(game, r);
    t.run(0.2);
    return { ok: onIt && !v.state.on && fan.state.on && t.sane() === true, onIt, vacuum: v.state.on, fan: fan.state.on };
  } },
];
