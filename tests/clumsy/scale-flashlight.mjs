export default {
  name: 'scale-flashlight',
  idea: 'drop the sandbag on the bathroom scale: past the mark it switches the flashlight on, and the solar car drives off in its beam',
  setup: () => {
    const g = window.kcl.game;
    S.scale = g.add('scale', -1.2, -0.15);
    S.bag = g.add('sandbag', -2.4, -2.6);
    window.kcl.makeStroke(g, [{ x: -3, y: -2.2 }, { x: -1.8, y: -2.2 }]);
    S.light = g.add('flashlight', 0.3, -0.15, { on: false });
    S.car = g.add('solarcar', 1.5, -0.3);
  },
  async play(p) {
    await p.wait(600);
    const s = await p.at(() => S.scale.parts[0].body.translation());
    await p.drag(await p.at(() => S.bag.parts[0].body.translation()), { x: s.x, y: s.y - 1.2 }, { dropErr: 0.2 });
    await p.wait(1000);
    await p.expect('flashlight on', () => S.light.state.on);
    await p.wait(2500);
  },
  goal: () => S.light.state.on && S.car.parts[0].body.translation().x > 3,
};
