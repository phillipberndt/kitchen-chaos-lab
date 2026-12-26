export default {
  name: 'paint-dominoes-marble',
  idea: 'build mode: set the paint can down at the end of a domino row whose first domino leans on; play: the last domino knocks the can over, its lid pops and it pours a puddle; a marble then let go on a ramp rolls down into the puddle and sticks there, blue, before it reaches the can',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.row = [-2.2, -1.65, -1.1].map((x) => g.add('domino', x, -0.4));
    S.row[0].parts[0].body.setRotation(0.3, true);
    S.can = g.add('paintcan', 0.5, -0.3);
    makeStroke(g, [{ x: 2.2, y: -1.4 }, { x: 2.9, y: -1.4 }]);
    makeStroke(g, [{ x: 2.2, y: -1.4 }, { x: 1.5, y: -0.07 }]);
    S.marble = g.add('marble', 2.55, -1.67);
    S.puddles = () => [...g.entities.values()].filter((e) => e.def.kind === 'paintblob' && e.state.puddle);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.can.parts[0].body.translation()), { x: -0.45, y: -0.5 }, { dropErr: 0.15 });
    await p.expect('can set down past the row', () => { const t = S.can.parts[0].body.translation(); return t.x > -0.8 && t.x < -0.1 && t.y > -0.4; });
    await p.play();
    await p.wait(3500);
    await p.expect('lid popped and paint poured', () => !S.can.state.lid && S.puddles().length >= 4);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: 1.85, y: -1.5 });
    await p.wait(3500);
    await p.log('marble, can, lid at', () => [S.marble, S.can, ...[...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'paintlid')].map((e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; }));
  },
  goal: () => {
    const m = S.marble.parts[0].body.translation(), c = S.can.parts[0].body.translation();
    return !!S.marble.state.painted && S.puddles().some((e) => e.state.glue.some((g) => g.other === S.marble.id)) && m.x > c.x + 0.45;
  },
};
