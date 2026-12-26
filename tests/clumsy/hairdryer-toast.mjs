export default {
  name: 'hairdryer-toast',
  idea: 'stand the fallen hair dryer up right of a slice of bread, tap it on and toast the bread with hot air',
  setup: () => {
    const g = window.kcl.game, r = window.R;
    S.bread = g.add('bread', -2.4, -0.4);
    S.dryer = g.add('hairdryer', 1.3, -0.8, { on: false });
    S.dryer.parts.forEach((p) => p.body.setRotation(r() < 0.5 ? Math.PI / 2 : -Math.PI / 2, true));
  },
  async play(p) {
    await p.wait(1200);
    const b = await p.at(() => S.bread.parts[0].body.translation());
    await p.drag(await p.at(() => S.dryer.parts[0].body.translation()), { x: b.x + 1.6, y: -0.9 });
    await p.wait(1000);
    await p.expect('dryer upright', () => Math.cos(S.dryer.parts[0].body.rotation()) > 0.95);
    await p.tap(await p.at(() => S.dryer.parts[0].body.translation()));
    await p.wait(400);
    await p.expect('switched on', () => !!S.dryer.state.on);
    await p.wait(6000);
  },
  goal: () => S.bread.state.toast >= 0.5,
};
