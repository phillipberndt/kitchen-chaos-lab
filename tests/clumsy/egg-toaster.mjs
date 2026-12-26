export default {
  name: 'egg-toaster',
  idea: 'start the toaster, crack an egg into it from above, get a fried egg',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    S.egg = g.add('egg', 2.4, -0.25);
  },
  async play(p) {
    await p.wait(800);
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(300);
    await p.expect('toaster started', () => S.toaster.state.latched);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    await p.drag(await p.at(() => S.egg.parts[0].body.translation()), { x: t.x, y: t.y - 2.2 });
    await p.wait(1000);
    await p.expect('egg cracked on the toaster', () => S.egg.state.broken && Math.abs(S.egg.parts[0].body.translation().x - S.toaster.parts[0].body.translation().x) < 0.9);
    await p.wait(6000);
  },
  goal: () => !!S.egg.state.fried,
};
