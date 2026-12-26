export default {
  name: 'lid-candle',
  idea: 'snuff a candle: carry a pot lid over the flame and let it go',
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', -0.5, -0.5);
    S.lid = g.add('potlid', 2, -0.08);
  },
  async play(p) {
    await p.wait(800);
    await p.drag(await p.at(() => S.lid.parts[0].body.translation()), await p.at(() => { const t = S.candle.parts[0].body.translation(); return { x: t.x, y: t.y - 1.3 }; }));
    await p.wait(2500);
  },
  goal: () => !S.candle.state.lit,
};
