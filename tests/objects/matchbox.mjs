export const checks = [
  { name: 'rests stably on the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('matchbox', 0, -0.6);
    t.run(2);
    const p = b.parts[0].body, v = p.linvel();
    return { ok: Math.hypot(v.x, v.y) < 0.01 && Math.abs(p.translation().y + 0.23) < 0.05 && t.sane() === true, y: p.translation().y, v };
  } },
  { name: 'a tap pops a match out; eight per box', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('matchbox', 0, -0.23);
    t.run(0.5);
    for (let i = 0; i < 10; i++) { b.def.poke(game, b); t.run(0.6); }
    const matches = [...game.entities.values()].filter((e) => e.def.kind === 'match');
    t.run(3);
    return { ok: matches.length === 8 && b.state.left === 0 && t.sane() === true, n: matches.length, left: b.state.left };
  } },
  { name: 'a match swiped across the box lights; one laid on it does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('matchbox', 0, -0.23);
    const still = game.add('match', 0, -0.55);
    t.run(1);
    const stillBefore0 = still.state.lit;
    const m = game.add('match', -1.5, -0.6);
    m.parts[0].body.setGravityScale(0, true);
    m.parts[0].body.setLinvel({ x: 5, y: 0 }, true);
    const stillBefore = stillBefore0 || still.state.lit;
    game.held = m.parts[0]; // only the player strikes matches
    t.run(0.6);
    game.held = null;
    return { ok: m.state.lit && !stillBefore, lit: m.state.lit, still: stillBefore };
  } },
  { name: 'dragging the box over a match on the floor lights it too', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('match', 0, -0.05);
    const b = game.add('matchbox', -1.6, -0.8);
    t.run(0.5);
    b.parts[0].body.setGravityScale(0, true);
    b.parts[0].body.setTranslation({ x: -1.6, y: -0.45 }, true);
    b.parts[0].body.setLinvel({ x: 5, y: 0 }, true);
    game.held = b.parts[0];
    t.run(0.6);
    game.held = null;
    return { ok: m.state.lit, lit: m.state.lit };
  } },
  { name: 'tapped-out matches stay unlit, also next to a lit one on the box', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('matchbox', 1.4, -0.23);
    t.run(0.5);
    b.def.poke(game, b); t.run(2.5);
    const first = [...game.entities.values()].find((e) => e.def.kind === 'match');
    const firstLit = first.state.lit;
    first.state.lit = true; // the player lit it and left it there
    first.parts[0].body.setTranslation(game.localToWorld(b.parts[0], { x: 0, y: -0.3 }), true);
    t.run(0.2);
    b.def.poke(game, b); t.run(0.2);
    const second = [...game.entities.values()].find((e) => e.def.kind === 'match' && e !== first);
    const secondLit = second.state.lit;
    return { ok: !firstLit && !secondLit, firstLit, secondLit };
  } },
  { name: 'a lit match dropped on the box sets it off: bang, burning matches shoot out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('matchbox', 0, -0.23);
    t.run(0.3);
    const m = game.add('match', -0.36, -0.55, { lit: true });
    for (let i = 0; i < 8 * 60 && !b.state.flared; i++) game.step();
    t.run(0.3);
    const lit = [...game.entities.values()].filter((e) => e.def.kind === 'match' && e !== m && e.state.lit);
    t.run(5);
    return { ok: !!b.state.flared && lit.length === 3 && t.sane() === true, flared: b.state.flared, burning: lit.length, boxGone: !!b.removed };
  } },
  { name: 'snapshot round trip keeps matches left and a lit match', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('matchbox', 0, -0.23);
    b.def.poke(game, b); t.run(1);
    const m = [...game.entities.values()].find((e) => e.def.kind === 'match');
    m.state.lit = true;
    t.run(0.2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const b2 = [...game.entities.values()].find((e) => e.def.kind === 'matchbox');
    const m2 = [...game.entities.values()].find((e) => e.def.kind === 'match');
    t.run(0.5);
    return { ok: b2.state.left === 7 && m2.state.lit && t.sane() === true, left: b2.state.left, lit: m2.state.lit };
  } },
];
