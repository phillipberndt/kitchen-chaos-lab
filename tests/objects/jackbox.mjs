// Jack-in-the-box checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests stably, closed and open', fn: () => {
    const { game } = window.kcl;
    const jackY = (e) => game.worldToLocal(e.parts[0], e.parts[1].body.translation()).y;
    t.reset();
    const a = game.add('jackbox', 0, -0.42), b = game.add('jackbox', 2.5, -0.42);
    t.run(0.5);
    b.state.open = true;
    t.run(3);
    const p = [a, b].map((e) => e.parts.map((q) => ({ ...q.body.translation() })));
    const notes = [a.state.notes, b.state.notes];
    t.run(2);
    let moved = 0;
    [a, b].forEach((e, k) => e.parts.forEach((q, i) => { moved = Math.max(moved, Math.hypot(q.body.translation().x - p[k][i].x, q.body.translation().y - p[k][i].y)); }));
    return { ok: moved < 0.005 && !a.state.open && jackY(a) > 0 && jackY(b) < -0.6 && notes[0] === 0 && a.state.notes === 0 && t.sane() === true, moved, jack: [jackY(a), jackY(b)], notes };
  } },
  { name: 'three taps play the tune, then it pops and throws a marble off the lid', fn: () => {
    const { game } = window.kcl;
    const jackY = (e) => game.worldToLocal(e.parts[0], e.parts[1].body.translation()).y;
    t.reset();
    const jb = game.add('jackbox', 0, -0.42);
    const m = game.add('marble', 0.15, -1.0);
    t.run(1.5);
    const y0 = t.pos(m).y;
    const shut = [];
    for (let k = 0; k < 3; k++) { shut.push(jb.state.open); jb.def.poke(game, jb); t.run(0.6); }
    let minY = y0;
    for (let i = 0; i < 90; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); }
    return { ok: shut.every((o) => !o) && jb.state.open && y0 - minY > 1 && jackY(jb) < -0.6 && t.sane() === true, shut, open: jb.state.open, rise: y0 - minY, jack: jackY(jb) };
  } },
  { name: 'a tap when open pushes the monkey back in and shuts the lid', fn: () => {
    const { game } = window.kcl;
    const jackY = (e) => game.worldToLocal(e.parts[0], e.parts[1].body.translation()).y;
    t.reset();
    const jb = game.add('jackbox', 0, -0.42);
    t.run(0.5);
    jb.state.open = true;
    t.run(1.5);
    jb.def.poke(game, jb);
    t.run(2);
    const lid = jb.parts[2].body.rotation() - jb.parts[0].body.rotation();
    return { ok: !jb.state.open && jackY(jb) > 0 && Math.abs(lid) < 0.1 && t.sane() === true, jack: jackY(jb), lid };
  } },
  { name: 'turning the crank by hand plays notes and pops after a turn and a half', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const jb = game.add('jackbox', 0, -0.42);
    t.run(0.5);
    const knob = jb.parts[4], c = game.localToWorld(jb.parts[0], { x: 0.34, y: 0.06 });
    game.held = knob;
    const notes = [];
    let a = 0;
    for (let i = 0; i < 240 && !jb.state.open; i++) {
      a += 0.06;
      const to = { x: c.x + 0.24 * Math.cos(a), y: c.y + 0.24 * Math.sin(a) }, q = knob.body.translation();
      knob.body.setLinvel({ x: (to.x - q.x) * 30, y: (to.y - q.y) * 30 }, true);
      game.step();
      if (i % 30 === 29) notes.push(jb.state.notes);
    }
    game.held = null;
    return { ok: jb.state.open && a > Math.PI * 2.5 && a < Math.PI * 3.6 && notes[0] > 0 && t.sane() === true, open: jb.state.open, turns: a / Math.PI / 2, notes };
  } },
  { name: 'a fan blowing on it turns the crank until it pops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('fan', 1.6, -0.35);
    const jb = game.add('jackbox', 0, -0.42);
    let notes = 0;
    for (let i = 0; i < 12 * 60 && !jb.state.open; i++) { game.step(); notes = Math.max(notes, jb.state.notes); }
    return { ok: jb.state.open && t.sane() === true, open: jb.state.open, notes };
  } },
  { name: 'a toy car on the lid is thrown up and lands on its wheels', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const jb = game.add('jackbox', 0, -0.42);
    const car = game.add('toycar', 0.05, -1.2);
    t.run(1.5);
    const y0 = t.pos(car).y;
    for (let k = 0; k < 3; k++) { jb.def.poke(game, jb); t.run(0.6); }
    let minY = y0;
    for (let i = 0; i < 60; i++) { game.step(); minY = Math.min(minY, t.pos(car).y); }
    t.run(3);
    const up = Math.cos(car.parts[0].body.rotation());
    return { ok: jb.state.open && y0 - minY > 0.8 && up > 0.9 && t.sane() === true, rise: y0 - minY, up };
  } },
  { name: 'an open box survives a snapshot round trip; the crank plays no notes on load', fn: () => {
    const { game } = window.kcl;
    const jackY = (e) => game.worldToLocal(e.parts[0], e.parts[1].body.translation()).y;
    t.reset();
    const a = game.add('jackbox', 0, -0.42), b = game.add('jackbox', 2.5, -0.42);
    t.run(0.5);
    b.state.open = true;
    a.def.poke(game, a);
    t.run(1.5);
    const notes = a.state.notes;
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(1.5);
    const bs = [...game.entities.values()].filter((e) => e.def.kind === 'jackbox').sort((p, q) => t.pos(p).x - t.pos(q).x);
    return { ok: !bs[0].state.open && bs[0].state.notes === notes && bs[1].state.open && jackY(bs[1]) < -0.6 && jackY(bs[0]) > 0 && t.sane() === true, notes, after: bs[0].state.notes, jack: bs.map(jackY) };
  } },
  { name: 'a candle under it burns it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const jb = game.add('jackbox', 0, -1.6);
    game.addPin({ x: -0.3, y: -1.7 }); game.addPin({ x: 0.3, y: -1.7 });
    game.add('candle', 0, -0.5);
    t.run(15);
    return { ok: !!jb.removed || jb.parts.some((p) => p.burn > 0), removed: !!jb.removed };
  } },
  { name: 'upside down it lies still and plays nothing', fn: () => {
    const { game } = window.kcl;
    const rows = [];
    for (const off of [-0.02, 0.03]) {
      t.reset();
      const jb = game.add('jackbox', 0, -0.62);
      const c = { ...jb.parts[0].body.translation() }, A = Math.PI + off;
      for (const p of jb.parts) {
        const q = p.body.translation(), dx = q.x - c.x, dy = q.y - c.y;
        p.body.setTranslation({ x: c.x + dx * Math.cos(A) - dy * Math.sin(A), y: c.y + dx * Math.sin(A) + dy * Math.cos(A) }, true);
        p.body.setRotation(p.body.rotation() + A, true);
      }
      t.run(3);
      const x0 = t.pos(jb).x, n0 = jb.state.notes;
      t.run(6);
      rows.push({ dx: t.pos(jb).x - x0, notes: jb.state.notes - n0, open: jb.state.open, flipped: Math.cos(jb.parts[0].body.rotation()) < -0.9, asleep: jb.parts[0].body.isSleeping() });
    }
    return { ok: rows.every((r) => r.flipped && Math.abs(r.dx) < 0.02 && r.notes === 0 && !r.open && r.asleep) && t.sane() === true, rows };
  } },
];
