// Clapper: a loud sound nearby switches the nearest appliance; deaf for a moment after each switch.
export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('clapper', 0, -0.25);
    t.run(2);
    const p0 = t.pos(c);
    t.run(2);
    const p1 = t.pos(c);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.abs(c.parts[0].body.rotation()) < 0.02 && t.sane() === true, p0, p1 };
  } },
  { name: 'a desk bell rung nearby switches the fan on, which blows out the candle; a second ding switches it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 2, -0.35, { on: false });
    const candle = game.add('candle', 0.5, -0.5);
    const c = game.add('clapper', 3.4, -0.25);
    const bell = game.add('bell', 6, -0.25);
    t.run(0.5);
    bell.def.poke(game, bell);
    t.run(0.3);
    const on = fan.state.on;
    t.run(2.5);
    const lit = candle.state.lit;
    bell.def.poke(game, bell);
    t.run(0.3);
    return { ok: on && lit === false && fan.state.on === false, on, lit, off: !fan.state.on };
  } },
  { name: 'it hears loud things from further away than quieter ones, and ignores clicks and thuds', fn: () => {
    const { game, sound } = window.kcl;
    t.reset();
    const fan = game.add('fan', -1.5, -0.35, { on: false });
    const c = game.add('clapper', 0, -0.25);
    t.run(0.5);
    const at = (x, name, strength) => { c.state.deaf = 0; const was = fan.state.on; sound.sfx(name, { x, y: -0.3, strength }); t.run(0.6); return fan.state.on !== was; };
    const r = { bangFar: at(5.5, 'bang'), dingFar: at(5.5, 'ding'), dingNear: at(3.5, 'ding'), click: at(0.8, 'click'), thud: at(0.8, 'thud', 1.2) };
    return { ok: r.bangFar && !r.dingFar && r.dingNear && !r.click && !r.thud, ...r };
  } },
  { name: 'a ringing alarm clock switches it once, not on and off all the while it rings', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', -1.5, -0.35, { on: false });
    game.add('clapper', 0, -0.25);
    const clock = game.add('alarmclock', 3, -0.4);
    t.run(0.3);
    clock.state.t = 0.2;
    let flips = 0, was = fan.state.on;
    for (let i = 0; i < 4 * 60; i++) { game.step(); if (fan.state.on !== was) { flips++; was = fan.state.on; } }
    return { ok: flips === 1 && fan.state.on, flips, ringing: clock.state.ring };
  } },
  { name: 'switching a toaster with keys in it: the short\'s bang does not switch it again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    t.run(0.3);
    const keys = game.add('keys', 0, -1.3);
    const c = game.add('clapper', -2, -0.25);
    t.run(1);
    let clicks = 0;
    const orig = toaster.def.poke;
    toaster.def.poke = (...a) => { clicks++; return orig.apply(toaster.def, a); };
    c.def.poke(game, c);
    t.run(3);
    toaster.def.poke = orig;
    return { ok: clicks === 1 && toaster.state.on === false, clicks, on: toaster.state.on, keys: t.pos(keys) };
  } },
  { name: 'a tap claps: it switches the nearest appliance', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const lamp = game.add('lamp', 3, -0.1, { on: true });
    const fan = game.add('fan', -6, -0.35, { on: false });
    const c = game.add('clapper', 1, -0.25);
    t.run(0.5);
    c.def.poke(game, c);
    t.run(0.1);
    return { ok: lamp.state.on === false && fan.state.on === false, lamp: lamp.state.on };
  } },
  { name: 'a balloon popping on the cactus is heard', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', -2, -0.35, { on: false });
    game.add('clapper', -0.6, -0.25);
    game.add('cactus', 2, -0.5);
    t.run(0.5);
    const b = game.add('balloon', 2, -2);
    b.parts[0].body.setLinvel({ x: 0, y: 6 }, true);
    t.run(2);
    return { ok: b.removed && fan.state.on, popped: !!b.removed, on: fan.state.on };
  } },
];
