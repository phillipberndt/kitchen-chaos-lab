export default {
  name: 'bucket-pulley-lift',
  idea: 'build mode: hang the bucket on the pulley\'s hook and put the alarm clock in its basket, play, then drop three marbles into the hanging bucket: it sinks and lifts the clock (which the jolt at the top throws off)',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.pulley = g.add('pulley', 0, -4.6);
    g.addPin({ x: 0, y: -4.6 });
    S.bucket = g.add('bucket', 2.4, -0.43);
    S.car = g.add('alarmclock', -1.4, -0.4);
    S.m = [1.2, 1.7, 3.0].map((x) => g.add('marble', x, -0.2));
  },
  async play(p) {
    await p.sleep(300);
    const hook = await p.at(() => window.kcl.game.localToWorld(S.pulley.parts[2], { x: 0.026, y: 0.182 }));
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0, y: -0.1 })), { x: hook.x, y: hook.y + 0.5 }, { dropErr: 0.15 });
    await p.expect('bucket on the hook', () => S.pulley.state.hung?.e === S.bucket.id);
    const basket = await p.at(() => S.pulley.parts[1].body.translation());
    await p.drag(await p.at(() => S.car.parts[0].body.translation()), { x: basket.x, y: basket.y - 0.8 });
    await p.expect('clock in the basket', () => { const l = window.kcl.game.worldToLocal(S.pulley.parts[1], S.car.parts[0].body.translation()); return Math.abs(l.x) < 0.5 && l.y < 0.2 && l.y > -1; });
    await p.play();
    await p.wait(1000);
    await p.expect('balanced', () => Math.abs(S.pulley.parts[0].body.angvel()) < 0.5);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.carY = S.car.parts[0].body.translation().y; S.top = S.carY; g.step = () => { st(); S.top = Math.min(S.top, S.car.parts[0].body.translation().y); }; });
    for (let i = 0; i < 3; i++) {
      const b = await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0.25, y: -1.2 }));
      await p.drag(await p.at(`S.m[${i}].parts[0].body.translation()`), b, { dropErr: 0.15 });
      await p.wait(700);
    }
    await p.log('in bucket', () => S.m.filter((m) => { const l = window.kcl.game.worldToLocal(S.bucket.parts[0], m.parts[0].body.translation()); return Math.abs(l.x) < 0.4 && l.y < 0.35 && l.y > -0.5; }).length);
    await p.wait(2500);
  },
  goal: () => S.top < S.carY - 1,
};
