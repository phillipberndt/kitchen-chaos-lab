export default {
  name: 'whoopee-clapper',
  idea: 'drop the book on the whoopee cushion: its raspberry sets off the clapper, which switches the fan on; the fan blows the candle out',
  setup: () => {
    const g = window.kcl.game;
    S.cushion = g.add('whoopee', 0.4, -0.17);
    S.clapper = g.add('clapper', -1.2, -0.25);
    S.fan = g.add('fan', -2.4, -0.35, { on: false });
    S.candle = g.add('candle', -4.4, -0.5);
    S.book = g.add('book', 2.6, -0.15);
    S.farted = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.cushion.state.puff > 0) S.farted = true; };
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.cushion.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: c.x, y: c.y - 1.5 });
    await p.wait(1200);
    await p.expect('raspberry', () => S.farted);
    await p.expect('fan on', () => S.fan.state.on);
    await p.wait(2500);
  },
  goal: () => S.fan.state.on && S.candle.state.lit === false,
};
