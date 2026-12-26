export default {
  name: 'rocket-toaster',
  idea: 'put the toy rocket into a toaster and start it: the heat lights the fuse and it launches out of the slot',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    S.rocket = g.add('rocket', 2.2, -0.3);
    S.rocket.parts[0].body.setRotation(Math.PI / 2, true); // lying on the floor
  },
  async play(p) {
    await p.wait(800);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    await p.drag(await p.at(() => S.rocket.parts[0].body.translation()), { x: t.x, y: t.y - 1.6 });
    await p.wait(1000);
    await p.expect('rocket in slot', () => window.kcl.game.inSensor(S.toaster.rt.slot).some((s) => s.entity === S.rocket));
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(500);
    await p.expect('toaster started', () => S.toaster.state.latched || S.rocket.state.lit);
    await p.wait(5000);
  },
  goal: () => S.rocket.state.fuel < 0.5,
};
