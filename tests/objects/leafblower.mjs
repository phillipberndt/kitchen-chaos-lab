// Leaf blower: switched on, a strong narrow jet of wind out of its tube; a tap toggles it.
export const checks = [
  { name: 'rests stably on its engine, switched on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('leafblower', 0, -0.3);
    t.run(2);
    const p0 = t.pos(b);
    t.run(2);
    const p1 = t.pos(b);
    return { ok: b.state.on === true && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.01 && Math.abs(b.parts[0].body.rotation()) < 0.05 && t.sane() === true, p0, p1 };
  } },
  { name: 'it blows a candle out further away than a fan reaches; a tap switches it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('leafblower', 0, -0.3);
    const c = game.add('candle', -6.3, -0.5);
    t.run(1);
    const out = c.state.lit === false;
    b.def.poke(game, b, b.parts[0], t.pos(b));
    c.state.lit = true;
    t.run(1);
    return { ok: out && c.state.lit === true && b.state.on === false, out, lit: c.state.lit };
  } },
  { name: 'it blows a balloon far, further than a fan does', fn: () => {
    const { game } = window.kcl;
    const far = (kind, y) => {
      t.reset();
      game.add(kind, 0, y);
      const bal = game.add('balloon', -2, -0.6);
      t.run(2);
      return -2 - t.pos(bal).x;
    };
    const blower = far('leafblower', -0.3), fan = far('fan', -0.35);
    return { ok: blower > 3 && blower > fan * 1.5, blower, fan };
  } },
  { name: 'its jet is narrow: a balloon a unit beside it at 2 units stays put', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('leafblower', 0, -0.3);
    b.parts[0].body.setTranslation({ x: 0, y: -1.87 }, true);
    b.parts[0].body.setBodyType(1, true); // fixed, in the air
    const bal = game.add('balloon', -2, -0.6);
    t.run(2);
    return { ok: Math.abs(t.pos(bal).x + 2) < 0.3, x: t.pos(bal).x };
  } },
  { name: 'turned to point up, it blows a paper plane up into the air', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('leafblower', 0, -0.9);
    b.parts[0].body.setRotation(Math.PI / 2, true);
    b.parts[0].body.setBodyType(1, true);
    const pl = game.add('paperplane', 0.2, -3);
    let top = 0;
    for (let i = 0; i < 120; i++) { game.step(); top = Math.min(top, t.pos(pl).y); }
    return { ok: top < -4, top };
  } },
  { name: 'a fire in its jet flares and sets a book beyond it alight', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const lit = (on) => {
      t.reset();
      game.add('leafblower', 0, -0.3, { on });
      game.add('book', -2.2, -0.15).parts[0].T = 400;
      const far = game.add('book', -3.3, -0.15);
      t.run(5);
      return far.parts[0].burn > 0;
    };
    const on = lit(true), off = lit(false);
    return { ok: on && !off, on, off };
  } },
  { name: 'a lit lighter (tacked down) in its jet flares into a blowtorch that sets a book beyond alight; unlit, nothing', fn: () => {
    const { game } = window.kcl;
    const run = (lit) => {
      t.reset();
      game.add('leafblower', 0, -0.3);
      const l = game.add('lighter', -2.2, -0.32, { lit });
      game.addPin({ x: -2.25, y: -0.2 });
      game.addPin({ x: -2.15, y: -0.45 });
      const far = game.add('book', -3.2, -0.15);
      t.run(5);
      return { lit: l.state.lit, book: far.parts[0].burn > 0 };
    };
    const on = run(true), off = run(false);
    return { ok: on.lit && on.book && !off.book, on, off };
  } },
  { name: 'its recoil drives a toy car it rides on backwards', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0, -0.25);
    t.run(0.5);
    game.add('leafblower', -0.45, -0.95);
    t.run(1);
    const x0 = t.pos(car).x;
    t.run(2);
    return { ok: t.pos(car).x - x0 > 3 && t.sane() === true, moved: t.pos(car).x - x0 };
  } },
  { name: 'its jet blows a tap\'s stream aside and sand trickling down drifts with it; a fan at a half-full bucket leaves the water in it', fn: () => {
    const { game, makeStroke } = window.kcl;
    const pool = game.fluid.pool;
    // Where the stream (or the sand) crosses y = -0.9, on average.
    const cross = (k) => { let x = 0, n = 0; for (let i = 0; i < pool.n; i++) if (pool.kind[i] === k && pool.y[i] < -0.8 && pool.y[i] > -1) { x += pool.x[i]; n++; } return n ? x / n : NaN; };
    const run = (blow, sand) => {
      t.reset();
      makeStroke(game, [{ x: 1.3, y: -2.1 }, { x: 3.6, y: -2.1 }]);
      if (blow) game.add('leafblower', 2.4, -2.45);
      if (sand) { t.run(0.2); for (let i = 0; i < 90; i++) { for (let k = 0; k < 2; k++) game.fluid.emit(1, 0.25 + k * 0.05, -2.6, 0, 0); game.step(); } }
      else { game.add('tap', 0, -3.2); t.run(2); }
      return cross(sand ? 1 : 0);
    };
    const water = [run(false, false), run(true, false)], sand = [run(false, true), run(true, true)];
    t.reset();
    const b = game.add('bucket', 0, -0.45, { full: true });
    t.run(0.3);
    game.fluid.remove(0, b.parts[0], { x: 0, y: -0.25, hx: 0.5, hy: 0.2 });
    const n0 = game.fluid.count(0, b.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 });
    game.add('fan', 1.6, -0.5);
    t.run(5);
    const n = game.fluid.count(0, b.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 });
    return { ok: water[0] - water[1] > 0.8 && sand[0] - sand[1] > 0.3 && n0 > 20 && n >= n0 - 2 && t.sane() === true, water, sand, bucket: [n0, n] };
  } },
];
