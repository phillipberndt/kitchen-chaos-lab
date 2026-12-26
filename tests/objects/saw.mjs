// Saw. Each fn runs in the page.
export const checks = [
  { name: 'dropped teeth first on a board it cuts it; each piece hangs on its nail and its cut end swings down', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const shelf = makeStroke(game, [{ x: -2, y: -2 }, { x: 0, y: -2 }]);
    game.add('saw', -0.9, -3);
    t.run(0.6);
    const pieces = [...game.entities.values()].filter((e) => e.def.kind === 'stroke'), below = pieces.map(() => 0);
    // (They swing on their tacks: how far below them they get.)
    for (let i = 0; i < 90; i++) { game.step(); pieces.forEach((s, k) => { const pin = game.pins.find((q) => q.entity === s); if (pin) below[k] = Math.max(below[k], s.parts[0].body.worldCom().y - pin.world.y); }); }
    const hang = pieces.map((s, k) => ({ loose: s.state.loose, pin: game.pins.some((q) => q.entity === s), below: +below[k].toFixed(2) }));
    return { ok: shelf.removed && pieces.length === 2 && hang.every((h) => h.loose && h.pin && h.below > 0.25) && t.sane() === true, hang };
  } },
  { name: 'dropped on a loose cardboard bridge it cuts it in two and the marble on it falls to the floor', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    // (Its ends beyond the ledges, so they don't weld on.)
    const a = makeStroke(game, [{ x: -1.5, y: -1.5 }, { x: -1.2, y: -1.5 }]), b = makeStroke(game, [{ x: 1.2, y: -1.5 }, { x: 1.5, y: -1.5 }]);
    const bridge = makeStroke(game, [{ x: -1.9, y: -1.64 }, { x: 1.9, y: -1.64 }], true);
    t.run(0.5);
    const m = game.add('marble', 0.5, -1.92);
    t.run(0.5);
    const up = t.pos(m).y;
    game.add('saw', -0.3, -3);
    t.run(2.5);
    const pieces = [...game.entities.values()].filter((e) => e.def.kind === 'stroke' && e !== a && e !== b);
    return { ok: bridge.removed && pieces.length === 2 && up < -1.9 && t.pos(m).y > -0.3 && t.sane() === true, n: pieces.length, up, marble: t.pos(m).y };
  } },
  { name: 'set down gently on a board it cuts nothing; a tap saws it through', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const shelf = makeStroke(game, [{ x: -2, y: -1 }, { x: 0, y: -1 }]);
    const saw = game.add('saw', -0.9, -1.13);
    t.run(1.5);
    const whole = !shelf.removed;
    saw.def.poke(game, saw, saw.parts[0], t.pos(saw));
    t.run(1.5);
    const n = [...game.entities.values()].filter((e) => e.def.kind === 'stroke').length;
    return { ok: whole && shelf.removed && n === 2, whole, n };
  } },
  { name: 'a toy train pushes it along a board and it saws through it', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const board = makeStroke(game, [{ x: -3, y: -2 }, { x: 3, y: -2 }]);
    game.add('toytrain', -2.3, -2.5);
    const saw = game.add('saw', -0.9, -2.3);
    t.run(3);
    return { ok: board.removed && t.sane() === true, saw: t.pos(saw) };
  } },
  { name: 'moved across a string it cuts it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('string', 0, -2);
    game.addPin(t.pos(s, 0)); game.addPin(t.pos(s, 15));
    t.run(1);
    const saw = game.add('saw', -0.3, -2.6);
    saw.parts[0].body.setLinvel({ x: 0, y: 4 }, true);
    t.run(0.6);
    const cut = s.parts.some((q) => q.removed);
    return { ok: cut, cut };
  } },
  { name: 'cut pieces keep their tacks and welds, and come back from a snapshot', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    // A table: a top welded to a leg; the top tacked at its left end (loose cardboard).
    const top = makeStroke(game, [{ x: -2, y: -1.5 }, { x: 1, y: -1.5 }], true);
    const leg = makeStroke(game, [{ x: 1, y: -1.5 }, { x: 1, y: 0 }], true);
    game.addPin({ x: -1.9, y: -1.5 });
    const saw = game.add('saw', -0.6, -1.63);
    game.refresh();
    saw.def.buildPoke(game, saw, saw.parts[0], t.pos(saw));
    const pieces = [...game.entities.values()].filter((e) => e.def.kind === 'stroke' && e !== leg);
    const left = pieces.find((q) => game.pins.some((p) => p.entity === q)), right = pieces.find((q) => q !== left);
    const welded = !!right && game.joined(right, leg);
    const snap = game.save();
    game.load(snap);
    const after = [...game.entities.values()].filter((e) => e.def.kind === 'stroke');
    const r2 = game.entities.get(right.id), l2 = game.entities.get(left.id), leg2 = game.entities.get(leg.id);
    return { ok: top.removed && pieces.length === 2 && !!left && welded && after.length === 3 && game.joined(r2, leg2) && game.pins.some((p) => p.entity === l2), pieces: pieces.length, welded, after: after.length };
  } },
  { name: 'building: let go across a board it cuts it; let go high above a board it waits and drops onto it on play', fn: () => {
    const { game, makeStroke, buildRelease, stop, play } = window.kcl;
    t.reset();
    stop(); game.clear(); game.building = true;
    const a = makeStroke(game, [{ x: -5, y: -1 }, { x: -3, y: -1 }]);
    const s1 = game.add('saw', -4, -1.05);
    game.refresh();
    buildRelease(game, [s1], s1, s1.parts[0]);
    const cutA = a.removed;
    const b = makeStroke(game, [{ x: 2, y: -1 }, { x: 4, y: -1 }]);
    const s2 = game.add('saw', 3, -2.6);
    game.refresh();
    buildRelease(game, [s2], s2, s2.parts[0]);
    const waits = t.pos(s2).y < -2.4 && !b.removed;
    play(); game.paused = true;
    t.run(1.5);
    return { ok: cutA && waits && b.removed && t.sane() === true, cutA, waits, cutB: !!b.removed };
  } },
  { name: 'what holds on to a sawn board stays on its piece: a stuck plunger, a tied string, a standing nail', fn: () => {
    const { game, makeStroke, cutStroke } = window.kcl;
    t.reset();
    const shelf = makeStroke(game, [{ x: -3, y: -2 }, { x: 1, y: -2 }]);
    // A plunger stuck under its right end, cup up.
    const pl = game.add('plunger', 0.5, -1.4);
    pl.parts[0].body.setRotation(Math.PI, true);
    game.held = pl.parts[0]; game.step(); game.held = null; game.step();
    // A string tied on near its left end.
    const s = game.add('string', -2.5 + 1.28, -1.9);
    s.rt.held = 0; s.rt.heldAt = 0; s.def.released(game, s);
    const nail = game.add('nail', -1, -2.4);
    nail.def.released(game, nail);
    const before = { pl: pl.state.glue.map((g) => g.other), ties: s.state.ties.map((h) => h.e), nail: nail.state.set?.other };
    const pieces = cutStroke(game, shelf, { x: -1.6, y: -2 }), [l, r] = pieces;
    t.run(1.5);
    const cup = game.localToWorld(pl.parts[0], { x: 0, y: 0.6 }), onR = game.nearest(cup, (o) => o === r)?.dist ?? 9;
    const tip = game.localToWorld(nail.parts[0], { x: 0, y: 0.28 }), nailOn = game.nearest(tip, (o) => o === r)?.dist ?? 9;
    const end = game.localToWorld(s.parts[0], { x: -0.08, y: 0 }), tied = game.nearest(end, (o) => o === l)?.dist ?? 9;
    const after = { pl: pl.state.glue.map((g) => g.other), ties: s.state.ties.map((h) => h.e), nail: nail.state.set?.other, onR: +onR.toFixed(2), nailOn: +nailOn.toFixed(2), tied: +tied.toFixed(2) };
    const ok = before.pl[0] === shelf.id && before.ties[0] === shelf.id && before.nail === shelf.id && pieces.length === 2
      && after.pl[0] === r.id && onR < 0.1 && after.ties[0] === l.id && tied < 0.15 && after.nail === r.id && nailOn < 0.1 && t.sane() === true;
    return { ok, before, after };
  } },
  { name: 'a cut piece too short to keep takes its tack along; a staple keeps its look on its piece', fn: () => {
    const { game, makeStroke, cutStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -0.5, y: -1.5 }, { x: 1.5, y: -1.5 }]);
    const card = makeStroke(game, [{ x: -1, y: -1.65 }, { x: 2, y: -1.65 }], true);
    t.run(0.5);
    game.addPin({ x: 1.97, y: -1.65 });
    const st = game.add('stapler', 0.3, -1.95);
    t.run(0.5);
    st.def.poke(game, st);
    t.run(0.3);
    const staple = game.pins.find((p) => p.entity === card && p.world.x < 1.9);
    const look = staple && { tex: staple.view.texture, w: staple.view.width };
    const [q, ...rest] = cutStroke(game, card, { x: 1.88, y: -1.65 });
    const pins = game.pins.map((p) => ({ x: +p.world.x.toFixed(2), on: p.entity === q, staple: p.view.texture === look?.tex && Math.abs(p.view.width - look.w) < 1e-6 }));
    return { ok: !!staple && !!q && !rest.length && pins.length === 1 && pins[0].x < 1.5 && pins[0].on && pins[0].staple, stapled: !!staple, pins };
  } },
  { name: 'undo after sawing the last drawing takes back its pieces, not the drawing before it', fn: async () => {
    const { game, stop } = window.kcl;
    t.reset(); stop(); game.clear(); game.building = true;
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    const draw = async (a, b) => { ev('pointerdown', scr(a.x, a.y)); await wait(); for (let i = 1; i <= 8; i++) { ev('pointermove', scr(a.x + (b.x - a.x) * i / 8, a.y)); await wait(); } ev('pointerup', scr(b.x, b.y)); await wait(); };
    await draw({ x: -3, y: -3.5 }, { x: -1, y: -3.5 });
    await draw({ x: 0, y: -2 }, { x: 2.5, y: -2 });
    const strokes = () => [...game.entities.values()].filter((e) => e.def.kind === 'stroke');
    const [first, second] = strokes();
    const saw = game.add('saw', 1.2, -2); game.refresh();
    window.kcl.buildRelease(game, [saw], saw, saw.parts[0]);
    const cut = strokes().length;
    document.querySelector('[aria-label="Undo drawing"], [title="Undo drawing"]').click();
    const left = strokes();
    return { ok: !!second && second.removed && cut === 3 && left.length === 1 && left[0] === first, cut, left: left.map((e) => e.id) };
  } },
];
