export default {
  name: 'rod-popper-clapper',
  idea: 'build mode: the fishing rod lies planted on a shelf; let its hook go at the ring of the party popper on the floor, play, tap the rod: reeling in pulls the string, the popper bangs and the clapper beside it hears it and switches the fan on',
  build: true,
  setup: () => {
    const { game: g, makeStroke, buildRelease } = window.kcl;
    makeStroke(g, [{ x: -1.7, y: -3 }, { x: 0, y: -3 }]);
    S.rod = g.add('fishingrod', -1.1, -3.3);
    buildRelease(g, [S.rod], S.rod, S.rod.parts[0]);
    S.popper = g.add('popper', 2.2, -0.2);
    buildRelease(g, [S.popper], S.popper, S.popper.parts[0]);
    S.clapper = g.add('clapper', 3.6, -0.25);
    S.fan = g.add('fan', 4.9, -0.35, { on: false });
  },
  async play(p) {
    await p.sleep(300);
    const ring = await p.at(() => S.popper.parts.at(-1).body.translation());
    await p.drag(await p.at(() => S.rod.parts[2].body.translation()), ring, { dropErr: 0.12 });
    await p.expect('ring on the hook', () => S.rod.state.hooked.some((h) => h.e === S.popper.id));
    await p.play();
    await p.wait(500);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.rod.parts[0], { x: -0.1, y: 0 })));
    await p.wait(3500);
    await p.expect('popped', () => S.popper.state.spent);
  },
  goal: () => S.popper.state.spent && S.fan.state.on,
};
