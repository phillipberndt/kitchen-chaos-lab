export default {
  name: 'jelly-marble-dominoes',
  idea: 'let a marble go at the top of a ramp: it rolls off the ramp\'s end onto the jelly, which bounces it on into the domino row beyond, and the row falls',
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: -2.2, y: -1.6 }, { x: -0.8, y: -1.1 }]);
    S.jelly = g.add('jelly', 0, -0.38);
    S.dominoes = [0.95, 1.4, 1.85, 2.3, 2.75, 3.2, 3.65].map((x) => g.add('domino', x, -0.4));
    S.marble = g.add('marble', -1.6, -0.2);
  },
  async play(p) {
    await p.wait(500);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: -1.8, y: -1.95 }, { dropErr: 0.15 });
    await p.wait(1500);
    await p.expect('bounced off the jelly', () => S.jelly.rt.wobbleT !== undefined);
    await p.wait(2500);
    await p.log('down', () => S.dominoes.map((d) => +d.parts[0].body.rotation().toFixed(1)));
  },
  goal: () => S.dominoes.filter((d) => Math.abs(d.parts[0].body.rotation()) > 0.8).length >= 3,
};
