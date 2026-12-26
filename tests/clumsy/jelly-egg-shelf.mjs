export default {
  name: 'jelly-egg-shelf',
  idea: 'build mode: set the jelly just past the low end of a shelf an egg lies on, play: the egg rolls off and lands in the jelly, which wobbles, and stays whole',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.7, y: -2.9 }, { x: -1.6, y: -2.6 }]);
    S.egg = g.add('egg', -2.3, -3.3);
    S.jelly = g.add('jelly', 1.2, -0.4);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.jelly.parts[0].body.translation()), { x: -1.1, y: -0.8 }, { dropErr: 0.15 });
    await p.expect('jelly under the shelf end', () => Math.abs(S.jelly.parts[0].body.translation().x + 0.85) < 0.5);
    await p.play();
    await p.wait(3000);
    await p.expect('egg came down on the jelly', () => S.egg.rt.cushioned !== undefined);
  },
  goal: () => !S.egg.state.broken,
};
