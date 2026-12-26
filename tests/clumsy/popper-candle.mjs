export default {
  name: 'popper-candle',
  idea: 'pull the party popper string by its ring: the confetti blows out the candle in front of it',
  setup: () => {
    const g = window.kcl.game;
    S.pop = g.add('popper', 0.3 + window.R() * 0.3, -0.2);
    S.candle = g.add('candle', 2.4, -0.5);
  },
  async play(p) {
    await p.wait(800);
    const ring = await p.at(() => S.pop.parts[8].body.translation());
    await p.drag(ring, { x: ring.x - 1.4, y: ring.y - 0.3 });
    await p.wait(300);
    await p.expect('popper fired', () => S.pop.state.spent);
    await p.wait(1000);
  },
  goal: () => !S.candle.state.lit,
};
