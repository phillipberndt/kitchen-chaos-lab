export default {
  name: 'lid-tower',
  idea: 'tap a pot lid on its far side so it rolls off on its edge into a block tower and bowls it over',
  setup: () => {
    const g = window.kcl.game;
    S.tower = [0, 1, 2, 3].map((i) => g.add('block', 2, -0.2 - 0.4 * i - 0.001 * i, { shape: 'cube', color: ['red', 'yellow', 'blue', 'red'][i] }));
    S.lid = g.add('potlid', -2, -0.08);
  },
  async play(p) {
    await p.wait(800);
    await p.tap(await p.at(() => { const t = S.lid.parts[0].body.translation(); return { x: t.x - 0.28, y: t.y - 0.02 }; }));
    await p.wait(600);
    await p.expect('lid rolling', () => S.lid.state.mode === 'edge');
    await p.wait(4000);
  },
  goal: () => Math.min(...S.tower.map((b) => b.parts[0].body.translation().y)) > -0.9,
};
