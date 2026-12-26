export default {
  name: 'rollingpin-whoopee',
  idea: 'draw a ramp, roll the rolling pin down it over the whoopee cushion: the raspberry sets off the clapper, which switches the fan on; the fan blows the candle out',
  setup: () => {
    const g = window.kcl.game;
    S.pin = g.add('rollingpin', 0, -0.2);
    S.cushion = g.add('whoopee', -1.5, -0.17);
    S.clapper = g.add('clapper', -2.5, -0.25);
    S.fan = g.add('fan', -3.4, -0.35, { on: false });
    S.candle = g.add('candle', -5.3, -0.5);
    S.farted = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.cushion.state.puff > 0) S.farted = true; };
  },
  async play(p) {
    await p.wait(600);
    await p.draw([{ x: 2.9, y: -2.3 }, { x: 2.0, y: -1.2 }, { x: 1.1, y: -0.1 }]);
    await p.wait(800);
    await p.expect('ramp fixed', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke' && e.parts[0].body.isFixed()));
    await p.drag(await p.at(() => S.pin.parts[0].body.translation()), { x: 2.0, y: -2.6 });
    await p.wait(2000);
    await p.expect('raspberry', () => S.farted);
    await p.expect('fan on', () => S.fan.state.on);
    await p.wait(2500);
  },
  goal: () => S.fan.state.on && S.candle.state.lit === false,
};
