export default {
  name: 'duck-marble-bell',
  idea: 'drop a marble onto the rubber duck: it squeaks and the marble bounces off it onto the desk bell beside it',
  setup: () => {
    const g = window.kcl.game;
    S.duck = g.add('duck', 0.1, -0.32);
    S.bell = g.add('bell', 1.5, -0.2);
    S.marble = g.add('marble', -0.8, -0.2);
  },
  async play(p) {
    await p.wait(500);
    const d = await p.at(() => S.duck.parts[0].body.translation());
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: d.x, y: d.y - 2 });
    for (let i = 0; i < 12; i++) { await p.wait(150); await p.at(() => { S.rang ||= S.bell.state.ring > 0; }); }
    await p.expect('duck squeaked', () => S.duck.rt.squeakT !== undefined);
  },
  goal: () => S.rang,
};
