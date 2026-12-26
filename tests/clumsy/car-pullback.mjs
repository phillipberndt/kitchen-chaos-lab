export default {
  name: 'car-pullback',
  idea: 'pull the toy car back along the floor and let go: it drives off and knocks a domino over',
  setup: () => {
    const g = window.kcl.game;
    S.car = g.add('toycar', -0.5, -0.25);
    S.domino = g.add('domino', 2.6, -0.4);
  },
  async play(p) {
    await p.wait(800);
    const c = await p.at(() => S.car.parts[0].body.translation());
    await p.drag(c, { x: c.x - 1.3, y: c.y });
    await p.log('pull', () => [+S.car.state.wind.toFixed(2), S.car.state.dir]);
    await p.expect('wound up', () => S.car.state.wind > 0.5 && S.car.state.dir === 1);
    await p.wait(3000);
  },
  goal: () => Math.abs(Math.sin(S.domino.parts[0].body.rotation())) > 0.8,
};
