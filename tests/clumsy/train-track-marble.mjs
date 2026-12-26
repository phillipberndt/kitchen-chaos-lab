export default {
  name: 'train-track-marble',
  idea: 'build mode: draw a track in the air, set the toy train on it and a marble ahead of it, play: the train pushes the marble off the end of the track onto the domino row below, and turns round there',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.tr = g.add('toytrain', 0.4, -0.4);
    S.m = g.add('marble', -1.4, -0.2);
    S.ds = [0, 1, 2].map((i) => g.add('domino', 1.85 + i * 0.5, -0.4));
  },
  async play(p) {
    await p.sleep(300);
    await p.draw([{ x: -1.2, y: -1.5 }, { x: 1.5, y: -1.5 }]);
    await p.expect('track drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.drag(await p.at(() => S.tr.parts[0].body.translation()), { x: -0.6, y: -2.1 }, { dropErr: 0.2 });
    await p.expect('train on the track', () => { const t = S.tr.parts[0].body.translation(); return t.y < -1.2 && t.y > -2.4; });
    await p.drag(await p.at(() => S.m.parts[0].body.translation()), { x: 0.5, y: -1.9 }, { dropErr: 0.2 });
    await p.expect('marble on the track', () => { const t = S.m.parts[0].body.translation(); return t.y < -1.2 && t.x > S.tr.parts[0].body.translation().x; });
    await p.log('start', () => [S.tr, S.m].map((e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; }));
    await p.play();
    await p.wait(400); await p.log('t0', () => [S.tr.state.dir, S.tr.parts[0].body.rotation().toFixed(2), ...[S.tr, S.m].map((e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; })]);
    for (let i = 0; i < 3; i++) { await p.wait(2200); await p.log('t', () => [S.tr.state.dir, ...[S.tr, S.m].map((e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; })]); }
    await p.log('end', () => [S.tr.state.dir, ...[S.tr, S.m].map((e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; })]);
    await p.expect('train still on the track', () => S.tr.parts[0].body.translation().y < -1.2);
  },
  goal: () => S.ds.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5).length >= 2,
};
