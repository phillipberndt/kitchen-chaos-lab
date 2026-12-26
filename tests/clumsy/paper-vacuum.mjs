export default {
  name: 'paper-vacuum',
  idea: 'let a sheet of paper go in front of a running vacuum cleaner: it sticks to the nozzle; tap it to crumple it and the vacuum slurps the ball',
  setup: () => {
    const g = window.kcl.game, r = window.R;
    S.vac = g.add('vacuum', 0.82, -0.43);
    S.paper = g.add('paper', -2.2 + (r() - 0.5) * 0.4, -0.15);
  },
  async play(p) {
    await p.wait(800);
    const m = await p.at(() => window.kcl.game.localToWorld(S.vac.parts[0], { x: -0.86, y: 0.32 }));
    await p.drag(await p.at(() => S.paper.parts[0].body.translation()), { x: m.x - 0.7, y: m.y - 0.6 });
    await p.wait(2000);
    await p.expect('stuck on the nozzle', () => !S.paper.removed && !!S.vac.rt.blocked);
    await p.tap(await p.at(() => S.paper.parts[0].body.translation()));
    await p.wait(1500);
  },
  goal: () => S.paper.removed && S.vac.state.swallowed === 1,
};
