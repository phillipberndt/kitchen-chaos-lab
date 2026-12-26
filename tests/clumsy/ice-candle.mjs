export default {
  name: 'ice-candle',
  idea: 'drop the ice cube onto the candle to put it out',
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', -1.5, -0.5);
    S.ice = g.add('ice', 1.8, -0.21);
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.candle.parts[0].body.translation());
    await p.drag(await p.at(() => S.ice.parts[0].body.translation()), { x: c.x, y: c.y - 1.5 });
    await p.log('ice', () => { const t = S.ice.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
    await p.wait(200);
    await p.log('ice', () => { const t = S.ice.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
    await p.wait(1800);
  },
  goal: () => !S.candle.state.lit,
};
