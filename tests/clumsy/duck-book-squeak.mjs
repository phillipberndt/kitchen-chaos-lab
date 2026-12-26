export default {
  name: 'duck-book-squeak',
  idea: 'drop a book onto the rubber duck: it squeaks, squeezed flat under it',
  setup: () => {
    const g = window.kcl.game;
    S.duck = g.add('duck', 0.6, -0.32);
    S.book = g.add('book', -0.6, -0.15);
  },
  async play(p) {
    await p.wait(500);
    const d = await p.at(() => S.duck.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: d.x, y: d.y - 1.6 });
    await p.wait(1500);
  },
  goal: () => S.duck.rt.squeakT !== undefined,
};
