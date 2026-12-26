export default {
  name: 'tap-bucket-seesaw',
  idea: 'build mode: the bucket stands on the raised end of the seesaw, a bunch of keys holds the low end down; hang the kitchen tap over the bucket and play: the water filling it outweighs the keys and the seesaw tips',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.seesaw = g.add('seesaw', 0, -0.25);
    g.refresh();
    const hi = g.localToWorld(S.seesaw.parts[1], { x: 0.48, y: -0.5 }), lo = g.localToWorld(S.seesaw.parts[1], { x: -0.6, y: -0.3 });
    S.bucket = g.add('bucket', hi.x, hi.y - 0.2);
    S.keys = g.add('keys', lo.x, lo.y - 0.1);
    S.tap = g.add('tap', 2.6, -3.2);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    const b = await p.at(() => S.bucket.parts[0].body.translation());
    // The tap's middle is left of its spout.
    await p.drag(await p.at(() => S.tap.parts[0].body.translation()), { x: b.x - 0.28, y: b.y - 1.8 });
    await p.expect('tap over the bucket', () => { const t = S.tap.parts[0].body.translation(), b = S.bucket.parts[0].body.translation(); return Math.abs(t.x + 0.275 - b.x) < 0.3 && t.y < b.y - 0.8; });
    await p.play();
    await p.expect('seesaw still down at the keys', () => S.seesaw.parts[1].body.rotation() < -0.3);
    await p.wait(4000);
  },
  goal: () => S.seesaw.parts[1].body.rotation() > 0.2,
};
