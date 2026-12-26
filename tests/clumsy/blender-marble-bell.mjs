export default {
  name: 'blender-marble-bell',
  idea: 'drop a marble sloppily into the running blender: it is whirled, shot out of the top to the left and lands on the desk bell, which rings',
  setup: () => {
    const g = window.kcl.game;
    S.blender = g.add('blender', 1.2, -0.7);
    S.bell = g.add('bell', -0.95, -0.25);
    S.marble = g.add('marble', 0.1, -0.2);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.wait(600);
    const b = await p.at(() => S.blender.parts[0].body.translation());
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: b.x, y: b.y - 1.6 });
    await p.wait(500);
    await p.expect('marble in the jar', () => S.blender.rt.whirl.has(S.marble.parts[0]) || S.blender.rt.flung.has(S.marble.parts[0]));
    await p.wait(1000);
    await p.expect('marble flung out', () => S.marble.parts[0].body.translation().x < S.blender.parts[0].body.translation().x - 0.5);
    await p.wait(1000);
  },
  goal: () => S.rang,
};
