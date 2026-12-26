export default {
  name: 'bulb-solarcar',
  idea: 'move the marble from the shelf onto the low ramp: it rolls into the light bulb, which flashes, and the solar car next to it drives a moment',
  setup: () => {
    const g = window.kcl.game;
    S.bulb = g.add('bulb', 1.3, -0.2);
    S.car = g.add('solarcar', 2.5, -0.3);
    // A ramp, and a shelf above it with the marble on it.
    window.kcl.makeStroke(g, [{ x: -2, y: -1.3 }, { x: -1, y: -0.65 }, { x: 0, y: -0.25 }]);
    window.kcl.makeStroke(g, [{ x: -3.2, y: -2.2 }, { x: -2.3, y: -2.2 }]);
    S.marble = g.add('marble', -2.75, -2.45);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: -1.5, y: -1.5 }, { dropErr: 0.15 });
    for (let i = 0; i < 20; i++) { await p.wait(150); await p.at(() => { if (Math.abs(S.car.parts[0].body.translation().x - 2.5) > 0.05) S.drove = true; }); }
    await p.expect('bulb whole', () => !S.bulb.removed);
  },
  goal: () => !!S.drove,
};
