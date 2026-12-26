export default {
  name: 'bubblewrap-marble',
  idea: 'build mode: draw a ramp down to the bubble wrap, set a marble at its top, play: the marble rolls across the wrap and pops a trail of bubbles',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.wrap = g.add('bubblewrap', 1.2, -0.06);
    S.marble = g.add('marble', 2.8, -0.2);
  },
  async play(p) {
    await p.sleep(300);
    await p.draw([{ x: -1.3, y: -2.4 }, { x: 0.3, y: -0.35 }]);
    await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: -1.0, y: -3 }, { dropErr: 0.2 });
    await p.expect('marble on the ramp', () => S.marble.parts[0].body.translation().y < -1.5);
    await p.play();
    await p.wait(4000);
    await p.log('popped', () => S.wrap.state.popped.map(Number).join(''));
  },
  goal: () => S.wrap.state.popped.filter(Boolean).length >= 5,
};
