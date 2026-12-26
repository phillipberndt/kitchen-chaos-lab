export default {
  name: 'plane-throw',
  idea: 'pick the paper plane up off the floor and flick it across the room: it glides far',
  setup: () => {
    const g = window.kcl.game;
    S.plane = g.add('paperplane', -1 + window.R(), -0.15);
    if (window.R() < 0.5) S.plane.parts[0].body.setRotation(Math.PI - 0.15, true);
    window.__maxX = -99;
  },
  async play(p) {
    await p.wait(800);
    // Touch it, lift it up and back, then flick to the right and let go mid-swing.
    const [x0, y0] = await p.scr(await p.at(() => S.plane.parts[0].body.translation()));
    const [ox, oy] = p.r.disc(10);
    await p.touch('touchStart', x0 + ox, y0 + oy);
    await p.note('flick hit');
    await p.sleep(60 + p.r() * 80);
    const [x1, y1] = await p.scr({ x: -2.4 + p.r.pm(0.3), y: -2.6 + p.r.pm(0.3) });
    await p.path(x0 + ox, y0 + oy, x1, y1);
    await p.sleep(100 + p.r() * 200);
    const n = 3 + Math.floor(p.r() * 4), dx = 90 + p.r() * 80, dy = p.r.pm(40);
    for (let i = 1; i <= n; i++) { await p.touch('touchMove', x1 + dx * i / n, y1 + dy * i / n); await p.sleep(14 + p.r() * 10); }
    await p.touch('touchEnd');
    await p.at(() => { window.__x0 = S.plane.parts[0].body.translation().x; window.__iv = setInterval(() => { if (!S.plane.removed) window.__maxX = Math.max(window.__maxX, S.plane.parts[0].body.translation().x); }, 30); });
    await p.log('released v', () => { const v = S.plane.parts[0].body.linvel(); return [+v.x.toFixed(1), +v.y.toFixed(1), +S.plane.parts[0].body.translation().y.toFixed(1)]; });
    await p.wait(3000);
    await p.log('x0, maxX', () => [+window.__x0.toFixed(1), +window.__maxX.toFixed(1), S.plane.state.crumpled]);
  },
  goal: () => window.__maxX > window.__x0 + 4 && !S.plane.state.crumpled,
};
