export default {
  name: 'train-eraser-marble',
  idea: 'build mode: set the eraser down on a board ahead of a marble that a toy train is about to push; play: the train pushes the marble, the marble the eraser, the eraser rubs a gap into the board behind it and the marble drops through it',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.board = makeStroke(g, [{ x: -2.5, y: -1.5 }, { x: 2.5, y: -1.5 }]);
    S.train = g.add('toytrain', -1.9, -1.9);
    S.marble = g.add('marble', -1.25, -1.77);
    S.eraser = g.add('eraser', 1.7, -1.71);
    S.strokes = () => [...g.entities.values()].filter((e) => e.def.kind === 'stroke');
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.eraser.parts[0].body.translation()), { x: -0.65, y: -1.85 }, { dropErr: 0.15 });
    await p.expect('eraser on the board ahead of the marble', () => { const t = S.eraser.parts[0].body.translation(); return t.y < -1.5 && t.x > -1 && t.x < -0.2 && S.strokes().length === 1; });
    await p.play();
    await p.wait(2500);
    await p.expect('a gap rubbed into the board', () => S.strokes().length >= 2 && S.strokes().every((s) => !s.parts[0].body.isDynamic()));
    await p.wait(1000);
  },
  goal: () => { const t = S.marble.parts[0].body.translation(); return t.y > -0.5 && t.x > -2.3 && t.x < 2.3; },
};
