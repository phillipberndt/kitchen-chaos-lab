export default {
  name: 'yoyo-tack-domino',
  idea: 'build mode: tack the yo-yo up by its loop, play: it spins down and up its string; pull it out sideways by the spool and let go: it swings down and knocks over the domino',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.yoyo = g.add('yoyo', -0.4, -2.35);
    S.domino = g.add('domino', 0.25, -0.4);
  },
  async play(p) {
    await p.sleep(300);
    await p.pin(await p.at(() => S.yoyo.parts[1].body.translation()));
    await p.expect('tacked', () => window.kcl.game.pins.some((q) => q.entity === S.yoyo));
    await p.play();
    await p.wait(1500);
    await p.expect('yo-yoing on its string', () => S.yoyo.state.len > 1 && S.yoyo.parts[1].body.translation().y < -2.2);
    await p.expect('domino still up', () => Math.abs(S.domino.parts[0].body.rotation()) < 0.3);
    const loop = await p.at(() => S.yoyo.parts[1].body.translation());
    await p.drag(await p.at(() => S.yoyo.parts[0].body.translation()), { x: loop.x - 1.4, y: loop.y + 0.5 });
    await p.wait(2500);
  },
  goal: () => Math.abs(S.domino.parts[0].body.rotation()) > 1.2,
};
