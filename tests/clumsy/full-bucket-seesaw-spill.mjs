export default {
  name: 'full-bucket-seesaw-spill',
  idea: 'build mode: tap the bucket standing on the raised end of the seesaw to fill it, play: its weight brings that end down, the bucket tilts with the plank and water spills over its low rim',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.seesaw = g.add('seesaw', 0, -0.25);
    g.refresh();
    const hi = g.localToWorld(S.seesaw.parts[1], { x: 0.48, y: -0.5 });
    S.bucket = g.add('bucket', hi.x, hi.y - 0.2);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0, y: 0.1 })));
    await p.expect('bucket full', () => S.bucket.state.full);
    await p.play();
    await p.wait(3000);
  },
  goal: () => {
    const g = window.kcl.game;
    return g.fluid.pool.live - g.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) > 10 && S.seesaw.parts[1].body.rotation() > 0.2;
  },
};
