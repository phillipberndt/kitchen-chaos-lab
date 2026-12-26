// Pulley checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
/** A pulley tacked at (x, y), settled. */
const tacked = (x = 0, y = -4.5) => {
  const { game, RAPIER } = window.kcl;
  t.reset();
  const p = game.add('pulley', x, y);
  p.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  game.addPin({ x: x + 0.05, y });
  p.parts[0].body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  t.run(3);
  return p;
};
/** Lets go of `o` the way a finger does: the hidden guides run. */
const letGo = (o) => window.kcl.assistRelease(window.kcl.game, o, o.parts[0]);

export const checks = [
  { name: 'tacked and empty, it hangs still: both ends level, no creep, no jitter', fn: new Function(`
    const p = (${tacked})();
    const y0 = p.parts.map((q) => q.body.translation().y);
    t.run(3);
    const y1 = p.parts.map((q) => q.body.translation().y);
    const moved = Math.max(...y0.map((y, i) => Math.abs(y1[i] - y)));
    return { ok: moved < 0.01 && Math.abs(p.state.x) < 0.2 && t.sane() === true, moved, x: p.state.x };
  `) },
  { name: 'on the floor untacked it lies still', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('pulley', 0, -1.5);
    t.run(6);
    const a = p.parts.map((q) => q.body.translation());
    t.run(2);
    const moved = Math.max(...p.parts.map((q, i) => Math.hypot(q.body.translation().x - a[i].x, q.body.translation().y - a[i].y)));
    return { ok: moved < 0.005 && t.sane() === true, moved };
  } },
  { name: 'a sandbag let go above the basket drops in: the basket goes down, the hook up to the wheel', fn: new Function(`
    const p = (${tacked})(), letGo = ${letGo};
    const { game } = window.kcl;
    const b0 = p.parts[1].body.translation().y, h0 = p.parts[2].body.translation().y;
    const s = game.add('sandbag', p.parts[1].body.translation().x + 0.3, b0 - 1.0);
    letGo(s);
    t.run(3);
    const b1 = p.parts[1].body.translation().y, h1 = p.parts[2].body.translation().y;
    const inBasket = Math.abs(t.pos(s).x - p.parts[1].body.translation().x) < 0.3;
    return { ok: inBasket && b1 > b0 + 0.8 && h1 < h0 - 0.8 && h1 - t.pos(p).y < 1.2 && t.sane() === true, b0, b1, h0, h1, inBasket };
  `) },
  { name: 'a sandbag hung on the hook lifts the basket, and the marble in it flies on up at the top', fn: new Function(`
    const p = (${tacked})(), letGo = ${letGo};
    const { game } = window.kcl;
    const bt = p.parts[1].body.translation();
    const m = game.add('marble', bt.x, bt.y);
    t.run(1);
    const hk = p.parts[2].body.translation();
    const s = game.add('sandbag', hk.x + 0.2, hk.y + 0.4);
    letGo(s);
    const hung = !!p.state.hung;
    let minY = 0;
    for (let i = 0; i < 180; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); }
    // Thrown up well above the basket, not just set down at the top.
    const top = p.parts[1].body.translation().y;
    return { ok: hung && minY < top - 1 && t.sane() === true, hung, minY, top };
  `) },
  { name: 'picked up, a thing comes off the hook', fn: new Function(`
    const p = (${tacked})(), letGo = ${letGo};
    const { game } = window.kcl;
    const hk = p.parts[2].body.translation();
    const b = game.add('book', hk.x, hk.y + 0.4);
    letGo(b);
    const hung = !!p.state.hung;
    t.run(1);
    const y0 = t.pos(b).y;
    game.held = b.parts[0];
    game.step();
    // Carried off sideways.
    b.parts[0].body.setTranslation({ x: t.pos(b).x + 1.2, y: t.pos(b).y }, true);
    game.step();
    game.held = null;
    t.run(2);
    return { ok: hung && !p.state.hung && t.pos(b).y > y0 + 0.5, hung, y0, y: t.pos(b).y };
  `) },
  { name: 'a candle under the rope burns it through: both ends fall', fn: new Function(`
    const p = (${tacked})();
    const { game } = window.kcl;
    const hk = p.parts[2].body.translation(), y0 = [1, 2].map((i) => p.parts[i].body.translation().y);
    // On a shelf just under the rope, beside the hook.
    const c = game.add('candle', hk.x + 0.05, hk.y - 0.6);
    c.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Fixed, true);
    t.run(6);
    const y = [1, 2].map((i) => p.parts[i].body.translation().y);
    return { ok: p.state.cut && y[0] > y0[0] + 1 && y[1] > y0[1] + 0.5, cut: p.state.cut, y0, y };
  `) },
  { name: 'scissors snip the rope', fn: new Function(`
    const p = (${tacked})();
    const { game } = window.kcl;
    const top = { x: t.pos(p).x + 0.3, y: t.pos(p).y + 0.8 };
    const s = game.add('scissors', top.x - 0.4, top.y);
    s.parts.forEach((q) => q.body.setGravityScale(0, true));
    game.step();
    s.def.poke(game, s, s.parts[0]);
    t.run(0.5);
    return { ok: p.state.cut, cut: p.state.cut };
  `) },
  { name: 'the falling side turns a gear whose teeth touch the wheel', fn: new Function(`
    const p = (${tacked})(), letGo = ${letGo};
    const { game, RAPIER } = window.kcl;
    const c = t.pos(p);
    const g = game.add('gear', c.x, c.y - 0.9);
    g.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    game.addPin(t.pos(g));
    g.parts[0].body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    game.step();
    const bt = p.parts[1].body.translation();
    const s = game.add('sandbag', bt.x, bt.y - 0.8);
    letGo(s);
    let sum = 0, last = g.parts[0].body.rotation();
    for (let i = 0; i < 90; i++) { game.step(); const a = g.parts[0].body.rotation(), d = a - last; sum += Math.atan2(Math.sin(d), Math.cos(d)); last = a; }
    return { ok: sum > 1.5 && p.parts[1].body.translation().y > bt.y + 0.5 && t.sane() === true, sum, pins: game.pins.length };
  `) },
  { name: 'rope, load and hook survive a snapshot', fn: new Function(`
    const p = (${tacked})(), letGo = ${letGo};
    const { game } = window.kcl;
    const hk = p.parts[2].body.translation();
    const b = game.add('book', hk.x, hk.y + 0.4);
    letGo(b);
    t.run(3);
    const x = p.state.x, y = b.parts[0].body.translation().y;
    game.load(game.save());
    const q = [...game.entities.values()].find((e) => e.def.kind === 'pulley');
    const bk = [...game.entities.values()].find((e) => e.def.kind === 'book');
    t.run(2);
    return { ok: !!q.state.hung && Math.abs(q.state.x - x) < 0.1 && Math.abs(bk.parts[0].body.translation().y - y) < 0.25, x, x2: q.state.x, y, y2: bk.parts[0].body.translation().y };
  `) },
  { name: 'with a heavy load it comes to rest and falls asleep, the rope barely stretched', fn: new Function(`
    const p = (${tacked})(), letGo = ${letGo};
    const { game } = window.kcl;
    const b = p.parts[1].body.translation(), s = game.add('bowlingball', b.x, b.y - 1);
    letGo(s);
    const stretch = () => Math.max(...[[1, -0.42, -1], [2, -0.26, 1]].map(([i, ty, sign]) => {
      const c = p.parts[0].body.translation(), a = game.localToWorld(p.parts[i], { x: 0, y: ty });
      return (Math.hypot(a.x - c.x - sign * 0.4, a.y - c.y) - 1.8 - sign * p.state.x) / (1.8 + sign * p.state.x);
    }));
    let max = 0;
    for (let i = 0; i < 600; i++) { game.step(); max = Math.max(max, stretch()); }
    return { ok: max < 0.07 && p.parts.every((q) => q.body.isSleeping()) && t.sane() === true, max, asleep: p.parts.map((q) => q.body.isSleeping()) };
  `) },
  { name: 'wooden: a candle right under the wheel sets it on fire', fn: new Function(`
    const p = (${tacked})();
    const { game } = window.kcl;
    const c = game.add('candle', t.pos(p).x, t.pos(p).y + 1.1);
    c.parts[0].body.setBodyType(window.kcl.RAPIER.RigidBodyType.Fixed, true);
    let lit = false;
    for (let i = 0; i < 10 * 60 && !lit; i++) { game.step(); lit = p.removed || p.parts[0].burn > 0; }
    return { ok: lit, lit };
  `) },
];
