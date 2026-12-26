// Mousetrap checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'rests stably, set and sprung', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const a = trapAt(0), b = trapAt(2);
    b.def.poke(game, b);
    t.run(3);
    const p = [t.pos(a, 1), t.pos(b, 1)];
    t.run(2);
    const moved = Math.max(Math.hypot(t.pos(a, 1).x - p[0].x, t.pos(a, 1).y - p[0].y), Math.hypot(t.pos(b, 1).x - p[1].x, t.pos(b, 1).y - p[1].y));
    return { ok: a.state.set && !b.state.set && moved < 0.005 && settled(a) && settled(b) && barAngle(a) > 1.4 && barAngle(b) < -1.4, moved, a: barAngle(a), b: barAngle(b) };
  } },
  { name: 'something dropped on the pad snaps it', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const trap = trapAt(0);
    t.run(0.5);
    game.add('domino', -0.41, -0.6).parts[0].body.setRotation(Math.PI / 2, true);
    t.run(1.5);
    // The domino lying on the pad props the bar up a little.
    return { ok: !trap.state.set && barAngle(trap) < -0.5 && t.sane() === true, set: trap.state.set, angle: barAngle(trap) };
  } },
  { name: 'tap snaps it and flings a marble off the bar; tap again sets it', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const trap = trapAt(0);
    const m = game.add('marble', 0.4, -0.4);
    t.run(1);
    const y0 = t.pos(m).y;
    trap.def.poke(game, trap);
    let minY = y0, maxDx = 0;
    for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); maxDx = Math.max(maxDx, -t.pos(m).x); }
    t.run(3);
    trap.def.poke(game, trap);
    t.run(1.5);
    return { ok: y0 - minY > 1 && maxDx > 0.5 && trap.state.set && barAngle(trap) > 1.4 && t.sane() === true, rise: y0 - minY, left: maxDx, set: trap.state.set };
  } },
  { name: 'snapping on an egg on the pad cracks it', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const trap = trapAt(0);
    t.run(0.5);
    const egg = game.add('egg', -0.41, -0.45);
    t.run(1.5);
    return { ok: !trap.state.set && egg.state.broken && t.sane() === true, set: trap.state.set, broken: egg.state.broken };
  } },
  { name: 'with the splat still on the pad it can be set again, and a tap snaps it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const trap = game.add('mousetrap', 0, -0.08);
    t.run(0.5);
    const egg = game.add('egg', -0.41, -0.5);
    t.run(1.5);
    const glued = egg.state.glue.filter((g) => g.other === trap.id).length;
    trap.def.poke(game, trap);
    t.run(2);
    const set = trap.state.set;
    trap.def.poke(game, trap);
    t.run(0.5);
    return { ok: egg.state.broken && glued === 1 && set && !trap.state.set, broken: egg.state.broken, glued, set };
  } },
  { name: 'catapults an egg that splats where it lands', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const trap = trapAt(0);
    const egg = game.add('egg', 0.4, -0.45);
    t.run(1);
    const whole = !egg.state.broken;
    trap.def.poke(game, trap);
    let flew = false;
    for (let i = 0; i < 60; i++) { game.step(); if (t.pos(egg).y < -1.2 && !egg.state.broken) flew = true; }
    t.run(3);
    return { ok: whole && flew && egg.state.broken && t.sane() === true, whole, flew, broken: egg.state.broken, at: t.pos(egg) };
  } },
  { name: 'the bar cuts a string lying across the trap', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const trap = trapAt(0);
    // A clothesline sagging just above the trap, through the bar's arc.
    const s = game.add('string', 0, -0.45);
    game.addPin(t.pos(s, 0)); game.addPin(t.pos(s, 15));
    t.run(1);
    trap.def.poke(game, trap);
    t.run(0.5);
    return { ok: s.parts.some((p) => p.removed) && t.sane() === true, removed: s.parts.filter((p) => p.removed).length };
  } },
  { name: 'a candle burns it', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const trap = game.add('mousetrap', 0, -1.1);
    game.addPin({ x: -0.5, y: -1.1 }); game.addPin({ x: 0.5, y: -1.1 });
    game.add('candle', 0, -0.5);
    t.run(12);
    return { ok: !!trap.removed || trap.parts[0].burn > 0, removed: !!trap.removed, T: trap.parts[0].T };
  } },
  { name: 'a sprung trap survives a snapshot round trip', fn: () => {
    const trapAt = (x) => window.kcl.game.add('mousetrap', x, -0.08);
    const settled = (e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01;
    const barAngle = (e) => { const d = e.parts[1].body.rotation() - e.parts[0].body.rotation(); return Math.atan2(Math.sin(d), Math.cos(d)); };
    const { game } = window.kcl;
    t.reset();
    const a = trapAt(0), b = trapAt(2);
    b.def.poke(game, b);
    t.run(1.5);
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(1.5);
    const traps = [...game.entities.values()].filter((e) => e.def.kind === 'mousetrap').sort((p, q) => t.pos(p).x - t.pos(q).x);
    return { ok: traps[0].state.set && !traps[1].state.set && barAngle(traps[0]) > 1.4 && barAngle(traps[1]) < -1.4 && t.sane() === true, angles: traps.map(barAngle) };
  } },
  { name: 'a splat stuck on the sprung bar: setting it gives up instead of pushing forever', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const trap = game.add('mousetrap', 0, -0.08);
    t.run(0.5);
    trap.def.poke(game, trap);
    t.run(1);
    const egg = game.add('egg', -0.35, -1.5);
    t.run(2);
    trap.def.poke(game, trap);
    const arming = trap.state.arming;
    t.run(2);
    return { ok: egg.state.broken && arming && !trap.state.arming && !trap.state.set && t.sane() === true, broken: egg.state.broken, arming, still: trap.state.arming, set: trap.state.set };
  } },
];
