// Drill. Each fn runs in the page.
export const checks = [
  { name: 'its bit spins a tacked gear, which turns the one it meshes with the other way; switched off by a tap, they coast', fn: () => {
    const { game, makeStroke, RAPIER } = window.kcl;
    const tack = (e, x, y) => { e.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true); game.addPin({ x, y }); e.parts[0].body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); };
    t.reset();
    const a = game.add('gear', 0, -1.5), b = game.add('gear', -0.9, -1.5);
    tack(a, 0, -1.5); tack(b, -0.9, -1.5);
    makeStroke(game, [{ x: 0.2, y: -0.75 }, { x: 2, y: -0.75 }]);
    const d = game.add('drill', 1.05, -1.25);
    t.run(1.5);
    const wa = a.parts[0].body.angvel(), wb = b.parts[0].body.angvel();
    d.def.poke(game, d, d.parts[0], t.pos(d));
    t.run(2);
    const still = Math.abs(a.parts[0].body.angvel()) < Math.abs(wa) - 1;
    return { ok: wa < -3 && wb > 3 && still && Math.abs(t.pos(d).x - 1.05) < 0.1 && t.sane() === true, wa, wb, still };
  } },
  { name: 'its bit at a marble spins it off away from the drill; it spins up a top and tugs a hanging yo-yo up', fn: () => {
    const { game, RAPIER } = window.kcl;
    t.reset();
    // Drills held still (as if propped), their bits level with what they touch.
    const drill = (x, y) => { const d = game.add('drill', x, y); d.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true); return d; };
    const m = game.add('marble', 0, -0.2);
    drill(0.75, 0.08);
    t.run(1.5);
    const mx = t.pos(m).x;
    const top = game.add('top', 5, -0.38);
    drill(5.85, -0.1);
    top.state.spin = 4;
    t.run(1);
    const spin = top.state.spin;
    const y = game.add('yoyo', -6, -2.5);
    game.addPin(t.pos(y, 1));
    t.run(10);
    const len0 = y.state.len;
    drill(-5.2, y.parts[0].body.translation().y + 0.28);
    let minLen = len0;
    for (let i = 0; i < 90; i++) { game.step(); minLen = Math.min(minLen, y.state.len); }
    return { ok: mx < -1.5 && spin > 4.5 && minLen < len0 - 0.8, mx, spin, len0, minLen };
  } },
  { name: 'let go with its bit in a board it is drilled in: it holds still and the board turns on it, batting a domino over; grabbing it pulls it out', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const d = game.add('drill', 0, -1.4);
    const arm = makeStroke(game, [{ x: -2, y: -1.68 }, { x: -0.4, y: -1.68 }]);
    const dom = game.add('domino', -1.2, -0.4);
    d.rt.wasHeld = true;
    t.run(0.1);
    const mounted = !!d.state.arm && arm.state.loose;
    t.run(2);
    const turned = Math.abs(arm.parts[0].body.angvel()) > 2, held = Math.abs(t.pos(d).y + 1.4) < 0.01;
    const fell = Math.abs(dom.parts[0].body.rotation()) > 1;
    d.def.grabbed(game, d, d.parts[0]);
    t.run(1);
    return { ok: mounted && turned && held && fell && !d.state.arm && t.pos(d).y > -0.5 && t.sane() === true, mounted, turned, held, fell, y: t.pos(d).y };
  } },
  { name: 'building: drilled into a board by letting go, a tap switches it and it stays in; play runs the arm, stop puts it back', fn: () => {
    const { game, makeStroke, buildRelease, stop, play } = window.kcl;
    t.reset();
    stop(); game.clear(); game.building = true;
    const d = game.add('drill', 0, -2.6);
    const arm = makeStroke(game, [{ x: -1.6, y: -2.88 }, { x: -0.4, y: -2.88 }]);
    game.refresh();
    buildRelease(game, [d], d, d.parts[0]);
    const mounted = !!d.state.arm, stayed = Math.abs(t.pos(d).y + 2.6) < 0.01;
    // A tap in build mode: grabbed (bit out), then the tap.
    d.def.grabbed(game, d, d.parts[0]);
    d.def.buildPoke(game, d, d.parts[0], t.pos(d));
    const tapped = !!d.state.arm && !d.state.on;
    d.def.grabbed(game, d, d.parts[0]);
    d.def.buildPoke(game, d, d.parts[0], t.pos(d));
    play(); game.paused = true;
    const arm2 = game.entities.get(arm.id), a0 = arm2.parts[0].body.rotation();
    t.run(1);
    const turned = Math.abs(arm2.parts[0].body.rotation() - a0) > 1;
    stop();
    const d2 = [...game.entities.values()].find((e) => e.def.kind === 'drill');
    const back = !!d2.state.arm && Math.abs(t.pos(d2).y + 2.6) < 0.01 && !d2.parts[0].body.isDynamic();
    return { ok: mounted && stayed && tapped && turned && back, mounted, stayed, tapped, turned, back };
  } },
  { name: 'building: the cardboard it is drilled into is sawn apart: it stays in the piece there, in build and in play', fn: () => {
    const { game, makeStroke, buildRelease, stop, play } = window.kcl;
    t.reset();
    stop(); game.clear(); game.building = true;
    const card = makeStroke(game, [{ x: 2, y: -2 }, { x: 4.5, y: -2 }], true);
    const d = game.add('drill', 2.98, -1.72);
    game.refresh();
    buildRelease(game, [d], d, d.parts[0]);
    const s = game.add('saw', 3.9, -2);
    game.refresh();
    buildRelease(game, [s], s, s.parts[0]);
    const piece = game.entities.get(d.state.arm?.s), inPiece = !!piece && piece.state.cutOf === card.id && card.removed;
    play(); game.paused = true;
    t.run(1);
    const d2 = [...game.entities.values()].find((e) => e.def.kind === 'drill');
    const held = !!d2.state.arm && game.entities.has(d2.state.arm.s) && Math.abs(t.pos(d2).y + 1.72) < 0.01;
    return { ok: inPiece && held, inPiece, held, d: t.pos(d2) };
  } },
  { name: 'building: a tap on a tilted drill pointing at nothing near leaves it where it is; let go upside down it stands up', fn: () => {
    const { game, buildRelease, stop } = window.kcl;
    t.reset();
    stop(); game.clear(); game.building = true;
    const gear = game.add('gear', -0.6, -1.6);
    game.refresh(); game.addPin({ x: -0.6, y: -1.6 });
    const d = game.add('drill', 1, -0.9);
    d.parts[0].body.setRotation(0.5, true);
    game.refresh();
    buildRelease(game, [d], d, d.parts[0]);
    const p0 = t.pos(d);
    d.def.grabbed(game, d, d.parts[0]);
    d.def.buildPoke(game, d, d.parts[0], p0);
    const stayed = Math.hypot(t.pos(d).x - p0.x, t.pos(d).y - p0.y) < 0.01;
    const u = game.add('drill', 3, -2);
    u.parts[0].body.setRotation(3, true);
    game.refresh();
    buildRelease(game, [u], u, u.parts[0]);
    const up = Math.cos(u.parts[0].body.rotation()) > 0.99 && t.pos(u).y > -0.6;
    return { ok: stayed && up && !!gear, stayed, up, p0, p1: t.pos(d), u: t.pos(u) };
  } },
];
