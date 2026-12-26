export default {
  name: 'cradle-marble',
  idea: 'draw a ramp down to the Newton\'s cradle and let a marble roll down it into the end ball: the far ball knocks over a domino',
  setup: () => {
    const g = window.kcl.game;
    S.c = g.add('cradle', 0.9, -0.65);
    S.m = g.add('marble', 3, -0.2);
    S.d = g.add('domino', 2.05, -0.4);
  },
  async play(p) {
    await p.wait(600);
    await p.draw([{ x: -2.4, y: -1.9 }, { x: -0.3, y: -0.2 }]);
    await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.wait(600);
    await p.drag(await p.at(() => S.m.parts[0].body.translation()), { x: -2.1, y: -2.5 }, { dropErr: 0.2 });
    await p.wait(3500);
    await p.expect('marble reached the cradle', () => S.m.parts[0].body.translation().x > -0.3);
  },
  goal: () => Math.abs(Math.sin(S.d.parts[0].body.rotation())) > 0.5,
};
