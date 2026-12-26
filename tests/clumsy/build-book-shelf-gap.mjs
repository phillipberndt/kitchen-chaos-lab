export default {
  name: 'build-book-shelf-gap',
  idea: 'build mode: let go of a book just above a shelf (a fingertip above it): it sits down on the shelf; play: it stays there',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -0.5, y: -1.6 }, { x: 2.5, y: -1.6 }]);
    S.book = g.add('book', -2, -0.15);
    // Where it rests on the shelf (the board is 0.14 thick, the book 0.3).
    S.rest = -1.6 - 0.07 - 0.15;
  },
  async play(p) {
    await p.sleep(300);
    const from = await p.at(() => S.book.parts[0].body.translation()), rest = await p.at(() => S.rest);
    await p.drag(from, { x: 1, y: rest - 0.15 }, { dropErr: 0.2 });
    await p.expect('book sat down on the shelf', () => { const t = S.book.parts[0].body.translation(); return Math.abs(t.y - S.rest) < 0.02 && t.x > -0.3 && t.x < 2.3; });
    await p.at(() => { S.built = { ...S.book.parts[0].body.translation() }; });
    await p.play();
    await p.wait(2000);
  },
  goal: () => { const t = S.book.parts[0].body.translation(); return Math.hypot(t.x - S.built.x, t.y - S.built.y) < 0.05; },
};
