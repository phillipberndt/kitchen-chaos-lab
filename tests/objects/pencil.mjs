// Pencil. Lying along: point at local +x, eraser at -x. End-on: state.end, a hexagon. Each fn runs in the page.
export const checks = [
  { name: 'lying on the floor, a tap rolls it off away from the finger, slowly, and it soon stops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('pencil', 0, -0.13);
    t.run(0.5);
    p.def.poke(game, p, p.parts[0], { x: -0.5, y: -0.13 });
    let vmax = 0;
    for (let i = 0; i < 240; i++) { game.step(); vmax = Math.max(vmax, Math.abs(p.parts[0].body.linvel().x)); }
    const x = t.pos(p).x, v = Math.abs(p.parts[0].body.linvel().x);
    return { ok: x > 0.8 && x < 3 && vmax < 2.5 && v < 0.01 && t.sane() === true, x, vmax, v };
  } },
  { name: 'let go above a ramp it lies down along it point downhill, rolls down at a slow pace and its point pops a balloon at the foot', fn: () => {
    const { game, makeStroke } = window.kcl;
    const r = {};
    for (const s of [1, -1]) {
      t.reset();
      makeStroke(game, [{ x: -3 * s, y: -2 }, { x: 0, y: -0.4 }]);
      const p = game.add('pencil', -2.3 * s, -2.2);
      game.refresh();
      p.def.released(game, p);
      const tipX = game.localToWorld(p.parts[0], { x: 0.78, y: 0 }).x - t.pos(p).x;
      const b = game.add('balloon', 1.2 * s, -0.4);
      let vmax = 0;
      // Its pace once it has landed on the ramp.
      for (let i = 0; i < 300; i++) { game.step(); const v = p.parts[0].body.linvel(); if (i > 30) vmax = Math.max(vmax, Math.hypot(v.x, v.y)); }
      r[s] = { downhill: tipX * s > 0.5, popped: !!b.removed, vmax };
    }
    return { ok: [1, -1].every((s) => r[s].downhill && r[s].popped && r[s].vmax < 3) && t.sane() === true, r };
  } },
  { name: 'only its point is sharp: a balloon against its side or eraser stays whole', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('pencil', 0, -0.13);
    const a = game.add('balloon', -1.05, -0.4), b = game.add('balloon', 0, -0.9);
    t.run(2);
    return { ok: !a.removed && !b.removed && t.sane() === true, a: !a.removed, b: !b.removed };
  } },
  { name: 'its point pops soap bubbles and cracks an egg', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('bubblewand', -2, -0.55);
    const p = game.add('pencil', 0, -1.5);
    p.parts[0].body.setGravityScale(0, true);
    t.run(0.1);
    const tip = game.localToWorld(p.parts[0], { x: 0.78, y: 0 }), side = game.localToWorld(p.parts[0], { x: -0.3, y: -0.15 });
    const bubble = (at) => ({ x: at.x, y: at.y, vx: 0, vy: 0, r: 0.1, age: 1, life: 99, rest: true, pop: 0, s: { destroy() {}, position: { set() {} } } });
    const atTip = bubble({ x: tip.x + 0.1, y: tip.y }), atSide = bubble(side);
    w.rt.bubbles.push(atTip);
    game.step();
    const popped = atTip.pop > 0 || atTip.gone;
    t.reset();
    const q = game.add('pencil', 0, -0.13);
    const egg = game.add('egg', 1.05, -0.25);
    t.run(0.5);
    q.def.poke(game, q, q.parts[0], { x: -0.5, y: -0.13 });
    t.run(1.5);
    void atSide;
    return { ok: popped && egg.state.broken === true && t.sane() === true, popped, broken: egg.state.broken };
  } },
  { name: 'stood on its point it topples the way it leans; on its eraser it stands, and a tap topples it onto the next one like dominoes', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('pencil', 0, -0.81); a.parts[0].body.setRotation(Math.PI / 2 - 0.05, true);
    const b = game.add('pencil', 4, -0.81); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(2);
    const fellA = Math.abs(Math.sin(a.parts[0].body.rotation())) < 0.3 && t.pos(a).x < -0.5 /* its top leant left */, fellB = Math.abs(Math.sin(b.parts[0].body.rotation())) < 0.3;
    t.reset();
    const row = [0, 1.1, 2.2].map((x) => { const c = game.add('pencil', x, -0.81); c.parts[0].body.setRotation(-Math.PI / 2, true); return c; });
    t.run(2);
    const stood = row.every((c) => Math.abs(c.parts[0].body.rotation() + Math.PI / 2) < 0.05);
    row[0].def.poke(game, row[0], row[0].parts[0], { x: -0.1, y: -1.2 });
    t.run(3);
    const down = row.map((c) => Math.abs(Math.sin(c.parts[0].body.rotation())) < 0.5);
    return { ok: fellA && fellB && stood && down.every(Boolean) && t.sane() === true, fellA, fellB, stood, down };
  } },
  { name: 'end-on it is a hexagon: a tap rolls it a little, it rolls down a ramp face by face', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const p = game.add('pencil', 0, -0.13, { end: true });
    t.run(0.5);
    p.def.poke(game, p, p.parts[0], { x: -0.3, y: -0.1 });
    t.run(3);
    const x = t.pos(p).x;
    t.reset();
    makeStroke(game, [{ x: -3, y: -1.6 }, { x: 0, y: -0.2 }]);
    const q = game.add('pencil', -2.5, -1.7, { end: true });
    let wmax = 0;
    for (let i = 0; i < 240; i++) { game.step(); wmax = Math.max(wmax, Math.abs(q.parts[0].body.angvel())); }
    return { ok: x > 0.15 && x < 2 && t.pos(q).x > 0 && wmax <= 14.01 && t.sane() === true, x, rolled: t.pos(q).x, wmax };
  } },
  { name: 'a tap while building turns it lying -> end-on -> standing on its eraser -> lying, resting on the floor each time', fn: () => {
    const { game } = window.kcl;
    t.reset();
    window.kcl.stop(); game.clear(); game.building = true;
    const p = game.add('pencil', 0, -0.13);
    const seen = [];
    for (let i = 0; i < 3; i++) {
      p.def.buildPoke(game, p, p.parts[0], t.pos(p));
      const b = p.parts[0].body;
      seen.push({ end: !!p.state.end, a: +b.rotation().toFixed(2), y: +b.translation().y.toFixed(2) });
    }
    const ok = seen[0].end && Math.abs(seen[0].y + 0.12) < 0.03 && !seen[1].end && Math.abs(seen[1].a + 1.57) < 0.02 && Math.abs(seen[1].y + 0.8) < 0.03
      && !seen[2].end && Math.abs(seen[2].a) < 0.02 && Math.abs(seen[2].y + 0.12) < 0.03;
    return { ok, seen };
  } },
  { name: 'built standing on its point, it falls over as the machine starts', fn: () => {
    const { game } = window.kcl;
    t.reset();
    window.kcl.stop(); game.clear(); game.building = true;
    const p0 = game.add('pencil', 0, -0.81);
    p0.parts[0].body.setRotation(Math.PI / 2, true);
    window.kcl.play();
    game.paused = true;
    const p = game.entities.get(p0.id);
    t.run(2);
    return { ok: Math.abs(Math.sin(p.parts[0].body.rotation())) < 0.3 && t.sane() === true, a: p.parts[0].body.rotation() };
  } },
  { name: 'it burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const p = game.add('pencil', 0, -1.4);
    p.parts[0].body.setGravityScale(0, true);
    t.run(6);
    return { ok: p.parts[0].burn > 0 || !!p.removed, burn: p.parts[0].burn, gone: !!p.removed };
  } },
  { name: 'running: let go tilted steeply above a ramp, it still lies down along it point downhill', fn: () => {
    const { game, makeStroke } = window.kcl;
    const r = {};
    for (const a of [0.9, 2.4, -2.4]) {
      t.reset();
      makeStroke(game, [{ x: -3, y: -2.2 }, { x: 0, y: -0.25 }]);
      const p = game.add('pencil', -1.8, -2.6);
      p.parts[0].body.setRotation(a, true);
      game.refresh();
      game.held = p.parts[0]; game.step(); game.held = null;
      t.run(0.3);
      r[a] = game.localToWorld(p.parts[0], { x: 0.78, y: 0 }).x - t.pos(p).x;
    }
    return { ok: Object.values(r).every((dx) => dx > 0.5) && t.sane() === true, r };
  } },
];
