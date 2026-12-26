export default {
  name: 'cheese-heater-marble',
  idea: 'set the cheese down beside the running space heater; once it melts, a marble dropped on it sticks there',
  setup: () => {
    const g = window.kcl.game;
    S.heater = g.add('spaceheater', -1.2, -0.6);
    S.cheese = g.add('cheese', 2.6, -0.4);
    S.marble = g.add('marble', -2.6, -0.2);
  },
  async play(p) {
    await p.wait(400);
    const h = await p.at(() => S.heater.parts[0].body.translation());
    await p.drag(await p.at(() => S.cheese.parts[0].body.translation()), { x: h.x + 1.3, y: -0.6 });
    await p.wait(4000);
    await p.expect('cheese melting', () => S.cheese.state.melt >= 0.2);
    const c = await p.at(() => S.cheese.parts[0].body.translation());
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: c.x + 0.1, y: c.y - 1.5 });
    await p.wait(2000);
  },
  goal: () => {
    const v = S.marble.parts[0].body.linvel();
    return S.cheese.state.glue.some((g) => g.other === S.marble.id) && Math.hypot(v.x, v.y) < 0.1;
  },
};
