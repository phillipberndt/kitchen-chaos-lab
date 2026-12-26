export default {
  name: 'peg-shelf-paper',
  idea: 'build mode: clip the clothes peg onto the end of a shelf, its lever sticking out, and hang a sheet of paper from its jaw; play, drop a marble onto the lever: the peg opens and peg and paper fall',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: -1.6, y: -2.6 }, { x: 0.4, y: -2.6 }]);
    S.peg = g.add('clothespeg', 2.2, -0.09);
    S.paper = g.add('paper', -1, -0.03);
    S.marble = g.add('marble', 2.6, -0.2);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.peg.parts[0].body.translation()), { x: 0.55, y: -2.6 }, { dropErr: 0.15 });
    await p.expect('peg on the shelf', () => S.peg.state.clips.length > 0);
    const jaw = await p.at(() => window.kcl.game.localToWorld(S.peg.parts[0], { x: -0.25, y: 0 }));
    await p.drag(await p.at(() => S.paper.parts[0].body.translation()), { x: jaw.x + 0.2, y: jaw.y + 0.2 }, { dropErr: 0.15 });
    await p.expect('paper in the peg', () => S.peg.state.clips.some((c) => c.e === S.paper.id));
    await p.play();
    await p.wait(1500);
    await p.expect('paper hanging under the shelf', () => { const y = S.paper.parts[0].body.translation().y; return y > -2.45 && y < -1.5; });
    const lever = await p.at(() => window.kcl.game.localToWorld(S.peg.parts[0], { x: 0.25, y: 0 }));
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: lever.x, y: lever.y - 1.2 }, { dropErr: 0.1 });
    // Where the marble was let go, on the peg (its lever is at x 0.08 to 0.36).
    await p.log('marble on peg', () => { const l = window.kcl.game.worldToLocal(S.peg.parts[0], S.marble.parts[0].body.translation()); return [+l.x.toFixed(2), +l.y.toFixed(2)]; });
    await p.wait(2500);
  },
  goal: () => S.peg.parts[0].body.translation().y > -0.5 && S.paper.parts[0].body.translation().y > -0.5,
};
