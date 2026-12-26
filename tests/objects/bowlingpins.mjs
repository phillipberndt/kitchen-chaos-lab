// Bowling pins checks: a set stands whole, its loose pins topple into each other,
// a ball scores a strike, wind and fire work on them, a tap stands a knocked set up again.
export const checks = [
  { name: 'a set let go a little above the floor lands standing, whole, and rests stably', fn: () => {
    const { game } = window.kcl;
    const out = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      t.reset();
      game.seed = seed * 7919;
      const r = game.add('bowlingpins', 0, -0.6);
      t.run(6);
      const p = t.pos(r);
      t.run(2);
      out.push({ n: r.state.n, whole: !r.removed, a: +r.parts[0].body.rotation().toFixed(3), moved: +Math.hypot(t.pos(r).x - p.x, t.pos(r).y - p.y).toFixed(4), y: +t.pos(r).y.toFixed(2) });
    }
    const ns = new Set(out.map((o) => o.n));
    return { ok: out.every((o) => o.whole && o.n >= 3 && o.n <= 6 && Math.abs(o.a) < 0.05 && o.moved < 0.01 && o.y > -0.5) && ns.size >= 2 && t.sane() === true, out };
  } },
  { name: 'a domino falling on the end pin breaks the set up and topples the whole row: a strike', fn: () => {
    const { game } = window.kcl;
    const knock = (rack) => { const g = window.kcl.game, c = rack.parts[0].body.translation(); const d = g.add('domino', c.x - ((rack.state.n - 1) / 2) * 0.3 - 0.5, -0.4); const b = d.parts[0].body; b.applyImpulseAtPoint({ x: b.mass() * 1.5, y: 0 }, g.localToWorld(d.parts[0], { x: 0, y: -0.35 }), true); return d; };
    t.reset();
    const r = game.add('bowlingpins', 0, -0.36, { n: 5 });
    t.run(1.5);
    const whole = !r.removed;
    knock(r);
    t.run(0.5);
    const pins = [...game.entities.values()].filter((e) => e.def.kind === 'bowlingpin').sort((a, b) => t.pos(a).x - t.pos(b).x);
    t.run(3);
    const down = pins.filter((e) => Math.abs(Math.sin(e.parts[0].body.rotation())) > 0.4).length;
    return { ok: whole && r.removed && pins.length === 5 && down === 5 && pins.some((e) => e.state.strikes === 1) && t.sane() === true, whole, down };
  } },
  { name: 'a bowling ball rolled into the set scores a strike with stars', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('bowlingpins', 2, -0.36, { n: 6 });
    t.run(1.5);
    const ball = game.add('bowlingball', -2, -0.3);
    ball.parts[0].body.setLinvel({ x: 4, y: 0 }, true); ball.parts[0].body.setAngvel(4 / 0.3, true);
    let party = false;
    for (let i = 0; i < 180; i++) { game.step(); game.render(); if ([...game.entities.values()].some((e) => e.rt.party)) party = true; }
    t.run(3);
    const pins = [...game.entities.values()].filter((e) => e.def.kind === 'bowlingpin');
    return { ok: party && pins.length === 6 && pins.some((e) => e.state.strikes === 1) && t.sane() === true, party, pins: pins.length };
  } },
  { name: 'a slow ball topples them one into the next', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('bowlingpins', 2, -0.36, { n: 4 });
    t.run(1.5);
    const ball = game.add('bowlingball', 0.5, -0.3);
    ball.parts[0].body.setLinvel({ x: 1.2, y: 0 }, true); ball.parts[0].body.setAngvel(4, true);
    t.run(4);
    const pins = [...game.entities.values()].filter((e) => e.def.kind === 'bowlingpin');
    return { ok: pins.every((e) => e.state.knocked) && t.sane() === true, down: pins.filter((e) => e.state.knocked).length };
  } },
  { name: 'a fan blows the row over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('bowlingpins', 2.2, -0.36, { n: 4 });
    t.run(1.5);
    game.add('fan', 4.5, -0.35);
    t.run(3);
    const pins = [...game.entities.values()].filter((e) => e.def.kind === 'bowlingpin');
    return { ok: pins.every((e) => e.state.knocked) && t.sane() === true, down: pins.filter((e) => e.state.knocked).length };
  } },
  { name: 'pins burn on a candle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const p = game.add('bowlingpin', 0.05, -1.6, { n: 1 });
    p.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(4);
    return { ok: p.parts[0].burn > 0 || p.removed, burning: p.parts[0].burn };
  } },
  { name: 'a tap on a knocked pin stands the set up there again, whole; it scores again', fn: () => {
    const { game } = window.kcl;
    const knock = (rack) => { const g = window.kcl.game, c = rack.parts[0].body.translation(); const d = g.add('domino', c.x - ((rack.state.n - 1) / 2) * 0.3 - 0.5, -0.4); const b = d.parts[0].body; b.applyImpulseAtPoint({ x: b.mass() * 1.5, y: 0 }, g.localToWorld(d.parts[0], { x: 0, y: -0.35 }), true); return d; };
    const pins = () => [...game.entities.values()].filter((e) => e.def.kind === 'bowlingpin');
    t.reset();
    const r0 = game.add('bowlingpins', 0, -0.36, { n: 5 });
    t.run(1);
    const d = knock(r0);
    t.run(3);
    game.remove(d);
    const lying = pins().find((e) => Math.abs(Math.sin(e.parts[0].body.rotation())) > 0.8);
    const at = t.pos(lying).x;
    const handled = lying.def.poke(game, lying, lying.parts[0], t.pos(lying));
    t.run(2);
    const racks = [...game.entities.values()].filter((e) => e.def.kind === 'bowlingpins');
    const r = racks[0];
    const ok1 = handled && racks.length === 1 && pins().length === 0 && r.state.n === 5 && Math.abs(t.pos(r).x - at) < 0.1 && Math.abs(r.parts[0].body.rotation()) < 0.05;
    knock(r);
    t.run(3.5);
    return { ok: ok1 && r.removed && pins().length === 5 && pins().some((e) => e.state.strikes >= 1) && t.sane() === true, ok1, at, x: t.pos(r).x };
  } },
  { name: 'pins flung back onto a ball stopped by a wall don\'t stay sunk in it', fn: () => {
    const { game } = window.kcl;
    const out = [];
    for (const [v, gap] of [[3, 0.4], [3, 0.8], [5, 0.4], [9, 0.4]]) {
      t.reset();
      game.add('bowlingpins', 1, -0.36, { n: 6 });
      for (let k = 0; k < 4; k++) game.add('book', 2.8 + gap, -0.15 - k * 0.32);
      const ball = game.add('bowlingball', -2, -0.3);
      t.run(0.5);
      ball.parts[0].body.setLinvel({ x: v, y: 0 }, true);
      ball.parts[0].body.setAngvel(v / 0.3, true);
      t.run(5);
      const b = t.pos(ball);
      out.push([...game.entities.values()].filter((e) => e.def.kind === 'bowlingpin' && Math.hypot(t.pos(e).x - b.x, t.pos(e).y - b.y) < 0.3).length);
    }
    return { ok: out.every((n) => n === 0) && t.sane() === true, sunk: out };
  } },
  { name: 'a set and loose pins survive a snapshot', fn: () => {
    const { game } = window.kcl;
    const count = (k) => [...game.entities.values()].filter((e) => e.def.kind === k).length;
    t.reset();
    game.add('bowlingpins', -2, -0.36, { n: 3 });
    for (let i = 0; i < 4; i++) game.add('bowlingpin', 2 + i * 0.3, -0.36, { set: 500, n: 4, up: true });
    t.run(1.5);
    const before = [count('bowlingpins'), count('bowlingpin')];
    game.load(game.save());
    const after = [count('bowlingpins'), count('bowlingpin')];
    t.run(2);
    const racks = [...game.entities.values()].filter((e) => e.def.kind === 'bowlingpins');
    return { ok: before.join() === '1,4' && after.join() === '1,4' && racks[0].state.n === 3 && count('bowlingpin') === 4 && t.sane() === true, before, after };
  } },
];
