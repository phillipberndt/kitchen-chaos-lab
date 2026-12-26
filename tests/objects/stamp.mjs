// Rubber stamp checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'stands still upright', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stamp', 0, -0.42);
    t.run(1);
    const p = t.pos(st);
    t.run(2);
    const moved = Math.hypot(t.pos(st).x - p.x, t.pos(st).y - p.y);
    return { ok: moved < 0.005 && Math.abs(st.parts[0].body.rotation()) < 0.01, moved };
  } },
  { name: 'a tap stamps the paper under it with a hop; the mark stays when the stamp is moved off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', 0, -0.05);
    t.run(1);
    const st = game.add('stamp', 0.1, -0.5);
    t.run(1);
    const y0 = t.pos(st).y;
    st.def.poke(game, st, st.parts[0], t.pos(st));
    let rise = 0;
    for (let i = 0; i < 30; i++) { game.step(); rise = Math.max(rise, y0 - t.pos(st).y); }
    st.parts[0].body.setTranslation({ x: 3, y: -0.5 }, true);
    t.run(1);
    return { ok: t.decals(paper) === 1 && rise > 0.03 && t.sane() === true, inked: t.decals(paper), rise };
  } },
  { name: 'a book dropped on its knob stamps; a marble rolling into it does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', 0, -0.05);
    t.run(1);
    const st = game.add('stamp', 0, -0.5);
    const m = game.add('marble', -2, -0.25);
    t.run(1);
    m.parts[0].body.setLinvel({ x: 2, y: 0 }, true);
    t.run(1);
    const before = t.decals(paper) ?? 0;
    game.add('book', 0.05, -2.5);
    t.run(1.5);
    return { ok: before === 0 && t.decals(paper) === 1, before, after: t.decals(paper) };
  } },
  { name: 'dropped foot first onto a board it stamps it; on an egg it inks the egg and the egg stays whole', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const board = makeStroke(game, [{ x: -2, y: -1.5 }, { x: 2, y: -1.5 }]);
    const st = game.add('stamp', -1, -2.6);
    const egg = game.add('egg', 1, -0.2);
    t.run(1.5);
    const st2 = game.add('stamp', t.pos(egg).x, -1.2);
    t.run(0.5);
    st2.def.poke(game, st2, st2.parts[0], t.pos(st2));
    t.run(0.5);
    return { ok: t.decals(board) >= 1 && t.decals(egg) >= 1 && !egg.removed && !egg.state.broken && t.sane() === true, board: t.decals(board), egg: t.decals(egg), broken: egg.state.broken, st: t.pos(st) };
  } },
  { name: 'something let go above it comes down on its knob', fn: () => {
    const { game, assistRelease } = window.kcl;
    t.reset();
    const paper = game.add('paper', 0, -0.05);
    t.run(1);
    const st = game.add('stamp', 0, -0.5);
    t.run(1);
    const b = game.add('book', 0.5, -2.8);
    assistRelease(game, b, b.parts[0]);
    const x = t.pos(b).x;
    t.run(1.5);
    return { ok: Math.abs(x) < 0.05 && t.decals(paper) >= 1, x, inked: t.decals(paper) };
  } },
  { name: 'a tap while building only thunks it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', 0, -0.05);
    t.run(1);
    const st = game.add('stamp', 0, -0.5);
    t.run(1);
    const p = t.pos(st);
    st.def.buildPoke(game, st, st.parts[0], p);
    return { ok: !t.decals(paper) && t.pos(st).y === p.y };
  } },
  { name: 'thrown up off the floor it does not stamp', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const st = game.add('stamp', 0, -0.42);
    t.run(1);
    st.parts[0].body.setLinvel({ x: 0.5, y: -3.5 }, true);
    t.run(0.1);
    return { ok: game.decals.children.length === 0, floor: game.decals.children.length };
  } },
  { name: 'dropped onto a toy car facing left it marks it where it lands, not mirrored', fn: () => {
    const { game, RAPIER } = window.kcl;
    t.reset();
    const car = game.add('toycar', 0.5, -0.3, { dir: -1 });
    t.run(0.5);
    car.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    const c = t.pos(car);
    game.add('stamp', c.x + 0.2, c.y - 0.9);
    t.run(1.5);
    const m = car.parts[0].view.children.find((ch) => ch.decal), at = m && game.layer.toLocal(m.getGlobalPosition()), wt = m?.worldTransform;
    return { ok: !!m && Math.abs(at.x - c.x - 0.2) < 0.08 && wt.a * wt.d - wt.b * wt.c > 0, at, x: c.x + 0.2 };
  } },
  { name: 'marks outlast the stamp: a floor mark stays, a crumpled sheet hides its mark, a cut board keeps its marks, paint does not tint them', fn: () => {
    const { game, makeStroke, cutStroke } = window.kcl;
    t.reset();
    const paper = game.add('paper', 0, -0.05), board = makeStroke(game, [{ x: -3, y: -1.5 }, { x: -1, y: -1.5 }]);
    t.run(1);
    const sts = [game.add('stamp', 0.1, -0.5), game.add('stamp', 3, -0.42), game.add('stamp', -2.5, -2), game.add('stamp', -1.5, -2)];
    t.run(1);
    for (const st of sts) st.def.poke(game, st, st.parts[0], t.pos(st));
    t.run(0.5);
    const floor = game.decals.children.length;
    for (const st of sts) game.remove(st);
    paper.def.poke(game, paper, paper.parts[0], t.pos(paper));
    t.run(0.2);
    const hidden = paper.parts[0].view.children.filter((ch) => ch.decal).every((ch) => !ch.visible);
    paper.def.poke(game, paper, paper.parts[0], t.pos(paper));
    paper.state.painted = 0x74c0fc;
    t.run(0.2);
    const ink = paper.parts[0].view.children.find((ch) => ch.decal);
    const pieces = cutStroke(game, board, { x: -2, y: -1.5 });
    return { ok: floor === 1 && game.decals.children.length === 1 && hidden && ink.visible && ink.tint === 0xffffff && pieces.map((q) => t.decals(q)).join() === '1,1', floor, hidden, tint: ink.tint, pieces: pieces.map((q) => t.decals(q)) };
  } },
  { name: 'it burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const st = game.add('stamp', 0, -1.6);
    st.parts[0].body.setGravityScale(0, true);
    t.run(8);
    return { ok: !!st.removed || st.parts[0].burn > 0, removed: !!st.removed, T: st.removed ? null : st.parts[0].T };
  } },
];
