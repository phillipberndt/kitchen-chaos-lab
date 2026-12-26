export default {
  name: 'marble-toaster-switch',
  idea: 'put the marble at the top of the ramp: it rolls down into the running toaster\'s switch and switches it off, and the bread pops out early',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', 1.6, -0.56);
    S.bread = g.add('bread', 1.6, -1.6);
    S.toaster.def.catchRelease(g, S.toaster, S.bread);
    window.kcl.buildRelease(g, [S.bread], S.bread, S.bread.parts[0]);
    S.toaster.state.press = 0.6;
    window.kcl.makeStroke(g, [{ x: -3.2, y: -2.2 }, { x: -0.6, y: -0.25 }]);
    S.marble = g.add('marble', 0.2, -0.2);
  },
  async play(p) {
    await p.wait(800);
    await p.expect('toasting', () => S.toaster.state.latched);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: -2.9, y: -2.7 }, { dropErr: 0.2 });
    await p.wait(2500);
    await p.expect('switched off', () => !S.toaster.state.on);
    await p.wait(800);
  },
  goal: () => !S.toaster.state.on && S.bread.state.toast < 0.6 && !S.toaster.state.latched,
};
