export default {
  name: 'soda-shake',
  idea: 'shake the soda bottle (drag it back and forth fast), then tap it open: foam jet',
  setup: () => {
    const g = window.kcl.game;
    S.soda = g.add('soda', 1.5, -0.6);
  },
  async play(p) {
    await p.wait(800);
    await p.drag(await p.at(() => S.soda.parts[0].body.translation()), { x: -1.5, y: -1.2 });
    await p.drag(await p.at(() => S.soda.parts[0].body.translation()), { x: 1.5, y: -1.2 });
    await p.wait(1200);
    await p.log('fizz', () => +S.soda.state.fizz.toFixed(2));
    await p.expect('fizzed', () => S.soda.state.fizz > 0.1);
    await p.tap(await p.at(() => S.soda.parts[0].body.translation()));
    await p.wait(300);
    await p.expect('opened', () => S.soda.state.open);
    await p.wait(1500);
  },
  goal: () => S.soda.state.soda < 0.9,
};
