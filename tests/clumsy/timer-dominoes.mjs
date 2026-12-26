export default {
  name: 'timer-dominoes',
  idea: 'put the egg timer at the head of a domino row, wind it with a tap and wait: its ring makes it jump and knocks the row over',
  setup: () => {
    const g = window.kcl.game;
    S.d = [0.6, 1.2, 1.8, 2.4].map((x) => g.add('domino', x, -0.4));
    S.timer = g.add('eggtimer', -2.4, -0.33);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.timer.parts[0].body.translation()), { x: 0.1, y: -0.6 });
    await p.wait(800);
    await p.expect('timer by the row', () => { const t = S.timer.parts[0].body.translation(); return t.x > -0.7 && t.x < 0.35; });
    await p.tap(await p.at(() => S.timer.parts[0].body.translation()));
    await p.wait(300);
    await p.expect('timer wound', () => S.timer.state.t > 0 || S.timer.state.ring > 0);
    await p.wait(7000);
  },
  goal: () => S.d.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.25),
};
