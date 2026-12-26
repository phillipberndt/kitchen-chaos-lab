export default {
  name: 'toast-smoke-clapper',
  idea: 'put a slice that has been toasted twice already into the toaster and push the lever: it burns and smokes, which sets off the smoke detector above; its beep makes the clapper switch the fan on',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.6, -0.56);
    S.bread = g.add('bread', 1.6, -0.4, { toast: 2.3 });
    S.detector = g.add('smokedetector', -0.6, -3.4);
    S.clapper = g.add('clapper', 2.6, -0.25);
    S.fan = g.add('fan', 3.8, -0.35, { on: false });
  },
  async play(p) {
    await p.wait(600);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    await p.drag(await p.at(() => S.bread.parts[0].body.translation()), { x: t.x, y: t.y - 1.6 });
    await p.wait(800);
    await p.expect('bread in slot', () => window.kcl.game.inSensor(S.toaster.rt.slot).some((s) => s.entity === S.bread));
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(500);
    await p.expect('toaster started', () => S.toaster.state.latched);
    await p.wait(5000);
    await p.expect('detector beeping', () => S.detector.state.alarm > 0 || S.fan.state.on);
    await p.wait(1000);
  },
  goal: () => S.fan.state.on,
};
