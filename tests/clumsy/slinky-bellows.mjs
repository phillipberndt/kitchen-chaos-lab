export default {
  name: 'slinky-bellows',
  idea: 'draw a ramp that ends above the bellows, set the slinky at its top: it walks down and steps onto the bellows, whose gust blows out the candle in front of it',
  setup: () => {
    const g = window.kcl.game;
    S.sl = g.add('slinky', 2.9, -0.2);
    S.bellows = g.add('bellows', 0.7, -0.25);
    S.candle = g.add('candle', 2.0, -0.5);
    S.puffed = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bellows.state.puff > 0) S.puffed = true; };
  },
  async play(p) {
    await p.wait(600);
    await p.draw([{ x: -2.6, y: -2.4 }, { x: 0.1, y: -1.0 }]);
    await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.wait(600);
    await p.drag(await p.at(() => S.sl.parts[1].body.translation()), { x: -1.9, y: -2.9 }, { dropErr: 0.2 });
    await p.wait(3000);
    await p.expect('walking', () => S.sl.parts[0].body.translation().x > -1.6 && S.sl.parts[0].body.translation().x < 1.5);
    await p.wait(3500);
    await p.expect('puffed', () => S.puffed);
    await p.wait(800);
  },
  goal: () => S.candle.state.lit === false,
};
