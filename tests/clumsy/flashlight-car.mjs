export default {
  name: 'flashlight-car',
  idea: 'tap the flashlight on: the solar car in its beam drives off and knocks over the domino',
  setup: () => {
    const g = window.kcl.game;
    S.light = g.add('flashlight', -2.4, -0.15, { on: false });
    S.car = g.add('solarcar', -0.6, -0.3);
    S.domino = g.add('domino', 2.2, -0.4);
  },
  async play(p) {
    await p.wait(600);
    await p.tap(await p.at(() => S.light.parts[0].body.translation()));
    await p.wait(300);
    await p.expect('flashlight on', () => S.light.state.on);
    await p.wait(3500);
  },
  goal: () => Math.abs(Math.sin(S.domino.parts[0].body.rotation())) > 0.5,
};
