// Frying pan checks. The pan's origin is the middle of its bottom plate (0.05 above its underside).
export const checks = [
  { name: 'rests stably on the floor and on a toaster, with things in it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('pan', 0, -0.06);
    const T = game.add('toaster', 4, -0.56);
    const b = game.add('pan', 4, -1.3);
    game.add('bread', 0, -0.5);
    t.run(3);
    const p = [t.pos(a), t.pos(b)], r = [a, b].map((e) => e.parts[0].body.rotation());
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    const onTop = Math.abs(t.pos(b).x - 4) < 0.15 && t.pos(b).y < -1.1;
    return { ok: moved < 0.01 && onTop && Math.abs(r[0]) < 0.05 && Math.abs(r[1]) < 0.05 && t.sane() === true, moved, b: t.pos(b), r, T: !!T };
  } },
  { name: 'a tap flips a slice of bread over and catches it again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.06), bread = game.add('bread', 0, -0.5);
    t.run(1.5);
    const y0 = t.pos(bread).y;
    pan.def.poke(game, pan, pan.parts[0], t.pos(pan));
    let top = y0;
    for (let i = 0; i < 3 * 60; i++) { game.step(); top = Math.min(top, bread.parts[0].body.translation().y); }
    const a = bread.parts[0].body.rotation(), turned = Math.abs(Math.cos(a)) > 0.9; // landed flat (either face)
    const l = game.worldToLocal(pan.parts[0], bread.parts[0].body.translation());
    return { ok: y0 - top > 1 && turned && Math.abs(l.x) < 0.6 && l.y < 0 && Math.abs(a) > 2 && t.sane() === true, rise: y0 - top, a, l };
  } },
  { name: 'a book dropped on the handle flips a marble out of the pan', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.06), m = game.add('marble', 0, -0.3);
    t.run(1);
    const y0 = t.pos(m).y;
    const book = game.add('book', 1.0, -1.6);
    let top = y0;
    for (let i = 0; i < 2 * 60; i++) { game.step(); top = Math.min(top, m.parts[0].body.translation().y); }
    t.run(2);
    return { ok: y0 - top > 1.2 && t.sane() === true, rise: y0 - top, panAngle: pan.parts[0].body.rotation(), book: t.pos(book) };
  } },
  { name: 'things landing in the bowl off-center do not flip the pan; a marble on the handle does', fn: () => {
    const { game } = window.kcl;
    const flips = {};
    for (const [kind, x, y] of [['book', 0.3, -1.6], ['sandbag', 0.3, -1.8], ['marble', 0.4, -2], ['marble', 1.05, -1.6]]) {
      t.reset();
      const pan = game.add('pan', 0, -0.06);
      t.run(1);
      const f0 = pan.rt.flipAt;
      game.add(kind, x, y);
      t.run(1.5);
      flips[`${kind}@${x}`] = pan.rt.flipAt !== f0;
    }
    return { ok: !flips['book@0.3'] && !flips['sandbag@0.3'] && !flips['marble@0.4'] && flips['marble@1.05'], flips };
  } },
  { name: 'a tap barely lifts something heavy and leaves a tacked thing alone', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.06), bag = game.add('sandbag', 0, -0.6);
    t.run(1.5);
    const y0 = t.pos(bag).y;
    pan.def.poke(game, pan, pan.parts[0], t.pos(pan));
    let rise = 0;
    for (let i = 0; i < 90; i++) { game.step(); rise = Math.max(rise, y0 - bag.parts[0].body.translation().y); }
    t.reset();
    const pan2 = game.add('pan', 0, -0.06), bread = game.add('bread', 0, -0.5);
    t.run(1.5);
    game.addPin(t.pos(bread));
    const b0 = t.pos(bread).y;
    pan2.def.poke(game, pan2, pan2.parts[0], t.pos(pan2));
    let lift = 0;
    for (let i = 0; i < 90; i++) { game.step(); lift = Math.max(lift, b0 - bread.parts[0].body.translation().y); }
    return { ok: rise < 0.15 && lift < 0.05 && t.sane() === true, rise, lift, pins: game.pins.length };
  } },
  { name: 'on a running toaster it heats up and fries an egg cracked into it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    const pan = game.add('pan', 0, -1.3);
    t.run(1);
    T.def.poke(game, T);
    t.run(0.5);
    const latched = T.state.latched;
    const egg = game.add('egg', 0.2, -2.8); egg.state.rested = true;
    for (let i = 0; i < 8 * 60 && !egg.state.fried; i++) game.step();
    const l = game.worldToLocal(pan.parts[0], egg.parts[0].body.translation());
    return { ok: latched && egg.state.broken && egg.state.fried && pan.parts[0].T > 120 && Math.abs(l.x) < 0.6 && t.sane() === true,
      broken: egg.state.broken, fried: egg.state.fried, T: pan.parts[0].T, l };
  } },
  { name: 'hung over a candle with two tacks it heats and toasts bread', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const pan = game.add('pan', -0.1, -1.3);
    game.addPin({ x: -0.4, y: -1.3 }); game.addPin({ x: 0.9, y: -1.54 });
    const bread = game.add('bread', 0, -1.75);
    t.run(10);
    return { ok: pan.parts[0].T > 150 && bread.state.toast > 0.5 && t.sane() === true, T: pan.parts[0].T, toast: bread.state.toast, pins: game.pins.length };
  } },
  { name: 'a raw splat sticks to the pan, a fried egg flips', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.06);
    const egg = game.add('egg', 0, -0.25, { broken: true });
    t.run(1.5);
    const y0 = t.pos(egg).y;
    pan.def.poke(game, pan, pan.parts[0], t.pos(pan));
    let raw = 0;
    for (let i = 0; i < 60; i++) { game.step(); raw = Math.max(raw, y0 - egg.parts[0].body.translation().y); }
    t.run(1);
    pan.parts[0].T = 250; // a hot pan fries it
    for (let i = 0; i < 5 * 60 && !egg.state.fried; i++) { pan.parts[0].T = 250; game.step(); }
    t.run(0.5);
    const y1 = t.pos(egg).y;
    pan.def.poke(game, pan, pan.parts[0], t.pos(pan));
    let fried = 0;
    for (let i = 0; i < 60; i++) { game.step(); fried = Math.max(fried, y1 - egg.parts[0].body.translation().y); }
    return { ok: raw < 0.2 && egg.state.fried && fried > 1, raw, fried, isFried: egg.state.fried };
  } },
  { name: 'a flipped raw egg cracks into the pan, a flipped teacup shatters', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.06), egg = game.add('egg', 0, -0.3);
    const pan2 = game.add('pan', 4, -0.06), cup = game.add('teacup', 4, -0.3);
    t.run(1.5);
    pan.def.poke(game, pan, pan.parts[0], t.pos(pan));
    pan2.def.poke(game, pan2, pan2.parts[0], t.pos(pan2));
    t.run(2);
    const l = game.worldToLocal(pan.parts[0], egg.parts[0].body.translation());
    return { ok: egg.state.broken && Math.abs(l.x) < 0.7 && cup.removed && t.sane() === true, broken: egg.state.broken, l, cup: cup.removed };
  } },
  { name: 'a hot pan sizzles an ice cube away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.06), ice = game.add('ice', 0, -0.4);
    for (let i = 0; i < 6 * 60 && !ice.removed; i++) { pan.parts[0].T = 250; game.step(); }
    return { ok: !!ice.removed, size: ice.state.size };
  } },
  { name: 'let go above a toaster it lands centered on top', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('toaster', 0, -0.56);
    const pan = game.add('pan', 0.7, -2.2);
    t.run(0.2);
    game.held = pan.parts[0]; t.run(0.02); game.held = null;
    t.run(2);
    return { ok: Math.abs(t.pos(pan).x) < 0.15 && t.pos(pan).y < -1.1 && Math.abs(pan.parts[0].body.rotation()) < 0.05, p: t.pos(pan), a: pan.parts[0].body.rotation() };
  } },
  { name: 'a hot pan survives a snapshot round trip', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.06);
    pan.parts[0].T = 200;
    t.run(0.5);
    const T0 = pan.parts[0].T;
    game.load(JSON.parse(JSON.stringify(game.save())));
    const p2 = [...game.entities.values()].find((e) => e.def.kind === 'pan'), T1 = p2.parts[0].T;
    t.run(0.5);
    const l = game.worldToLocal(p2.parts[0], p2.parts[1].body.translation());
    return { ok: Math.abs(T1 - T0) < 1 && Math.abs(l.x - 0.97) < 0.02 && t.sane() === true, T0, T1, l };
  } },
];
