export default {
  name: 'jelly-marble-bell',
  idea: 'drop a marble onto the jelly: it wobbles and the marble bounces off it onto the desk bell beside it',
  setup: () => {
    const g = window.kcl.game;
    S.jelly = g.add('jelly', 0.1, -0.38);
    S.bell = g.add('bell', 1.6, -0.2);
    S.marble = g.add('marble', -1, -0.2);
  },
  async play(p) {
    await p.wait(500);
    const j = await p.at(() => S.jelly.parts[0].body.translation());
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: j.x + 0.25, y: j.y - 2 });
    for (let i = 0; i < 12; i++) { await p.wait(150); await p.at(() => { S.rang ||= S.bell.state.ring > 0; }); }
    await p.expect('jelly wobbled', () => S.jelly.rt.wobbleT !== undefined);
  },
  goal: () => S.rang,
};
