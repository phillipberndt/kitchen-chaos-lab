export default {
  name: 'drill-balloon',
  idea: 'let go of a balloon just in front of the running drill\'s bit: it drifts down onto the spinning bit and pops',
  setup: () => {
    const g = window.kcl.game;
    S.drill = g.add('drill', 1.3, -0.45);
    S.balloon = g.add('balloon', -1.6, -0.6);
  },
  async play(p) {
    await p.wait(500);
    const tip = await p.at(() => window.kcl.game.localToWorld(S.drill.parts[0], { x: -0.78, y: -0.28 }));
    await p.drag(await p.at(() => S.balloon.parts[0].body.translation()), { x: tip.x - 0.2, y: tip.y - 0.15 }, { dropErr: 0.15 });
    await p.wait(3000);
  },
  goal: () => !!S.balloon.removed,
};
