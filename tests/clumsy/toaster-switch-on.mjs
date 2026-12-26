export default {
  name: 'toaster-switch-on',
  idea: 'build mode: a switched-off toaster with bread in it: tap beside its switch to turn it on and push the lever, press play: the bread toasts',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56, { on: false });
    S.bread = g.add('bread', -0.4, -1.6);
    S.toaster.def.catchRelease(g, S.toaster, S.bread);
    window.kcl.buildRelease(g, [S.bread], S.bread, S.bread.parts[0]);
  },
  async play(p) {
    await p.sleep(300);
    await p.expect('bread in slot', () => window.kcl.game.inSensor(S.toaster.rt.slot).some((s) => s.entity === S.bread));
    // 20 to 25 px off the switch's middle (and the finger's own aim error on top): left, below or in between.
    const a = Math.PI * (0.4 + 0.6 * p.r()), d = (20 + 5 * p.r()) / (await p.at(() => window.kcl.cam.scale()));
    const sw = await p.at(() => window.kcl.game.localToWorld(S.toaster.parts[0], { x: -0.46, y: 0.22 }));
    await p.tap({ x: sw.x + Math.cos(a) * d, y: sw.y + Math.sin(a) * d });
    await p.expect('switched on', () => S.toaster.state.on);
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.expect('lever down, still on', () => S.toaster.state.press > 0 && S.toaster.state.on);
    await p.play();
    await p.wait(800);
    await p.expect('toaster started', () => S.toaster.state.latched);
    await p.wait(7000);
  },
  goal: () => S.bread.state.toast >= 0.9,
};
