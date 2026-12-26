export default {
  name: 'champagne-dominoes-bell',
  idea: 'build mode: tap the champagne bottle at the end of a domino row to lay it down, neck to the right, set the desk bell down on the floor beyond it, play: the row knocks the bottle, the cork pops off and comes down on the bell',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.d = [-2.6, -2.05, -1.5].map((x) => g.add('domino', x, -0.4));
    S.d[0].parts[0].body.setRotation(0.3, true); // leaning: it starts the row
    S.bottle = g.add('champagne', -0.4, -0.62);
    window.kcl.makeStroke(g, [{ x: 1.2, y: -2.4 }, { x: 2.8, y: -2.4 }]);
    S.bell = g.add('bell', 2, -2.66);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.sleep(300);
    await p.tap(await p.at(() => S.bottle.parts[0].body.translation()));
    await p.expect('bottle lying, neck to the right', () => Math.abs(S.bottle.parts[0].body.rotation() - Math.PI / 2) < 0.1);
    await p.drag(await p.at(() => S.bell.parts[0].body.translation()), { x: 2.9, y: -0.6 });
    await p.expect('bell on the floor beyond the bottle', () => { const t = S.bell.parts[0].body.translation(); return t.y > -0.4 && t.x > 1.6; });
    await p.play();
    await p.wait(1500);
    await p.expect('cork popped', () => !S.bottle.state.corked);
    await p.wait(2500);
  },
  goal: () => S.rang,
};
