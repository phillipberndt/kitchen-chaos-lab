export default {
  name: 'pogo-shelf',
  idea: 'drop the marble on the pogo stick: it is thrown up, and the pogo stick bounces off, higher and higher, up onto the shelf',
  setup: () => {
    const g = window.kcl.game;
    S.pogo = g.add('pogo', -1, -0.76);
    window.kcl.makeStroke(g, [{ x: 1.1, y: -0.9 }, { x: 2.7, y: -0.9 }]);
    S.m = g.add('marble', 2.5, -0.2);
  },
  async play(p) {
    await p.wait(600);
    const top = await p.at(() => { const t = S.pogo.parts[0].body.translation(); return { x: t.x, y: t.y - 0.75 }; });
    await p.drag(await p.at(() => S.m.parts[0].body.translation()), { x: top.x, y: top.y - 1.5 });
    await p.wait(400);
    await p.log('marble', () => { const t = S.m.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
    await p.wait(300);
    await p.expect('bouncing', () => S.pogo.state.hops > 0 || S.pogo.parts[0].body.translation().y < -1);
    await p.wait(3500);
    await p.log('pogo', () => { const t = S.pogo.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2), +S.pogo.parts[0].body.rotation().toFixed(2)]; });
  },
  goal: () => { const b = S.pogo.parts[0].body, t = b.translation(); return t.x > 1.1 && t.y < -1.5 && Math.cos(b.rotation()) > 0.8; },
};
