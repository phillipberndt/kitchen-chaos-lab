export default {
  name: 'globe-ball-holepunch',
  idea: 'build mode: the hole punch stands on a sheet of paper beside a desk globe; lift the sphere off the globe and let it go above the punch\'s arm; play: it comes down on the arm and the punch punches the paper',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.paper = g.add('paper', 0.2, -0.05);
    S.punch = g.add('holepunch', 0.5, -0.17);
    S.globe = g.add('globe', -2, -0.05);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    const grip = await p.at(() => window.kcl.game.localToWorld(S.punch.parts[0], { x: -0.25 * S.punch.state.dir, y: -0.36 }));
    await p.drag(await p.at(() => S.globe.parts[1].body.translation()), { x: grip.x, y: grip.y - 1.2 });
    await p.expect('sphere off, over the punch', () => S.globe.state.off && Math.abs(S.globe.parts[1].body.translation().x - S.punch.parts[0].body.translation().x) < 0.6);
    await p.play();
    await p.wait(2000);
  },
  goal: () => S.paper.parts[0].view.children.some((c) => c.decal === 'punch_hole'),
};
