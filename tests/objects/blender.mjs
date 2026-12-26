// Blender: comes on, a tap toggles it; what falls in is whirled, then shot out of the top to the
// left, spinning; switched off it just holds it; a marble let go roughly above it drops in.
const drop = (kind, on = true) => {
  const { game } = window.kcl;
  t.reset();
  const b = game.add('blender', 0, -0.7, on ? {} : { on: false });
  t.run(0.3);
  const m = game.add(kind, 0.05, -1.8);
  let top = 0, spin = 0;
  for (let i = 0; i < 150 && !m.removed; i++) { t.run(1 / 60); const p = m.parts[0].body; top = Math.min(top, p.translation().y); spin = Math.max(spin, Math.abs(p.angvel())); }
  return { b, m, top, spin, at: m.removed ? null : t.pos(m) };
};
const f = (fn) => new Function(`const drop = ${drop}; return (${fn})();`);

export const checks = [
  { name: 'comes switched on; a tap switches it off and on', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('blender', 0, -0.7);
    const first = b.state.on;
    b.def.poke(game, b, b.parts[0], t.pos(b));
    const off = b.state.on;
    b.def.poke(game, b, b.parts[0], t.pos(b));
    return { ok: first && !off && b.state.on, first, off };
  }) },
  { name: 'a marble, a coin and a popcorn piece dropped in fly out of the top, spinning, and land 2 to 4 units to the left', fn: f(() => {
    const r = ['marble', 'coin', 'popcorn'].map((k) => { const { top, spin, at } = drop(k); return { k, top: +top.toFixed(2), spin: +spin.toFixed(1), x: at && +at.x.toFixed(2), y: at && +at.y.toFixed(2) }; });
    return { ok: r.every((q) => q.top < -1.6 && q.spin > 10 && q.x < -2 && q.x > -4 && q.y > -0.5), r };
  }) },
  { name: 'an egg dropped in cracks', fn: f(() => {
    const { m } = drop('egg');
    return { ok: m.state.broken === true, broken: m.state.broken };
  }) },
  { name: 'switched off, it keeps what falls in', fn: f(() => {
    const { at } = drop('marble', false);
    return { ok: Math.abs(at.x) < 0.25 && at.y > -0.8, at };
  }) },
  { name: 'a marble let go a little beside and above the jar drops in', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('blender', 0, -0.7);
    const m = game.add('marble', 0.45, -2.2);
    b.def.catchRelease(game, b, m);
    return { ok: Math.abs(t.pos(m).x) < 0.01, at: t.pos(m) };
  }) },
  { name: 'a board whose end reaches into the jar stays put', fn: f(() => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    game.add('blender', 0, -0.68);
    const s = makeStroke(game, [{ x: -1.5, y: -0.6 }, { x: 0.1, y: -0.45 }]);
    t.run(0.1);
    const before = t.pos(s);
    t.run(1.5);
    return { ok: Math.hypot(t.pos(s).x - before.x, t.pos(s).y - before.y) < 1e-4, before, after: t.pos(s) };
  }) },
];
