// Toy rocket checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests without jitter standing and lying, unlit at room temperature', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('rocket', 0, -0.52);
    const b = game.add('rocket', 2, -0.3); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(3);
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    return { ok: moved < 0.003 && !a.state.lit && !b.state.lit && Math.abs(a.parts[0].body.rotation()) < 0.01 && t.sane() === true, moved };
  } },
  { name: 'a lit match at the fuse lights it; it fizzes, then flies up along its nose and tumbles back down', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('rocket', 0, -0.52);
    t.run(0.5);
    const tip = game.localToWorld(r.parts[0], { x: 0.3, y: 0.47 });
    const m = game.add('match', tip.x - 0.3, tip.y - 0.15, { lit: true }); m.parts[0].body.setGravityScale(0, true);
    let lit = null, off = null, minY = 0, maxX = 0, maxUp = 0;
    for (let i = 0; i < 6 * 60; i++) {
      game.step();
      if (lit === null && r.state.lit) lit = i / 60;
      if (off === null && t.pos(r).y < -1) off = i / 60;
      minY = Math.min(minY, t.pos(r).y); maxX = Math.max(maxX, Math.abs(t.pos(r).x));
      maxUp = Math.max(maxUp, -r.parts[0].body.linvel().y);
    }
    return { ok: lit !== null && lit < 0.3 && off > 0.7 && minY < -6 && maxX < 2 && maxUp < 7.5 && r.state.fuel <= 0 && t.pos(r).y > -0.6 && t.sane() === true, lit, off, minY, maxX, maxUp };
  } },
  { name: 'lying on the floor it shoots off along the floor, capped, and stays in the room', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('rocket', 0, -0.3, { lit: true }); r.parts[0].body.setRotation(Math.PI / 2, true);
    let maxV = 0;
    for (let i = 0; i < 5 * 60; i++) { game.step(); const v = r.parts[0].body.linvel(); maxV = Math.max(maxV, Math.abs(v.x)); }
    const x = t.pos(r).x;
    return { ok: x > 6 && x < 20 && maxV < 7.5 && t.sane() === true, x, maxV };
  } },
  { name: 'let go above a candle it drops onto the flame, lights and takes off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5);
    const r = game.add('rocket', 0.6, -3);
    r.rt.wasHeld = true; // as if the player just let go
    let lit = null, minY = 0;
    for (let i = 0; i < 5 * 60; i++) { game.step(); if (lit === null && r.state.lit) lit = i / 60; minY = Math.min(minY, t.pos(r).y); }
    return { ok: lit !== null && lit < 1 && minY < -6 && !c.removed && t.sane() === true, lit, minY };
  } },
  { name: 'its exhaust lights dynamite it flies past', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('dynamite', 2.5, -0.15);
    const r = game.add('rocket', 0, -0.6, { lit: true, fuse: 0 }); r.parts[0].body.setRotation(Math.PI / 2, true);
    r.parts[0].body.setGravityScale(0, true);
    let lit = null;
    for (let i = 0; i < 120; i++) { game.step(); if (lit === null && d.state.lit) lit = i / 60; }
    return { ok: lit !== null, lit };
  } },
  { name: 'its nose pops a balloon it flies into', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('balloon', 0, -4); b.parts[0].body.setGravityScale(0, true);
    game.add('rocket', 0, -0.52, { lit: true, fuse: 0.05 });
    t.run(2);
    return { ok: !!b.removed };
  } },
  { name: 'dropped into a running toaster it goes in nose up, lights and launches out of the slot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    const r = game.add('rocket', 0.2, -2.2);
    t.run(0.1);
    const took = toaster.def.catchRelease(game, toaster, r);
    t.run(1);
    const inSlot = game.inSensor(toaster.rt.slot).some((i) => i.entity === r);
    toaster.def.poke(game, toaster);
    let lit = null, minY = 0;
    for (let i = 0; i < 8 * 60; i++) { game.step(); if (lit === null && r.state.lit) lit = i / 60; minY = Math.min(minY, t.pos(r).y); }
    return { ok: took && inSlot && lit !== null && minY < -6 && t.sane() === true, took, inSlot, lit, minY };
  } },
  { name: 'a tap pinches out the fuse; ice on the fuse puts it out; one put out mid-flight relights from fire at its tail', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('rocket', 0, -0.52, { lit: true });
    t.run(0.3);
    r.def.poke(game, r, r.parts[0], t.pos(r));
    t.run(2);
    const pinched = !r.state.lit && t.pos(r).y > -0.6 && r.state.fuel > 1.4;
    t.reset();
    const q = game.add('rocket', 0, -0.52, { lit: true });
    t.run(0.1);
    const at = game.localToWorld(q.parts[0], { x: 0.25, y: 0.3 });
    game.add('ice', at.x + 0.1, at.y - 0.4);
    t.run(0.6);
    const iced = !q.state.lit && t.pos(q).y > -0.6;
    t.reset();
    const f = game.add('rocket', 0, -0.52, { fuse: 0, fuel: 0.8 }); // put out in flight: no fuse left, some fuel
    t.run(0.5);
    const tail = game.localToWorld(f.parts[0], { x: 0, y: 0.47 });
    const m = game.add('match', tail.x - 0.6, tail.y - 0.1, { lit: true }); m.parts[0].body.setGravityScale(0, true);
    t.run(1);
    return { ok: pinched && iced && t.pos(f).y < -2, pinched, iced, relit: t.pos(f).y };
  } },
  { name: 'a lit rocket survives a snapshot round trip and still takes off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('rocket', 0, -0.52, { lit: true });
    t.run(0.5);
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const r = [...game.entities.values()].find((e) => e.def.kind === 'rocket');
    const f = r.state.fuse;
    t.run(f + 0.5);
    return { ok: r.state.lit && f > 0.2 && t.pos(r).y < -2, f, y: t.pos(r).y };
  } },
  { name: 'a spent rocket burns in a fire', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('rocket', 0, -0.3, { fuel: 0, fuse: 0 }); r.parts[0].body.setRotation(Math.PI / 2, true);
    const m = game.add('match', -0.36, -0.4, { lit: true }); m.parts[0].body.setGravityScale(0, true);
    t.run(5);
    return { ok: (r.parts[0].burn > 0 || !!r.removed) && !r.state.lit, T: r.parts[0].T };
  } },
];
