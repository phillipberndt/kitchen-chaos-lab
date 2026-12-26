// Vacuum cleaner: sucks light things to its nozzle, swallows small ones, holds big light ones.
// (Each fn runs in the page on its own, so the setup is repeated as a string.)
const setup = `
  const { game } = window.kcl;
  t.reset();
  const v = game.add('vacuum', 1.5, -0.43, { on: false });
  t.run(0.5);
  v.state.on = true;
  t.run(0.2);
  const mouth = () => game.localToWorld(v.parts[0], { x: -0.86, y: 0.32 });
`;

export const checks = [
  { name: 'stands still at rest, off and running', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const v = game.add('vacuum', 0, -0.43, { on: false });
    t.run(2);
    const p0 = t.pos(v);
    t.run(2);
    const p1 = t.pos(v);
    v.state.on = true;
    t.run(1);
    const p2 = t.pos(v);
    t.run(3);
    const p3 = t.pos(v), a = v.parts[0].body.rotation(), w = v.parts[0].body.linvel();
    const ok = Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && Math.hypot(p3.x - p2.x, p3.y - p2.y) < 0.01 && Math.abs(a) < 0.03 && Math.hypot(w.x, w.y) < 0.02;
    return { ok: ok && t.sane() === true, p0, p1, p2, p3, a };
  } },
  { name: 'swallows popcorn, shards and a crumpled paper ball; leaves a marble', fn: new Function(`${setup}
    const small = [game.add('popcorn', -0.4, -0.12), game.add('popcorn', -1.4, -0.12),
      game.add('shard', -0.8, -0.1), game.add('paper', -1.8, -0.2, { crumpled: true })];
    const m = game.add('marble', -2.3, -0.2);
    t.run(3);
    const left = small.filter((e) => !e.removed).map((e) => e.def.kind);
    return { ok: left.length === 0 && !m.removed && Math.abs(t.pos(m).x + 2.3) < 0.1 && v.state.swallowed === 4, left, marble: t.pos(m), n: v.state.swallowed };
  `) },
  { name: 'sand lying at its nozzle goes in; sand further off stays', fn: new Function(`${setup}
    const f = game.fluid, m = mouth();
    for (let i = 0; i < 24; i++) f.emit(1, m.x - 0.3 + (i % 6) * 0.05, -0.03 - Math.floor(i / 6) * 0.05, 0, 0);
    for (let i = 0; i < 24; i++) f.emit(1, -2 + (i % 6) * 0.05, -0.03 - Math.floor(i / 6) * 0.05, 0, 0);
    t.run(1);
    const near = f.near(1, m.x - 0.17, -0.1, 0.4), far = f.near(1, -1.88, -0.1, 0.4);
    return { ok: near === 0 && far === 24, near, far };
  `) },
  { name: 'holds a balloon stuck to its nozzle; switched off (tap) it lets go and sucks nothing', fn: new Function(`${setup}
    const b = game.add('balloon', 0.2, -1.6);
    t.run(3);
    const m = mouth(), bp = game.localToWorld(b.parts[0], { x: 0, y: -0.2 });
    const held = Math.hypot(bp.x - m.x, bp.y - m.y) < 0.6 && v.rt.blocked;
    const x0 = bp.x;
    v.def.poke(game, v, v.parts[0], t.pos(v));
    const pc = game.add('popcorn', -0.3, -0.12);
    t.run(2);
    return { ok: held && !b.removed && !v.rt.blocked && !pc.removed && v.state.on === false, held, bp, m, blocked: v.rt.blocked };
  `) },
  { name: 'a sheet of paper sticks flat on the nozzle and blocks it; a tap by the mouth crumples it, it is slurped and the popcorn follows', fn: new Function(`${setup}
    const p = game.add('paper', 0.1, -1.0);
    t.run(2);
    const stuck = v.rt.blocked && !p.removed;
    const pc = game.add('popcorn', -0.6, -0.12);
    t.run(1.5);
    const blockedPc = !pc.removed;
    const on = v.state.on;
    v.def.poke(game, v, v.parts[0], { x: mouth().x - 0.1, y: mouth().y - 0.15 });
    t.run(2);
    return { ok: on && v.state.on && stuck && blockedPc && p.removed && pc.removed, stuck, blockedPc, paper: p.removed, popcorn: pc.removed };
  `) },
  { name: 'drawings, string and rubber bands are left alone; a pin or a domino stuck on the mouth is coughed out', fn: () => {
    const { game, makeStroke } = window.kcl;
    const out = {};
    for (const k of ['bowlingpin', 'domino', 'string', 'rubberband', 'stroke']) {
      t.reset();
      const v = game.add('vacuum', 1.5, -0.43, { on: false });
      t.run(0.5);
      v.state.on = true;
      t.run(0.2);
      if (k === 'stroke') makeStroke(game, [{ x: -0.6, y: -0.3 }, { x: 0.1, y: -0.3 }]);
      else if (k === 'bowlingpin') game.add(k, -0.3, -0.12).parts[0].body.setRotation(Math.PI / 2, true);
      else game.add(k, k === 'string' ? -2 : -0.3, -0.3);
      t.run(3.5);
      const m = game.localToWorld(v.parts[0], { x: -0.86, y: 0.32 }), pc = game.add('popcorn', m.x - 0.4, m.y - 0.5);
      t.run(2.5);
      out[k] = !v.rt.blocked && !!pc.removed;
    }
    return { ok: Object.values(out).every(Boolean), out };
  } },
  { name: 'a lit match it swallows makes the bag smoulder and smoke', fn: new Function(`${setup}
    const m = game.add('match', -0.4, -0.06);
    m.state.lit = true;
    t.run(1);
    const sm = v.state.smoulder;
    t.run(4);
    return { ok: m.removed && sm > 0 && v.state.smoulder <= 0, sm, after: v.state.smoulder };
  `) },
  { name: 'still sucks after a snapshot restore', fn: new Function(`${setup}
    const snap = game.save();
    game.load(snap);
    t.run(0.3);
    const pc = game.add('popcorn', -0.4, -0.12);
    t.run(2);
    const vv = [...game.entities.values()].find((e) => e.def.kind === 'vacuum');
    return { ok: pc.removed && vv.state.on && vv.state.swallowed === 1, on: vv.state.on };
  `) },
];
