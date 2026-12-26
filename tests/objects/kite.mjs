// Kite checks: flies in wind on its string, lifts light things, flutters down, ties on, burns.
export const checks = [
  { name: 'in a fan\'s wind it rises on its tacked string; with the fan off it flutters down slowly', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 2.2, -0.6);
    const k = game.add('kite', 0.6, -1.2);
    // Its string end tacked down at (1.4, -0.3), between the kite and the fan.
    const end = k.parts[16];
    end.body.setTranslation({ x: 1.4, y: -0.3 }, true);
    for (let i = 1; i < 16; i++) k.parts[i].body.setTranslation({ x: 1.4 - 0.05 * i, y: -0.3 - 0.05 * i }, true);
    game.pinAt(k, end, { x: 0, y: 0 }, { x: 1.4, y: -0.3 });
    let high = 0;
    for (let i = 0; i < 60 * 5; i++) { game.step(); if (i > 120) high = Math.max(high, -t.pos(k).y); }
    fan.def.poke(game, fan);
    let down = 0;
    for (let i = 0; i < 60 * 3 && t.pos(k).y < -0.8; i++) { game.step(); down++; }
    return { ok: high > 1.5 && Math.hypot(t.pos(k).x - 1.4, t.pos(k).y + 0.3) < 3.2 && down > 40 && t.sane() === true, high, downSteps: down };
  } },
  { name: 'a leaf blower pointing up flies it and lifts a teacup tied to its string end', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bl = game.add('leafblower', 0, -0.8);
    bl.parts[0].body.setRotation(Math.PI / 2, true);
    const cup = game.add('teacup', 1.6, -0.3);
    const k = game.add('kite', 0, -2.2);
    k.state.tie = { e: cup.id, part: 0, lx: 0, ly: -0.1 };
    k.def.restoreLinks(game, k);
    let lift = 0;
    for (let i = 0; i < 60 * 4; i++) { game.step(); lift = Math.max(lift, -t.pos(cup).y); }
    return { ok: lift > 1.5 && !cup.removed && t.sane() === true, lift };
  } },
  { name: 'no wind: let go high up it flutters down to and fro, slower than it would fall', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const k = game.add('kite', 0, -6);
    let steps = 0, minX = 0, maxX = 0;
    while (t.pos(k).y < -1.5 && steps < 600) { game.step(); steps++; minX = Math.min(minX, t.pos(k).x); maxX = Math.max(maxX, t.pos(k).x); }
    return { ok: steps > 120 && maxX - minX > 0.3 && t.sane() === true, steps, sway: maxX - minX };
  } },
  { name: 'its string end let go on a teacup ties on; the tie survives a snapshot; grabbing the end unties it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const k = game.add('kite', 0, -1);
    const cup = game.add('teacup', 3.2, -0.25);
    t.run(1);
    const end = k.parts[16], at = game.localToWorld(cup.parts[0], { x: 0, y: -0.1 });
    game.held = end; end.body.setTranslation(at, true); game.step(); game.held = null; game.step();
    const tied = k.state.tie?.e === cup.id;
    game.load(JSON.parse(JSON.stringify(game.save())));
    const k2 = [...game.entities.values()].find((e) => e.def.kind === 'kite');
    const kept = k2.state.tie?.e === cup.id && !!k2.rt.tieJoint;
    game.held = k2.parts[16]; game.step(); game.held = null;
    return { ok: tied && kept && !k2.state.tie, tied, kept };
  } },
  { name: 'flying in a fan\'s wind, its string cut, it blows away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('fan', 2.2, -0.6);
    const k = game.add('kite', 0.6, -1.2);
    const end = k.parts[16];
    end.body.setTranslation({ x: 1.4, y: -0.3 }, true);
    for (let i = 1; i < 16; i++) k.parts[i].body.setTranslation({ x: 1.4 - 0.05 * i, y: -0.3 - 0.05 * i }, true);
    game.pinAt(k, end, { x: 0, y: 0 }, { x: 1.4, y: -0.3 });
    t.run(3);
    const x0 = t.pos(k).x;
    game.removePart(k, k.parts[12]);
    t.run(2);
    return { ok: t.pos(k).x < x0 - 1 && t.sane() === true, x0, x: t.pos(k).x };
  } },
  { name: 'over a candle the hot air holds it up until it catches fire and burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    t.run(0.5);
    const k = game.add('kite', 0, -2);
    t.run(0.5);
    const held = t.pos(k).y < -1.8;
    t.run(3);
    return { ok: held && !!k.parts[0].removed && t.sane() === true, held, burnt: !!k.parts[0].removed };
  } },
];
