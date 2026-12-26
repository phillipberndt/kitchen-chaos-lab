export default {
  name: 'fan-duck-bell',
  idea: 'set the rubber duck down in front of the running fan: the wind blows it along the floor into the desk bell, which rings',
  setup: () => {
    const g = window.kcl.game;
    S.fan = g.add('fan', 2.6, -0.35);
    S.bell = g.add('bell', -0.9, -0.2);
    S.duck = g.add('duck', 0.4, -2.5);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  build: false,
  async play(p) {
    await p.wait(300);
    await p.drag(await p.at(() => S.duck.parts[0].body.translation()), { x: 1.5, y: -0.6 });
    await p.wait(4000);
    await p.log('duck at', () => +S.duck.parts[0].body.translation().x.toFixed(2));
  },
  goal: () => S.rang,
};
