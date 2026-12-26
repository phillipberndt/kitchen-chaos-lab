// Mirror: beams of light and clicks go off its glass at the mirrored angle; a tap swivels it; glass breaks.
export const checks = [
  { name: 'stands still on its foot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('mirror', 0, -0.5);
    t.run(2);
    const p0 = t.pos(m);
    t.run(1);
    const p1 = t.pos(m);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.abs(m.parts[0].body.rotation()) < 0.05 && t.sane() === true, p1 };
  } },
  { name: 'a flashlight beam shining down on it goes off sideways along the floor, and a solar car there drives; turned away, it does not', fn: () => {
    const { game, lightAt } = window.kcl;
    const setup = (tilt) => {
      t.reset();
      const f = game.add('flashlight', 0, -2.4);
      f.parts[0].body.setRotation(Math.PI / 2, true);
      f.parts[0].body.setGravityScale(0, true);
      game.add('mirror', 0, -0.5, { tilt });
      const car = game.add('solarcar', 1.6, -0.3);
      t.run(1.5);
      return car;
    };
    const car = setup(Math.PI / 4), lit = lightAt(game, { x: 2.5, y: -0.45 }), x = t.pos(car).x;
    const back = lightAt(game, { x: -2.5, y: -0.45 }), below = lightAt(game, { x: 0.05, y: -0.12 });
    const car2 = setup(3 * Math.PI / 4), x2 = t.pos(car2).x, right2 = lightAt(game, { x: 2.5, y: -0.45 }), left2 = lightAt(game, { x: -2.5, y: -0.45 });
    return { ok: lit > 0.2 && back === 0 && x > 2.3 && x2 < 1.7 && right2 === 0 && left2 > 0.2, lit, back, below, x, x2, right2, left2 };
  } },
  { name: 'a tap swivels the glass by 45° and the reflection follows', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('flashlight', -2, -0.5).parts[0].body.setGravityScale(0, true);
    const m = game.add('mirror', 0, -0.5, { tilt: Math.PI / 2 });
    t.run(0.5);
    const back = game.lights.find((l) => l.from === m);
    m.def.poke(game, m);
    t.run(0.5);
    const turned = game.lights.find((l) => l.from === m);
    return { ok: !!back && back.dx < -0.95 && Math.abs(m.state.tilt - 3 * Math.PI / 4) < 1e-6 && !!turned && turned.dy < -0.95, back: back && [back.dx, back.dy], turned: turned && [turned.dx, turned.dy] };
  } },
  { name: 'two mirrors make a periscope', fn: () => {
    const { game, lightAt } = window.kcl;
    t.reset();
    game.add('flashlight', -2, -0.5).parts[0].body.setGravityScale(0, true);
    game.add('mirror', 0, -0.5, { tilt: 3 * Math.PI / 4 });
    const top = game.add('mirror', 0, -3, { tilt: 3 * Math.PI / 4 });
    top.parts[0].body.setGravityScale(0, true);
    t.run(0.3);
    return { ok: lightAt(game, { x: 2, y: -3 }) > 0.1 && lightAt(game, { x: 2, y: -0.5 }) === 0, up: lightAt(game, { x: 2, y: -3 }) };
  } },
  { name: 'a remote clicks a fan out of its line through the mirror; without the mirror it misses', fn: () => {
    const { game } = window.kcl;
    const run = (mirror) => {
      t.reset();
      const r = game.add('remote', -2.5, -0.12, { facing: 1 });
      if (mirror) game.add('mirror', -0.6, -0.5, { tilt: 3 * Math.PI / 4 });
      const fan = game.add('fan', -0.6, -3);
      fan.state.on = false;
      fan.parts.forEach((p) => p.body.setGravityScale(0, true));
      t.run(0.3);
      r.def.poke(game, r);
      t.run(0.1);
      return fan.state.on;
    };
    const via = run(true), direct = run(false);
    return { ok: via && !direct, via, direct };
  } },
  { name: 'a hard fall breaks the glass into shards, and the empty frame reflects nothing; a gentle drop does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const soft = game.add('mirror', 2, -0.7);
    const m = game.add('mirror', 0, -4);
    game.add('flashlight', -2, -0.45);
    t.run(2);
    const shards = [...game.entities.values()].filter((e) => e.def.kind === 'shard').length;
    return { ok: m.state.broken === true && shards === 3 && !soft.state.broken && !game.lights.some((l) => l.from === m) && t.sane() === true, shards, soft: soft.state.broken };
  } },
  { name: 'a marble flying fast into the glass breaks it, a slow one does not', fn: () => {
    const { game } = window.kcl;
    const run = (v) => {
      t.reset();
      const m = game.add('mirror', 0, -0.5, { tilt: Math.PI / 2 });
      const b = game.add('marble', -1.5, -0.55);
      b.parts[0].body.setGravityScale(0, true);
      b.parts[0].body.setLinvel({ x: v, y: 0 }, true);
      t.run(1);
      return !!m.state.broken;
    };
    const fast = run(8), slow = run(2);
    return { ok: fast && !slow, fast, slow };
  } },
  { name: 'snapshot keeps its tilt and a broken glass', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('mirror', 0, -0.5);
    m.def.poke(game, m);
    const b = game.add('mirror', 2, -4);
    t.run(2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(0.2);
    const ms = [...game.entities.values()].filter((e) => e.def.kind === 'mirror');
    const a = ms.find((e) => !e.state.broken), c = ms.find((e) => e.state.broken);
    return { ok: !!a && Math.abs(a.state.tilt - Math.PI / 2) < 1e-6 && !!c && c.parts[0].body.numColliders() === 2 && b.state.broken, n: ms.length };
  } },
  { name: 'a mirror just beside the line does not steal the click; a shelf on the way to one does not block it', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const r = game.add('remote', -3, -0.12, { facing: 1 });
    const m = game.add('mirror', -1, -0.65, { tilt: Math.PI / 4 });
    m.parts[0].body.setGravityScale(0, true);
    const fan = game.add('fan', 4, -0.35);
    fan.state.on = false;
    t.run(0.3);
    r.def.poke(game, r);
    t.run(0.1);
    const straight = fan.state.on;
    t.reset();
    const r2 = game.add('remote', -2.5, -0.12, { facing: 1 });
    game.add('mirror', -0.6, -0.5, { tilt: 3 * Math.PI / 4 });
    makeStroke(game, [{ x: -1.5, y: -1.6 }, { x: 0.3, y: -1.6 }]);
    const fan2 = game.add('fan', -0.6, -3);
    fan2.state.on = false;
    fan2.parts.forEach((p) => p.body.setGravityScale(0, true));
    t.run(0.3);
    r2.def.poke(game, r2);
    t.run(0.1);
    return { ok: straight && fan2.state.on, straight, viaShelf: fan2.state.on };
  } },
  { name: 'its shards are glass ones', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('mirror', 0, -4);
    t.run(2);
    const s = [...game.entities.values()].filter((e) => e.def.kind === 'shard');
    return { ok: s.length === 3 && s.every((e) => e.state.look === 'glass'), looks: s.map((e) => e.state.look) };
  } },
];
