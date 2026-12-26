export default {
  name: 'grab-off-object',
  idea: 'a finger lands 10 to 85 px off a book, holds still a moment and drags: it moves the book, no line drawn',
  build: true,
  setup: () => {
    S.book = window.kcl.game.add('book', 1.5, -0.15);
    window.kcl.buildRelease(window.kcl.game, [S.book], S.book, S.book.parts[0]);
  },
  async play(p) {
    await p.sleep(300);
    const t = await p.at(() => S.book.parts[0].body.translation()), s = await p.at(() => window.kcl.cam.scale());
    const [cx, cy] = await p.scr(t);
    // Off its left or right end, above it, or up and to the side; d px from its outline (about).
    const a = -Math.PI * p.r(), d = 10 + p.r() * 75, hw = 0.55 * s, hh = 0.15 * s;
    const x = cx + Math.cos(a) * hw + Math.cos(a) * d, y = cy + Math.sin(a) * hh + Math.sin(a) * d;
    await p.at(() => { S.x0 = S.book.parts[0].body.translation().x; });
    await p.dragFromScreen(x, y, { x: -1.5, y: -0.5 }, 450);
  },
  goal: () => S.book.parts[0].body.translation().x < S.x0 - 1.5 && ![...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'),
};
