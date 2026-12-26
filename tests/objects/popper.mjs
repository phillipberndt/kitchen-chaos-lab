// Party popper checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests stably and stays unspent', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('popper', 0, -0.3);
    game.add('popper', 1.5, -1.5).parts.forEach((q) => q.body.setRotation(0.7, true));
    t.run(3);
    const a = p.parts.map((q) => ({ ...q.body.translation() }));
    t.run(2);
    const moved = Math.max(...p.parts.map((q, i) => Math.hypot(q.body.translation().x - a[i].x, q.body.translation().y - a[i].y)));
    const spent = [...game.entities.values()].filter((e) => e.state.spent).length;
    return { ok: moved < 0.005 && spent === 0 && t.sane() === true, moved, spent };
  } },
  { name: 'a finger holding the ring does nothing, pulling it away fires it once', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('popper', 0, -0.2);
    t.run(1);
    const tab = p.parts[8];
    game.held = tab;
    // Just holding the ring does nothing; pulling it away does.
    for (let i = 0; i < 60; i++) { tab.body.setLinvel({ x: 0, y: 0 }, true); game.step(); }
    const slack = !p.state.spent;
    for (let i = 0; i < 90 && !p.state.spent; i++) { tab.body.setLinvel({ x: -3, y: 0 }, true); game.step(); }
    game.held = null;
    const spent = p.state.spent, burst = p.state.burst > 0;
    t.run(1);
    // A spent popper does nothing more: a tap is just a nudge.
    const again = p.def.poke(game, p, p.parts[0], t.pos(p));
    return { ok: slack && spent && burst && again === false && t.sane() === true, slack, spent, burst, again };
  } },
  { name: 'a finger lifting the ring a little does not fire it; pulling it well past the string does', fn: () => {
    const { game, RAPIER } = window.kcl;
    t.reset();
    const p = game.add('popper', 0, -0.2);
    t.run(1);
    const tab = p.parts[8], at = { ...tab.body.translation() };
    // A finger like the one input.ts makes: a kinematic body on a spring.
    const cursor = game.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y));
    const m = Math.max(tab.body.mass(), 0.05);
    const j = game.world.createImpulseJoint(RAPIER.JointData.spring(0, 600 * m, 40 * m, { x: 0, y: 0 }, { x: 0, y: 0 }), cursor, tab.body, true);
    j.setContactsEnabled(false);
    game.held = tab;
    const move = (dx, dy, secs) => { const n = Math.round(secs * 60), c = { ...cursor.translation() }; for (let i = 1; i <= n && !p.state.spent; i++) { cursor.setNextKinematicTranslation({ x: c.x + dx * i / n, y: c.y + dy * i / n }); game.step(); } };
    move(-0.1, -0.6, 0.7); // lifting it up at about 1 unit/s (the string runs off to the left)
    move(0, 0, 0.5);
    const lifted = !p.state.spent;
    move(-1.5, 0, 1.2);
    const spent = p.state.spent;
    game.held = null;
    game.world.removeImpulseJoint(j, true);
    game.world.removeRigidBody(cursor);
    return { ok: lifted && spent && t.sane() === true, lifted, spent };
  } },
  { name: 'the confetti blows out a candle and knocks a domino over, but pops no balloon', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('popper', 0, -0.2);
    const c = game.add('candle', 2.2, -0.5);
    const d = game.add('domino', 1.2, -0.4);
    const b = game.add('balloon', 0.9, -0.55);
    t.run(1);
    const b0 = t.pos(b).x;
    p.def.poke(game, p);
    t.run(2);
    const tipped = Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.8;
    return { ok: !c.state.lit && tipped && !b.removed && t.pos(b).x - b0 > 0.3 && t.sane() === true, lit: c.state.lit, tipped, balloon: !b.removed && t.pos(b).x - b0 };
  } },
  { name: 'a candle under its string sets it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', -0.8, -0.5);
    const p = game.add('popper', 0, -1.2);
    game.addPin({ x: 0, y: -1.2 });
    t.run(5);
    return { ok: p.state.spent, spent: p.state.spent };
  } },
  { name: 'lying on a running toaster it goes off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const ts = game.add('toaster', 0, -0.56);
    t.run(0.5);
    ts.def.poke(game, ts);
    const p = game.add('popper', 0.3, -1.4);
    for (let i = 0; i < 360 && !p.state.spent; i++) game.step();
    return { ok: p.state.spent && t.sane() === true, spent: p.state.spent };
  } },
  { name: 'a stretched rubber band hooked on the ring pulls it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('popper', 0, -0.2);
    const band = game.add('rubberband', -2.5, -0.3);
    t.run(0.5);
    game.addPin(t.pos(band, 0));
    band.parts[1].body.setTranslation(t.pos(p, 8), true);
    band.state.ends[1] = { e: p.id, part: 8, lx: 0, ly: 0 };
    band.def.restoreLinks(game, band);
    for (let i = 0; i < 120 && !p.state.spent; i++) game.step();
    return { ok: p.state.spent && t.sane() === true, spent: p.state.spent };
  } },
  { name: 'a mousetrap snapping on its string sets it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const trap = game.add('mousetrap', -1.4, -0.08);
    t.run(0.5);
    const p = game.add('popper', 0.4, -0.25);
    t.run(1);
    const before = p.state.spent;
    trap.def.poke(game, trap);
    for (let i = 0; i < 40 && !p.state.spent; i++) game.step();
    return { ok: !before && p.state.spent && t.sane() === true, before, spent: p.state.spent };
  } },
  { name: 'the ring let go on the jack-in-the-box lid ties on, and the lid flying open fires it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const jb = game.add('jackbox', 0, -0.42);
    const p = game.add('popper', 1.1, -0.2);
    t.run(1);
    const tab = p.parts[8];
    // Carried there by a finger and let go.
    game.held = tab;
    const to = game.localToWorld(jb.parts[2], { x: 0.85, y: -0.12 });
    for (let i = 0; i < 40; i++) { const q = tab.body.translation(); tab.body.setLinvel({ x: (to.x - q.x) * 8, y: (to.y - q.y) * 8 }, true); game.step(); }
    game.held = null;
    t.run(1);
    const tied = p.state.tie?.e === jb.id, early = p.state.spent;
    for (let k = 0; k < 4 && !jb.state.open; k++) { jb.def.poke(game, jb); t.run(0.7); }
    t.run(1);
    return { ok: tied && !early && jb.state.open && p.state.spent && t.sane() === true, tied, early, open: jb.state.open, spent: p.state.spent };
  } },
  { name: 'a tie survives a snapshot round trip, and spent stays spent', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('popper', 0, -0.2), b = game.add('popper', 2, -0.2), book = game.add('book', -1.5, -0.3);
    t.run(1);
    const tab = a.parts[8], at = t.pos(a, 8);
    const l = game.worldToLocal(book.parts[0], at);
    a.state.tie = { e: book.id, part: 0, lx: l.x, ly: l.y };
    a.def.restoreLinks(game, a);
    b.def.poke(game, b);
    t.run(1);
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(1);
    const ps = [...game.entities.values()].filter((e) => e.def.kind === 'popper').sort((p, q) => t.pos(p).x - t.pos(q).x);
    const tied = !!ps[0].state.tie && !!ps[0].rt.tieJoint;
    void tab;
    return { ok: tied && !ps[0].state.spent && ps[1].state.spent && t.sane() === true, tied, spent: ps.map((p) => p.state.spent) };
  } },
  { name: 'spent, a flame burns it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('popper', 0, -1.1);
    game.addPin({ x: 0, y: -1.1 });
    game.add('candle', 0, -0.5);
    t.run(12);
    return { ok: !!p.removed || p.parts[0].burn > 0, removed: !!p.removed };
  } },
];
