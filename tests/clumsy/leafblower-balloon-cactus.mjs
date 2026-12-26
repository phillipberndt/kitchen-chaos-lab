export default {
  name: 'leafblower-balloon-cactus',
  idea: 'tap the leaf blower on: its jet blows the balloon across the floor onto the cactus, which pops it',
  setup: () => {
    const g = window.kcl.game;
    S.blower = g.add('leafblower', 2.2, -0.3, { on: false });
    S.balloon = g.add('balloon', 0.2, -0.6);
    S.cactus = g.add('cactus', -2.6, -0.6);
  },
  async play(p) {
    await p.wait(600);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.blower.parts[0], { x: 0.45, y: 0.1 })));
    await p.expect('blower on', () => S.blower.state.on);
    await p.wait(3000);
  },
  goal: () => !!S.balloon.removed,
};
