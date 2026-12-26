export default {
  name: 'blower-tap-bucket',
  idea: 'the kitchen tap runs onto the floor beside the bucket; tap the leaf blower on the shelf on: its jet blows the stream aside into the bucket, which fills',
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: 1.3, y: -2.1 }, { x: 3.6, y: -2.1 }]);
    S.blower = g.add('leafblower', 2.4, -2.45, { on: false });
    S.tap = g.add('tap', 0, -3.2);
    S.bucket = g.add('bucket', -1, -0.45);
    g.refresh();
  },
  async play(p) {
    await p.wait(1500);
    await p.expect('stream misses the bucket', () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) < 5);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.blower.parts[0], { x: 0.45, y: 0.1 })));
    await p.expect('blower on', () => S.blower.state.on);
    await p.wait(4000);
  },
  goal: () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) > 30,
};
