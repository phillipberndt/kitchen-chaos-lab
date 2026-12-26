export default {
  name: 'lighter-smoke-clapper',
  idea: 'build mode: hang the smoke detector on the wall above the shelf, play, tap the lighter: it lights the candle, which sets the paper on the shelf above alight; its smoke sets off the detector, whose beep makes the clapper switch the fan on',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.candle = g.add('candle', 0, -0.5, { lit: false });
    S.lighter = g.add('lighter', -0.41, -0.32);
    makeStroke(g, [{ x: -0.7, y: -1.6 }, { x: 0.7, y: -1.6 }]);
    S.paper = g.add('paper', 0, -1.75);
    S.clapper = g.add('clapper', 2.6, -0.25);
    S.fan = g.add('fan', 4.2, -0.35, { on: false });
    S.detector = g.add('smokedetector', 1.4, -1.2);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.detector.parts[0].body.translation()), { x: 0, y: -3.8 });
    await p.expect('detector on the wall above', () => { const t = S.detector.parts[0].body.translation(); return t.y < -2.5 && Math.abs(t.x) < 1; });
    await p.play();
    await p.wait(300);
    await p.tap(await p.at(() => S.lighter.parts[0].body.translation()));
    await p.wait(1500);
    await p.expect('candle lit', () => S.candle.state.lit);
    await p.wait(2500);
    await p.expect('detector beeping', () => S.detector.state.alarm > 0 || S.fan.state.on);
    await p.wait(1000);
  },
  goal: () => S.fan.state.on,
};
