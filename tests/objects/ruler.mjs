// Ruler: a rigid plank along local x. Each fn runs in the page.
export const checks = [
  { name: 'over a pencil end-on it is a seesaw: a marble put on one end tips it down and stays there', fn: () => {
    const { game } = window.kcl;
    // Helpers for the checks in this file (they share the page).
    /** A pencil end-on on the floor at x 0, the ruler over it, a marble put on its left end. */
    window.seesaw = () => {
      t.reset();
      const pencil = game.add('pencil', 0, -0.13, { end: true }), ruler = game.add('ruler', 0, -0.3);
      t.run(0.5);
      const marble = game.add('marble', -0.8, -0.8);
      t.run(1.5);
      return { pencil, ruler, marble };
    };
    /** Steps `s` seconds; how high (lowest y) and how far left and right `e` got. */
    window.track = (e, s) => {
      let top = 0, minX = 99, maxX = -99;
      for (let i = 0; i < s * 60; i++) { game.step(); const p = e.parts[0].body.translation(); top = Math.min(top, p.y); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); }
      return { top, minX, maxX };
    };
    const { ruler, marble, pencil } = seesaw();
    const a = ruler.parts[0].body.rotation(), m = t.pos(marble), l = window.kcl.game.worldToLocal(ruler.parts[0], m);
    return { ok: a < -0.15 && l.x < -0.6 && l.y < 0 && Math.abs(t.pos(pencil).x) < 0.1 && t.sane() === true, a, l };
  } },
  { name: 'a book dropped on the raised end throws the marble high, and the ruler twangs', fn: () => {
    const { game } = window.kcl;
    const { ruler, marble } = seesaw();
    const hi = game.localToWorld(ruler.parts[0], { x: 0.75, y: 0 });
    game.add('book', hi.x, hi.y - 2);
    const r = track(marble, 2);
    return { ok: r.top < -2 && !!ruler.rt.twang && t.sane() === true, ...r, twang: ruler.rt.twang };
  } },
  { name: 'a tap on the raised end flicks it and throws the marble; a tap on a ruler lying flat on the floor throws nothing', fn: () => {
    const { game } = window.kcl;
    const { ruler, marble } = seesaw();
    ruler.def.poke(game, ruler, ruler.parts[0], game.localToWorld(ruler.parts[0], { x: 0.9, y: 0 }));
    const r = track(marble, 2);
    t.reset();
    const flat = game.add('ruler', 0, -0.06);
    const m = game.add('marble', -0.8, -0.35);
    t.run(1);
    flat.def.poke(game, flat, flat.parts[0], { x: 0.9, y: -0.06 });
    const f = track(m, 1);
    return { ok: r.top < -1.8 && f.top > -0.4 && t.sane() === true, top: r.top, flatTop: f.top };
  } },
  { name: 'over a shelf edge: a tap on the overhanging end throws the marble on the shelf end, and the ruler stays on the shelf', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3, y: -1 }, { x: 0, y: -1 }]);
    const ruler = game.add('ruler', -0.4, -1.2);
    t.run(0.5);
    const m = game.add('marble', -1.2, -1.6);
    t.run(1.5);
    ruler.def.poke(game, ruler, ruler.parts[0], game.localToWorld(ruler.parts[0], { x: 0.9, y: 0 }));
    const r = track(m, 2);
    const p = t.pos(ruler);
    return { ok: r.top < -2.5 && p.y < -1 && p.x < 0 && !!ruler.rt.twang && t.sane() === true, ...r, ruler: p };
  } },
  { name: 'something heavier than what flicks it stays put: a book on the shelf end only lets it twang', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3, y: -1 }, { x: 0, y: -1 }]);
    const ruler = game.add('ruler', -0.4, -1.2);
    t.run(0.5);
    const book = game.add('book', -1.0, -1.8);
    t.run(1.5);
    const y0 = t.pos(book).y;
    ruler.def.poke(game, ruler, ruler.parts[0], game.localToWorld(ruler.parts[0], { x: 0.9, y: 0 }));
    const r = track(book, 1);
    return { ok: y0 - r.top < 0.15 && !!ruler.rt.twang && t.sane() === true, rose: y0 - r.top, twang: !!ruler.rt.twang };
  } },
  { name: 'let go over a pencil lying along under it, the pencil turns end-on under it (building and running)', fn: () => {
    const { game, buildRelease, stop } = window.kcl;
    const r = {};
    for (const building of [true, false]) {
      t.reset();
      if (building) { stop(); game.clear(); game.building = true; }
      const pencil = game.add('pencil', 0.3, -0.13);
      const ruler = game.add('ruler', 0, -1.5);
      game.refresh();
      if (building) buildRelease(game, [ruler], ruler, ruler.parts[0]);
      else { game.held = ruler.parts[0]; game.step(); game.held = null; t.run(1.5); }
      const lr = game.worldToLocal(ruler.parts[0], t.pos(pencil));
      r[building ? 'build' : 'run'] = { end: !!pencil.state.end, lr, y: t.pos(ruler).y };
    }
    return { ok: Object.values(r).every((v) => v.end && v.lr.y > 0 && v.lr.y < 0.25 && Math.abs(v.lr.x) < 0.65) && t.sane() === true, r };
  } },
  { name: 'it burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const r = game.add('ruler', 0, -1.3);
    r.parts[0].body.setGravityScale(0, true);
    t.run(6);
    return { ok: r.parts[0].burn > 0 || !!r.removed, burn: r.parts[0].burn };
  } },
  { name: 'building: let go on a shelf, a pencil on the floor below stays as it is; a book let go on a shelf above its end stays there', fn: () => {
    const { game, buildRelease, stop, makeStroke } = window.kcl;
    t.reset(); stop(); game.clear(); game.building = true;
    makeStroke(game, [{ x: -1.5, y: -1.5 }, { x: 1.5, y: -1.5 }]);
    const pencil = game.add('pencil', 0.2, -0.13), ruler = game.add('ruler', 0.3, -2.2);
    game.refresh();
    buildRelease(game, [ruler], ruler, ruler.parts[0]);
    const r = { end: !!pencil.state.end, pencil: t.pos(pencil) };
    stop(); game.clear(); game.building = true;
    makeStroke(game, [{ x: 0.8, y: -2 }, { x: 3, y: -2 }]);
    game.add('ruler', 0, -0.06);
    const book = game.add('book', 1.3, -2.4);
    game.refresh();
    buildRelease(game, [book], book, book.parts[0]);
    r.book = t.pos(book);
    return { ok: !r.end && Math.abs(r.pencil.x - 0.2) < 0.01 && Math.abs(r.book.x - 1.3) < 0.05 && r.book.y < -2, r };
  } },
];
