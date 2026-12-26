export default {
  name: 'lighter-firework-clapper',
  idea: 'build mode: switch the fan off, set the lighter down beside the firework, play, tap the lighter: it lights the fuse, the firework shoots up and bursts, and its bang makes the clapper switch the fan on',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.fw = g.add('firework', -0.7, -0.8);
    S.lighter = g.add('lighter', 0.5, -0.32);
    S.clapper = g.add('clapper', 1.05, -0.23);
    S.fan = g.add('fan', 1.75, -0.35);
  },
  async play(p) {
    await p.sleep(300);
    await p.tap(await p.at(() => S.fan.parts[0].body.translation()));
    await p.expect('fan off', () => !S.fan.state.on);
    await p.drag(await p.at(() => S.lighter.parts[0].body.translation()), { x: -0.25, y: -0.4 });
    await p.expect('lighter beside the firework', () => { const t = S.lighter.parts[0].body.translation(); return Math.abs(t.x + 0.7) < 1 && t.y > -0.5; });
    await p.play();
    await p.wait(300);
    await p.tap(await p.at(() => S.lighter.parts[0].body.translation()));
    await p.wait(800);
    await p.expect('fuse lit', () => S.fw.state.lit || S.fw.state.burst);
    await p.wait(2500);
    await p.expect('burst', () => S.fw.state.burst);
    await p.wait(500);
  },
  goal: () => S.fan.state.on,
};
