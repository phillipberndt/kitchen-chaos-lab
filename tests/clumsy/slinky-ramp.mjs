export default {
  name: 'slinky-ramp',
  idea: 'draw a ramp, carry the slinky to the top of it and let go: it walks down end over end and knocks over the domino row at the bottom',
  setup: () => {
    const g = window.kcl.game;
    S.sl = g.add('slinky', 2.9, -0.2);
    S.ds = [0, 1, 2].map((i) => g.add('domino', 1.2 + i * 0.5, -0.4));
  },
  async play(p) {
    await p.wait(600);
    await p.draw([{ x: -2.6, y: -2.0 }, { x: 0.1, y: -0.6 }]);
    await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.wait(600);
    await p.drag(await p.at(() => S.sl.parts[1].body.translation()), { x: -1.9, y: -2.5 }, { dropErr: 0.2 });
    await p.log('let go', () => [S.sl.removed, ...S.sl.parts.map((q) => [+q.body.translation().x.toFixed(2), +q.body.translation().y.toFixed(2)])]);
    await p.wait(2500);
    await p.log('after', () => [S.sl.removed, S.sl.state.phase, ...S.sl.parts.map((q) => [+q.body.translation().x.toFixed(2), +q.body.translation().y.toFixed(2)])]);
    await p.expect('walking', () => S.sl.parts[0].body.translation().x > -1.6);
    await p.wait(7000);
    await p.log('end', () => [S.sl.state.phase, ...S.sl.parts.map((q) => [+q.body.translation().x.toFixed(2), +q.body.translation().y.toFixed(2)]), ...S.ds.map((d) => +d.parts[0].body.rotation().toFixed(1))]);
  },
  goal: () => S.ds.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5).length >= 2,
};
