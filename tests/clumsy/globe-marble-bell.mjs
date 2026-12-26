export default {
  name: 'globe-marble-bell',
  idea: 'build mode: a marble waits on a ramp down onto a desk globe; tap the globe\'s right side to set it spinning, play: the marble rolls onto its top and is thrown off onto the desk bell beyond',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -3, y: -1.8 }, { x: -0.7, y: -1.1 }]);
    S.marble = g.add('marble', -2.7, -1.95);
    S.globe = g.add('globe', 0, -0.05);
    S.bell = g.add('bell', 1.7, -0.25);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.tap(await p.at(() => { const c = S.globe.parts[1].body.translation(); return { x: c.x + 0.22, y: c.y }; }));
    await p.expect('still on its stand', () => !S.globe.state.off);
    await p.expect('set to spin, top going right', () => S.globe.state.spin > 0);
    await p.play();
    for (let i = 0; i < 25; i++) { await p.wait(150); await p.at(() => { S.rang ||= S.bell.state.ring > 0; }); }
    await p.expect('globe spun', () => S.globe.parts[1].body.angvel() > 1);
  },
  goal: () => S.rang,
};
