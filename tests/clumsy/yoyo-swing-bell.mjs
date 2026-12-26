export default {
  name: 'yoyo-swing-bell',
  idea: 'build mode: the yo-yo hangs tacked up by its loop; pull its spool out sideways, paying out string; play: it swings down into the desk bell, which rings',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.yoyo = g.add('yoyo', 0.8, -2.35);
    S.bell = g.add('bell', 1.7, -0.25);
    g.pinAt(S.yoyo, S.yoyo.parts[1], { x: 0, y: 0 }, { ...S.yoyo.parts[1].body.translation() });
    g.refresh();
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.sleep(300);
    const loop = await p.at(() => S.yoyo.parts[1].body.translation());
    await p.drag(await p.at(() => S.yoyo.parts[0].body.translation()), { x: loop.x - 1.6, y: loop.y + 0.6 }, { dropErr: 0.2 });
    await p.expect('spool pulled out', () => S.yoyo.state.len > 1.2 && S.yoyo.parts[0].body.translation().x < S.yoyo.parts[1].body.translation().x - 0.8);
    await p.play();
    await p.wait(3000);
  },
  goal: () => S.rang,
};
