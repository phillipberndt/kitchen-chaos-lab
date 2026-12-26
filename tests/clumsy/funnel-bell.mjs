export default {
  name: 'funnel-bell',
  idea: 'build mode: lift the funnel off the floor to above the desk bell, tack it at both sides of its rim, play, then drop a marble sloppily anywhere over its mouth: it comes out of the spout onto the plunger and rings the bell',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.funnel = g.add('funnel', -0.6, -0.66);
    S.bell = g.add('bell', 1.9, -0.25);
    S.marble = g.add('marble', -3, -0.2);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.funnel.parts[0].body.translation()), { x: 1.9, y: -2.3 }, { dropErr: 0.15 });
    await p.expect('funnel stays up over the bell', () => { const t = S.funnel.parts[0].body.translation(); return t.y < -1.8 && Math.abs(t.x - 1.9) < 0.35; });
    for (const s of [-1, 1]) await p.pin(await p.at(`(() => { const t = S.funnel.parts[0].body.translation(); return { x: t.x + ${s} * 0.55, y: t.y - 0.4 }; })()`));
    await p.expect('funnel tacked twice', () => window.kcl.game.pins.filter((q) => q.part === S.funnel.parts[0]).length === 2);
    await p.play();
    await p.wait(300);
    const mouth = await p.at(() => { const t = S.funnel.parts[0].body.translation(); return { x: t.x, y: t.y - 1.3 }; });
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), mouth, { dropErr: 0.5 });
    await p.wait(2500);
    await p.log('marble', () => { const t = S.marble.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
  },
  goal: () => S.rang,
};
