export default {
  name: 'banana-book-dominoes',
  idea: 'drop the book on the banana peel lying on a shelf: the book skids off the shelf the way the stem points and lands in the domino row',
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -1.6, y: -1.4 }, { x: 0, y: -1.4 }]);
    S.peel = g.add('banana', -0.6, -1.6);
    S.dominoes = [0, 1, 2, 3].map((i) => g.add('domino', 1.3 + i * 0.4, -0.4));
    S.book = g.add('book', -2.4, -0.15);
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.peel.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: c.x, y: c.y - 1.4 });
    await p.wait(1200);
    await p.expect('book slipped', () => S.book.parts[0].body.translation().x > 0.3);
    await p.wait(2500);
  },
  goal: () => S.dominoes.filter((d) => Math.abs(d.parts[0].body.rotation()) > 0.8).length >= 3,
};
