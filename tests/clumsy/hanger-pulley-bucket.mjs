export default {
  name: 'hanger-pulley-bucket',
  idea: 'build mode: hang the coat hanger on the pulley\'s hook by its hook and the bucket on its bar by the bail, play: hanger and bucket outweigh the alarm clock in the basket and lift it',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.pulley = g.add('pulley', -0.4, -5.6);
    g.addPin({ x: -0.4, y: -5.6 });
    const b = g.localToWorld(S.pulley.parts[1], { x: 0, y: 0 });
    S.clock = g.add('alarmclock', b.x, b.y - 0.2);
    S.hanger = g.add('coathanger', 0.9, -0.31);
    S.bucket = g.add('bucket', 2.4, -0.43);
  },
  async play(p) {
    await p.sleep(300);
    const hook = await p.at(() => window.kcl.game.localToWorld(S.pulley.parts[2], { x: 0.026, y: 0.182 }));
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.hanger.parts[0], { x: 0, y: 0.27 })), { x: hook.x, y: hook.y + 0.66 }, { dropErr: 0.2 });
    await p.expect('hanger on the hook', () => S.pulley.state.hung?.e === S.hanger.id);
    const bar = await p.at(() => window.kcl.game.localToWorld(S.hanger.parts[0], { x: 0.25, y: 0.27 }));
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0, y: -0.1 })), { x: bar.x, y: bar.y + 0.52 }, { dropErr: 0.15 });
    await p.expect('bucket on the bar', () => S.bucket.state.hung?.e === S.hanger.id);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.y0 = S.clock.parts[0].body.translation().y; S.top = S.y0; g.step = () => { st(); S.top = Math.min(S.top, S.clock.parts[0].body.translation().y); }; });
    await p.play();
    await p.wait(3000);
  },
  goal: () => S.top < S.y0 - 0.8,
};
