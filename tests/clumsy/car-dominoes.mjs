export default {
  name: 'car-dominoes',
  idea: 'pull the toy car back along the floor away from a domino row and let go: it drives into the row, which topples over instead of being shoved along',
  setup: () => {
    const g = window.kcl.game;
    S.car = g.add('toycar', 0.5, -0.2);
    S.dominoes = [-1.8, -1.4, -1.0, -0.6].map((x) => g.add('domino', x, -0.4));
  },
  async play(p) {
    await p.wait(500);
    await p.drag(await p.at(() => S.car.parts[0].body.translation()), { x: 1.6, y: -0.2 }, { dropErr: 0.1 });
    await p.wait(3000);
    await p.log('end', () => [S.car.parts[0].body.translation().x.toFixed(2), ...S.dominoes.map((d) => d.parts[0].body.translation().x.toFixed(2) + '/' + Math.sin(d.parts[0].body.rotation()).toFixed(2))]);
  },
  goal: () => S.dominoes.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.6),
};
