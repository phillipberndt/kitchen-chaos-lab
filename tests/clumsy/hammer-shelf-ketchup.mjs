export default {
  name: 'hammer-shelf-ketchup',
  idea: 'put the ketchup bottle under the end of a shelf, then tap the hammer standing at the shelf\'s edge: it whacks over the edge, comes down on the bottle and squashes it, which squirts hard',
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.5, y: -1.6 }, { x: 0, y: -1.6 }]);
    S.hammer = g.add('hammer', -0.3, -2.16);
    S.ketchup = g.add('ketchup', 3, -0.48);
    // The fastest blob squirted (a squeeze is 5 units/s, a squash 8).
    S.blobV = 0;
    const seen = new Set(), step = g.step.bind(g);
    g.step = () => {
      step();
      for (const e of g.entities.values()) {
        if (e.def.kind !== 'ketchupblob' || seen.has(e.id)) continue;
        seen.add(e.id);
        const v = e.parts[0].body.linvel();
        S.blobV = Math.max(S.blobV, Math.hypot(v.x, v.y));
      }
    };
  },
  async play(p) {
    await p.wait(500);
    await p.drag(await p.at(() => S.ketchup.parts[0].body.translation()), { x: 1.2, y: -0.6 });
    await p.wait(600);
    await p.expect('bottle under the shelf end', () => { const x = S.ketchup.parts[0].body.translation().x; return x > 0.8 && x < 1.6; });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.hammer.parts[0], { x: -0.05, y: 0 })));
    await p.wait(600);
    await p.expect('hammer off the shelf', () => S.hammer.parts[0].body.translation().y > -1.5);
    await p.wait(1500);
    await p.log('blobV,left,bottle,hammer', () => [S.blobV, S.ketchup.state.left, +S.ketchup.parts[0].body.translation().x.toFixed(2), +S.ketchup.parts[0].body.rotation().toFixed(2), +S.hammer.parts[0].body.translation().x.toFixed(2), +S.hammer.parts[0].body.translation().y.toFixed(2)]);
  },
  goal: () => S.blobV > 6.5,
};
