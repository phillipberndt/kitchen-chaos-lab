export default {
  name: 'plunger-throw',
  idea: 'pick the plunger up off a shelf and flick it at a wall: it flies cup first and sticks there, up high',
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: 2.1, y: -5.5 }, { x: 2.1, y: -0.1 }]);
    window.kcl.makeStroke(g, [{ x: -2.4, y: -0.9 }, { x: -0.7, y: -0.9 }]);
    S.plunger = g.add('plunger', -1.5, -1.15);
    S.plunger.parts[0].body.setRotation(-Math.PI / 2, true); // lying on the shelf, cup to the right
  },
  async play(p) {
    await p.wait(600);
    // Grab it by the cup, swing it back and up, and flick it at the wall.
    const [x0, y0] = await p.scr(await p.at(() => window.kcl.game.localToWorld(S.plunger.parts[0], { x: 0, y: 0.45 })));
    const [ox, oy] = p.r.disc(10);
    await p.touch('touchStart', x0 + ox, y0 + oy);
    await p.note('flick hit');
    await p.sleep(60 + p.r() * 80);
    const [x1, y1] = await p.scr({ x: -1.6 + p.r.pm(0.3), y: -3.4 + p.r.pm(0.3) });
    await p.path(x0 + ox, y0 + oy, x1, y1);
    await p.sleep(100 + p.r() * 200);
    const n = 3 + Math.floor(p.r() * 4), dx = 110 + p.r() * 60, dy = -10 + p.r.pm(15);
    for (let i = 1; i <= n; i++) { await p.touch('touchMove', x1 + dx * i / n, y1 + dy * i / n); await p.sleep(14 + p.r() * 10); }
    await p.touch('touchEnd');
    await p.log('released v', () => { const v = S.plunger.parts[0].body.linvel(); return [+v.x.toFixed(1), +v.y.toFixed(1)]; });
    await p.wait(2500);
  },
  goal: () => S.plunger.state.glue.length === 1 && S.plunger.parts[0].body.translation().y < -1.8 && Math.abs(Math.sin(S.plunger.parts[0].body.rotation()) + 1) < 0.05,
};
