export default {
  name: 'drill-arm-dominoes',
  idea: 'build mode: let go of the drill with its bit in the end of a board on the wall, play: the board turns on the bit like a crank arm and bats over a domino row',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.arm = makeStroke(g, [{ x: -2.5, y: -1.7 }, { x: -1.3, y: -1.7 }]);
    S.d = [-1.2, -0.75, -0.3, 0.15, 0.6].map((x) => g.add('domino', x, -0.4));
    S.drill = g.add('drill', 2.4, -0.45);
  },
  async play(p) {
    await p.sleep(300);
    const grip = await p.at(() => window.kcl.game.localToWorld(S.drill.parts[0], { x: 0.15, y: -0.27 }));
    // The tip into the board's right end: the drill's middle is 0.78 right of and 0.28 below the tip.
    await p.drag(grip, { x: -1.45 + 0.78 + 0.15, y: -1.7 + 0.28 - 0.27 }, { dropErr: 0.12 });
    await p.expect('drilled into the board', () => !!S.drill.state.arm);
    await p.play();
    await p.wait(3500);
  },
  goal: () => S.d.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5).length >= 3,
};
