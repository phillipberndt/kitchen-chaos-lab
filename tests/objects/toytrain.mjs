// Toy train: comes switched on and drives along the floor and drawn boards, up gentle ramps, pushing
// what is in front; turns round at walls, at the end of a board and at a tap; its switch (or a click)
// switches it; it carries a marble.
export const checks = [
  { name: 'comes switched on and chuffs along the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('toytrain', 0, -0.4);
    t.run(3);
    const p = t.pos(tr);
    return { ok: tr.state.on && p.x > 3 && Math.abs(tr.parts[0].body.rotation()) < 0.05 && t.sane() === true, p };
  } },
  { name: 'climbs a gentle ramp drawn down to the floor, turns round at its top end and comes back', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 0.5, y: -0.02 }, { x: 4.5, y: -1.3 }]);
    const tr = game.add('toytrain', -1, -0.4);
    let top = 0;
    for (let i = 0; i < 60 * 8; i++) { game.step(); top = Math.min(top, t.pos(tr).y); }
    return { ok: top < -1.2 && tr.state.dir === -1 && t.pos(tr).x < 3 && t.sane() === true, top, x: t.pos(tr).x };
  } },
  { name: 'a steep ramp is too much: it turns back', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 0.6, y: -0.02 }, { x: 2.6, y: -2 }]);
    const tr = game.add('toytrain', -0.5, -0.4);
    t.run(5);
    return { ok: tr.state.dir === -1 && t.pos(tr).y > -0.6, p: t.pos(tr) };
  } },
  { name: 'pushes a marble off the end of a shelf and turns round there without falling', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -1.5 }, { x: 1.5, y: -1.5 }]);
    const tr = game.add('toytrain', -1, -1.95);
    const m = game.add('marble', 0, -1.8);
    t.run(2.5);
    const turned = tr.state.dir === -1;
    t.run(3);
    return { ok: turned && t.pos(m).y > -0.3 && t.pos(m).x > 1.5 && t.pos(tr).y < -1.8 && tr.state.dir === 1, m: t.pos(m), tr: t.pos(tr) };
  } },
  { name: 'turns round at something it cannot push (a sandbag), knocks over a domino', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('sandbag', 2, -0.4);
    const d = game.add('domino', -1.2, -0.4);
    const tr = game.add('toytrain', 0, -0.4);
    t.run(2.5);
    const back = tr.state.dir === -1;
    t.run(1.5);
    return { ok: back && Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5, back, x: t.pos(tr).x };
  } },
  { name: 'a tap turns it round, a tap on its switch stops it, a remote click starts it again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('toytrain', 0, -0.4);
    t.run(1);
    const x0 = t.pos(tr).x;
    tr.def.poke(game, tr, tr.parts[0], t.pos(tr));
    t.run(1);
    const x1 = t.pos(tr).x;
    const back = game.localToWorld(tr.parts[0], { x: 0.5, y: -0.1 }); // facing left now: its back is right
    tr.def.poke(game, tr, tr.parts[0], back);
    t.run(1);
    const x2 = t.pos(tr).x;
    t.run(1);
    const still = Math.abs(t.pos(tr).x - x2) < 0.05;
    const r = game.add('remote', -3, -0.15);
    r.parts[0].body.setRotation(0, true);
    t.run(0.3);
    r.def.poke(game, r, r.parts[0], t.pos(r));
    t.run(1);
    return { ok: x1 < x0 - 0.7 && still && tr.state.on && t.pos(tr).x < x2 - 0.5, x0, x1, x2, x3: t.pos(tr).x, on: tr.state.on };
  } },
  { name: 'carries a marble in the dip behind its chimney', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('toytrain', 0, -0.4);
    t.run(0.3);
    const m = game.add('marble', t.pos(tr).x + 0.15, -0.9);
    t.run(3);
    return { ok: Math.abs(t.pos(m).x - t.pos(tr).x) < 0.4 && t.pos(m).y < -0.5, m: t.pos(m), tr: t.pos(tr) };
  } },
];
