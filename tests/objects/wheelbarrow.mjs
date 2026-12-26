// Wheelbarrow checks. Each fn runs in the page on its own.
export const checks = [
  { name: 'stands level on its wheel and leg, a marble in the tray stays put', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('wheelbarrow', 0, -0.6), m = game.add('marble', 0, -0.65);
    t.run(2);
    const p0 = t.pos(w), m0 = t.pos(m);
    t.run(1);
    const moved = Math.hypot(t.pos(w).x - p0.x, t.pos(w).y - p0.y) + Math.hypot(t.pos(m).x - m0.x, t.pos(m).y - m0.y);
    return { ok: moved < 0.005 && Math.abs(w.parts[0].body.rotation()) < 0.05 && Math.abs(t.pos(m).x) < 0.35 && t.pos(m).y < -0.5 && t.sane() === true,
      moved, a: w.parts[0].body.rotation(), m: t.pos(m) };
  } },
  { name: 'shoved, it rolls on a good way with the marble in it, the wheel turning', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('wheelbarrow', -3, -0.6), m = game.add('marble', -3, -0.65);
    t.run(1);
    for (const q of w.parts) q.body.setLinvel({ x: 2.5, y: 0 }, true);
    t.run(3);
    const dx = t.pos(w).x + 3, inTray = Math.abs(t.pos(m).x - t.pos(w).x) < 0.4;
    return { ok: dx > 1.5 && inTray && Math.abs(w.parts[0].body.rotation()) < 0.1, dx, inTray };
  } },
  { name: 'a toy train behind it pushes it along', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('wheelbarrow', 0, -0.6);
    game.add('toytrain', -2.2, -0.3);
    t.run(5);
    return { ok: t.pos(w).x > 1.5, x: t.pos(w).x };
  } },
  { name: 'a marble rolling into its back or a domino toppling onto its handles sets it rolling', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('wheelbarrow', 0, -0.6), b = game.add('wheelbarrow', 10, -0.6);
    const m = game.add('marble', -2.5, -0.2), d = game.add('domino', 8.4, -0.4);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: 5, y: 0 }, true);
    d.parts[0].body.setRotation(0.3, true);
    t.run(2);
    return { ok: t.pos(a).x > 0.3 && t.pos(b).x > 10.3, a: t.pos(a).x, b: t.pos(b).x };
  } },
  { name: 'a book dropped on its handles sends it off forwards', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('wheelbarrow', 0, -0.6);
    t.run(1);
    game.add('book', -0.9, -2);
    t.run(2);
    return { ok: t.pos(w).x > 0.8, x: t.pos(w).x };
  } },
  { name: 'a tap tips it forward: the marble rolls out over the front, it comes back down', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('wheelbarrow', 0, -0.6), m = game.add('marble', 0, -0.65);
    t.run(1);
    w.def.poke(game, w, w.parts[0], t.pos(w));
    let lean = 0;
    for (let i = 0; i < 120; i++) { game.step(); lean = Math.max(lean, w.parts[0].body.rotation()); }
    t.run(2);
    return { ok: t.pos(m).x > 1 && lean > 0.8 && Math.abs(w.parts[0].body.rotation()) < 0.1, mx: t.pos(m).x, lean };
  } },
  { name: 'rolled off the end of a shelf, it tips forward and dumps the marble', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -4, y: -1.5 }, { x: 0, y: -1.5 }]);
    const w = game.add('wheelbarrow', -1.5, -2.15), m = game.add('marble', -1.5, -2.2);
    t.run(1);
    for (const q of w.parts) q.body.setLinvel({ x: 1.5, y: 0 }, true);
    let out = false;
    for (let i = 0; i < 240; i++) { game.step(); const l = game.worldToLocal(w.parts[0], t.pos(m)); if (l.y > 0.3 || l.y < -0.5 || l.x > 0.9 || l.x < -0.6) out = true; }
    return { ok: out && t.pos(m).y > -0.5, out, m: t.pos(m) };
  } },
  { name: 'wind from a fan rolls it away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('wheelbarrow', 0, -0.6);
    game.add('fan', 2.2, -0.35); // blowing left
    t.run(4);
    return { ok: t.pos(w).x < -0.7, x: t.pos(w).x };
  } },
  { name: 'a tap while building turns it round, marble and all, and leaves the marble loose', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('wheelbarrow', 0, -0.6), m = game.add('marble', 0.2, -0.65);
    t.run(1);
    game.building = true;
    // (The finger takes hold of it for the tap, which joins what is in it to the tray.)
    w.def.grabbed(game, w, w.parts[0]);
    w.def.buildPoke(game, w, w.parts[0], t.pos(w));
    game.building = false;
    let joined = 0;
    game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(m.parts[0].body.handle, () => joined++);
    const wheelX = t.pos(w, 1).x, mx = t.pos(m).x;
    t.run(1);
    return { ok: w.state.dir === -1 && joined === 0 && wheelX < -0.4 && Math.abs(mx + 0.2) < 0.05 && Math.abs(w.parts[0].body.rotation()) < 0.05 && Math.abs(t.pos(m).x) < 0.4, joined, wheelX, mx };
  } },
];
