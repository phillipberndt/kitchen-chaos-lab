export default {
  name: 'clock-dominoes',
  idea: 'put the alarm clock next to a domino row, set it with a tap and let its rattling knock the row over',
  setup: () => {
    const g = window.kcl.game;
    S.d = [0.9, 1.5, 2.1, 2.7].map((x) => g.add('domino', x, -0.4));
    S.clock = g.add('alarmclock', -2.4, -0.36);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.clock.parts[0].body.translation()), { x: 0.1, y: -0.6 });
    await p.wait(800);
    await p.expect('clock near the row', () => { const t = S.clock.parts[0].body.translation(); return t.x > -0.8 && t.x < 1.2; });
    await p.tap(await p.at(() => S.clock.parts[0].body.translation()));
    await p.wait(300);
    await p.expect('clock set', () => S.clock.state.t > 0 || S.clock.state.ring > 0);
    await p.wait(8000);
  },
  // A domino left leaning on the fallen ones (about 20°) counts as knocked over.
  goal: () => S.d.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.25),
};
