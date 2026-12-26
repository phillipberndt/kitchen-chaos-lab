export default {
  name: 'teddy-egg-dominoes',
  idea: 'build mode: set the teddy bear just past the low end of a shelf an egg lies on, play: the egg rolls off and lands on the bear, staying whole; then a tap on its tummy pushes it over backwards into a domino row under the shelf',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.7, y: -2.9 }, { x: -1.6, y: -2.6 }]);
    S.egg = g.add('egg', -2.3, -3.3);
    S.bear = g.add('teddy', 1, -0.34);
    S.dominoes = [-2.7, -2.3, -1.9, -1.5].map((x) => g.add('domino', x, -0.4));
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.bear.parts[0].body.translation()), { x: -0.85, y: -0.8 }, { dropErr: 0.15 });
    await p.expect('bear under the shelf end', () => Math.abs(S.bear.parts[0].body.translation().x + 0.85) < 0.4);
    await p.play();
    await p.wait(3000);
    await p.expect('egg landed on the bear, whole', () => !S.egg.state.broken && S.egg.rt.cushioned !== undefined);
    await p.log('egg', () => { const t = S.egg.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2), !!S.egg.state.broken]; });
    await p.log('bear', () => { const t = S.bear.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
    await p.log('dominoes', () => S.dominoes.map((d) => d.removed ? 'gone' : +d.parts[0].body.translation().x.toFixed(2) + '/' + d.parts[0].body.rotation().toFixed(1)));
    // A poke at its tummy pushes it over backwards, onto the row.
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.bear.parts[0], { x: 0.18, y: 0 })));
    await p.wait(2500);
  },
  goal: () => !S.egg.state.broken && S.dominoes.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.7).length >= 3,
};
