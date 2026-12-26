export default {
  name: 'piggy-bowling',
  idea: 'drop the bowling ball on the piggy bank: it smashes, and its coins roll out and knock over the dominoes on both sides',
  setup: () => {
    const g = window.kcl.game;
    S.pig = g.add('piggybank', 0, -0.34);
    S.ball = g.add('bowlingball', 2, -0.4);
    S.dominoes = [-2.9, -2.4, 2.9].map((x) => g.add('domino', x, -0.4));
  },
  async play(p) {
    await p.wait(600);
    const pig = await p.at(() => S.pig.parts[0].body.translation());
    await p.drag(await p.at(() => S.ball.parts[0].body.translation()), { x: pig.x, y: pig.y - 1.6 }, { dropErr: 0.15 });
    await p.wait(700);
    await p.expect('pig smashed', () => !!S.pig.removed);
    await p.wait(2500);
  },
  goal: () => S.dominoes.some((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5),
};
