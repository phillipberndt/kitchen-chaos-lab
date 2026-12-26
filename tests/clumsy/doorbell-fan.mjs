export default {
  name: 'doorbell-fan',
  idea: 'put the book on the doorbell button: it rings and switches the fan on, which blows the candle out',
  setup: () => {
    const g = window.kcl.game;
    S.fan = g.add('fan', 0.2, -0.35, { on: false });
    S.candle = g.add('candle', -2, -0.5);
    S.bell = g.add('doorbell', 1.3, -0.1);
    S.book = g.add('book', 2.4, -0.5);
  },
  async play(p) {
    await p.wait(600);
    const b = await p.at(() => S.bell.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: b.x, y: b.y - 1.2 });
    await p.wait(1000);
    await p.expect('fan on', () => S.fan.state.on);
    await p.wait(3000);
  },
  goal: () => S.fan.state.on && S.candle.state.lit === false,
};
