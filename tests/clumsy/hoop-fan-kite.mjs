export default {
  name: 'hoop-fan-kite',
  idea: 'a kite lies by a switched-off fan, its string end tacked down; drop a tennis ball into the hoop above the fan: the basket clicks the fan on, and its wind flies the kite',
  setup: () => {
    const g = window.kcl.game;
    S.fan = g.add('fan', 0.9, -0.6);
    S.fan.state.on = false;
    S.kite = g.add('kite', -0.7, -1.2);
    const end = S.kite.parts[16];
    end.body.setTranslation({ x: 0.1, y: -0.3 }, true);
    for (let i = 1; i < 16; i++) S.kite.parts[i].body.setTranslation({ x: 0.1 - 0.05 * i, y: -0.3 - 0.05 * i }, true);
    g.pinAt(S.kite, end, { x: 0, y: 0 }, { x: 0.1, y: -0.3 });
    S.hoop = g.add('hoop', 1.7, -2.8);
    S.ball = g.add('tennisball', 2.9, -0.2);
    g.refresh();
  },
  async play(p) {
    await p.wait(800);
    await p.drag(await p.at(() => S.ball.parts[0].body.translation()), { x: 1.8, y: -4.1 }, { dropErr: 0.2 });
    await p.wait(1500);
    await p.expect('basket', () => S.hoop.state.baskets > 0);
    await p.expect('fan switched on', () => S.fan.state.on);
    await p.wait(3000);
  },
  goal: () => S.kite.parts[0].body.translation().y < -1.8,
};
