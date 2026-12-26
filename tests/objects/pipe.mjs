// Pipe checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
/** A straight pipe standing upright, its bottom end at (x, y), tacked twice. */
const upright = (x, y) => {
  const { game } = window.kcl;
  const a = game.add('pipe', x, y - 0.8);
  a.parts[0].body.setRotation(Math.PI / 2, true);
  game.world.propagateModifiedBodyPositionsToColliders();
  game.addPin({ x: x + 0.3, y: y - 1.3 });
  game.addPin({ x: x + 0.3, y: y - 0.3 });
  return a;
};

export const checks = [
  { name: 'loose on the floor it rests still; a marble rolls through a tilted pipe and out the other end', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('pipe', 0, -0.36), b = game.add('pipe', 3, -0.36, { bent: true });
    t.run(2);
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(Math.hypot(t.pos(a).x - p[0].x, t.pos(a).y - p[0].y), Math.hypot(t.pos(b).x - p[1].x, t.pos(b).y - p[1].y));
    t.reset();
    const r = game.add('pipe', 0, -2);
    r.parts[0].body.setRotation(0.35, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    game.addPin({ x: -0.5, y: -2.45 });
    game.addPin({ x: 0.5, y: -2.1 });
    const m = game.add('marble', -0.75, -2.27);
    t.run(2);
    return { ok: moved < 0.003 && t.pos(m).x > 1 && t.sane() === true, moved, marble: t.pos(m) };
  } },
  { name: 'an elbow let go below and right of a tacked pipe snaps on, is held in place, and turns a dropped marble right', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    const a = (${upright})(0, -2.2);
    const b = game.add('pipe', 0.5, -1.5, { bent: true });
    b.parts[0].body.setRotation(0.4, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    game.refresh();
    b.def.released(game, b);
    const top = b.rt.ends.map((e) => game.localToWorld(b.parts[0], e.p)).find((p) => p.y < -2);
    const m = game.add('marble', 0.1, -4.3);
    t.run(1.5);
    const fixed = !b.parts[0].body.isDynamic();
    return { ok: !!top && Math.hypot(top.x, top.y + 2.2) < 0.01 && fixed && t.pos(m).x > 1.5 && Math.abs(t.pos(b).y + 1.625) < 0.001 && t.sane() === true, top, fixed, marble: t.pos(m), b: t.pos(b) };
  `) },
  { name: 'let go below and left, the elbow turns the run left; let go mid-drag in the running world, it snaps too', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    (${upright})(0, -2.2);
    const b = game.add('pipe', -0.45, -1.6, { bent: true });
    game.held = b.parts[0];
    game.step();
    game.held = null;
    game.step();
    const m = game.add('marble', 0, -4.3);
    t.run(1.5);
    return { ok: !b.parts[0].body.isDynamic() && t.pos(m).x < -1.5, marble: t.pos(m) };
  `) },
  { name: 'a three-piece run hangs on the two tacks of its first piece; tacks gone, it all falls', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    const a = (${upright})(0, -3.2);
    const b = game.add('pipe', 0.45, -2.6, { bent: true });
    game.refresh();
    b.def.released(game, b);
    const c = game.add('pipe', 1.6, -2.45);
    game.refresh();
    c.def.released(game, c);
    t.run(1);
    const held = [b, c].every((e) => !e.parts[0].body.isDynamic()), cy = t.pos(c).y;
    for (const pin of [...game.pins]) game.removePin(pin);
    t.run(2);
    return { ok: held && Math.abs(cy + 2.425) < 0.05 && t.pos(c).y > -0.6 && t.pos(a).y > -0.6 && t.sane() === true, held, cy, after: t.pos(c) };
  `) },
  { name: 'small things go through (popcorn, mentos), a bowling ball never gets in', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    (${upright})(0, -1.0);
    const pc = game.add('popcorn', 0, -3.2), mt = game.add('mentos', 0.05, -3.6);
    t.run(2);
    const through = [pc, mt].every((e) => t.pos(e).y > -0.4);
    t.reset();
    (${upright})(0, -1.0);
    const ball = game.add('bowlingball', 0, -3.4);
    let inside = false;
    for (let i = 0; i < 120; i++) { game.step(); const b = t.pos(ball); if (Math.abs(b.x) < 0.3 && b.y > -2.3 && b.y < -1) inside = true; }
    return { ok: through && !inside, through, inside };
  `) },
  { name: 'a tap while building bends it, another straightens it; a bent pipe stays bent through a save', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.building = true;
    const p = game.add('pipe', 0, -0.36);
    p.def.buildPoke(game, p, p.parts[0], t.pos(p));
    const bent = p.state.bent && p.rt.ends[1].d.y === 1;
    const s = game.save();
    game.load(s);
    const q = [...game.entities.values()].find((e) => e.def.kind === 'pipe');
    const kept = q.state.bent && q.parts[0].body.numColliders() === 13;
    q.def.buildPoke(game, q, q.parts[0], t.pos(q));
    game.building = false;
    return { ok: bent && kept && !q.state.bent && q.parts[0].body.numColliders() === 2, bent, kept };
  } },
  { name: 'it burns over a candle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const p = game.add('pipe', 0, -1.6);
    game.addPin({ x: -0.6, y: -1.9 }); game.addPin({ x: 0.6, y: -1.9 });
    let burnt = false;
    for (let i = 0; i < 20 * 60 && !burnt; i++) { game.step(); burnt = p.removed || p.parts[0].burn > 0; }
    return { ok: burnt, T: p.parts[0].T };
  } },
];
