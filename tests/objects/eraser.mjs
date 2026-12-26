// Eraser checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'while building, dragged through a board it rubs out its width there; dipped into one and back out it leaves it whole', fn: () => {
    const { game, stop, play, makeStroke, cam } = window.kcl;
    t.reset(); stop(); game.clear();
    cam.x = 0; cam.y = -2; cam.zoom = 1;
    makeStroke(game, [{ x: -2, y: -1.5 }, { x: 2, y: -1.5 }]);
    makeStroke(game, [{ x: -2, y: -3 }, { x: 2, y: -3 }]);
    const er = game.add('eraser', 0, -0.13);
    game.refresh();
    const cv = document.querySelector('canvas');
    const scr = (x, y) => { const s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, x, y) => (type === 'pointerdown' ? cv : window).dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }));
    const drag = (pts) => {
      let [x, y] = scr(pts[0].x, pts[0].y);
      ev('pointerdown', x, y);
      for (const p of pts.slice(1)) { const [bx, by] = scr(p.x, p.y); for (let i = 1; i <= 8; i++) { ev('pointermove', x + (bx - x) * i / 8, y + (by - y) * i / 8); window.kcl.input.update(); game.render(); } x = bx; y = by; }
      ev('pointerup', x, y);
    };
    const boards = (y) => [...game.entities.values()].filter((e) => e.def.kind === 'stroke' && Math.abs(t.pos(e).y - y) < 0.1);
    drag([{ x: 0, y: -0.13 }, { x: 0, y: -2.2 }]);
    const lower = boards(-1.5).map((s) => { const p = s.state.points, o = t.pos(s); return +(p[0][0] + o.x).toFixed(2); }).sort((a, b) => a - b);
    drag([t.pos(er), { x: 1, y: -3 }, { x: 1.2, y: -2.4 }]);
    const upper = boards(-3).length;
    const fixed = [...boards(-1.5), ...boards(-3)].every((s) => !s.parts[0].body.isDynamic());
    play();
    return { ok: lower.length === 2 && lower[1] - 0 > 0.3 && lower[1] < 0.45 && upper === 1 && fixed, lower, upper, fixed };
  } },
  { name: 'rests on a board without rubbing it out, and bounces', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -1 }, { x: 2, y: -1 }]);
    const a = game.add('eraser', 0, -1.25), b = game.add('eraser', 4, -2);
    let top = 0, fell = false;
    for (let i = 0; i < 120; i++) { game.step(); const y = t.pos(b).y; if (y > -0.2) fell = true; if (fell) top = Math.max(top, -0.13 - y); }
    t.run(2);
    const strokes = [...game.entities.values()].filter((e) => e.def.kind === 'stroke').length;
    return { ok: strokes === 1 && Math.abs(t.pos(a).x) < 0.05 && top > 0.35 && t.sane() === true, strokes, top };
  } },
  { name: 'pushed along a board it rubs out a gap behind it; the rest stays nailed and a marble drops through', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3, y: -1.5 }, { x: 3, y: -1.5 }]);
    const er = game.add('eraser', -1.5, -1.71);
    t.run(0.5);
    for (let i = 0; i < 60; i++) { er.parts[0].body.setLinvel({ x: 2, y: er.parts[0].body.linvel().y }, true); game.step(); }
    const strokes = [...game.entities.values()].filter((e) => e.def.kind === 'stroke');
    const fixed = strokes.every((s) => !s.parts[0].body.isDynamic());
    const m = game.add('marble', -0.6, -1.8);
    t.run(2);
    return { ok: strokes.length >= 2 && fixed && t.pos(m).y > -0.5 && t.sane() === true, n: strokes.length, fixed, marble: t.pos(m).y };
  } },
  { name: 'rubbed across loose cardboard it falls apart', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -1 }, { x: -1.4, y: -1 }]);
    makeStroke(game, [{ x: 1.4, y: -1 }, { x: 2, y: -1 }]);
    const bridge = makeStroke(game, [{ x: -1.8, y: -1.14 }, { x: 1.8, y: -1.14 }], true);
    const er = game.add('eraser', -0.4, -1.42);
    t.run(0.5);
    for (let i = 0; i < 40; i++) { er.parts[0].body.setLinvel({ x: 1.5, y: er.parts[0].body.linvel().y }, true); game.step(); }
    const pieces = [...game.entities.values()].filter((e) => e.def.kind === 'stroke' && e.parts[0].body.isDynamic());
    return { ok: !!bridge.removed && pieces.length >= 2, removed: !!bridge.removed, pieces: pieces.length };
  } },
  { name: 'the toy train pushes it along a board and it rubs a gap', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3, y: -1.5 }, { x: 3, y: -1.5 }]);
    const tr = game.add('toytrain', -2.3, -1.9), er = game.add('eraser', -1.2, -1.71);
    t.run(5);
    const strokes = [...game.entities.values()].filter((e) => e.def.kind === 'stroke');
    return { ok: strokes.length >= 2 && strokes.every((s) => !s.parts[0].body.isDynamic()) && t.sane() === true, n: strokes.length, er: t.pos(er), tr: t.pos(tr) };
  } },
  { name: 'while building, rubbing a gap into a board leaves a plunger stuck under it and a string tied to it on their piece', fn: () => {
    const { game, stop, play, makeStroke, cam } = window.kcl;
    t.reset(); stop(); game.clear(); game.building = true;
    cam.x = 0; cam.y = -2; cam.zoom = 1;
    const board = makeStroke(game, [{ x: -2, y: -1.5 }, { x: 2, y: -1.5 }]);
    const pl = game.add('plunger', 1.2, -0.9);
    pl.parts[0].body.setRotation(Math.PI, true);
    game.refresh(); pl.def.released(game, pl);
    const s = game.add('string', -1.5 + 1.28, -1.4);
    s.rt.held = 0; s.rt.heldAt = 0; s.def.released(game, s);
    const er = game.add('eraser', 0, -0.13);
    game.refresh();
    const cv = document.querySelector('canvas');
    const scr = (x, y) => { const sc = cam.scale(); return [innerWidth / 2 + (x - cam.x) * sc, innerHeight / 2 + (y - cam.y) * sc]; };
    const ev = (type, x, y) => (type === 'pointerdown' ? cv : window).dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }));
    let [x, y] = scr(0, -0.13);
    ev('pointerdown', x, y);
    const [bx, by] = scr(0, -2.2);
    for (let i = 1; i <= 8; i++) { ev('pointermove', x + (bx - x) * i / 8, y + (by - y) * i / 8); window.kcl.input.update(); game.render(); }
    ev('pointerup', bx, by);
    const ids = (k) => [...game.entities.values()].filter((e) => e.def.kind === 'stroke' && e.state.cutOf === board.id).map((e) => e.id).includes(k);
    const before = { pl: pl.state.glue[0]?.other, tie: s.state.ties[0]?.e };
    play(); game.paused = true;
    t.run(1);
    const pl2 = [...game.entities.values()].find((e) => e.def.kind === 'plunger'), s2 = [...game.entities.values()].find((e) => e.def.kind === 'string');
    const ok = board.removed && ids(before.pl) && ids(before.tie) && before.pl !== before.tie && pl2.state.glue.length === 1 && s2.state.ties.length === 1 && t.pos(pl2).y < -0.8;
    return { ok, removed: !!board.removed, before, pl: t.pos(pl2), er: t.pos(game.entities.get(er.id)) };
  } },
];
