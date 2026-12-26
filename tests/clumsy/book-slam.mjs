export default {
  name: 'book-slam',
  idea: 'lift the book and drop it next to the candle: the whoosh blows the candle out',
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', -1.5, -0.5);
    S.book = g.add('book', 2.2, -0.15);
  },
  async play(p) {
    await p.wait(800);
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: -0.2, y: -2.2 });
    await p.wait(1500);
    await p.expect('book fell', () => S.book.parts[0].body.translation().y > -0.5);
  },
  goal: () => !S.candle.state.lit,
};
