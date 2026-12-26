// Cactus checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'stands upright without jitter and a shove does not tip it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cactus', 0, -0.6);
    t.run(2);
    const p0 = t.pos(c);
    t.run(2);
    const moved = Math.hypot(t.pos(c).x - p0.x, t.pos(c).y - p0.y);
    const b = c.parts[0].body;
    b.applyImpulse({ x: b.mass() * 1.5, y: 0 }, true);
    b.applyTorqueImpulse(0.2, true);
    t.run(3);
    return { ok: moved < 0.003 && Math.abs(b.rotation()) < 0.05 && t.sane() === true, moved, a: b.rotation(), m: b.mass() };
  } },
  { name: 'set down on a ramp it rests square on the slope instead of crawling down', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const a = 20 * Math.PI / 180;
    const ramp = makeStroke(game, [{ x: -1.5, y: -1.5 }, { x: -1.5 + 3 * Math.cos(a), y: -1.5 + 3 * Math.sin(a) }]);
    ramp.parts[0].body.setBodyType(1, true); // fixed, so only the cactus can move
    const c = game.add('cactus', 0, -2.4);
    c.parts[0].body.setRotation(a, true);
    t.run(2);
    const p0 = t.pos(c);
    t.run(5);
    const drift = Math.hypot(t.pos(c).x - p0.x, t.pos(c).y - p0.y);
    return { ok: drift < 0.005 && Math.abs(c.parts[0].body.rotation() - a) < 0.05, drift, a: c.parts[0].body.rotation() };
  } },
  { name: 'knocked over, it stands back up from any angle short of upside down', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const a of [1.57, 2.6]) {
      t.reset();
      const c = game.add('cactus', 0, -1.2);
      c.parts[0].body.setRotation(a, true);
      t.run(6);
      out[a] = c.parts[0].body.rotation();
    }
    return { ok: Object.values(out).every((r) => Math.abs(r) < 0.05), out };
  } },
  { name: 'a balloon drifting onto it pops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('cactus', 0, -0.6);
    const bal = game.add('balloon', 0.15, -2.2);
    t.run(3);
    return { ok: !!bal.removed };
  } },
  { name: 'an egg dropped on it cracks (the same drop onto the floor does not)', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('cactus', 0, -0.6);
    const egg = game.add('egg', 0, -1.6);
    const ref = game.add('egg', 3, -0.6);
    t.run(2);
    return { ok: egg.state.broken && !ref.state.broken, egg: egg.state.broken, ref: ref.state.broken };
  } },
  { name: 'a sandbag dropped on it is slit and leaks', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('cactus', 0, -0.6);
    const bag = game.add('sandbag', 0.1, -2.6);
    t.run(3);
    return { ok: !!bag.state.hole && bag.state.sand < 1 && t.sane() === true, hole: bag.state.hole, sand: bag.state.sand };
  } },
  { name: 'a balloon let go roughly above it lines up and comes down on it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cactus', 0, -0.6);
    t.run(0.5);
    const bal = game.add('balloon', 0.6, -2.4);
    const took = c.def.catchRelease(game, c, bal);
    t.run(4);
    const far = game.add('balloon', 3, -2.4), tookFar = c.def.catchRelease(game, c, far);
    return { ok: took && !tookFar && !!bal.removed, took, tookFar, popped: !!bal.removed };
  } },
  { name: 'the dynamite bang shoves it aside but the heavy pot keeps it standing', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cactus', 1.4, -0.6);
    game.add('dynamite', 0, -0.2, { lit: true, fuse: 0.3 });
    t.run(4);
    return { ok: t.pos(c).x > 1.45 && Math.abs(c.parts[0].body.rotation()) < 0.3 && t.sane() === true, x: t.pos(c).x, a: c.parts[0].body.rotation() };
  } },
  { name: 'dropped onto a trampoline it rips the mat', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('trampoline', 0, -0.25);
    t.run(0.5);
    const c = game.add('cactus', 0, -1.6);
    t.run(2);
    return { ok: tr.state.torn && t.sane() === true, torn: tr.state.torn, c: t.pos(c) };
  } },
];
