export default {
  name: 'teeth-dominoes',
  idea: 'put the chattering teeth near the head of a domino row, wind them with a tap: they chatter and hop into the row and knock it over',
  setup: () => {
    const g = window.kcl.game;
    S.d = [0.6, 1.2, 1.8, 2.4].map((x) => g.add('domino', x, -0.4));
    S.teeth = g.add('teeth', -2.6, -0.27);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.teeth.parts[0].body.translation()), { x: -0.5, y: -0.6 });
    await p.wait(800);
    await p.expect('teeth near the row', () => { const t = S.teeth.parts[0].body.translation(); return t.x > -1.6 && t.x < 0.2; });
    await p.tap(await p.at(() => S.teeth.parts[0].body.translation()));
    await p.wait(300);
    await p.expect('teeth wound', () => S.teeth.state.wind > 0);
    await p.wait(6000);
  },
  goal: () => S.d.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.25),
};
