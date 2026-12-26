export default {
  name: 'bellows-book-candle',
  idea: 'drop the book on the bellows: its gust out of the nozzle blows out the candle in front of it',
  setup: () => {
    const g = window.kcl.game;
    S.bellows = g.add('bellows', -0.5, -0.25);
    S.candle = g.add('candle', 1.8, -0.5);
    S.book = g.add('book', -3, -0.15);
    S.puffed = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bellows.state.puff > 0) S.puffed = true; };
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.bellows.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: c.x - 0.15, y: c.y - 1.5 });
    await p.wait(1200);
    await p.expect('puffed', () => S.puffed);
    await p.wait(800);
  },
  goal: () => S.candle.state.lit === false,
};
