export default {
  name: 'magnet-candle',
  idea: 'a magnet tacked to the wall holds the keys; put the lit candle under it so it drops them',
  setup: () => {
    const g = window.kcl.game;
    S.magnet = g.add('magnet', 0, -2.4);
    S.magnet.parts[0].body.setRotation(Math.PI, true);
    g.addPin({ x: -0.27, y: -2.6 }); g.addPin({ x: 0.27, y: -2.6 });
    S.keys = g.add('keys', 0.1, -1.8);
    S.candle = g.add('candle', 2.2, -0.5);
  },
  async play(p) {
    await p.wait(800);
    await p.expect('keys held', () => S.magnet.state.stuck.length === 1);
    await p.drag(await p.at(() => S.candle.parts[0].body.translation()), { x: 0, y: -0.6 });
    await p.wait(8000);
    await p.log('end', () => [+window.kcl.game.time.toFixed(1), Math.round(S.magnet.parts[0].T), +S.candle.parts[0].body.translation().x.toFixed(2)]);
  },
  goal: () => S.magnet.state.stuck.length === 0,
};
