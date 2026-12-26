export default {
  name: 'can-bucket-scale',
  idea: 'build mode: set the watering can on a shelf\'s end above the bucket on the bathroom scale; play and tap the can: it tips and sprays into the bucket, whose water takes the scale past its mark, the flashlight comes on and the solar car drives off in its beam',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.scale = g.add('scale', -0.6, -0.15);
    S.bucket = g.add('bucket', -0.6, -0.75);
    S.edge = -1.2;
    makeStroke(g, [{ x: -3.6, y: -2.4 }, { x: S.edge, y: -2.4 }]);
    S.light = g.add('flashlight', 0.7, -0.15, { on: false });
    S.car = g.add('solarcar', 1.9, -0.3);
    S.can = g.add('wateringcan', 1.4, -1.6);
    makeStroke(g, [{ x: 0.6, y: -1.2 }, { x: 2.4, y: -1.2 }]);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    const edge = await p.at(() => S.edge);
    await p.drag(await p.at(() => S.can.parts[0].body.translation()), { x: edge - 0.45, y: -2.9 });
    await p.expect('can on the shelf, spout over the bucket', () => { const t = S.can.parts[0].body.translation(); return t.y < -2.5 && t.x > S.edge - 0.9 && t.x < S.edge && Math.abs(S.can.parts[0].body.rotation()) < 0.1; });
    await p.play();
    await p.wait(500);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.can.parts[0], { x: -0.17, y: 0.1 })));
    await p.wait(1500);
    await p.expect('can tipped, pouring', () => S.can.parts[0].body.rotation() > 0.5);
    await p.expect('water in the bucket', () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) > 20);
    await p.wait(1500);
    await p.log('in bucket', () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }));
    await p.expect('flashlight on', () => S.light.state.on);
    await p.wait(3000);
  },
  goal: () => S.light.state.on && S.car.parts[0].body.translation().x > 3,
};
