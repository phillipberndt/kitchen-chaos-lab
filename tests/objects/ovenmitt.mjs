// Oven mitt checks: soft landing pad, heat does not pass through it, it burns only slowly, the pan handle guide.
export const checks = [
  { name: 'rests flat and still', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('ovenmitt', 0, -0.23);
    t.run(1);
    const p = t.pos(m);
    t.run(2);
    return { ok: Math.hypot(t.pos(m).x - p.x, t.pos(m).y - p.y) < 0.002 && Math.abs(m.parts[0].body.rotation()) < 0.01 && t.sane() === true, p };
  } },
  { name: 'an egg, a teacup and a light bulb dropped on it stay whole; the egg on the floor cracks', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const kind of ['egg', 'teacup', 'bulb']) {
      t.reset();
      game.add('ovenmitt', 0, -0.23);
      const o = game.add(kind, 0.25, -3);
      t.run(2);
      out[kind] = !o.removed && !o.state.broken;
    }
    t.reset();
    const egg = game.add('egg', 0.25, -3);
    t.run(2);
    out.floor = !!egg.state.broken;
    return { ok: out.egg && out.teacup && out.bulb && out.floor, ...out };
  } },
  { name: 'laid over a running toaster, paper on it stays cold; without it the paper burns', fn: () => {
    const { game } = window.kcl;
    const run = (mitt) => {
      t.reset();
      const ts = game.add('toaster', 0, -0.56);
      t.run(0.5);
      ts.def.poke(game, ts, ts.parts[0], t.pos(ts));
      t.run(0.3);
      let m = null;
      if (mitt) { m = game.add('ovenmitt', 0, -1.4); t.run(1); }
      const p = game.add('paper', 0.1, mitt ? -1.9 : -1.4);
      t.run(5);
      return { paper: !!p.removed, T: Math.round(p.parts[0]?.T ?? 0), mitt: m && (m.removed || m.parts[0].burn > 0), mittT: m && Math.round(m.parts[0].T) };
    };
    const with_ = run(true), without = run(false);
    return { ok: !with_.paper && with_.T < 40 && !with_.mitt && without.paper, with_, without };
  } },
  { name: 'a burning domino lying on it does not light it; a candle flame under it does, after a while, and paper on it stays cold', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('ovenmitt', 0, -0.23);
    t.run(0.5);
    const p = game.add('domino', 0.25, -0.45);
    p.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(0.5);
    p.parts[0].T = 400;
    t.run(7);
    const fromPaper = m.parts[0].burn > 0 || m.removed, dominoBurnt = p.removed;
    // Tacked over a lit candle: the candle's flame lights it, after a while; paper on it stays cold till then.
    t.reset();
    const m2 = game.add('ovenmitt', 0, -1.3);
    game.addPin({ x: -0.4, y: -1.22 }); game.addPin({ x: 0.45, y: -1.22 });
    game.add('candle', 0.3, -0.5);
    const top = game.add('paper', 0.2, -1.5);
    let at = null;
    for (let i = 0; i < 15 * 60 && at === null; i++) { game.step(); if (m2.parts[0].burn > 0) at = i / 60; }
    const cold = !top.removed && top.parts[0].T < 60;
    return { ok: dominoBurnt && !fromPaper && at !== null && at > 1.5 && cold, dominoBurnt, fromPaper, litAfter: at, cold };
  } },
  { name: 'a balloon over a lit candle rises; over a mitt laid on the candle it stays put', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const mitt of [false, true]) {
      t.reset();
      game.add('candle', 0, -0.4);
      if (mitt) game.add('ovenmitt', 0, -1);
      const b = game.add('balloon', 0.2, mitt ? -1.45 : -1.3);
      t.run(0.3);
      const y0 = t.pos(b).y;
      t.run(2);
      out[mitt ? 'mitt' : 'bare'] = b.removed ? 'popped' : +(y0 - t.pos(b).y).toFixed(2);
    }
    return { ok: (out.bare === 'popped' || out.bare > 1) && out.mitt !== 'popped' && out.mitt < 0.2, ...out };
  } },
  { name: 'something let go above it comes down in it', fn: () => {
    const { game, assistRelease } = window.kcl;
    t.reset();
    const m = game.add('ovenmitt', 0, -0.23);
    t.run(0.5);
    const b = game.add('marble', 0.8, -2.2);
    assistRelease(game, b, b.parts[0]);
    t.run(1.5);
    const x = t.pos(b).x;
    return { ok: Math.abs(x - 0.26) < 0.3 && t.pos(b).y < -0.4, x, y: t.pos(b).y };
  } },
  { name: 'let go at a frying pan handle it slips on; a book landing on it flips the pan; picking it up pulls it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pan = game.add('pan', 0, -0.1);
    const egg = game.add('egg', 0, -0.4, { boiled: true });
    t.run(1);
    const m = game.add('ovenmitt', 1.2, -0.9);
    m.def.released(game, m);
    t.run(1);
    const on = m.state.pan === pan.id, rel = game.worldToLocal(pan.parts[0], t.pos(m));
    game.add('book', 1.35, -1.6);
    let up = 0;
    const y0 = t.pos(egg).y;
    for (let i = 0; i < 60; i++) { game.step(); up = Math.max(up, y0 - egg.parts[0].body.translation().y); }
    m.def.grabbed(game, m, m.parts[0]);
    return { ok: on && Math.abs(rel.x - 1.29) < 0.15 && up > 0.5 && m.state.pan === null, on, rel, up };
  } },
  { name: 'building: dragged by a finger to a pan handle it slips on, the pan carries it, and it is still on after play and stop', fn: async () => {
    const { game, input, play, stop } = window.kcl;
    t.reset(); stop(); game.clear(); game.paused = false; game.building = true;
    const pan = game.add('pan', 0, -0.1), m = game.add('ovenmitt', -2.5, -0.23);
    game.refresh();
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    const drag = async (from, to) => {
      ev('pointerdown', scr(from.x, from.y)); await wait();
      for (let i = 1; i <= 10; i++) { ev('pointermove', scr(from.x + (to.x - from.x) * i / 10, from.y + (to.y - from.y) * i / 10)); await wait(); }
      ev('pointerup', scr(to.x, to.y)); await wait();
    };
    await drag({ x: -2.3, y: -0.2 }, { x: 1.2, y: -0.9 });
    const on = m.state.pan === pan.id;
    // The pan dragged by its bowl takes the mitt along.
    await drag({ x: 0, y: -0.2 }, { x: -1.5, y: -0.2 });
    const along = game.worldToLocal(pan.parts[0], t.pos(m));
    play(); game.paused = true;
    t.run(1);
    stop(); game.paused = true;
    const [m2] = [...game.entities.values()].filter((e) => e.def.kind === 'ovenmitt');
    const still = m2.state.pan !== null && !!m2.rt.weld;
    game.building = false;
    return { ok: on && Math.abs(along.x - 1.29) < 0.15 && still, on, along, still };
  } },
  { name: 'building: an egg dragged above it and let go lands in it', fn: async () => {
    const { game, input, stop } = window.kcl;
    t.reset(); stop(); game.clear(); game.paused = false; game.building = true;
    const m = game.add('ovenmitt', 0, -0.23), egg = game.add('egg', -2, -0.26);
    game.refresh();
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    ev('pointerdown', scr(-2, -0.26)); await wait();
    for (let i = 1; i <= 10; i++) { ev('pointermove', scr(-2 + 2.7 * i / 10, -0.26 - 1.8 * i / 10)); await wait(); }
    ev('pointerup', scr(0.7, -2.06)); await wait();
    const l = game.worldToLocal(m.parts[0], t.pos(egg));
    game.building = false;
    return { ok: Math.abs(l.x - 0.26) < 0.1 && l.y < -0.2 && l.y > -0.5 && !egg.state.broken, l };
  } },
];
