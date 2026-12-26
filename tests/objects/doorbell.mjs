// Doorbell button: pressed by what comes down on it (or a tap), it rings and clicks the nearest appliance.
export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('doorbell', 0, -0.1);
    t.run(2);
    const p0 = t.pos(d);
    t.run(2);
    const p1 = t.pos(d);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.abs(d.parts[0].body.rotation()) < 0.02 && t.sane() === true, p0, p1 };
  } },
  { name: 'a tap rings it and switches the nearest appliance', fn: () => {
    const { game, sound } = window.kcl;
    t.reset();
    const fan = game.add('fan', 1.5, -0.35, { on: false });
    game.add('lamp', -4, -0.1, { on: true });
    const d = game.add('doorbell', 0, -0.1);
    t.run(0.5);
    d.def.poke(game, d);
    t.run(0.1);
    return { ok: fan.state.on && !!sound.LOUD.dingdong, on: fan.state.on };
  } },
  { name: 'a marble dropped on it rings it once, though it stays on it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 1.5, -0.35, { on: false });
    const d = game.add('doorbell', 0, -0.1);
    t.run(0.5);
    let n = 0;
    const orig = fan.def.poke;
    fan.def.poke = (...a) => { n++; return orig.apply(fan.def, a); };
    game.add('marble', 0, -1.2);
    t.run(3);
    fan.def.poke = orig;
    return { ok: n === 1 && fan.state.on, n, marble: true };
  } },
  { name: 'a domino toppling onto it switches the fan, whose wind blows out a candle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 2, -0.35, { on: false });
    const candle = game.add('candle', 0.3, -0.5);
    game.add('doorbell', 4, -0.1);
    const dm = game.add('domino', 3.4, -0.4);
    t.run(0.5);
    const p = dm.parts[0].body;
    p.applyImpulseAtPoint({ x: 0.15, y: 0 }, { x: p.translation().x, y: p.translation().y - 0.35 }, true);
    t.run(4);
    return { ok: fan.state.on && candle.state.lit === false, on: fan.state.on };
  } },
  { name: 'its ding-dong sets off a clapper, which switches another appliance', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 1.5, -0.35, { on: false });
    const d = game.add('doorbell', 0, -0.1);
    const lamp = game.add('lamp', 6, -0.1, { on: true });
    game.add('clapper', 4.4, -0.25);
    t.run(0.5);
    d.def.poke(game, d);
    t.run(0.2);
    return { ok: fan.state.on && lamp.state.on === false, fan: fan.state.on, lamp: lamp.state.on };
  } },
  { name: 'nothing in reach: it just rings', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 8, -0.35, { on: false });
    const d = game.add('doorbell', 0, -0.1);
    t.run(0.5);
    d.def.poke(game, d);
    t.run(0.1);
    return { ok: !fan.state.on && t.sane() === true };
  } },
  { name: 'next to a clapper by one fan, a ring switches the fan once, and the clapper the next appliance', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 1.5, -0.35, { on: false });
    const lamp = game.add('lamp', -3.5, -0.1, { on: true });
    const d = game.add('doorbell', 0, -0.1);
    game.add('clapper', 0.4, -1.5).parts[0].body.setGravityScale(0, true);
    t.run(0.5);
    let n = 0;
    const orig = fan.def.poke;
    fan.def.poke = (...a) => { n++; return orig.apply(fan.def, a); };
    d.def.poke(game, d);
    t.run(0.3);
    fan.def.poke = orig;
    return { ok: n === 1 && fan.state.on && lamp.state.on === false, n, fan: fan.state.on, lamp: lamp.state.on };
  } },
  { name: 'a toy car driving into its side rings it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 2.5, -0.35, { on: false });
    game.add('doorbell', 0, -0.1);
    const car = game.add('toycar', -2.5, -0.3);
    t.run(0.3);
    car.state.wind = 3;
    t.run(2.5);
    return { ok: fan.state.on, on: fan.state.on, car: t.pos(car) };
  } },
];
