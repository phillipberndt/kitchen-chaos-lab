// Seesaw checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests on either end without jitter', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('seesaw', -2, -0.25), b = game.add('seesaw', 2, -0.25, { side: 1 });
    t.run(3);
    const p = [t.pos(a, 1), t.pos(b, 1)];
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e, 1).x - p[i].x, t.pos(e, 1).y - p[i].y)));
    const w = Math.max(...[a, b].map((e) => Math.abs(e.parts[1].body.angvel()) + Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y)));
    const ang = [a, b].map((e) => e.parts[1].body.rotation());
    return { ok: moved < 0.002 && w < 0.01 && ang[0] < -0.35 && ang[1] > 0.35 && t.sane() === true, moved, w, ang };
  } },
  { name: 'a sandbag dropped on the raised end catapults a marble high', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('seesaw', 0, -0.25);
    const m = game.add('marble', -0.6, -0.65);
    t.run(2);
    const y0 = t.pos(m).y;
    game.add('sandbag', 0.6, -2.5);
    let minY = y0;
    for (let i = 0; i < 180; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); }
    t.run(4);
    // 2.9 to 3.2 high, depending on what the world held before (Rapier's solver order).
    return { ok: y0 - minY > 2.7 && t.sane() === true, rise: y0 - minY, angle: s.parts[1].body.rotation() };
  } },
  { name: 'a dropped book launches it too, a dropped marble only a little', fn: () => {
    const { game } = window.kcl;
    const trial = (kind) => {
      t.reset();
      game.add('seesaw', 0, -0.25);
      const m = game.add('marble', -0.6, -0.65);
      t.run(2);
      const y0 = t.pos(m).y;
      game.add(kind, 0.6, -2.5);
      let minY = y0;
      for (let i = 0; i < 180; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); }
      return y0 - minY;
    };
    const book = trial('book'), marble = trial('marble');
    // The plank's end itself rises about 0.8: what is above that is the throw.
    return { ok: book - 0.8 > 0.5 && marble - 0.8 < (book - 0.8) * 0.7 && t.sane() === true, book, marble };
  } },
  { name: 'catapults an egg that splats where it lands', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('seesaw', 0, -0.25);
    const egg = game.add('egg', -0.6, -0.7);
    t.run(2);
    const whole = !egg.state.broken;
    game.add('sandbag', 0.6, -2.5);
    let flew = false;
    for (let i = 0; i < 90; i++) { game.step(); if (t.pos(egg).y < -2 && !egg.state.broken) flew = true; }
    t.run(4);
    return { ok: whole && flew && egg.state.broken && t.sane() === true, whole, flew, broken: egg.state.broken };
  } },
  { name: 'a sandbag on the low end holds a book up; slit it and the seesaw tips', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('seesaw', 0, -0.25, { side: 1 });
    t.run(0.5);
    const bag = game.add('sandbag', 0.55, -0.75);
    t.run(1);
    const book = game.add('book', -0.4, -1.0); book.parts[0].body.setRotation(0.45, true); // lying along the raised end
    t.run(2);
    const held = s.parts[1].body.rotation();
    const sc = game.add('scissors', 0.55, -1.15);
    sc.parts[0].body.setRotation(-Math.PI / 2, true); sc.parts[1].body.setRotation(-Math.PI / 2, true);
    t.run(0.3);
    sc.def.poke(game, sc);
    t.run(0.5);
    const hole = !!bag.state.hole;
    game.remove(sc); // the player takes the scissors away again
    t.run(9);
    const after = s.parts[1].body.rotation();
    return { ok: held > 0.35 && hole && bag.state.sand < 0.5 && after < -0.1 && t.sane() === true, held, after, hole, sand: bag.state.sand };
  } },
  { name: 'something let go a bit beside the raised end lands on it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('seesaw', 0, -0.25);
    t.run(0.5);
    const bag = game.add('sandbag', 1.2, -2.2);
    s.def.catchRelease(game, s, bag);
    const x = t.pos(bag).x;
    t.run(1.5);
    return { ok: x > 0.4 && x < 0.65 && s.parts[1].body.rotation() > 0.3, x, angle: s.parts[1].body.rotation() };
  } },
  { name: 'a sandbag dropped on the raised end stays on the plank, from low and from high up', fn: () => {
    const { game, assistRelease } = window.kcl;
    const out = [];
    for (const [x, y] of [[0.3, -2], [0.4, -2.5], [0.5, -4], [0.6, -1.5], [1.0, -4], [1.2, -2.5]]) {
      t.reset();
      const s = game.add('seesaw', 0, -0.25);
      t.run(0.5);
      const bag = game.add('sandbag', x, y);
      assistRelease(game, bag, bag.parts[0]);
      t.run(3);
      const l = game.worldToLocal(s.parts[1], bag.parts[0].body.translation());
      out.push({ x, y, on: Math.abs(l.x) < 0.8 && l.y < 0, angle: +s.parts[1].body.rotation().toFixed(2) });
    }
    return { ok: out.every((o) => o.on && o.angle > 0.35) && t.sane() === true, out };
  } },
  { name: 'the plank burns over a candle; the wedge stays', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('seesaw', 0, -1.5, { side: 1 });
    game.addPin({ x: -0.15, y: -1.35 }); game.addPin({ x: 0.15, y: -1.35 });
    game.add('candle', 0.55, -0.5);
    let lit = false;
    for (let i = 0; i < 40 * 60 && !s.parts[1].removed; i++) { game.step(); if (s.parts[1].burn > 0) lit = true; }
    t.run(1);
    return { ok: lit && s.parts[1].removed && !s.removed && t.sane() === true, lit, plank: !!s.parts[1].removed, removed: !!s.removed };
  } },
  { name: 'tipped either way it survives a snapshot round trip', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('seesaw', -2, -0.25); game.add('seesaw', 2, -0.25, { side: 1 });
    t.run(1);
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(1.5);
    const ss = [...game.entities.values()].filter((e) => e.def.kind === 'seesaw').sort((p, q) => t.pos(p).x - t.pos(q).x);
    const ang = ss.map((e) => e.parts[1].body.rotation());
    return { ok: ang[0] < -0.35 && ang[1] > 0.35 && t.sane() === true, ang };
  } },
];
