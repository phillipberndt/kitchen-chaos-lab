export default {
  name: 'saw-shelf-teacup',
  idea: 'put the saw on a shelf and saw to and fro with a finger: the shelf comes apart, both ends swing down on their nails and the teacup on it falls and smashes',
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.shelf = makeStroke(g, [{ x: -1.9, y: -2.3 }, { x: 0.5, y: -2.3 }]);
    S.cup = g.add('teacup', -1.3, -2.55);
    S.saw = g.add('saw', 2.3, -0.04);
  },
  async play(p) {
    await p.wait(600);
    const grip = await p.at(() => window.kcl.game.localToWorld(S.saw.parts[0], { x: 0.2, y: -0.15 }));
    // Onto the shelf, right of the cup, then to and fro along it and let go.
    const [ax, ay] = await p.scr(grip), on = await p.scr({ x: -0.3 + p.r.pm(0.2), y: -2.5 });
    const s = (await p.scr({ x: 1, y: 0 }))[0] - (await p.scr({ x: 0, y: 0 }))[0];
    await p.touch('touchStart', ax, ay);
    await p.note('drag hit');
    await p.sleep(60);
    await p.path(ax, ay, on[0], on[1]);
    for (let i = 0; i < 4; i++) {
      const dx = (0.35 + p.r() * 0.2) * s * (i % 2 ? 1 : -1);
      await p.path(on[0], on[1] + p.r.pm(4), on[0] + dx, on[1] + p.r.pm(6));
    }
    await p.touch('touchEnd');
    await p.wait(400);
    await p.expect('shelf cut', () => S.shelf.removed);
    await p.wait(2000);
  },
  goal: () => !!S.cup.removed || !!S.cup.state.broken,
};
