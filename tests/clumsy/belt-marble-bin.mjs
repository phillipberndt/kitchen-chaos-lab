export default {
  name: 'belt-marble-bin',
  idea: 'a conveyor belt on a shelf runs the wrong way: tap its right end to turn it round, drop a marble on it and it carries it off the end into the bin',
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: -2.8, y: -1.4 }, { x: 0.1, y: -1.4 }]);
    S.belt = g.add('conveyor', -1.0, -1.75, { dir: -1 });
    S.bin = g.add('trashcan', 0.8, -0.6);
    S.marble = g.add('marble', -2.4, -0.2);
  },
  async play(p) {
    await p.wait(600);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.belt.parts[0], { x: 0.75, y: -0.05 })));
    await p.wait(200);
    await p.expect('belt runs right', () => S.belt.state.on && S.belt.state.dir === 1);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), await p.at(() => window.kcl.game.localToWorld(S.belt.parts[0], { x: -0.5, y: -0.6 })));
    await p.wait(400);
    await p.expect('marble on the belt', () => S.marble.removed || Math.abs(S.marble.parts[0].body.translation().y + 2.1) < 0.3);
    await p.wait(3000);
  },
  goal: () => S.marble.removed,
};
