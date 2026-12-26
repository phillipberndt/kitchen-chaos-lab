export default {
  name: 'cactus-balloon',
  idea: 'carry the balloon over the cactus and let go: it comes down on the spines and pops',
  setup: () => {
    const g = window.kcl.game;
    S.cactus = g.add('cactus', -1.2, -0.6);
    S.balloon = g.add('balloon', 1.8, -0.6);
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.cactus.parts[0].body.translation());
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.balloon.parts[0], { x: 0, y: -0.2 })), { x: c.x, y: c.y - 1.9 });
    await p.wait(3000);
  },
  goal: () => !!S.balloon.removed,
};
