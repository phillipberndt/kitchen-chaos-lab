export default {
  name: 'tap-bucket-duck',
  idea: 'build mode: hang the kitchen tap over the bucket and play; once the bucket is full, turn the tap off and drop the rubber duck in: it floats upright on the water at the rim',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.bucket = g.add('bucket', -0.8, -0.43);
    S.duck = g.add('duck', 1.6, -0.3);
    S.tap = g.add('tap', 2.4, -2.6);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    const b = await p.at(() => S.bucket.parts[0].body.translation());
    await p.drag(await p.at(() => S.tap.parts[0].body.translation()), { x: b.x - 0.28, y: b.y - 2.2 });
    await p.expect('tap over the bucket', () => { const t = S.tap.parts[0].body.translation(), b = S.bucket.parts[0].body.translation(); return Math.abs(t.x + 0.275 - b.x) < 0.3; });
    await p.play();
    await p.wait(1000);
    await p.tap(await p.at(() => S.tap.parts[0].body.translation()));
    await p.expect('tap off', () => !S.tap.state.on);
    await p.wait(300);
    await p.drag(await p.at(() => S.duck.parts[0].body.translation()), { x: b.x + 0.1, y: b.y - 1.1 });
    await p.wait(300);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.low = -Infinity; S.top = Infinity; g.step = () => { st(); const y = S.duck.parts[0].body.translation().y; S.low = Math.max(S.low, y); S.top = Math.min(S.top, y); }; });
    await p.wait(2500);
  },
  // Afloat at the rim, upright, over the bucket.
  goal: () => {
    const d = S.duck.parts[0].body, l = window.kcl.game.worldToLocal(S.bucket.parts[0], d.translation());
    return Math.cos(d.rotation()) > 0.8 && Math.abs(l.x) < 0.6 && l.y < -0.45 && l.y > -1.2;
  },
};
