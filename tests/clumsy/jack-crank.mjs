export default {
  name: 'jack-crank',
  idea: 'put a marble on the jack-in-the-box lid, then turn the crank round by its knob until it pops: the marble flies',
  setup: () => {
    const g = window.kcl.game;
    S.jb = g.add('jackbox', -0.6 + window.R() * 0.4, -0.42);
    S.m = g.add('marble', 2.2, -0.2);
    window.__minY = 0;
  },
  async play(p) {
    await p.wait(800);
    const lid = await p.at(() => window.kcl.game.localToWorld(S.jb.parts[0], { x: 0, y: -0.6 }));
    await p.drag(await p.at(() => S.m.parts[0].body.translation()), { x: lid.x, y: lid.y - 0.3 });
    await p.log('marble at release', () => { const l = window.kcl.game.worldToLocal(S.jb.parts[0], S.m.parts[0].body.translation()); return [+l.x.toFixed(2), +l.y.toFixed(2)]; });
    await p.wait(1000);
    await p.expect('marble on the lid', () => { const l = window.kcl.game.worldToLocal(S.jb.parts[0], S.m.parts[0].body.translation()); return Math.abs(l.x) < 0.5 && l.y < -0.4 && l.y > -1; });
    await p.at(() => { window.__y0 = S.m.parts[0].body.translation().y; window.__minY = window.__y0; window.__iv = setInterval(() => { window.__minY = Math.min(window.__minY, S.m.parts[0].body.translation().y); }, 30); });
    // Round and round the knob, a wobbly circle about the axle, two turns.
    const c = await p.at(() => window.kcl.game.localToWorld(S.jb.parts[0], { x: 0.34, y: 0.06 }));
    const k = await p.at(() => S.jb.parts[4].body.translation());
    const r = 0.24 * (0.8 + p.r() * 0.6), a0 = Math.atan2(k.y - c.y, k.x - c.x), dir = p.r() < 0.5 ? 1 : -1;
    const [sx, sy] = await p.scr(k), [ox, oy] = p.r.disc(10);
    await p.touch('touchStart', sx + ox, sy + oy);
    await p.note('crank hit');
    let [x, y] = [sx + ox, sy + oy];
    for (let i = 1; i <= 64; i++) {
      const a = a0 + dir * i * Math.PI / 16, rr = r * (1 + p.r.pm(0.25));
      const [nx, ny] = await p.scr({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr });
      await p.touch('touchMove', nx, ny);
      await p.sleep(20 + p.r() * 25);
      [x, y] = [nx, ny];
      if (await p.at(() => S.jb.state.open)) break;
    }
    await p.touch('touchEnd');
    await p.expect('popped', () => S.jb.state.open);
    await p.wait(1500);
  },
  goal: () => window.__y0 - window.__minY > 1,
};
