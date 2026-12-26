export default {
  name: 'drill-gear-train',
  idea: 'two gears meshing on the wall: set the drill on the shelf beside them with its bit at a gear; it spins that gear and the gear drives the other one',
  setup: () => {
    const { game: g, makeStroke, RAPIER } = window.kcl;
    const tack = (e, x, y) => { e.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true); g.addPin({ x, y }); e.parts[0].body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); };
    S.a = g.add('gear', -1.2, -2.0); tack(S.a, -1.2, -2.0);
    S.b = g.add('gear', -0.3, -2.0); tack(S.b, -0.3, -2.0);
    makeStroke(g, [{ x: 0.2, y: -1.25 }, { x: 2.6, y: -1.25 }]);
    S.drill = g.add('drill', 2.4, -0.45);
  },
  async play(p) {
    await p.wait(500);
    const grip = await p.at(() => window.kcl.game.localToWorld(S.drill.parts[0], { x: 0.15, y: -0.27 }));
    // Its bit roughly at the gear, a little high.
    await p.drag(grip, { x: 1.15 + 0.15, y: -2.2 }, { dropErr: 0.2 });
    await p.wait(800);
    await p.expect('drill on the shelf', () => S.drill.parts[0].body.translation().y < -1.4);
    await p.at(() => { S.turn = 0; S.last = S.a.parts[0].body.rotation(); const g = window.kcl.game, step = g.step.bind(g); g.step = () => { step(); const a = S.a.parts[0].body.rotation(), d = a - S.last; S.turn += Math.atan2(Math.sin(d), Math.cos(d)); S.last = a; }; });
    await p.wait(2500);
    await p.log('turn', () => +S.turn.toFixed(2));
  },
  goal: () => S.turn > 2 * Math.PI,
};
