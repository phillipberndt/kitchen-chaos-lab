export default {
  name: 'sponge-book-candle',
  idea: 'the kitchen tap soaks the sponge lying on a shelf beside a lit candle; turn the tap off, then drop a book on the sponge: squeezed, it lets its water out of its sides, and the water hisses the flame out',
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -1.2, y: -0.9 }, { x: 0.15, y: -0.9 }]);
    S.candle = g.add('candle', 0.45, -0.5);
    S.sponge = g.add('sponge', -0.12, -1.05);
    S.tap = g.add('tap', -0.395, -2.8);
    S.book = g.add('book', 2.2, -0.15);
    g.refresh();
  },
  async play(p) {
    await p.wait(1400);
    await p.expect('sponge soaked', () => S.sponge.rt.water > 80);
    await p.expect('candle still lit', () => S.candle.state.lit);
    await p.tap(await p.at(() => S.tap.parts[0].body.translation()));
    await p.wait(1000);
    await p.expect('tap off', () => !S.tap.state.on);
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: -0.4, y: -2.0 });
    await p.wait(800);
    await p.log('sponge water', () => Math.round(S.sponge.rt.water));
    await p.expect('water let out', () => S.sponge.rt.water < 50);
    await p.wait(1500);
  },
  goal: () => !S.candle.state.lit,
};
