export default {
  name: 'toaster-switch-off',
  idea: 'tap beside a running toaster\'s switch to turn it off, then push its lever: it pops straight back up and throws the bread out untoasted',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    S.bread = g.add('bread', -0.4, -1.6);
    S.toaster.def.catchRelease(g, S.toaster, S.bread);
    window.kcl.buildRelease(g, [S.bread], S.bread, S.bread.parts[0]);
  },
  async play(p) {
    await p.wait(800);
    // 20 to 25 px off the switch's middle (and the finger's own aim error on top): left, below or in between.
    const a = Math.PI * (0.4 + 0.6 * p.r()), d = (20 + 5 * p.r()) / (await p.at(() => window.kcl.cam.scale()));
    const sw = await p.at(() => window.kcl.game.localToWorld(S.toaster.parts[0], { x: -0.46, y: 0.22 }));
    await p.tap({ x: sw.x + Math.cos(a) * d, y: sw.y + Math.sin(a) * d });
    await p.expect('switched off', () => !S.toaster.state.on);
    await p.at(() => { window.__maxRise = 0; const y0 = S.bread.parts[0].body.translation().y; window.__iv = setInterval(() => { window.__maxRise = Math.max(window.__maxRise, y0 - S.bread.parts[0].body.translation().y); }, 30); });
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(1500);
    await p.expect('not heating', () => !S.toaster.state.latched);
  },
  goal: () => !S.toaster.state.on && !S.toaster.state.latched && window.__maxRise > 0.5 && S.bread.state.toast < 0.05,
};
