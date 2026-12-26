export default {
  name: 'solarcar-shadow',
  idea: 'a solar car waits in the shadow of a standing domino in a flashlight beam; tap the domino over and the car drives off in the light',
  setup: () => {
    const g = window.kcl.game;
    S.book = g.add('book', -2.4, -0.15);
    S.light = g.add('flashlight', -2.4, -0.45);
    S.domino = g.add('domino', 0.1, -0.4);
    S.car = g.add('solarcar', 1.4, -0.3);
  },
  async play(p) {
    await p.wait(1000);
    await p.expect('car waits in the shadow', () => Math.abs(S.car.parts[0].body.linvel().x) < 0.05 && Math.abs(S.car.parts[0].body.translation().x - 1.4) < 0.1);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.domino.parts[0], { x: 0, y: -0.32 })));
    await p.wait(1000);
    await p.expect('domino down', () => Math.abs(Math.sin(S.domino.parts[0].body.rotation())) > 0.7);
    await p.wait(2000);
  },
  goal: () => S.car.parts[0].body.translation().x > 3,
};
