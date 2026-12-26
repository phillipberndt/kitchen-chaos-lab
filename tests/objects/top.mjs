// Spinning top: a tap spins it; it stays up while spinning fast, wanders, knocks light things away, then wobbles and falls.
export const checks = [
  { name: 'not spinning, it falls over', fn: () => {
    const { game } = window.kcl;
    const tilt = (e) => { const a = e.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    t.reset();
    const e = game.add('top', 0, -0.35);
    t.run(4);
    return { ok: tilt(e) > 0.6 && t.sane() === true, a: tilt(e) };
  } },
  { name: 'two taps: upright and wandering, then it wobbles, falls over and lies still', fn: () => {
    const { game } = window.kcl;
    const tilt = (e) => { const a = e.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    t.reset();
    const e = game.add('top', 0, -0.35);
    t.run(0.2);
    e.def.poke(game, e); e.def.poke(game, e);
    let fast = 0, wobble = 0, fell = -1, minX = 0, maxX = 0;
    for (let i = 0; i < 14 * 60; i++) {
      game.step();
      const s = e.state.spin, x = t.pos(e).x;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      if (s > 5) fast = Math.max(fast, tilt(e));
      else if (s > 1) wobble = Math.max(wobble, tilt(e));
      if (fell < 0 && s <= 0) fell = i / 60;
    }
    return { ok: fast < 0.05 && wobble > 0.15 && fell > 10.5 && fell < 11.5 && maxX - minX > 0.3 && tilt(e) > 0.6 && t.sane() === true, fast, wobble, fell, range: maxX - minX, end: tilt(e) };
  } },
  { name: 'a tap on a fallen top stands it up spinning', fn: () => {
    const { game } = window.kcl;
    const tilt = (e) => { const a = e.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    t.reset();
    const e = game.add('top', 0, -0.35);
    t.run(4);
    const lying = tilt(e);
    e.def.poke(game, e);
    t.run(2);
    return { ok: lying > 0.6 && tilt(e) < 0.05 && e.state.spin > 3 && t.sane() === true, lying, a: tilt(e) };
  } },
  { name: 'spinning, it sends a marble it touches flying', fn: () => {
    const { game } = window.kcl;
    const tilt = (e) => { const a = e.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    t.reset();
    const e = game.add('top', 0, -0.35);
    const m = game.add('marble', 0.42, -0.2);
    e.def.poke(game, e); e.def.poke(game, e);
    let v = 0;
    for (let i = 0; i < 120; i++) { game.step(); v = Math.max(v, Math.abs(m.parts[0].body.linvel().x)); }
    return { ok: v > 2 && tilt(e) < 0.1, v };
  } },
  { name: 'spinning, it knocks over a domino it touches', fn: () => {
    const { game } = window.kcl;
    const tilt = (e) => { const a = e.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    t.reset();
    const e = game.add('top', 0, -0.35);
    const d = game.add('domino', -0.4, -0.4);
    e.def.poke(game, e); e.def.poke(game, e);
    t.run(2.5);
    const a = d.parts[0].body.rotation();
    return { ok: Math.abs(Math.sin(a)) > 0.8 && tilt(e) < 0.1, a };
  } },
  { name: 'a fan keeps it spinning and pushes it along', fn: () => {
    const { game } = window.kcl;
    const tilt = (e) => { const a = e.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    t.reset();
    game.add('fan', 1.2, -0.35);
    const e = game.add('top', 0, -0.35);
    e.def.poke(game, e);
    t.run(5);
    return { ok: e.state.spin > 1 && t.pos(e).x < -0.5, spin: e.state.spin, x: t.pos(e).x };
  } },
  { name: 'snapshot while spinning keeps its spin', fn: () => {
    const { game } = window.kcl;
    const tilt = (e) => { const a = e.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    t.reset();
    const e = game.add('top', 0, -0.35);
    e.def.poke(game, e);
    t.run(2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const e2 = [...game.entities.values()].find((o) => o.def.kind === 'top');
    const left = e2.state.spin;
    t.run(1);
    return { ok: left > 3.9 && left < 4.1 && tilt(e2) < 0.1, left };
  } },
];
