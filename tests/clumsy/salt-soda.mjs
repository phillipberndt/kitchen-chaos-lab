export default {
  name: 'salt-soda',
  idea: 'build mode: set the salt shaker on a shelf\'s end after a domino, stand the soda bottle under the end and tap its cap off; play: the domino knocks the shaker over, its salt pours into the open neck and the soda fizzes up into a geyser',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.8, y: -2.6 }, { x: 0.05, y: -2.6 }]);
    S.row = [-1.3].map((x) => g.add('domino', x, -3.0));
    S.row[0].parts[0].body.setRotation(0.3, true);
    S.salt = g.add('saltshaker', -0.65, -2.97);
    S.soda = g.add('soda', 2.4, -0.6);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.soda.parts[0].body.translation()), { x: 0.3, y: -0.8 }, { dropErr: 0.15 });
    await p.tap(await p.at(() => S.soda.parts[0].body.translation()));
    await p.expect('soda open under the shelf end', () => { const x = S.soda.parts[0].body.translation().x; return S.soda.state.open && x > 0 && x < 0.7; });
    await p.play();
    await p.at(() => { S.jet = 0; const g = window.kcl.game, st = g.step.bind(g); g.step = () => { st(); S.jet = Math.max(S.jet, S.soda.state.jet); S.fizz = Math.max(S.fizz ?? 0, S.soda.state.fizz); }; });
    await p.wait(5000);
    await p.log('fizz', () => [+(S.fizz ?? 0).toFixed(2), +S.soda.state.soda.toFixed(2), S.soda.parts[0].body.translation().x.toFixed(2)]);
  },
  goal: () => S.jet > 0,
};
