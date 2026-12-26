export default {
  name: 'eraser-stamp-book',
  idea: 'tap the stamp standing on a book: an ink mark on the book; take the stamp off, then rub the eraser to and fro over the mark: it is rubbed out',
  setup: () => {
    const g = window.kcl.game;
    S.book = g.add('book', 0, -0.2);
    S.stamp = g.add('stamp', 0.1, -0.72);
    S.eraser = g.add('eraser', 2.3, -0.13);
  },
  async play(p) {
    await p.wait(500);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.stamp.parts[0], { x: 0, y: -0.27 })));
    await p.wait(500);
    await p.expect('an ink mark on the book', () => S.book.parts[0].view.children.some((c) => c.decal === 'stamp_ink'));
    await p.drag(await p.at(() => S.stamp.parts[0].body.translation()), { x: -2.3, y: -0.6 });
    await p.wait(300);
    // Rub: take the eraser, bring it onto the book over the mark, and scrub to and fro.
    const [ax, ay] = await p.scr(await p.at(() => S.eraser.parts[0].body.translation()));
    const mark = await p.at(() => window.kcl.game.localToWorld(S.book.parts[0], { x: 0.1, y: 0 }));
    await p.touch('touchStart', ax, ay);
    await p.note('rub hit');
    let [x, y] = await p.scr({ x: mark.x + 0.4, y: mark.y - 0.32 });
    await p.path(ax, ay, x, y);
    for (let i = 0; i < 6; i++) {
      const [nx, ny] = await p.scr({ x: mark.x + (i % 2 ? 0.4 : -0.4) + p.r.pm(0.1), y: mark.y - 0.32 + p.r.pm(0.05) });
      await p.path(x, y, nx, ny);
      [x, y] = [nx, ny];
    }
    await p.touch('touchEnd');
    await p.wait(500);
    await p.log('eraser', () => { const t = S.eraser.parts[0].body.translation(); return [t.x.toFixed(2), t.y.toFixed(2)]; });
  },
  goal: () => !S.book.parts[0].view.children.some((c) => c.decal === 'stamp_ink'),
};
