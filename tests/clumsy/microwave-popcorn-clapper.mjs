export default {
  name: 'microwave-popcorn-clapper',
  idea: 'put the popcorn bag into the microwave, shut the door and switch it on: the bag bursts, which the clapper hears and switches the fan on; the ding at the end sets it off again, and the fan goes off',
  setup: () => {
    const g = window.kcl.game;
    S.mw = g.add('microwave', -0.8, -0.66);
    S.bag = g.add('popcornbag', 1.1, -0.25);
    S.clapper = g.add('clapper', 2.3, -0.25);
    S.fan = g.add('fan', 3.4, -0.35, { on: false });
    S.switches = 0;
    let was = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.fan.state.on !== was) { was = S.fan.state.on; S.switches++; } };
  },
  async play(p) {
    await p.wait(600);
    const w = (pt) => p.at(new Function(`const b = S.mw.parts[0], q = window.kcl.game.localToWorld(b, ${JSON.stringify(pt)}); return q;`));
    await p.drag(await p.at(() => S.bag.parts[0].body.translation()), await w({ x: -0.3, y: -0.1 }));
    await p.wait(800);
    await p.expect('bag inside', () => window.kcl.game.inSensor(S.mw.rt.cav).some((s) => s.entity === S.bag));
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.mw.parts[1], { x: 0, y: -0.5 })));
    await p.wait(700);
    await p.expect('door shut', () => !S.mw.state.open);
    await p.tap(await w({ x: 0.7, y: 0.15 }));
    await p.wait(500);
    await p.expect('running', () => S.mw.state.on);
    await p.wait(3500);
    await p.expect('popped, fan on', () => S.bag.removed && S.fan.state.on);
    await p.wait(2500);
  },
  goal: () => S.bag.removed && S.mw.state.open && S.switches === 2,
};
