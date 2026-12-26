export default {
  name: 'basketball-ramp-hoop',
  idea: 'build mode: hang the hoop on the wall past the foot of a steep ramp with a basketball at its top, play: the ball rolls down, bounces high off the floor and drops through the net, swish',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -3.4, y: -4.2 }, { x: -2.0, y: -2.6 }]);
    S.ball = g.add('basketball', -3.05, -4.3);
    S.hoop = g.add('hoop', 0.8, -5.2);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.hoop.parts[0].body.translation()), { x: 3.2, y: -1.85 });
    await p.expect('hoop hung up past the ramp', () => { const t = S.hoop.parts[0].body.translation(); return t.x > 2.5 && t.y < -1.4; });
    await p.play();
    await p.wait(4000);
    await p.log('hoop', () => { const t = S.hoop.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
  },
  goal: () => S.hoop.state.baskets > 0,
};
