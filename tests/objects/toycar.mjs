// Toy car: pull-back drive, tap, fan wind-up and its stunt flip on the trampoline.
// Pulling back: the test plays the finger by holding it (game.held) and sliding it along the floor.
const pull = (car, dx, lift = 0) => {
  const { game } = window.kcl;
  game.held = car.parts[0];
  for (let i = 0; i < 40; i++) {
    for (const q of car.parts) { const p = q.body.translation(); q.body.setTranslation({ x: p.x + dx / 40, y: p.y - lift / 40 }, true); q.body.setLinvel({ x: 0, y: 0 }, true); }
    game.step();
  }
  game.held = null;
};

export const checks = [
  { name: 'rests stably on its wheels', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0, -0.3);
    t.run(2);
    const p0 = t.pos(car);
    t.run(2);
    const p1 = t.pos(car), v = car.parts[0].body.linvel();
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.hypot(v.x, v.y) < 0.01 && Math.abs(car.parts[0].body.rotation()) < 0.02, p0, p1 };
  } },
  { name: 'pulled back along the floor it drives off the other way; carried, it does not', fn: new Function(`
    const pull = ${pull};
    const { game } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0, -0.25);
    t.run(1);
    pull(car, -1.2);
    const x0 = t.pos(car).x;
    t.run(4);
    const x1 = t.pos(car).x;
    const b = game.add('toycar', -6, -0.25);
    t.run(1);
    pull(b, 1.2, 1.5);
    t.run(2);
    const bx = t.pos(b).x;
    t.run(2);
    return { ok: x1 - x0 > 3 && car.state.dir === 1 && b.state.wind === 0 && Math.abs(t.pos(b).x - bx) < 0.2 && t.sane() === true, drove: x1 - x0, carried: t.pos(b).x - bx };
  `) },
  { name: 'tap winds it a little: it drives nose first', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0, -0.25);
    car.state.dir = -1;
    t.run(1);
    car.def.poke(game, car);
    t.run(3);
    return { ok: t.pos(car).x < -1.5 && car.state.wind === 0, x: t.pos(car).x };
  } },
  { name: 'a fan turns its key: wound up, it drives off downwind', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 1.5, -0.35);
    const car = game.add('toycar', 0.2, -0.25);
    let maxWind = 0;
    for (let i = 0; i < 120; i++) { game.step(); maxWind = Math.max(maxWind, car.state.wind); }
    t.run(2);
    return { ok: maxWind > 0.8 && car.state.dir === -1 && t.pos(car).x < -3 && t.sane() === true, maxWind, x: t.pos(car).x };
  } },
  { name: 'dropped on the trampoline it flips once and lands on its wheels', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('trampoline', 0, -0.25);
    t.run(0.5);
    const car = game.add('toycar', 0, -1.6);
    let spin = 0, last = 0;
    for (let i = 0; i < 180; i++) { game.step(); const a = car.parts[0].body.rotation(), d = a - last; spin += Math.atan2(Math.sin(d), Math.cos(d)); last = a; }
    t.run(1);
    return { ok: Math.abs(spin) > 5.5 && Math.abs(car.parts[0].body.rotation()) < 0.1 && t.sane() === true, spin, a: car.parts[0].body.rotation() };
  } },
  { name: 'wound up and dropped on the trampoline: flips, lands on its wheels, drives on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('trampoline', 0, -0.25);
    t.run(0.5);
    const car = game.add('toycar', 0, -2.2);
    car.state.wind = 3;
    let spin = 0, last = 0, upright = false;
    for (let i = 0; i < 240; i++) {
      game.step();
      const a = car.parts[0].body.rotation(), d = a - last; spin += Math.atan2(Math.sin(d), Math.cos(d)); last = a;
      if (Math.abs(spin) > 5.5 && Math.abs(a) < 0.1 && car.parts[0].body.linvel().x > 1) upright = true;
    }
    return { ok: upright && t.pos(car).x > 1 && t.sane() === true, spin, at: t.pos(car) };
  } },
  { name: 'survives a snapshot round trip with its wind and direction', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0, -0.25);
    car.state.dir = -1; car.state.wind = 2;
    game.step();
    game.load(JSON.parse(JSON.stringify(game.save())));
    const c = [...game.entities.values()].find((e) => e.def.kind === 'toycar');
    const x0 = t.pos(c).x;
    t.run(3);
    return { ok: c.state.dir === -1 && t.pos(c).x < x0 - 2 && t.sane() === true, x0, x: t.pos(c).x };
  } },
  { name: 'upside down, a tap keeps its wind instead of spinning the wheels in the air', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0, -0.4);
    // Flip it over in place: mirror every part through its body's height.
    for (const q of car.parts) { const p = q.body.translation(); q.body.setTranslation({ x: p.x, y: -0.8 - p.y }, true); q.body.setRotation(Math.PI, true); }
    t.run(2);
    const a = car.parts[0].body.rotation();
    car.def.poke(game, car, car.parts[0], t.pos(car));
    t.run(1);
    return { ok: Math.cos(a) < -0.5 && car.state.wind > 1.1, a, wind: car.state.wind };
  } },
];
