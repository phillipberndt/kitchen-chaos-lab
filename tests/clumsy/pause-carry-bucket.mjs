export default {
  name: 'pause-carry-bucket',
  idea: 'build mode: a full bucket on the floor, the bathroom scale across the room. Play, pause, carry the full bucket onto the scale, go on: its water came along, so the scale tips past its mark and the flashlight comes on',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.bucket = g.add('bucket', -2, -0.43, { full: true });
    S.scale = g.add('scale', 1.2, -0.15);
    S.light = g.add('flashlight', 2.7, -0.15, { on: false });
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.play();
    await p.wait(1000);
    await p.button('button[title="Pause"]');
    await p.expect('paused', () => window.kcl.game.paused);
    await p.at(() => { const g = window.kcl.game; S.bucket = [...g.entities.values()].find((e) => e.def.kind === 'bucket'); S.light = [...g.entities.values()].find((e) => e.def.kind === 'flashlight'); });
    await p.log('water before', () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }));
    const s = await p.at(() => [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'scale').parts[0].body.translation());
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0, y: 0.1 })), { x: s.x, y: s.y - 0.7 }, { dropErr: 0.15 });
    await p.expect('water came along', () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) > 40);
    await p.button('button[title="Pause"]');
    await p.expect('going on', () => !window.kcl.game.paused);
    await p.wait(3000);
    await p.log('water after', () => window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }));
  },
  // (An empty bucket dropped hard onto the scale can flash the light too.)
  goal: () => S.light.state.on && window.kcl.game.fluid.count(0, S.bucket.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }) > 40,
};
