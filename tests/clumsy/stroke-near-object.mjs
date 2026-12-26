export default {
  name: 'stroke-near-object',
  idea: 'build mode: a quick stroke that starts 45 to 85 px off a book draws a board and leaves the book where it is',
  build: true,
  setup: () => {
    S.book = window.kcl.game.add('book', 1.5, -0.15);
    window.kcl.buildRelease(window.kcl.game, [S.book], S.book, S.book.parts[0]);
  },
  async play(p) {
    await p.sleep(300);
    const t = await p.at(() => S.book.parts[0].body.translation()), s = await p.at(() => window.kcl.cam.scale());
    const [cx, cy] = await p.scr(t);
    // 45 to 85 px left of its left end, a little above the floor.
    const x = cx - 0.55 * s - 45 - p.r() * 40, y = cy - p.r() * 20;
    await p.at(() => { S.x0 = S.book.parts[0].body.translation().x; });
    await p.dragFromScreen(x, y, { x: -2, y: -2.5 }, 0);
  },
  goal: () => Math.abs(S.book.parts[0].body.translation().x - S.x0) < 0.01 && [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'),
};
