export default {
  name: 'egg-trap',
  idea: 'set an egg on the mousetrap pad: the trap snaps and cracks it',
  setup: () => {
    const g = window.kcl.game;
    S.trap = g.add('mousetrap', -0.6, -0.08);
    S.egg = g.add('egg', 2.4, -0.25);
  },
  async play(p) {
    await p.wait(800);
    const pad = await p.at(() => window.kcl.game.localToWorld(S.trap.parts[0], { x: -0.41, y: -0.2 }));
    await p.drag(await p.at(() => S.egg.parts[0].body.translation()), { x: pad.x, y: pad.y - 0.5 });
    await p.log('egg local', () => { const l = window.kcl.game.worldToLocal(S.trap.parts[0], S.egg.parts[0].body.translation()); return [+l.x.toFixed(2), +l.y.toFixed(2)]; });
    await p.expect('egg whole when let go', () => !S.egg.state.broken);
    await p.wait(1500);
    await p.expect('trap snapped', () => !S.trap.state.set);
  },
  goal: () => S.egg.state.broken && !S.trap.state.set,
};
