// Fishing rod. Parts: rod (grip at the origin, butt at x -0.32, the tip's hinge at x 0.55), tip
// (from its hinge, 1.2 long), hook (eye at (0, -0.12), things hang in its bend at (0, 0.08)).
// Each fn runs in the page.
export const checks = [
  { name: 'laid on a shelf over its edge it stays planted; its hook let go at a bucket\'s bail catches it; a tap reels it up and the tip bends and bobs, another lets it down', fn: () => {
    const { game } = window.kcl;
    const { makeStroke } = window.kcl;
    // Laid on a shelf, its tip out over the end; let go there, it is planted.
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -3 }]);
    const r = game.add('fishingrod', -1.2, -3.2);
    t.run(0.05);
    r.rt.wasHeld = true;
    t.run(0.3);
    // Let go of the hook (as a finger would) at world point w.
    const hookAt = (w) => { r.parts[2].body.setTranslation({ x: w.x, y: w.y - 0.08 }, true); game.held = r.parts[2]; game.step(); game.held = null; };
    const tip = game.localToWorld(r.parts[1], { x: 1.2, y: 0 });
    const b = game.add('bucket', tip.x, -0.43);
    t.run(0.3);
    hookAt(game.localToWorld(b.parts[0], { x: 0, y: -0.62 }));
    t.run(0.2);
    const hooked = r.state.hooked.some((h) => h.e === b.id), y0 = t.pos(b).y;
    r.def.poke(game, r, r.parts[0], t.pos(r));
    let top = y0, maxBend = 0, minBend = 9;
    for (let i = 0; i < 240; i++) {
      game.step(); top = Math.min(top, t.pos(b).y);
      if (i > 150) { const a = r.parts[1].body.rotation() - r.parts[0].body.rotation(); maxBend = Math.max(maxBend, a); minBend = Math.min(minBend, a); }
    }
    r.def.poke(game, r, r.parts[0], t.pos(r));
    t.run(3);
    const down = t.pos(b).y;
    return { ok: !!r.state.plant && hooked && top < y0 - 1.1 && maxBend > 0.25 && maxBend - minBend > 0.05 && down > -0.6 && Math.abs(t.pos(r).y + 3.2) < 0.15 && t.sane() === true, plant: r.state.plant, hooked, y0, top, maxBend, minBend, down };
  } },
  { name: 'taken off the hook, a hanging bucket is freed and the bent tip flicks back up', fn: () => {
    const { game } = window.kcl;
    const { makeStroke } = window.kcl;
    // Laid on a shelf, its tip out over the end; let go there, it is planted.
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -3 }]);
    const r = game.add('fishingrod', -1.2, -3.2);
    t.run(0.05);
    r.rt.wasHeld = true;
    t.run(0.3);
    // Let go of the hook (as a finger would) at world point w.
    const hookAt = (w) => { r.parts[2].body.setTranslation({ x: w.x, y: w.y - 0.08 }, true); game.held = r.parts[2]; game.step(); game.held = null; };
    t.run(1);
    const h = game.localToWorld(r.parts[2], { x: 0, y: 0.08 });
    const c = game.add('bucket', h.x, h.y + 0.7);
    const bend = r.def.catchRelease(game, r, c);
    t.run(2);
    const bent = r.parts[1].body.rotation() - r.parts[0].body.rotation();
    game.held = c.parts[0]; game.step(); game.held = null;
    let min = 9, w = 0;
    for (let i = 0; i < 60; i++) { game.step(); min = Math.min(min, r.parts[1].body.rotation() - r.parts[0].body.rotation()); w = Math.max(w, -(r.parts[1].body.angvel() - r.parts[0].body.angvel())); }
    return { ok: bend && bent > 0.1 && !r.state.hooked.length && min < 0.08 && w > 2 && t.sane() === true, bend, bent, min, w };
  } },
  { name: 'keys dropped onto the hanging hook are caught and hang on it', fn: () => {
    const { game } = window.kcl;
    const { makeStroke } = window.kcl;
    // Laid on a shelf, its tip out over the end; let go there, it is planted.
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -3 }]);
    const r = game.add('fishingrod', -1.2, -3.2);
    t.run(0.05);
    r.rt.wasHeld = true;
    t.run(0.3);
    // Let go of the hook (as a finger would) at world point w.
    const hookAt = (w) => { r.parts[2].body.setTranslation({ x: w.x, y: w.y - 0.08 }, true); game.held = r.parts[2]; game.step(); game.held = null; };
    t.run(1);
    const h = game.localToWorld(r.parts[2], { x: 0, y: 0.08 });
    const k = game.add('keys', h.x, h.y - 0.8);
    t.run(2);
    return { ok: r.state.hooked.some((x) => x.e === k.id) && t.pos(k).y < -1 && t.sane() === true, hooked: r.state.hooked, k: t.pos(k) };
  } },
  { name: 'a teacup let go with its handle near the hook hangs on it by the handle', fn: () => {
    const { game } = window.kcl;
    const { makeStroke } = window.kcl;
    // Laid on a shelf, its tip out over the end; let go there, it is planted.
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -3 }]);
    const r = game.add('fishingrod', -1.2, -3.2);
    t.run(0.05);
    r.rt.wasHeld = true;
    t.run(0.3);
    // Let go of the hook (as a finger would) at world point w.
    const hookAt = (w) => { r.parts[2].body.setTranslation({ x: w.x, y: w.y - 0.08 }, true); game.held = r.parts[2]; game.step(); game.held = null; };
    t.run(1);
    const h = game.localToWorld(r.parts[2], { x: 0, y: 0.08 });
    const k = game.add('teacup', h.x - 0.15, h.y + 0.2);
    const caught = r.def.catchRelease(game, r, k), at = r.state.hooked[0];
    t.run(2);
    return { ok: caught && Math.abs(at.lx - 0.3) < 0.01 && t.pos(k).y > h.y && t.sane() === true, caught, at, k: t.pos(k) };
  } },
  { name: 'reeling in a coat hanger tacked to the wall, the tip bends and the reel stalls, calmly', fn: () => {
    const { game } = window.kcl;
    const { makeStroke } = window.kcl;
    // Laid on a shelf, its tip out over the end; let go there, it is planted.
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -3 }]);
    const r = game.add('fishingrod', -1.2, -3.2);
    t.run(0.05);
    r.rt.wasHeld = true;
    t.run(0.3);
    // Let go of the hook (as a finger would) at world point w.
    const hookAt = (w) => { r.parts[2].body.setTranslation({ x: w.x, y: w.y - 0.08 }, true); game.held = r.parts[2]; game.step(); game.held = null; };
    const tip = game.localToWorld(r.parts[1], { x: 1.2, y: 0 });
    const h = game.add('coathanger', tip.x + 0.3, -0.8);
    game.addPin(game.localToWorld(h.parts[0], { x: 0, y: -0.36 })); game.addPin(game.localToWorld(h.parts[0], { x: 0.5, y: 0.27 }));
    hookAt(game.localToWorld(h.parts[0], { x: -0.3, y: 0.27 }));
    t.run(0.2);
    const hooked = r.state.hooked.some((x) => x.e === h.id);
    r.def.poke(game, r, r.parts[0], t.pos(r));
    t.run(3);
    const len = r.state.len, a = r.parts[1].body.rotation() - r.parts[0].body.rotation();
    t.run(1);
    return { ok: hooked && Math.abs(r.state.len - len) < 0.3 && a > 0.3 && Math.abs(t.pos(r).y + 3.2) < 0.15 && t.sane() === true, hooked, len, len2: r.state.len, a };
  } },
  { name: 'a candle under the line melts it through and the hook drops with the keys on it', fn: () => {
    const { game } = window.kcl;
    const { makeStroke } = window.kcl;
    // Laid on a shelf, its tip out over the end; let go there, it is planted.
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -3 }]);
    const r = game.add('fishingrod', -1.2, -3.2);
    t.run(0.05);
    r.rt.wasHeld = true;
    t.run(0.3);
    // Let go of the hook (as a finger would) at world point w.
    const hookAt = (w) => { r.parts[2].body.setTranslation({ x: w.x, y: w.y - 0.08 }, true); game.held = r.parts[2]; game.step(); game.held = null; };
    t.run(1);
    const hb = game.localToWorld(r.parts[2], { x: 0, y: 0.08 });
    const k = game.add('keys', hb.x, hb.y + 0.1);
    const caught = r.def.catchRelease(game, r, k);
    const tip = game.localToWorld(r.parts[1], { x: 1.2, y: 0 });
    t.run(1);
    const y0 = t.pos(k).y;
    const c = game.add('candle', tip.x + 0.1, -0.5);
    t.run(4);
    return { ok: caught && r.state.cut && t.pos(k).y > y0 + 0.4 && t.sane() === true, cut: r.state.cut, y0, k: t.pos(k), candle: c.state };
  } },
  { name: 'stood upright on the floor it stays planted with a bucket on its line; planted and hooked it survives a snapshot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    // Upright, leaning a little, its butt on the floor.
    const r = game.add('fishingrod', 0, -1), turn = -Math.PI / 2 + 0.3, c = game.localToWorld(r.parts[0], { x: -0.32, y: 0 });
    for (const q of r.parts) {
      const p = q.body.translation(), x = p.x - c.x, y = p.y - c.y;
      q.body.setTranslation({ x: -1 + x * Math.cos(turn) - y * Math.sin(turn), y: -0.05 + x * Math.sin(turn) + y * Math.cos(turn) }, true);
      q.body.setRotation(turn, true);
    }
    r.rt.wasHeld = true; t.run(0.2);
    const b = game.add('bucket', 0, 0);
    r.def.catchRelease(game, r, b);
    t.run(2);
    const planted = !!r.state.plant, a = r.parts[0].body.rotation();
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const r2 = [...game.entities.values()].find((e) => e.def.kind === 'fishingrod'), b2 = [...game.entities.values()].find((e) => e.def.kind === 'bucket');
    const y = t.pos(b2).y;
    t.run(2);
    return { ok: planted && Math.abs(a - turn) < 0.05 && !!r2.state.plant && r2.state.hooked.length === 1 && Math.abs(t.pos(b2).y - y) < 0.3 && Math.abs(r2.parts[0].body.rotation() - turn) < 0.05 && t.sane() === true, planted, a, y, y2: t.pos(b2).y };
  } },
  { name: 'the magnet held beside the hanging hook pulls it over', fn: () => {
    const { game } = window.kcl;
    const { makeStroke } = window.kcl;
    // Laid on a shelf, its tip out over the end; let go there, it is planted.
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -3 }]);
    const r = game.add('fishingrod', -1.2, -3.2);
    t.run(0.05);
    r.rt.wasHeld = true;
    t.run(0.3);
    // Let go of the hook (as a finger would) at world point w.
    const hookAt = (w) => { r.parts[2].body.setTranslation({ x: w.x, y: w.y - 0.08 }, true); game.held = r.parts[2]; game.step(); game.held = null; };
    t.run(1);
    const h = t.pos(r, 2);
    const m = game.add('magnet', h.x + 1.3, h.y);
    game.addPin(t.pos(m)); game.addPin({ x: t.pos(m).x + 0.2, y: t.pos(m).y + 0.1 });
    t.run(2);
    return { ok: t.pos(r, 2).x > h.x + 0.3 && t.sane() === true, h, after: t.pos(r, 2) };
  } },
];
