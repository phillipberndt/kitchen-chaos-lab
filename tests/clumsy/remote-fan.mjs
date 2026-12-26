export default {
  name: 'remote-fan',
  idea: 'lift the remote over the candle, drop it in front of a switched-off fan (pointing away from it) and tap it: the fan comes on and blows the candle out',
  setup: () => {
    const g = window.kcl.game;
    S.fan = g.add('fan', 0.65, -0.35);
    S.fan.state.on = false;
    S.candle = g.add('candle', -2.2, -0.5);
    S.remote = g.add('remote', -3, -0.12);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.remote.parts[0].body.translation()), { x: -0.9, y: -1.6 });
    await p.wait(800);
    await p.expect('remote near the fan', () => { const t = S.remote.parts[0].body.translation(); return t.x > -1.7 && t.x < 0.2; });
    await p.tap(await p.at(() => S.remote.parts[0].body.translation()));
    await p.wait(300);
    await p.log('remote', () => [S.remote.state.facing, +S.remote.parts[0].body.rotation().toFixed(2), +S.remote.parts[0].body.translation().x.toFixed(2)]);
    await p.expect('fan on', () => S.fan.state.on);
    await p.wait(3000);
  },
  goal: () => S.fan.state.on && S.candle.state.lit === false,
};
