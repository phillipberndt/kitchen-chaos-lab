// Funnel checks.
/** A funnel tacked up at (x, y) with two tacks near its rim. */
const tacked = (x, y) => {
  const { game } = window.kcl;
  const f = game.add('funnel', x, y);
  game.addPin({ x: x - 0.5, y: y - 0.4 });
  game.addPin({ x: x + 0.5, y: y - 0.4 });
  return f;
};

export const checks = [
  { name: 'tacked up, marbles dropped anywhere over its mouth come out of the spout', fn: new Function(`
    const { game } = window.kcl;
    const out = [];
    for (const dx of [-0.5, -0.25, 0, 0.25, 0.5]) {
      t.reset();
      (${tacked})(0, -2.5);
      const m = game.add('marble', dx, -3.8);
      let x = null;
      for (let i = 0; i < 120 && x === null; i++) { game.step(); if (t.pos(m).y > -1.7) x = t.pos(m).x; }
      out.push(x);
    }
    return { ok: out.every((x) => x !== null && Math.abs(x) < 0.25) && t.sane() === true, out };
  `) },
  { name: 'something bigger than the spout stays in the cone', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    (${tacked})(0, -2.5);
    const b = game.add('bread', 0.1, -3.6);
    t.run(2);
    return { ok: t.pos(b).y < -2.5 && t.pos(b).y > -3.2 && Math.abs(t.pos(b).x) < 0.5, bread: t.pos(b) };
  `) },
  { name: 'loose, it stands on its spout, and a marble thrown at its cone tips it over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('funnel', 0, -0.66);
    t.run(1);
    const stands = Math.abs(f.parts[0].body.rotation()) < 0.01 && Math.abs(t.pos(f).y + 0.65) < 0.02;
    const m = game.add('marble', -1.5, -1.15);
    m.parts[0].body.setLinvel({ x: 8, y: 0 }, true);
    t.run(2);
    return { ok: stands && Math.abs(f.parts[0].body.rotation()) > 0.8 && t.sane() === true, stands, a: f.parts[0].body.rotation() };
  } },
  { name: 'a pipe let go under its spout snaps on and is held in place: a marble goes funnel, pipe, out', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    (${tacked})(0, -3.5);
    const p = game.add('pipe', 0.1, -2.1);
    p.parts[0].body.setRotation(1.3, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    game.refresh();
    p.def.released(game, p);
    const m = game.add('marble', 0.4, -4.8);
    t.run(2);
    return { ok: !p.parts[0].body.isDynamic() && Math.abs(t.pos(p).x) < 0.01 && Math.abs(t.pos(p).y + 2.05) < 0.01 && t.pos(m).y > -0.3, pipe: t.pos(p), marble: t.pos(m) };
  `) },

  { name: 'a marble let go just beside its mouth drops straight in; a toaster does not', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    (${tacked})(0, -2.5);
    const m = game.add('marble', 0.9, -3.8), b = game.add('toaster', -0.9, -4.6);
    for (const e of [m, b]) { game.held = e.parts[0]; game.step(); game.held = null; window.kcl.assistRelease(game, e, e.parts[0]); }
    const x = t.pos(m).x, bx = t.pos(b).x;
    t.run(1.5);
    return { ok: Math.abs(x - 0.3) < 0.01 && Math.abs(bx + 0.9) < 0.001 && Math.abs(t.pos(m).x) < 0.5 && t.pos(m).y > -0.3, x, bx, m: t.pos(m) };
  `) },
];
