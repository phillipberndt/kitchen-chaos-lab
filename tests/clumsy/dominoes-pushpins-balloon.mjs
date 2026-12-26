export default {
  name: 'dominoes-pushpins-balloon',
  idea: 'build mode: set the pushpin box down at the end of a domino row, a balloon beyond it, the first domino of the row leaning on to the next; play: the last one knocks the box over and its spilled pins pop the balloon',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.row = [-2.2, -1.65, -1.1].map((x) => g.add('domino', x, -0.4));
    S.row[0].parts[0].body.setRotation(0.3, true);
    S.balloon = g.add('balloon', 1.15, -0.55);
    S.box = g.add('pushpinbox', 2.8, -0.22);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.box.parts[0].body.translation()), { x: -0.45, y: -0.5 }, { dropErr: 0.15 });
    await p.expect('box set down past the row', () => { const x = S.box.parts[0].body.translation().x; return x > -0.8 && x < -0.1; });
    await p.play();
    await p.wait(1500);
    await p.expect('box spilled', () => S.box.state.pins === 0);
    await p.wait(1500);
  },
  goal: () => !!S.balloon.removed,
};
