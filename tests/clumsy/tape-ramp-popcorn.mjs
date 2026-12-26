export default {
  name: 'tape-ramp-popcorn',
  idea: 'draw a ramp and roll a tape roll down it: it picks up the popcorn and coins lying at its foot',
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: -2.6, y: -2.4 }, { x: -1.6, y: -2.4 }]);
    S.tape = g.add('tape', -2.1, -2.67);
    S.small = [-0.4, 0.0, 0.4, 0.8].map((x, i) => g.add(i % 2 ? 'coin' : 'popcorn', x, -0.16, i % 2 ? { flat: true } : {}));
  },
  async play(p) {
    await p.wait(600);
    await p.draw([{ x: 2.9, y: -2.0 }, { x: 2.0, y: -1.0 }, { x: 1.2, y: -0.07 }]);
    await p.wait(800);
    await p.expect('ramp fixed', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke' && e.parts[0].body.isFixed()));
    await p.drag(await p.at(() => S.tape.parts[0].body.translation()), { x: 2.1, y: -1.9 });
    await p.wait(3500);
    await p.log('tape', () => [+S.tape.parts[0].body.translation().x.toFixed(2), S.tape.state.carried.length]);
  },
  goal: () => S.tape.state.carried.length >= 3,
};
