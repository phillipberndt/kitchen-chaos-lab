export default {
  name: 'mirror-remote',
  idea: 'the fan is up on a shelf, out of the remote\'s line: drop the mirror in front of the remote and tap the remote; its click bounces up off the glass, the fan comes on and blows out the candle beside it (a click goes through the shelf)',
  setup: () => {
    const g = window.kcl.game;
    S.remote = g.add('remote', -2.6, -0.12, { facing: 1 });
    S.mirror = g.add('mirror', 2.5, -0.5, { tilt: 3 * Math.PI / 4 });
    window.kcl.makeStroke(g, [{ x: -2.8, y: -2.0 }, { x: 0.6, y: -2.0 }]);
    S.fan = g.add('fan', -0.5, -2.4);
    S.fan.state.on = false;
    S.candle = g.add('candle', -1.8, -2.55);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.mirror.parts[0].body.translation()), { x: -0.8, y: -0.6 });
    await p.wait(800);
    await p.expect('mirror in front of the remote', () => { const t = S.mirror.parts[0].body.translation(); return t.x > -1.8 && t.x < 0.2 && !S.mirror.state.broken; });
    await p.tap(await p.at(() => S.remote.parts[0].body.translation()));
    await p.wait(300);
    await p.expect('fan on', () => S.fan.state.on);
    await p.wait(3000);
  },
  goal: () => S.fan.state.on && S.candle.state.lit === false,
};
