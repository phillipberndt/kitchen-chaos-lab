export default {
  name: 'rod-keys-buildtap',
  idea: 'build mode: the fishing rod lies planted on a shelf; hang the keys on its hook and tap the rod (set to reel in), play: it reels the keys up to its tip',
  build: true,
  setup: () => {
    const { game: g, makeStroke, buildRelease } = window.kcl;
    makeStroke(g, [{ x: -1.7, y: -3 }, { x: 0, y: -3 }]);
    S.rod = g.add('fishingrod', -1.1, -3.3);
    buildRelease(g, [S.rod], S.rod, S.rod.parts[0]);
    S.keys = g.add('keys', 1.4, -0.3);
  },
  async play(p) {
    await p.sleep(300);
    await p.expect('rod planted', () => !!S.rod.state.plant);
    const bend = await p.at(() => window.kcl.game.localToWorld(S.rod.parts[2], { x: 0, y: 0.08 }));
    await p.drag(await p.at(() => S.keys.parts[0].body.translation()), { x: bend.x, y: bend.y + 0.15 }, { dropErr: 0.2 });
    await p.expect('keys on the hook', () => S.rod.state.hooked.some((h) => h.e === S.keys.id));
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.rod.parts[0], { x: -0.1, y: 0 })));
    await p.expect('set to reel in', () => S.rod.state.reel < 0 && !!S.rod.state.plant);
    await p.play();
    await p.wait(2500);
    await p.log('keys y', () => +S.keys.parts[0].body.translation().y.toFixed(2));
  },
  goal: () => S.rod.state.len < 0.4 && S.rod.state.hooked.some((h) => h.e === S.keys.id) && S.keys.parts[0].body.translation().y < -1.9,
};
