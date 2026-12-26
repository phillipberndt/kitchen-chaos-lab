export default {
  name: 'heater-thermometer-dominoes',
  idea: 'build mode: stand the thermometer beside the switched-off space heater, tap the heater on, play: the column rises, the cap pops and the thermometer topples onto a domino row',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.heater = g.add('spaceheater', 0.6, -0.6, { on: false });
    S.th = g.add('thermometer', 2.6, -0.78);
    S.d = [-1.3, -1.9, -2.5, -3.1].map((x) => g.add('domino', x, -0.4));
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.th.parts[0].body.translation()), { x: -0.35, y: -0.9 });
    await p.sleep(300);
    await p.expect('thermometer left of the heater, standing', () => { const t = S.th.parts[0].body.translation(); return t.x < -0.05 && t.x > -1 && Math.abs(S.th.parts[0].body.rotation()) < 0.1; });
    await p.tap(await p.at(() => S.heater.parts[0].body.translation()));
    await p.expect('heater on', () => S.heater.state.on);
    await p.play();
    await p.wait(2000);
    await p.expect('column rising, cap still on', () => S.th.state.capped && S.th.parts[0].T > 40);
    await p.wait(5000);
    await p.expect('cap popped', () => !S.th.state.capped);
  },
  goal: () => S.d.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.25),
};
