export default {
  name: 'dominoes-flowerpot-balloon',
  idea: 'build mode: set the flower pot down at the end of a shelf with a domino row on it, a balloon on the floor below, the first domino leaning on to the next; play: the last domino knocks the pot off the shelf, it smashes on the floor and a shard pops the balloon',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -3, y: -1.8 }, { x: 0.2, y: -1.8 }]);
    S.row = [-2.0, -1.5, -1.0].map((x) => g.add('domino', x, -2.25));
    S.row[0].parts[0].body.setRotation(0.3, true);
    S.balloon = g.add('balloon', 1.3, -0.6);
    S.pot = g.add('flowerpot', 2.6, -0.62);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.pot.parts[0].body.translation()), { x: -0.25, y: -2.7 }, { dropErr: 0.15 });
    await p.expect('pot set down at the shelf end', () => { const t = S.pot.parts[0].body.translation(); return t.x > -0.6 && t.x < 0.15 && t.y < -2; });
    await p.play();
    await p.wait(2500);
    await p.expect('pot smashed', () => !!S.pot.removed);
    await p.wait(1000);
  },
  goal: () => !!S.balloon.removed,
};
