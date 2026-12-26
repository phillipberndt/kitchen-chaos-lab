export const checks = [
  { name: 'rests stably on the floor, no jitter', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const k = game.add('keys', 0, -0.5), k2 = game.add('keys', 2, -3);
    t.run(3);
    const y0 = t.pos(k2).y; t.run(1);
    const v = Math.max(...[k, k2].map((e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y)));
    return { ok: Math.abs(t.pos(k2).y - y0) < 0.002 && v < 0.01, y0, v };
  } },
  { name: 'dropped into a running toaster they short it: bang, its switch trips, keys fly', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    t.run(0.5); T.def.poke(game, T); t.run(0.5);
    const latched = T.state.latched;
    const k = game.add('keys', 0, -1.6);
    let top = 0;
    for (let i = 0; i < 90; i++) { game.step(); top = Math.min(top, t.pos(k).y); }
    return { ok: latched && !T.state.on && !T.state.latched && top < -1.7, latched, on: T.state.on, top };
  } },
];
