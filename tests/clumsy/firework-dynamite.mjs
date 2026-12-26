export default {
  name: 'firework-dynamite',
  idea: 'tap the lighter beside the firework: the firework shoots up and bursts, and its sparks drift down onto the dynamite on the floor beside it, whose fuse catches: it blows up',
  setup: () => {
    const g = window.kcl.game;
    S.fw = g.add('firework', 0, -0.8);
    S.lighter = g.add('lighter', 0.45, -0.32);
    S.dyn = [g.add('dynamite', -1.6, -0.2), g.add('dynamite', 2.1, -0.2)];
    S.early = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (!S.fw.state.burst && S.dyn.some((d) => d.removed || d.state.lit)) S.early = true; };
  },
  async play(p) {
    await p.wait(300);
    await p.tap(await p.at(() => S.lighter.parts[0].body.translation()));
    await p.wait(800);
    await p.expect('fuse lit', () => S.fw.state.lit || S.fw.state.burst);
    await p.wait(2500);
    await p.expect('burst, the dynamite still unlit', () => S.fw.state.burst && !S.early);
    await p.wait(4500);
  },
  goal: () => S.dyn.some((d) => d.removed || d.state.lit),
};
