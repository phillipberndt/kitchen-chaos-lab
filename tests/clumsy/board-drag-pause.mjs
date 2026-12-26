export default {
  name: 'board-drag-pause',
  idea: 'build mode: draw a board fast with a pause halfway, then drag it with a slow, creeping start and a rest halfway: it stays a board (no cardboard), moved where it was taken',
  build: true,
  setup: () => {},
  async play(p) {
    await p.sleep(300);
    const [ax, ay] = await p.scr({ x: -1.5, y: -3 }), [mx, my] = await p.scr({ x: 0, y: -3 }), [bx, by] = await p.scr({ x: 1.5, y: -3 });
    await p.touch('touchStart', ax, ay);
    await p.path(ax, ay, mx, my);
    for (let t = 0; t < 900; t += 60) { await p.sleep(60); await p.touch('touchMove', mx + p.r.pm(2), my + p.r.pm(2)); }
    await p.path(mx, my, bx, by);
    await p.touch('touchEnd');
    await p.sleep(200);
    await p.at(() => { S.s = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'stroke'); });
    await p.expect('one board drawn', () => S.s && S.s.state.loose === false);
    // Grab its middle, creep a few px at a time for a while (a finger that settles), then drag up, rest, drag on.
    const [sx, sy] = await p.scr(await p.at(() => S.s.parts[0].body.translation()));
    const [ux, uy] = await p.scr({ x: 0, y: -4 }), [tx, ty] = await p.scr({ x: 0.5, y: -5 });
    await p.touch('touchStart', sx, sy);
    for (let i = 1; i <= 10; i++) { await p.sleep(60); await p.touch('touchMove', sx + i * 1.6, sy + i * 0.8); }
    await p.path(sx + 16, sy + 8, ux, uy);
    for (let t = 0; t < 900; t += 60) { await p.sleep(60); await p.touch('touchMove', ux + p.r.pm(2), uy + p.r.pm(2)); }
    await p.path(ux, uy, tx, ty);
    await p.sleep(100);
    await p.touch('touchEnd');
    await p.sleep(200);
  },
  goal: () => {
    const g = window.kcl.game, all = [...g.entities.values()];
    return all.filter((e) => e.def.kind === 'stroke').length === 1 && !all.some((e) => e.def.kind === 'rope') && S.s.state.loose === false && S.s.parts[0].body.translation().y < -4.5;
  },
};
