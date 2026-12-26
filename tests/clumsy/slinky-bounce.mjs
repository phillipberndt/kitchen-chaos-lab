export default {
  name: 'slinky-bounce',
  idea: 'lift the marble and let it go over the slinky: it lands on it and is thrown back up higher than it was dropped from',
  setup: () => {
    const g = window.kcl.game;
    S.sl = g.add('slinky', -0.8 + window.R() * 0.6, -0.2);
    S.m = g.add('marble', 2.4, -0.2);
  },
  async play(p) {
    await p.wait(600);
    const top = await p.at(() => S.sl.parts[1].body.translation());
    await p.drag(await p.at(() => S.m.parts[0].body.translation()), { x: top.x, y: top.y - 1.6 }, { dropErr: 0.15 });
    // The highest it gets once it is on its way up again.
    await p.at(() => { window.__y0 = S.m.parts[0].body.translation().y; window.__top = 0; let up = false; window.__iv = setInterval(() => { const b = S.m.parts[0].body; if (b.linvel().y < -1) up = true; if (up) window.__top = Math.min(window.__top, b.translation().y); }, 15); });
    await p.wait(1800);
    await p.log('m', () => [+window.__y0.toFixed(2), +window.__top.toFixed(2), S.m.parts[0].body.translation().x.toFixed(2), S.sl.parts[1].body.translation().x.toFixed(2)]);
  },
  goal: () => window.__top < window.__y0 - 0.2,
};
