export default {
  name: 'dynamite-candle',
  idea: 'carry the dynamite over to the candle and drop it on the flame: the fuse catches, and the bang knocks over the domino row behind the candle',
  setup: () => {
    const g = window.kcl.game;
    S.candle = g.add('candle', -1.2, -0.5);
    S.doms = [-2.6, -3.0, -3.4, -3.8].map((x) => g.add('domino', x, -0.4));
    S.tnt = g.add('dynamite', 1.8, -0.15);
  },
  async play(p) {
    await p.wait(600);
    const c = await p.at(() => S.candle.parts[0].body.translation());
    await p.drag(await p.at(() => S.tnt.parts[0].body.translation()), { x: c.x, y: c.y - 1.1 });
    await p.wait(1500);
    await p.expect('fuse lit', () => S.tnt.state.lit || !!S.tnt.removed);
    await p.log('tnt', () => { const t = S.tnt.parts[0]?.body.translation(); return S.tnt.removed ? 'gone' : [+t.x.toFixed(2), +t.y.toFixed(2)]; });
    await p.wait(4000);
    await p.log('doms', () => S.doms.map((d) => +d.parts[0].body.rotation().toFixed(2)));
    await p.expect('bang', () => !!S.tnt.removed);
  },
  goal: () => S.doms.filter((d) => Math.abs(d.parts[0].body.rotation()) > 0.6).length >= 3,
};
