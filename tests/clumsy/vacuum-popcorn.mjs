export default {
  name: 'vacuum-popcorn',
  idea: 'stand the fallen vacuum cleaner up right of a scatter of popcorn, tap it on and let it slurp the popcorn up',
  setup: () => {
    const g = window.kcl.game, r = window.R;
    S.pops = [];
    for (let i = 0; i < 6; i++) S.pops.push(g.add('popcorn', -2.6 + i * 0.3 + (r() - 0.5) * 0.2, -0.15));
    S.vac = g.add('vacuum', 1.2, -0.9, { on: false });
    S.vac.parts.forEach((p) => p.body.setRotation(r() < 0.5 ? Math.PI / 2 : -Math.PI / 2, true));
  },
  async play(p) {
    await p.wait(1200);
    const x = await p.at(() => Math.max(...S.pops.map((e) => e.parts[0].body.translation().x)));
    // Grab the canister (the part's center is the empty space under the hose).
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.vac.parts[0], { x: 0.4, y: -0.06 })), { x: x + 1.4, y: -0.6 });
    await p.wait(1000);
    await p.expect('vacuum upright', () => Math.cos(S.vac.parts[0].body.rotation()) > 0.95);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.vac.parts[0], { x: 0.4, y: -0.06 })));
    await p.wait(400);
    await p.expect('switched on', () => !!S.vac.state.on);
    await p.wait(4000);
  },
  goal: () => S.pops.filter((e) => e.removed).length >= 5,
};
