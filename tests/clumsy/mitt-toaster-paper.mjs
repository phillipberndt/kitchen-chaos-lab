export default {
  name: 'mitt-toaster-paper',
  idea: 'build mode: lay the oven mitt over the toaster (its lever down, so it heats as the machine runs) and a sheet of paper on the mitt, play: the toaster heats away under it and the paper does not catch fire',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', 0.6, -0.56);
    g.refresh();
    S.toaster.def.buildPoke(g, S.toaster, S.toaster.parts[0], g.localToWorld(S.toaster.parts[0], { x: 0.3, y: -0.2 }));
    S.mitt = g.add('ovenmitt', -2.4, -0.23);
    S.paper = g.add('paper', -3.2, -1.5);
  },
  async play(p) {
    await p.sleep(300);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    await p.drag(await p.at(() => S.mitt.parts[0].body.translation()), { x: t.x, y: t.y - 1.3 }, { dropErr: 0.2 });
    await p.expect('mitt on the toaster', () => { const m = S.mitt.parts[0].body.translation(), q = S.toaster.parts[0].body.translation(); return Math.abs(m.x - q.x) < 0.5 && m.y < q.y - 0.5; });
    const m = await p.at(() => window.kcl.game.localToWorld(S.mitt.parts[0], { x: 0.2, y: -0.1 }));
    await p.drag(await p.at(() => S.paper.parts[0].body.translation()), { x: m.x, y: m.y - 1.2 });
    await p.expect('paper on the mitt', () => { const q = S.paper.parts[0].body.translation(), mm = S.mitt.parts[0].body.translation(); return Math.abs(q.x - mm.x) < 0.7 && q.y < mm.y; });
    await p.play();
    await p.wait(1500);
    await p.expect('toaster heating', () => S.toaster.state.latched && S.toaster.parts[0].T > 120);
    await p.wait(4000);
  },
  goal: () => !S.paper.removed && S.paper.parts[0].burn <= 0 && !S.mitt.removed && S.mitt.parts[0].burn <= 0,
};
