export default {
  name: 'hammer-shelf-piggy',
  idea: 'put the piggy bank under the end of a shelf, then tap the hammer standing at the shelf\'s edge, its face to the room: it whacks over the edge, falls head first and smashes the pig',
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.5, y: -1.6 }, { x: 0, y: -1.6 }]);
    S.hammer = g.add('hammer', -0.3, -2.16);
    S.pig = g.add('piggybank', 3, -0.34);
  },
  async play(p) {
    await p.wait(500);
    await p.drag(await p.at(() => S.pig.parts[0].body.translation()), { x: 0.8, y: -0.5 });
    await p.wait(600);
    await p.expect('pig under the shelf end', () => { const x = S.pig.parts[0].body.translation().x; return !S.pig.removed && x > 0.2 && x < 1.5; });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.hammer.parts[0], { x: -0.05, y: 0 })));
    await p.wait(600);
    await p.expect('hammer off the shelf', () => S.hammer.parts[0].body.translation().y > -1.5);
    await p.wait(1500);
  },
  goal: () => !!S.pig.removed,
};
