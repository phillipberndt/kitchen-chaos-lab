// Kitchen tap checks, and the water's rules (runtime only, the budget, the same run every time).
// (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'comes on and runs water out of its spout; a tap turns it off and the water stops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tap = game.add('tap', 0, -2.5);
    t.run(1);
    const n1 = game.fluid.pool.n, below = game.fluid.near(0, 0.275, -1.6, 0.4);
    tap.def.poke(game, tap, tap.parts[0], t.pos(tap));
    t.run(0.2);
    const n2 = game.fluid.pool.n;
    t.run(1);
    const n3 = game.fluid.pool.n, still = t.pos(tap);
    return { ok: tap.state.on === false && n1 > 60 && below > 5 && n3 === n2 && Math.abs(still.y + 2.5) < 1e-6 && t.sane() === true, n1, below, n2, n3 };
  } },
  { name: 'water only while it runs: none while building, none at Play, pause freezes it, Stop takes it all away', fn: () => {
    const { game, restore, play, stop } = window.kcl;
    game.clear();
    game.add('tap', 0, -2.5);
    restore(game.save());
    for (let i = 0; i < 30; i++) game.advance(1 / 60);
    const building = game.fluid.pool.n;
    play();
    const atPlay = game.fluid.pool.n;
    for (let i = 0; i < 30; i++) game.advance(1 / 60);
    const ran = game.fluid.pool.n, y = game.fluid.pool.y[0];
    game.paused = true;
    for (let i = 0; i < 30; i++) game.advance(1 / 60);
    const paused = game.fluid.pool.n, y2 = game.fluid.pool.y[0];
    stop();
    const stopped = game.fluid.pool.n;
    return { ok: building === 0 && atPlay === 0 && ran > 10 && paused === ran && y2 === y && stopped === 0 && game.building, building, atPlay, ran, paused, stopped };
  } },
  { name: 'the same machine with running water played twice: every particle in the same place', fn: () => {
    const { game, restore, play, stop } = window.kcl;
    game.clear();
    const s = game.add('seesaw', 0, -0.25, { side: 1 });
    const end = game.localToWorld(s.parts[1], { x: 0.55, y: -0.5 });
    game.add('bucket', end.x, end.y);
    game.add('marble', -0.6, -0.4);
    game.add('tap', end.x - 0.275, -3);
    restore(game.save());
    const run = () => {
      play(); game.paused = true;
      for (let i = 0; i < 4 * 60; i++) game.step();
      const p = game.fluid.pool, out = { n: p.n, xy: Array.from(p.x.subarray(0, p.n)).concat(Array.from(p.y.subarray(0, p.n))), tilt: s2().parts[1].body.rotation() };
      stop();
      return out;
    };
    const s2 = () => [...game.entities.values()].find((e) => e.def.kind === 'seesaw');
    const a = run(), b = run();
    const same = a.n === b.n && a.xy.every((v, i) => v === b.xy[i]) && a.tilt === b.tilt;
    return { ok: same && a.n > 200, n: [a.n, b.n], tilt: [a.tilt, b.tilt] };
  } },
  { name: 'budget full: floor puddles dry up first, the water in a bucket stays and the tap keeps running', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bucket', 0, -0.45), f = game.fluid;
    t.run(0.5);
    const inBucket = () => f.count(0, b.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 });
    for (let i = 0; i < 40; i++) f.emit(0, -0.25 + (i % 6) * 0.1, -0.5 - Math.floor(i / 6) * 0.1, 0, 0);
    t.run(1.5);
    const kept = inBucket();
    // A wide flood over the floor up to the budget, then the tap on top of it.
    for (let i = 0; f.pool.live < 5000; i++) f.emit(0, -30 + (i % 250) * 0.1 + (Math.floor(i / 250) % 2) * 0.05, -0.06 - Math.floor(i / 250) * 0.1, 0, 0);
    if (Math.abs(b.parts[0].body.translation().x) > 0.1) return { ok: false, why: 'bucket moved' };
    game.add('tap', 8, -3);
    t.run(3);
    const fromTap = f.near(0, 8.275, -2, 0.6);
    return { ok: f.pool.live === 5000 && kept > 30 && inBucket() >= kept - 2 && fromTap > 5 && t.sane() === true, live: f.pool.live, kept, now: inBucket(), fromTap };
  } },
  { name: 'in a tank of water: air-filled things, wood, balls and ice float (the duck upright), marble, keys, book and coin sink to the bottom', fn: () => {
    const { game, makeStroke } = window.kcl;
    // Lowest and highest y of a part's solid colliders.
    const ext = (p) => { let lo = 9, hi = -9;
      for (let i = 0; i < p.body.numColliders(); i++) { const c = p.body.collider(i); if (c.isSensor() || c.density() === 0) continue;
        const t = c.translation(), a = c.rotation(), s = c.shape, cs = Math.cos(a), sn = Math.sin(a);
        if (s.halfExtents) { const ey = Math.abs(s.halfExtents.x * sn) + Math.abs(s.halfExtents.y * cs) + (s.borderRadius ?? 0); lo = Math.min(lo, t.y - ey); hi = Math.max(hi, t.y + ey); }
        else if (s.halfHeight !== undefined) { const ey = Math.abs(s.halfHeight * cs) + s.radius; lo = Math.min(lo, t.y - ey); hi = Math.max(hi, t.y + ey); }
        else if (!c.vertices()) { lo = Math.min(lo, t.y - s.radius); hi = Math.max(hi, t.y + s.radius); }
        else { const v = c.vertices(); for (let k = 0; k < v.length; k += 2) { const y = t.y + v[k] * sn + v[k + 1] * cs; lo = Math.min(lo, y - (s.borderRadius ?? 0)); hi = Math.max(hi, y + (s.borderRadius ?? 0)); } } }
      return [lo, hi]; };
    const floats = ['duck', 'balloon', 'domino', 'rollingpin', 'tennisball', 'basketball', 'ice', 'block'], sinks = ['marble', 'keys', 'book', 'coin'], bad = [];
    for (const k of [...floats, ...sinks]) {
      t.reset();
      for (const x of [-2.2, 2.2]) makeStroke(game, [{ x, y: 0.05 }, { x, y: -2.5 }]);
      for (let j = 0; j < 10; j++) for (let i = 0; i < 40; i++) game.fluid.emit(0, -1.95 + i * 0.1, -0.05 - j * 0.1, 0, 0);
      t.run(1.5);
      const e = game.add(k, 0, -2), p = e.parts[0], [, hi0] = ext(p);
      p.body.setTranslation({ x: 0, y: -2 - (hi0 + 1.1) }, true);
      t.run(6);
      let surf = 0; const f = game.fluid.pool;
      for (let i = 0; i < f.n; i++) if (Math.abs(f.x[i]) > 1.4 && Math.abs(f.x[i]) < 2) surf = Math.min(surf, f.y[i]);
      const [lo, hi] = ext(p), up = Math.cos(p.body.rotation());
      const ok = floats.includes(k) ? lo < surf - 0.02 && hi > surf && (k !== 'duck' || up > 0.9) : hi > -0.25;
      if (!ok) bad.push({ k, lo, hi, surf, up });
    }
    return { ok: bad.length === 0 && t.sane() === true, bad };
  } },
  { name: 'on the pulley\'s hook a full bucket lifts a book in the basket, an empty one does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pu = [true, false].map((full, k) => {
      const x = k * 5, p = game.add('pulley', x, -4.6); game.addPin({ x, y: -4.6 });
      t.run(1);
      const hook = game.localToWorld(p.parts[2], { x: 0.026, y: 0.182 });
      const b = game.add('bucket', hook.x + 0.2, hook.y + 0.5, { full });
      p.def.catchRelease(game, p, b);
      const bk = game.localToWorld(p.parts[1], { x: 0, y: 0 });
      const book = game.add('book', bk.x, bk.y - 0.3); p.def.catchRelease(game, p, book);
      return { p, b, book, y0: bk.y };
    });
    t.run(3);
    const dy = pu.map(({ p, y0 }) => game.localToWorld(p.parts[1], { x: 0, y: 0 }).y - y0);
    return { ok: dy[0] < -0.7 && dy[1] > -0.1 && t.sane() === true, dy };
  } },
];
