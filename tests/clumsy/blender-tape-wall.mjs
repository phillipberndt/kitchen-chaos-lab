export default {
  name: 'blender-tape-wall',
  idea: 'drop a coin sloppily into the running blender: it is shot out to the left and caught by a tape roll stuck on a board standing there',
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.blender = g.add('blender', 1.2, -0.7);
    makeStroke(g, [{ x: -0.9, y: -3 }, { x: -0.9, y: -0.1 }]);
    // Stuck on the board's side, as if thrown at it.
    S.tape = g.add('tape', -0.63, -1.2, { glue: [{ other: 0, part: -1, a: { x: 0, y: 0 }, b: { x: -0.63, y: -1.2 }, rel: 0 }] });
    S.tape.def.restoreLinks(g, S.tape);
    S.coin = g.add('coin', 2.6, -0.1, { flat: true });
  },
  async play(p) {
    await p.wait(600);
    const b = await p.at(() => S.blender.parts[0].body.translation());
    await p.drag(await p.at(() => S.coin.parts[0].body.translation()), { x: b.x, y: b.y - 1.6 });
    await p.wait(3000);
  },
  goal: () => S.tape.state.carried.some((c) => c.kind === 'coin'),
};
