export default {
  name: 'bowling-ramp',
  idea: 'draw a ramp down to the floor and roll the bowling ball down it into the pins: a strike',
  setup: () => {
    const g = window.kcl.game;
    S.ball = g.add('bowlingball', -0.7, -0.3);
    S.pins = g.add('bowlingpins', 1.5, -0.36, { n: 4 });
  },
  async play(p) {
    await p.wait(600);
    await p.draw([{ x: -1.5, y: -2.1 }, { x: -0.6, y: -1.2 }, { x: 0.2, y: -0.4 }]);
    await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.wait(800);
    await p.expect('ramp fixed', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke' && e.parts[0].body.isFixed()));
    await p.drag(await p.at(() => S.ball.parts[0].body.translation()), { x: -1.0, y: -2.3 }, { dropErr: 0.2 });
    await p.wait(4000);
  },
  goal: () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'bowlingpin' && e.state.strikes >= 1),
};
