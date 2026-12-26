export default {
  name: 'coin-toaster',
  idea: 'drop a coin from the piggy bank into the toaster and start it: it shorts with a bang and trips off',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    S.coin = g.add('coin', 2.2, -0.15);
  },
  async play(p) {
    await p.wait(800);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    await p.drag(await p.at(() => S.coin.parts[0].body.translation()), { x: t.x, y: t.y - 1.4 });
    await p.wait(800);
    await p.expect('coin in slot', () => window.kcl.game.inSensor(S.toaster.rt.slot).some((s) => s.entity === S.coin));
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(1500);
  },
  goal: () => S.toaster.state.on === false && !S.toaster.state.latched,
};
