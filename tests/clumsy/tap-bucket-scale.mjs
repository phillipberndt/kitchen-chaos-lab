export default {
  name: 'tap-bucket-scale',
  idea: 'build mode: hang the kitchen tap over the bucket on the bathroom scale and play: the water filling the bucket tips the scale past its mark, the flashlight comes on and the solar car drives off in its beam',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.scale = g.add('scale', -1.2, -0.15);
    S.bucket = g.add('bucket', -1.2, -0.75);
    S.tap = g.add('tap', 2.2, -3.2);
    S.light = g.add('flashlight', 0.3, -0.15, { on: false });
    S.car = g.add('solarcar', 1.5, -0.3);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    const b = await p.at(() => S.bucket.parts[0].body.translation());
    // The tap's middle is left of its spout.
    await p.drag(await p.at(() => S.tap.parts[0].body.translation()), { x: b.x - 0.28, y: b.y - 1.8 });
    await p.expect('tap over the bucket', () => { const t = S.tap.parts[0].body.translation(), b = S.bucket.parts[0].body.translation(); return Math.abs(t.x + 0.275 - b.x) < 0.3 && t.y < b.y - 0.8; });
    await p.play();
    await p.wait(3000);
    await p.expect('water in the bucket', () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) > 30);
    await p.expect('flashlight on', () => S.light.state.on);
    await p.wait(3000);
  },
  goal: () => S.light.state.on && S.car.parts[0].body.translation().x > 3,
};
