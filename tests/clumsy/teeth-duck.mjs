export default {
  name: 'teeth-duck',
  idea: 'set a rubber duck down in front of the chattering teeth and wind them with a tap: they waddle up to it and bite it, and it squeaks',
  setup: () => {
    const g = window.kcl.game;
    S.teeth = g.add('teeth', -1.4, -0.3);
    S.duck = g.add('duck', 2.4, -0.3);
  },
  async play(p) {
    await p.wait(500);
    await p.drag(await p.at(() => S.duck.parts[0].body.translation()), { x: -0.5, y: -0.5 }, { dropErr: 0.15 });
    await p.wait(800);
    await p.expect('duck in front of the teeth', () => { const x = S.duck.parts[0].body.translation().x; return x > -0.95 && x < 0.2; });
    await p.at(() => { S.t0 = window.kcl.game.time; });
    await p.tap(await p.at(() => S.teeth.parts[0].body.translation()));
    await p.wait(4000);
  },
  // A squeak since the tap (the duck's own landing squeaked before it).
  goal: () => S.duck.rt.squeakT > S.t0 + 0.2,
};
