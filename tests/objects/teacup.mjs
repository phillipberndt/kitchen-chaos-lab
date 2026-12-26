// Teacup checks (each fn runs in the page, so it brings its own helpers).
export const checks = [
  { name: 'rests stably on the floor and on a book', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    const { game } = window.kcl;
    t.reset();
    const a = game.add('teacup', 0, -0.22);
    game.add('book', 2, -0.15);
    const b = game.add('teacup', 2, -0.55);
    t.run(3);
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    return { ok: moved < 0.01 && !a.removed && !b.removed && t.sane() === true, moved };
  } },
  { name: 'a gentle drop survives, a high drop shatters into sharp shards', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    t.reset();
    const low = cup(0, -0.8), high = cup(3, -2.5);
    t.run(1.5);
    const s = shards();
    return { ok: !low.removed && high.removed && s.length >= 4 && s.every((e) => e.def.material.sharp) && t.sane() === true, low: !low.removed, high: high.removed, shards: s.length };
  } },
  { name: 'shards rest, then fade away', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    t.reset();
    cup(0, -2.5);
    t.run(3);
    const n = shards().length;
    const p = shards().map((e) => t.pos(e));
    t.run(1);
    const moved = Math.max(...shards().map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    t.run(5);
    return { ok: n >= 4 && moved < 0.02 && shards().length === 0 && t.sane() === true, n, moved, left: shards().length };
  } },
  { name: 'a marble dropped on it breaks it', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    const { game } = window.kcl;
    t.reset();
    const c = cup(0, -0.22);
    t.run(0.5);
    game.add('marble', 0.05, -1.6);
    t.run(1.5);
    return { ok: c.removed && shards().length > 0, removed: c.removed };
  } },
  { name: 'something heavy set down on it crushes it; a book on it does not', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const k of ['toaster', 'cactus', 'book']) {
      t.reset();
      const c = game.add('teacup', 0, -0.22); c.state.rested = true;
      t.run(1);
      const top = game.localToWorld(c.parts[0], { x: 0, y: -0.2 });
      game.add(k, 0, top.y - 0.6);
      t.run(2);
      out[k] = !!c.removed;
    }
    return { ok: out.toaster && out.cactus && !out.book, out };
  } },
  { name: 'a slammed book breaks it', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    const { game } = window.kcl;
    t.reset();
    const c = cup(0, -0.22);
    t.run(0.5);
    const b = game.add('book', 0, -1.2); b.state.rested = true;
    t.run(1.5);
    return { ok: c.removed, removed: c.removed };
  } },
  { name: 'a cup shattering next to a balloon pops it', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    const { game } = window.kcl;
    t.reset();
    const bal = game.add('balloon', 0.75, -0.6);
    t.run(3);
    const c = cup(0, -2.5);
    t.run(1.5);
    return { ok: c.removed && bal.removed, cup: c.removed, balloon: bal.removed };
  } },
  { name: 'shards crack an egg rolling into them', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    const { game } = window.kcl;
    t.reset();
    cup(0, -2.5);
    t.run(2);
    const egg = game.add('egg', -2, -0.25); egg.state.rested = true;
    t.run(0.3);
    egg.parts[0].body.setLinvel({ x: 3, y: 0 }, true);
    t.run(2);
    return { ok: !!egg.state.broken, broken: egg.state.broken };
  } },
  { name: 'shards raining onto a trampoline rip it', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('trampoline', 0, -0.25);
    t.run(1);
    const c = cup(0, -2.5);
    c.rt.squashed = true; // breaks in mid-air, as if hit
    t.run(2);
    return { ok: c.removed && !!tr.state.torn && t.sane() === true, torn: tr.state.torn };
  } },
  { name: 'falling onto a balloon it pops it', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const { game } = window.kcl;
    t.reset();
    const bal = game.add('balloon', 0, -0.6);
    t.run(3);
    const c = cup(0.05, -3);
    t.run(1.5);
    return { ok: !!bal.removed, balloon: bal.removed, cup: c.removed };
  } },
  { name: 'a cup heated over a candle steams, and cracks on ice', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    makeStroke(game, [{ x: -0.7, y: -1.5 }, { x: 0.7, y: -1.5 }]);
    game.addPin({ x: -0.6, y: -1.5 }); game.addPin({ x: 0.6, y: -1.5 });
    const c = cup(0, -1.8);
    for (let i = 0; i < 12 * 60 && c.parts[0].T < 100; i++) game.step();
    const T = c.parts[0].T;
    c.parts[0].body.setTranslation({ x: 4, y: -0.22 }, true);
    c.parts[0].body.setLinvel({ x: 0, y: 0 }, true);
    t.run(0.3);
    game.add('ice', 4, -0.9);
    t.run(1);
    return { ok: T > 95 && c.removed, T, removed: c.removed };
  } },
  { name: 'shards survive a snapshot round trip', fn: () => {
    const cup = (x, y) => { const c = window.kcl.game.add('teacup', x, y); return c; };
    const shards = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'shard');
    const { game } = window.kcl;
    t.reset();
    cup(0, -2.5);
    t.run(2);
    const n = shards().length, k = shards().map((e) => e.state.k).join();
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(0.5);
    return { ok: n > 0 && shards().length === n && shards().map((e) => e.state.k).join() === k && t.sane() === true, n, after: shards().length };
  } },
  { name: 'water poured into it stays in it and weighs it down; tipped over, it spills it out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const cup = game.add('teacup', 0, -0.2), p = cup.parts[0], m0 = p.body.mass();
    t.run(0.5);
    for (let k = 0; k < 40; k++) game.fluid.emit(0, p.body.translation().x + (k % 3 - 1) * 0.05, -0.9 - k * 0.1, 0, 0);
    t.run(2);
    const filled = cup.rt.filled, heavier = p.body.mass() - m0;
    p.body.setTranslation({ x: 0, y: -0.35 }, true);
    p.body.setRotation(1.6, true);
    t.run(2);
    return { ok: filled > 30 && heavier > 0.3 && cup.rt.filled === 0 && game.fluid.pool.live > 30 && p.body.mass() - m0 < 1e-3, filled, heavier, left: cup.rt.filled, spilt: game.fluid.pool.live };
  } },
];
