export default {
  name: 'rod-shelf-teddy',
  idea: 'a claw machine: build mode: lay the fishing rod on a shelf with its tip out over the end, drag its hook to the teddy bear\'s head on the floor, play, tap the rod: it reels the bear up off the floor',
  build: true,
  setup: () => {
    const { game: g, makeStroke, buildRelease } = window.kcl;
    makeStroke(g, [{ x: -1.7, y: -3 }, { x: 0, y: -3 }]);
    S.rod = g.add('fishingrod', -0.7, -0.2);
    buildRelease(g, [S.rod], S.rod, S.rod.parts[0]);
    S.bear = g.add('teddy', 1.5, -0.34);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.rod.parts[0].body.translation()), { x: -1.1, y: -3.3 }, { dropErr: 0.2 });
    await p.expect('rod planted on the shelf', () => S.rod.state.plant && S.rod.parts[0].body.translation().y < -2.9);
    const head = await p.at(() => window.kcl.game.localToWorld(S.bear.parts.find((q) => q.tag === 'head'), { x: -0.01, y: -0.15 }));
    await p.drag(await p.at(() => S.rod.parts[2].body.translation()), head, { dropErr: 0.15 });
    await p.expect('bear on the hook', () => S.rod.state.hooked.some((h) => h.e === S.bear.id));
    await p.play();
    await p.wait(500);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.y0 = S.bear.parts[0].body.translation().y; S.top = S.y0; g.step = () => { st(); S.top = Math.min(S.top, S.bear.parts[0].body.translation().y); }; });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.rod.parts[0], { x: -0.1, y: 0 })));
    await p.wait(3500);
  },
  goal: () => S.top < S.y0 - 1.2,
};
