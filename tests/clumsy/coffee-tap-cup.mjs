export default {
  name: 'coffee-tap-cup',
  idea: 'build mode: put the teacup under the coffee maker\'s spout (the kitchen tap hangs over its tank) and play: the tap fills the tank, the coffee maker drips hot water into the cup and its plate heats it till it steams',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.cm = g.add('coffeemaker', 0.5, -0.7);
    S.cup = g.add('teacup', -2, -0.22);
    S.tap = g.add('tap', 0.6, -3);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    const spout = await p.at(() => window.kcl.game.localToWorld(S.cm.parts[0], { x: -0.25, y: 0 }));
    await p.drag(await p.at(() => S.cup.parts[0].body.translation()), spout);
    await p.expect('cup under the spout', () => Math.abs(window.kcl.game.worldToLocal(S.cm.parts[0], S.cup.parts[0].body.translation()).x + 0.25) < 0.1);
    await p.play();
    await p.wait(3000);
    await p.expect('water in the tank', () => S.cm.rt.tank > 30);
    await p.wait(3000);
  },
  goal: () => (S.cup.rt.filled ?? 0) > 20 && S.cup.parts[0].T > 60,
};
