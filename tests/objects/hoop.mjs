// Hoop checks. Its origin is the rim's middle; the net hangs 0.75 below it.
export const checks = [
  { name: 'it hangs still in mid-air on the wall', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('hoop', 0, -3);
    t.run(2);
    return { ok: t.pos(h).y === -3 && t.pos(h).x === 0 && t.sane() === true, p: t.pos(h) };
  } },
  { name: 'a basketball dropped in sinks slowly through the net, then counts and clicks the fan nearby', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('hoop', 0, -3), fan = game.add('fan', 2.5, -0.35), b = game.add('basketball', 0, -5);
    let inNet = 0, fast = 0;
    for (let i = 0; i < 180; i++) {
      game.step();
      const y = b.parts[0].body.translation().y;
      if (y > -3 && y < -2.25) { inNet++; fast = Math.max(fast, b.parts[0].body.linvel().y); }
    }
    return { ok: h.state.baskets === 1 && inNet / 60 > 0.25 && fast < 2.5 && fan.state.on === false && t.sane() === true, baskets: h.state.baskets, inNet: inNet / 60, fast, fan: fan.state.on };
  } },
  { name: 'one coming down beside the rim drifts in; one thrown up into the net from below does not count', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('hoop', 0, -3), b = game.add('basketball', 1.1, -5);
    t.run(3);
    const beside = h.state.baskets;
    t.reset();
    const h2 = game.add('hoop', 0, -3), m = game.add('tennisball', 0, -0.25);
    m.parts[0].body.setLinvel({ x: 0, y: -9 }, true);
    t.run(3);
    return { ok: beside === 1 && h2.state.baskets === 0 && t.sane() === true, beside, below: h2.state.baskets };
  } },
];
