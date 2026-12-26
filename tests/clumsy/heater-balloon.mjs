export default {
  name: 'heater-balloon',
  idea: 'tap the switched-off space heater on and let the balloon go over it: the hot air carries it up',
  setup: () => {
    const g = window.kcl.game;
    S.heater = g.add('spaceheater', -0.6, -0.6, { on: false });
    S.balloon = g.add('balloon', 1.8, -0.6);
  },
  async play(p) {
    await p.wait(600);
    await p.tap(await p.at(() => S.heater.parts[0].body.translation()));
    await p.expect('heater on', () => S.heater.state.on);
    const h = await p.at(() => S.heater.parts[0].body.translation());
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.balloon.parts[0], { x: 0, y: -0.2 })), { x: h.x, y: h.y - 1.8 });
    await p.at(() => { S.top = 0; S.watch = setInterval(() => { if (!S.balloon.removed) S.top = Math.min(S.top, S.balloon.parts[0].body.translation().y); }, 30); });
    await p.wait(4000);
  },
  goal: () => S.top < -4,
};
