export default {
  name: 'mitt-candle-balloon',
  idea: 'build mode: lay the oven mitt over a lit candle and set a balloon on the mitt, play: the hot air does not get through the mitt, so the balloon stays put and whole',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', 0.6, -0.4);
    S.mitt = g.add('ovenmitt', -2.4, -0.23);
    S.balloon = g.add('balloon', -3.2, -1.2);
  },
  async play(p) {
    await p.sleep(300);
    const c = await p.at(() => S.candle.parts[0].body.translation());
    await p.drag(await p.at(() => S.mitt.parts[0].body.translation()), { x: c.x, y: c.y - 1.2 }, { dropErr: 0.2 });
    await p.expect('mitt on the candle', () => { const m = S.mitt.parts[0].body.translation(), q = S.candle.parts[0].body.translation(); return Math.abs(m.x - q.x) < 0.2 && m.y < q.y - 0.4; });
    const m = await p.at(() => window.kcl.game.localToWorld(S.mitt.parts[0], { x: 0.1, y: -0.1 }));
    await p.drag(await p.at(() => S.balloon.parts[0].body.translation()), { x: m.x, y: m.y - 0.8 }, { dropErr: 0.2 });
    await p.expect('balloon on the mitt', () => { const b = S.balloon.parts[0].body.translation(), mm = S.mitt.parts[0].body.translation(); return Math.abs(b.x - mm.x) < 0.7 && b.y < mm.y && b.y > mm.y - 1; });
    await p.at(() => { window.__by = S.balloon.parts[0].body.translation().y; });
    await p.play();
    await p.wait(4000);
  },
  goal: () => S.candle.state.lit && !S.balloon.removed && S.balloon.parts[0].body.translation().y > window.__by - 0.3,
};
