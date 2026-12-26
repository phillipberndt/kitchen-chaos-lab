export default {
  name: 'train-wheelbarrow-dominoes',
  idea: 'build mode: lift the wheelbarrow onto a shelf in front of a toy train and drop a marble into its tray; play: the train pushes it off the shelf end, it tips forward and dumps the marble onto a ramp below, which rolls it into a domino row',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -3.4, y: -1.6 }, { x: -0.2, y: -1.6 }]);
    makeStroke(g, [{ x: 0, y: -1.15 }, { x: 1.6, y: -0.1 }]);
    S.train = g.add('toytrain', -2.75, -1.95);
    S.barrow = g.add('wheelbarrow', -1.1, -0.6);
    S.marble = g.add('marble', 0.6, -0.2);
    S.row = [2.0, 2.45, 2.9].map((x) => g.add('domino', x, -0.4));
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.barrow.parts[0].body.translation()), { x: -0.9, y: -2.6 }, { dropErr: 0.15 });
    await p.expect('barrow on the shelf', () => { const t = S.barrow.parts[0].body.translation(); return t.y < -2 && t.x > -1.3 && t.x < -0.6; });
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), await p.at(() => ({ x: S.barrow.parts[0].body.translation().x, y: -3.2 })));
    await p.expect('marble in the tray', () => { const m = S.marble.parts[0].body.translation(), t = S.barrow.parts[0].body.translation(); return Math.abs(m.x - t.x) < 0.4 && Math.abs(m.y - t.y) < 0.3; });
    await p.play();
    await p.wait(3000);
    await p.expect('marble dumped', () => { const m = S.marble.parts[0].body.translation(), t = S.barrow.parts[0].body.translation(); return Math.hypot(m.x - t.x, m.y - t.y) > 0.8; });
    await p.wait(2000);
  },
  goal: () => S.row.every((d) => Math.abs(d.parts[0].body.rotation()) > 0.5),
};
