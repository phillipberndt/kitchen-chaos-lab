export default {
  name: 'tap-candle',
  idea: 'build mode: hang the kitchen tap over a lit candle and play: the water hisses the flame out',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', -1.2, -0.5);
    S.tap = g.add('tap', 2.2, -3.2);
  },
  async play(p) {
    await p.sleep(300);
    const c = await p.at(() => S.candle.parts[0].body.translation());
    // The tap's middle is left of its spout.
    await p.drag(await p.at(() => S.tap.parts[0].body.translation()), { x: c.x - 0.28, y: c.y - 2.2 });
    await p.expect('tap over the candle', () => { const t = S.tap.parts[0].body.translation(), c = S.candle.parts[0].body.translation(); return Math.abs(t.x + 0.275 - c.x) < 0.35 && t.y < c.y - 1; });
    await p.play();
    await p.wait(2000);
  },
  goal: () => !S.candle.state.lit,
};
