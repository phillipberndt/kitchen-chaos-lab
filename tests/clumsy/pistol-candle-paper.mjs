export default {
  name: 'pistol-candle-paper',
  idea: 'build mode: a sheet of paper hangs high over a lit candle, set to flutter down onto the flame and burn; set the water pistol on the shelf beside the candle, nozzle at the flame, play and tap it: the jet hisses the flame out, and the paper comes down whole',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -1.8, y: -0.75 }, { x: -0.4, y: -0.75 }]);
    S.candle = g.add('candle', 0.4, -0.5);
    S.paper = g.add('paper', 0.7, -4.6);
    S.gun = g.add('waterpistol', 2.2, -0.3);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    await p.drag(await p.at(() => S.gun.parts[0].body.translation()), { x: -0.9, y: -1.1 });
    await p.expect('pistol on the shelf, facing the candle', () => { const t = S.gun.parts[0].body.translation(); return t.y < -0.9 && t.y > -1.2 && t.x > -1.6 && t.x < -0.5 && S.gun.state.dir === 1 && Math.abs(S.gun.parts[0].body.rotation()) < 0.1; });
    await p.play();
    await p.wait(300);
    await p.tap(await p.at(() => S.gun.parts[0].body.translation()));
    await p.wait(800);
    await p.expect('squirted', () => S.gun.state.water < 200);
    await p.expect('candle out', () => !S.candle.state.lit);
    await p.wait(4500);
    await p.log('paper', () => { if (S.paper.removed) return 'burnt'; const t = S.paper.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
  },
  goal: () => !S.candle.state.lit && !S.paper.removed && S.paper.parts[0].burn <= 0,
};
