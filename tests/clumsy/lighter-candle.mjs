export default {
  name: 'lighter-candle',
  idea: 'build mode: set the lighter down roughly beside the unlit candle, play, tap the lighter: its flame lights the candle',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', 0, -0.5, { lit: false });
    S.lighter = g.add('lighter', 2.5, -0.32);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.lighter.parts[0].body.translation()), { x: -0.7, y: -0.5 });
    await p.expect('lighter beside the candle', () => Math.abs(S.lighter.parts[0].body.translation().x - S.candle.parts[0].body.translation().x) < 0.5);
    await p.play();
    await p.wait(300);
    await p.tap(await p.at(() => S.lighter.parts[0].body.translation()));
    await p.expect('lighter lit', () => S.lighter.state.lit);
    await p.wait(1500);
  },
  goal: () => S.candle.state.lit,
};
