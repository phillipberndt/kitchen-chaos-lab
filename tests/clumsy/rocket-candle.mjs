export default {
  name: 'rocket-candle',
  idea: 'carry the toy rocket over to the candle and let go above the flame: the fuse catches and it takes off',
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', -1.2, -0.5);
    S.rocket = g.add('rocket', 1.8, -0.52);
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.candle.parts[0].body.translation());
    await p.drag(await p.at(() => S.rocket.parts[0].body.translation()), { x: c.x, y: c.y - 1.6 });
    await p.wait(1200);
    await p.expect('fuse lit', () => S.rocket.state.lit || S.rocket.state.fuse <= 0);
    await p.wait(2000);
  },
  goal: () => S.rocket.state.fuel < 0.5,
};
