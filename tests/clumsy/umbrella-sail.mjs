export default {
  name: 'umbrella-sail',
  idea: 'open the umbrella lying on the floor, carry it in front of the running fan and let go: the wind sails it away',
  setup: () => {
    const g = window.kcl.game;
    S.fan = g.add('fan', 1.3, -0.35);
    S.u = g.add('umbrella', -0.8, -0.3);
    S.u.parts[0].body.setRotation(window.R() < 0.5 ? Math.PI / 2 : -Math.PI / 2, true);
  },
  async play(p) {
    await p.wait(1000);
    await p.tap(await p.at(() => S.u.parts[0].body.translation()));
    await p.wait(400);
    await p.expect('open', () => S.u.state.open);
    await p.drag(await p.at(() => S.u.parts[0].body.translation()), { x: 0.7, y: -1.0 });
    await p.expect('let go in the wind', () => (S.x0 = S.u.parts[0].body.translation().x) > 0.2);
    await p.wait(3500);
  },
  // Sailed at least two hands downwind from where it was let go.
  goal: () => S.u.parts[0].body.translation().x < S.x0 - 2,
};
