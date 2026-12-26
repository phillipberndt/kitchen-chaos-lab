export default {
  name: 'clapper-balloon',
  idea: 'pop the balloon on the cactus: the clapper hears the bang and switches the fan on, which blows the candle out',
  setup: () => {
    const g = window.kcl.game;
    S.cactus = g.add('cactus', 1.2, -0.6);
    S.balloon = g.add('balloon', 2.4, -0.6);
    S.clapper = g.add('clapper', 0, -0.25);
    S.fan = g.add('fan', -1.1, -0.35, { on: false });
    S.candle = g.add('candle', -2.8, -0.5);
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.cactus.parts[0].body.translation());
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.balloon.parts[0], { x: 0, y: -0.2 })), { x: c.x, y: c.y - 1.9 });
    await p.wait(1500);
    await p.expect('balloon popped', () => !!S.balloon.removed);
    await p.expect('fan on', () => S.fan.state.on);
    await p.wait(3000);
  },
  goal: () => S.fan.state.on && S.candle.state.lit === false,
};
