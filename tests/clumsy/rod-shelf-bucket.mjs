export default {
  name: 'rod-shelf-bucket',
  idea: 'build mode: lay the fishing rod on a shelf with its tip out over the end and let its hook go at the bucket\'s bail on the floor, play, tap the rod: it reels the bucket up off the floor, the tip bending',
  build: true,
  setup: () => {
    const { game: g, makeStroke, buildRelease } = window.kcl;
    makeStroke(g, [{ x: -1.7, y: -3 }, { x: 0, y: -3 }]);
    S.rod = g.add('fishingrod', -0.7, -0.2);
    buildRelease(g, [S.rod], S.rod, S.rod.parts[0]);
    S.bucket = g.add('bucket', 1.5, -0.43);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.rod.parts[0].body.translation()), { x: -1.1, y: -3.3 }, { dropErr: 0.2 });
    await p.expect('rod planted on the shelf', () => S.rod.state.plant && S.rod.parts[0].body.translation().y < -2.9);
    const bail = await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0, y: -0.62 }));
    await p.drag(await p.at(() => S.rod.parts[2].body.translation()), bail, { dropErr: 0.15 });
    await p.expect('bucket on the hook', () => S.rod.state.hooked.some((h) => h.e === S.bucket.id));
    await p.play();
    await p.wait(500);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.y0 = S.bucket.parts[0].body.translation().y; S.top = S.y0; g.step = () => { st(); S.top = Math.min(S.top, S.bucket.parts[0].body.translation().y); }; });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.rod.parts[0], { x: -0.1, y: 0 })));
    await p.wait(3500);
    await p.log('len', () => +S.rod.state.len.toFixed(2));
  },
  goal: () => S.top < S.y0 - 1.2 && !!S.rod.state.plant,
};
