export default {
  name: 'plunger-wall-weight',
  idea: 'build mode: press the plunger onto a wall up high, drop the loose end of a string tied to a bunch of keys onto its stick, play: the keys hang from it; a tap pops the plunger off and they fall',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: 2.1, y: -5.5 }, { x: 2.1, y: -0.1 }]);
    S.plunger = g.add('plunger', -1.2, -0.25);
    S.plunger.parts[0].body.setRotation(-Math.PI / 2, true); // lying, cup to the right
    S.keys = g.add('keys', -2.6, -0.2);
    // A string tied to the keys, along the floor.
    S.string = g.add('string', 0, -0.9);
    const t = S.keys.parts[0].body.translation(), at = S.string.parts[0].body.translation();
    for (const q of S.string.parts) { const p = q.body.translation(); q.body.setTranslation({ x: p.x + (t.x + 0.15) - (at.x - 0.08), y: p.y + t.y - at.y }, true); }
    g.refresh();
    S.string.def.grabbed(g, S.string, S.string.parts[0]);
    S.string.def.released(g, S.string);
  },
  async play(p) {
    await p.sleep(300);
    await p.expect('string tied to the keys', () => S.string.state.ties.some((h) => h.e === S.keys.id));
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.plunger.parts[0], { x: 0, y: 0.45 })), { x: 1.85, y: -3.8 }, { dropErr: 0.2 });
    await p.expect('plunger stuck on the wall', () => S.plunger.state.glue.length === 1 && S.plunger.parts[0].body.translation().y < -3.2);
    const stick = await p.at(() => window.kcl.game.localToWorld(S.plunger.parts[0], { x: 0, y: -0.35 }));
    await p.drag(await p.at(() => S.string.parts[S.string.parts.length - 1].body.translation()), stick, { dropErr: 0.15 });
    await p.expect('string tied to the plunger', () => S.string.state.ties.some((h) => h.e === S.plunger.id));
    await p.play();
    await p.wait(3000);
    await p.expect('keys hanging', () => S.plunger.state.glue.length === 1 && S.keys.parts[0].body.translation().y < -0.4);
    await p.at(() => { S.hangY = S.keys.parts[0].body.translation().y; });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.plunger.parts[0], { x: 0, y: 0.1 })));
    await p.wait(2000);
  },
  goal: () => S.plunger.parts[0].body.translation().y > -1 && S.keys.parts[0].body.translation().y > S.hangY + 0.3,
};
