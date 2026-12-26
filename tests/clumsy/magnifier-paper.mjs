export default {
  name: 'magnifier-paper',
  idea: 'drop the magnifying glass into the flashlight beam: its hot spot sets the sheet of paper lying behind it alight',
  setup: () => {
    const g = window.kcl.game;
    S.light = g.add('flashlight', -2.6, -0.15);
    S.lens = g.add('magnifier', 2.6, -0.3);
    S.paper = g.add('paper', 0.5, -0.05);
    window.__burnt = false;
  },
  async play(p) {
    await p.wait(600);
    await p.at(() => { window.__iv = setInterval(() => { if (S.paper.removed || S.paper.parts[0].burn > 0) window.__burnt = true; }, 50); });
    await p.drag(await p.at(() => S.lens.parts[0].body.translation()), { x: -0.4, y: -0.4 });
    await p.wait(500);
    await p.expect('a hot spot', () => !!S.lens.rt.focus);
    await p.wait(3000);
  },
  goal: () => window.__burnt,
};
