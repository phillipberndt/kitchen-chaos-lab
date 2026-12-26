export default {
  name: 'kettle-toaster',
  idea: 'put the kettle, switched off, on top of a toaster and start the toaster to boil it',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    S.kettle = g.add('kettle', 2.2, -0.43, { on: false });
    window.__boiled = false;
  },
  async play(p) {
    await p.wait(800);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    await p.drag(await p.at(() => S.kettle.parts[0].body.translation()), { x: t.x, y: t.y - 1.3 });
    await p.wait(1000);
    await p.expect('kettle on the toaster', () => {
      const k = S.kettle.parts[0].body, t = S.toaster.parts[0].body.translation();
      return Math.abs(k.translation().x - t.x) < 0.6 && k.translation().y < t.y - 0.8 && Math.cos(k.rotation()) > 0.95;
    });
    await p.at(() => { window.__iv = setInterval(() => { if (S.kettle.state.water >= 100) window.__boiled = true; }, 50); });
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(500);
    await p.expect('toaster started', () => S.toaster.state.latched);
    await p.wait(6500);
  },
  goal: () => window.__boiled,
};
