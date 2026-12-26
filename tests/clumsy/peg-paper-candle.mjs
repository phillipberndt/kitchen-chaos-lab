export default {
  name: 'peg-paper-candle',
  idea: 'build mode: clip the clothes peg onto the end of a shelf, hang a sheet of paper from its jaw and set the candle down under the paper; play: the paper catches fire and burns away, the peg stays clipped on the shelf',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: -1.6, y: -1.95 }, { x: 0.4, y: -1.95 }]);
    S.peg = g.add('clothespeg', 2.2, -0.09);
    S.paper = g.add('paper', -1, -0.03);
    S.candle = g.add('candle', 2.9, -0.5);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.peg.parts[0].body.translation()), { x: 0.55, y: -1.95 }, { dropErr: 0.15 });
    await p.expect('peg on the shelf', () => S.peg.state.clips.length > 0);
    const jaw = await p.at(() => window.kcl.game.localToWorld(S.peg.parts[0], { x: -0.25, y: 0 }));
    await p.drag(await p.at(() => S.paper.parts[0].body.translation()), { x: jaw.x + 0.2, y: jaw.y + 0.2 }, { dropErr: 0.15 });
    await p.expect('paper in the peg', () => S.peg.state.clips.some((c) => c.e === S.paper.id));
    await p.drag(await p.at(() => S.candle.parts[0].body.translation()), { x: jaw.x, y: -0.5 }, { dropErr: 0.15 });
    await p.play();
    await p.wait(5000);
    await p.expect('paper burnt', () => !!S.paper.removed);
  },
  goal: () => !S.peg.removed && S.peg.parts[0].body.translation().y < -1.7 && S.peg.state.clips.length > 0,
};
