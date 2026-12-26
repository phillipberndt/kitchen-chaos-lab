export default {
  name: 'globe-lift-ramp',
  idea: 'build mode: lift the sphere off a desk globe and put it on top of a ramp; play: it rolls down like a big ball into a domino row at the foot',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.2, y: -2.4 }, { x: 0.2, y: -0.9 }]);
    S.row = [0.9, 1.4, 1.9].map((x) => g.add('domino', x, -0.41));
    S.globe = g.add('globe', -1.6, -0.05);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.globe.parts[1].body.translation()), { x: -1.7, y: -3.2 });
    await p.expect('sphere off, on the ramp', () => S.globe.state.off && S.globe.parts[1].body.translation().y < -2.2);
    await p.expect('stand left standing', () => Math.abs(S.globe.parts[0].body.translation().x + 1.6) < 0.05 && Math.abs(S.globe.parts[0].body.rotation()) < 0.01);
    await p.play();
    await p.wait(3000);
  },
  goal: () => S.row.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5),
};
