export default {
  name: 'ice-toaster-bucket',
  idea: 'build mode: put the ice cube on the end of the shelf over the toaster, play, push the toaster\'s lever: its heat melts the cube, and the water drips off the shelf into the bucket below',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    window.kcl.makeStroke(g, [{ x: -1.4, y: -1.7 }, { x: 0.2, y: -1.7 }]);
    S.bucket = g.add('bucket', 0.55, -0.43);
    S.ice = g.add('ice', 2.4, -0.21);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.ice.parts[0].body.translation()), { x: -0.05, y: -2.0 }, { dropErr: 0.15 });
    await p.expect('ice on the shelf', () => { const t = S.ice.parts[0].body.translation(); return t.y < -1.7 && t.y > -2.1 && t.x > -0.7 && t.x < 0.25; });
    await p.play();
    await p.wait(300);
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(500);
    await p.expect('toaster heating', () => S.toaster.state.latched);
    await p.wait(11000);
  },
  goal: () => S.ice.removed && window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) >= 4,
};
