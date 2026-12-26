// Toaster switch hits (the toaster's other checks are in tests/run.mjs): something running hard
// into its switch flips it, a gentle touch or a hit elsewhere doesn't.
export const checks = [
  { name: 'a marble rolling hard into its switch side switches it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    const m = game.add('marble', -2.5, -0.2);
    t.run(0.3);
    m.parts[0].body.setLinvel({ x: 6, y: 0 }, true);
    t.run(1.5);
    return { ok: toaster.state.on === false && t.sane() === true, on: toaster.state.on };
  } },
  { name: 'a domino toppling onto its switch from a little way off switches it on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56, { on: false });
    const d = game.add('domino', -1.5, -0.4);
    t.run(0.5);
    const p = d.parts[0].body;
    p.applyImpulseAtPoint({ x: 0.15, y: 0 }, { x: p.translation().x, y: p.translation().y - 0.35 }, true);
    t.run(2);
    return { ok: toaster.state.on === true, on: toaster.state.on, d: t.pos(d) };
  } },
  { name: 'a marble nudged gently against the switch, or dropped into the slot, leaves it alone', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    const m = game.add('marble', -1.3, -0.2);
    t.run(0.3);
    m.parts[0].body.setLinvel({ x: 1, y: 0 }, true);
    t.run(1);
    game.add('marble', 0, -2.5);
    t.run(1.5);
    return { ok: toaster.state.on === true, on: toaster.state.on };
  } },
  { name: 'a marble hitting its far side leaves the switch alone', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    const m = game.add('marble', 2.5, -0.2);
    t.run(0.3);
    m.parts[0].body.setLinvel({ x: -6, y: 0 }, true);
    t.run(1.5);
    return { ok: toaster.state.on === true, on: toaster.state.on };
  } },
];
