export default {
  name: 'pinwheel-turbine',
  idea: 'a fan blows on a pinwheel: draw a stroke across its hub and tack it there: a wind turbine that keeps turning the arm',
  setup: () => {
    const g = window.kcl.game;
    S.fan = g.add('fan', 1.6, -0.35);
    S.pw = g.add('pinwheel', -0.6, -0.73);
  },
  async play(p) {
    await p.wait(800);
    const hub = await p.at(() => S.pw.parts[1].body.translation());
    // An arm about a hand long each side, drawn left to right through the hub.
    await p.draw([{ x: hub.x - 1.0, y: hub.y + 0.05 }, { x: hub.x + 1.0, y: hub.y - 0.05 }]);
    await p.expect('arm drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.pin(hub);
    await p.wait(300);
    await p.expect('arm on the axle', () => S.pw.state.axles.length === 1);
    await p.at(() => { S.turn = 0; S.last = S.pw.parts[1].body.rotation(); S.hook = () => { const a = S.pw.parts[1].body.rotation(), d = a - S.last; S.turn += Math.atan2(Math.sin(d), Math.cos(d)); S.last = a; }; const g = window.kcl.game, step = g.step.bind(g); g.step = () => { step(); S.hook(); }; });
    await p.wait(4000);
  },
  // Two full turns of the arm, and the pinwheel still standing.
  goal: () => S.pw.state.axles.length === 1 && Math.abs(S.turn) > 4 * Math.PI && Math.abs(S.pw.parts[0].body.rotation()) < 0.2,
};
