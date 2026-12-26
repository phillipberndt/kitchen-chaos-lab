export default {
  name: 'band-slingshot',
  idea: 'lift each end of a rubber band off the floor and tack it up, drop a marble in the pad, pull it down and let go: it flies high',
  setup: () => {
    const g = window.kcl.game;
    S.band = g.add('rubberband', 1.6 + window.R() * 0.6, -0.2);
    S.m = g.add('marble', -2, -0.25);
    window.__minY = 0;
  },
  async play(p) {
    await p.wait(800);
    const end = (i) => p.at(new Function(`return S.band.parts[${i}].body.translation()`));
    const onEnd = (i) => new Function(`return window.kcl.game.pins.some((q) => q.part === S.band.parts[${i}])`);
    await p.drag(await end(0), { x: -0.8, y: -2.3 });
    await p.pin(await end(0));
    await p.expect('first end tacked', onEnd(0));
    await p.drag(await end(1), { x: 0.8, y: -2.3 });
    await p.pin(await end(1));
    await p.expect('second end tacked', onEnd(1));
    await p.wait(500);
    const pad = await p.at(() => S.band.parts[2].body.translation());
    await p.drag(await p.at(() => S.m.parts[0].body.translation()), { x: pad.x, y: pad.y - 0.3 });
    await p.wait(300);
    await p.log('marble, pad, load', () => [S.m.parts[0].body.translation(), S.band.parts[2].body.translation(), !!S.band.rt.load].map((v) => typeof v === 'object' ? [+v.x.toFixed(2), +v.y.toFixed(2)] : v));
    await p.expect('marble in the pad', () => S.band.rt.load?.entity === S.m);
    await p.at(() => { window.__iv = setInterval(() => { window.__minY = Math.min(window.__minY, S.m.parts[0].body.translation().y); }, 30); });
    const m = await p.at(() => S.m.parts[0].body.translation());
    await p.drag(m, { x: m.x, y: m.y + 1.3 }, { dropErr: 0.2 });
    await p.wait(2000);
  },
  goal: () => window.__minY < -4.5,
};
