export default {
  name: 'gear-train',
  idea: 'a gear is tacked to the wall: lift a second gear next to it so the teeth touch, tack it, then set a toy car on top of the first and tap it: the car runs the gears like a hamster wheel',
  setup: () => {
    const g = window.kcl.game, { RAPIER } = window.kcl;
    S.a = g.add('gear', -1.0, -2.2);
    S.a.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    g.addPin({ x: -1.0, y: -2.2 });
    S.a.parts[0].body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    S.b = g.add('gear', 1.6 + window.R() * 0.5, -0.55);
    S.car = g.add('toycar', -2.4, -0.3);
  },
  async play(p) {
    await p.wait(800);
    // Roughly where its teeth touch the first gear's, a bit high.
    await p.drag(await p.at(() => S.b.parts[0].body.translation()), { x: -0.1, y: -2.4 });
    await p.pin(await p.at(() => S.b.parts[0].body.translation()));
    await p.wait(300);
    await p.log('gears', () => [S.a, S.b].map((e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; }));
    await p.expect('second gear tacked', () => window.kcl.game.pins.some((q) => q.part === S.b.parts[0]));
    await p.at(() => { S.turn = 0; S.last = S.b.parts[0].body.rotation(); const g = window.kcl.game, step = g.step.bind(g); g.step = () => { step(); const a = S.b.parts[0].body.rotation(), d = a - S.last; S.turn += Math.atan2(Math.sin(d), Math.cos(d)); S.last = a; }; });
    // (A flick of the first gear, to see the teeth caught.)
    await p.at(() => { S.a.parts[0].body.setAngvel(3, true); });
    await p.wait(500);
    await p.expect('second gear turns with the first', () => S.turn < -0.5);
    const top = await p.at(() => { const t = S.a.parts[0].body.translation(); return { x: t.x, y: t.y - 0.85 }; });
    await p.drag(await p.at(() => S.car.parts[0].body.translation()), top);
    await p.wait(400);
    await p.tap(await p.at(() => S.car.parts[0].body.translation()));
    await p.at(() => { S.turn = 0; });
    await p.wait(2500);
    await p.log('car, turn', () => { const t = S.car.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2), +S.turn.toFixed(2), S.car.state.wind]; });
  },
  goal: () => Math.abs(S.turn) > 2 * Math.PI && S.car.parts[0].body.translation().y < -2.6,
};
