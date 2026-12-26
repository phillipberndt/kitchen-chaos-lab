export const checks = [
  { name: 'rests stably on the floor, no jitter', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const m = game.add('match', 0, -0.3);
    t.run(2);
    const y0 = t.pos(m).y; t.run(1);
    const v = m.parts[0].body.linvel();
    return { ok: Math.abs(t.pos(m).y - y0) < 0.002 && Math.hypot(v.x, v.y) < 0.01, y0, v };
  } },
  { name: 'held over a candle it lights, burns down, then is spent', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const m = game.add('match', -0.36, -1.15);
    m.parts[0].body.setGravityScale(0, true);
    t.run(0.5);
    const lit = m.state.lit;
    m.parts[0].body.setTranslation({ x: 3, y: -0.3 }, true); m.parts[0].body.setGravityScale(1, true);
    t.run(11);
    return { ok: lit && !m.state.lit && m.state.spent, lit, spent: m.state.spent };
  } },
  { name: 'a lit match relights a candle and burns a string', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5); c.state.lit = false;
    const m = game.add('match', -0.36, -1.0, { lit: true });
    m.parts[0].body.setGravityScale(0, true);
    t.run(0.3);
    const candle = c.state.lit;
    const s = game.add('string', 3, -1.6);
    game.addPin(t.pos(s, 0)); game.addPin(t.pos(s, 15));
    m.parts[0].body.setTranslation({ x: 3 - 0.36, y: -1.3 }, true);
    m.parts[0].body.setLinvel({ x: 0, y: 0 }, true);
    t.run(3);
    return { ok: candle && s.parts.some((p) => p.removed), candle, cut: s.parts.filter((p) => p.removed).length };
  } },
  { name: 'a lit match pops a balloon', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('balloon', 0, -2);
    game.addPin({ x: 0, y: -2.2 });
    const m = game.add('match', -0.36, -1.25, { lit: true });
    m.parts[0].body.setGravityScale(0, true);
    t.run(3);
    return { ok: !!b.removed, popped: !!b.removed };
  } },
  { name: 'the fan blows a lit match out; a tap does too', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', 2, -0.35);
    const m = game.add('match', 0.3, -0.7, { lit: true });
    m.parts[0].body.setGravityScale(0, true);
    t.run(1.5);
    const blown = !m.state.lit && !m.state.spent;
    const m2 = game.add('match', -3, -0.05, { lit: true });
    t.run(0.1);
    m2.def.poke(game, m2);
    return { ok: blown && !m2.state.lit, blown, tapped: !m2.state.lit };
  } },
];
