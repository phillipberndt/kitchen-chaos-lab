export default {
  name: 'bowling-set',
  idea: 'carry the set of pins (grabbing any pin) off a shelf to the foot of a ramp, then let the bowling ball go at the top of the ramp',
  setup: () => {
    const g = window.kcl.game, { makeStroke } = window.kcl;
    S.ramp = makeStroke(g, [{ x: -1.5, y: -2.1 }, { x: 0.2, y: -0.4 }]);
    g.addPin({ x: -1.4, y: -2.0 }); g.addPin({ x: 0.1, y: -0.5 });
    S.ball = g.add('bowlingball', -0.7, -0.3);
    S.shelf = makeStroke(g, [{ x: 0.3, y: -1.5 }, { x: 1.6, y: -1.5 }]);
    g.addPin({ x: 0.4, y: -1.5 }); g.addPin({ x: 1.5, y: -1.5 });
    S.pins = g.add('bowlingpins', 0.9, -1.9, { n: 4 });
  },
  async play(p) {
    await p.wait(600);
    // Grab the second pin from the left, not the middle of the set.
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.pins.parts[0], { x: -0.15, y: 0 })), { x: 1.4, y: -0.6 });
    await p.wait(1000);
    await p.expect('set carried whole', () => !S.pins.removed && Math.abs(S.pins.parts[0].body.translation().x - 1.4) < 0.6);
    await p.drag(await p.at(() => S.ball.parts[0].body.translation()), { x: -1.0, y: -2.3 }, { dropErr: 0.2 });
    await p.wait(4000);
  },
  goal: () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'bowlingpin' && e.state.strikes >= 1),
};
