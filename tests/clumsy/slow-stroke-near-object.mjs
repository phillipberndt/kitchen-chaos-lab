export default {
  name: 'slow-stroke-near-object',
  idea: 'build mode: a slow, careful stroke that starts 60 px off a book (30 px/s for 600 ms, then on) draws a board and leaves the book alone',
  build: true,
  setup: () => {
    S.book = window.kcl.game.add('book', 1.5, -0.15);
    window.kcl.buildRelease(window.kcl.game, [S.book], S.book, S.book.parts[0]);
  },
  async play(p) {
    await p.sleep(300);
    const t = await p.at(() => S.book.parts[0].body.translation()), s = await p.at(() => window.kcl.cam.scale());
    const [cx, cy] = await p.scr(t);
    const x0 = cx - 0.55 * s - 60, y0 = cy - 10 - p.r() * 20, a = Math.PI + 0.3 + p.r() * 0.6;
    const [tx, ty] = await p.scr({ x: -2, y: -2.5 });
    await p.at(() => { S.x0 = S.book.parts[0].body.translation().x; });
    // The finger's position follows the clock, not the event count: a slow machine sends fewer
    // moves, never a pause.
    await p.touch('touchStart', x0, y0);
    const T0 = p.clock.now;
    for (let dt = 0; dt < 600; dt = p.clock.now - T0) {
      await p.touch('touchMove', x0 + Math.cos(a) * 0.03 * dt, y0 + Math.sin(a) * 0.03 * dt);
      await p.sleep(16);
    }
    await p.note('after slow start');
    const x1 = x0 + Math.cos(a) * 18, y1 = y0 + Math.sin(a) * 18;
    for (let i = 1; i <= 12; i++) { await p.touch('touchMove', x1 + (tx - x1) * i / 12, y1 + (ty - y1) * i / 12); await p.sleep(16); }
    await p.touch('touchEnd');
    await p.sleep(150);
  },
  goal: () => Math.abs(S.book.parts[0].body.translation().x - S.x0) < 0.01 && [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'),
};
