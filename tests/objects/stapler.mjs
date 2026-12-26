// Stapler checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'rests stably, open', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stapler', 0, -0.1);
    t.run(2);
    const p = t.pos(st);
    t.run(2);
    const moved = Math.hypot(t.pos(st).x - p.x, t.pos(st).y - p.y);
    return { ok: st.state.open === 1 && moved < 0.005 && Math.abs(st.parts[0].body.rotation()) < 0.01, moved, open: st.state.open };
  } },
  { name: 'a tap snaps it shut: it jumps, then springs open again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stapler', 0, -0.1);
    t.run(1);
    const y0 = t.pos(st).y;
    st.def.poke(game, st);
    let rise = 0, shut = false;
    for (let i = 0; i < 40; i++) { game.step(); rise = Math.max(rise, y0 - t.pos(st).y); shut ||= st.state.open === 0; }
    t.run(1.5);
    return { ok: shut && rise > 0.2 && st.state.open === 1 && t.sane() === true, rise, open: st.state.open };
  } },
  { name: 'a book dropped on it snaps it; it stays shut under the book', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stapler', 0, -0.1);
    t.run(1);
    game.add('book', 0.1, -1.6);
    let shut = false;
    for (let i = 0; i < 60; i++) { game.step(); shut ||= st.state.open === 0; }
    t.run(2);
    return { ok: shut && st.state.open === 0, shut, open: st.state.open };
  } },
  { name: 'a marble rolling past does not snap it; one dropped on the arm does', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stapler', 0, -0.1);
    const m = game.add('marble', -2, -0.2);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: 1, y: 0 }, true);
    t.run(0.5);
    const before = st.state.open;
    game.add('marble', 0.2, -1.5);
    let shut = false;
    for (let i = 0; i < 60; i++) { game.step(); shut ||= st.state.open === 0; }
    return { ok: before === 1 && shut, before, shut };
  } },
  { name: 'staples a string lying under its jaw onto a shelf: the weight on its end hangs', fn: () => {
    const { game, makeStroke } = window.kcl;
    const Y = -3, top = Y - 0.27;
    t.reset();
    const keys = game.add('keys', 0.5, top + 1.95);
    const s = game.add('string', 0, top);
    s.parts.forEach((q, i) => {
      if (i < 3) { q.body.setTranslation({ x: 0.02 + 0.16 * i, y: top }, true); q.body.setRotation(0, true); }
      else { q.body.setTranslation({ x: 0.46, y: top + 0.08 + 0.16 * (i - 3) }, true); q.body.setRotation(Math.PI / 2, true); }
    });
    game.world.propagateModifiedBodyPositionsToColliders();
    s.rt.held = 1; s.rt.heldAt = s.parts.length - 1;
    s.def.released(game, s);
    makeStroke(game, [{ x: -3, y: Y }, { x: 0.35, y: Y }]);
    const st = game.add('stapler', -0.4, Y - 0.15, { dir: -1 });
    game.step();
    st.def.poke(game, st);
    t.run(3);
    const pinned = game.pins.filter((q) => q.entity === s).length;
    return { ok: pinned === 1 && t.pos(keys).y < -0.6 && t.sane() === true, pinned, keys: t.pos(keys).y };
  } },
  { name: 'staples paper lying on a board: shoved, it stays put', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -1.5 }, { x: 2, y: -1.5 }]);
    const paper = game.add('paper', 0, -1.65);
    t.run(1.5);
    const st = game.add('stapler', 0.3, -1.8);
    t.run(0.5);
    st.def.poke(game, st);
    t.run(0.5);
    const p0 = t.pos(paper);
    paper.parts[0].body.setLinvel({ x: 4, y: -2 }, true);
    t.run(1);
    const moved = Math.hypot(t.pos(paper).x - p0.x, t.pos(paper).y - p0.y);
    return { ok: game.pins.some((q) => q.entity === paper) && moved < 0.5, moved };
  } },
  { name: 'a balloon at its jaw pops when it snaps', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stapler', 0, -0.1);
    const b = game.add('balloon', -0.85, -0.5);
    t.run(1);
    st.def.poke(game, st);
    t.run(0.2);
    return { ok: !!b.removed, popped: !!b.removed, b: b.removed ? null : t.pos(b) };
  } },
  { name: 'a tap while building turns it round', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stapler', 0, -0.1);
    const arm = () => st.parts[0].body.collider(1).translation().x - st.parts[0].body.translation().x;
    t.run(0.5);
    const a = arm();
    st.def.buildPoke(game, st);
    game.step();
    return { ok: st.state.dir === -1 && a < 0 && arm() > 0, a, b: arm() };
  } },
];
