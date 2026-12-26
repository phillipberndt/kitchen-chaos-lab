export default {
  name: 'sponge-tap-scale',
  idea: 'build mode: put the sponge on the bathroom scale under the kitchen tap and play: the sponge soaks up the water and gets heavy, the scale tips past its mark and switches on the flashlight, and the solar car drives off in its beam',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.scale = g.add('scale', -1.7, -0.15);
    S.sponge = g.add('sponge', -0.35, -0.15);
    S.tap = g.add('tap', -1.975, -2.6);
    S.light = g.add('flashlight', 0.6, -0.15, { on: false });
    S.car = g.add('solarcar', 1.8, -0.3);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    const top = await p.at(() => { const t = S.scale.parts[0].body.translation(); return { x: t.x, y: t.y - 0.35 }; });
    await p.drag(await p.at(() => S.sponge.parts[0].body.translation()), top);
    await p.expect('sponge on the scale', () => { const s = S.sponge.parts[0].body.translation(), c = S.scale.parts[0].body.translation(); return Math.abs(s.x - c.x) < 0.7 && s.y < c.y; });
    await p.play();
    await p.wait(3000);
    await p.expect('sponge soaked', () => S.sponge.rt.water > 100);
    await p.expect('flashlight on', () => S.light.state.on);
    await p.wait(3000);
  },
  goal: () => S.light.state.on && S.car.parts[0].body.translation().x > 3.3,
};
