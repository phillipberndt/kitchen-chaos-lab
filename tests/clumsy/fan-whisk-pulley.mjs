export default {
  name: 'fan-whisk-pulley',
  idea: 'while building, hold a whisk up beside a tacked pulley in a fan\'s wind and tack it by its handle; play: the fan spins it, it turns the pulley and the basket lifts a marble',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: 1.8, y: -3.0 }, { x: 3.4, y: -3.0 }]);
    S.fan = g.add('fan', 2.6, -3.35);
    // The spot for the whisk's handle end: level with the fan's wind, its sweep clear of the pulley's rope ends.
    S.hub = { x: 0.6, y: -3.7 };
    S.pu = g.add('pulley', S.hub.x - 1.45, S.hub.y);
    g.addPin(S.pu.parts[0].body.translation());
    const b = S.pu.parts[1].body.translation();
    S.marble = g.add('marble', b.x, b.y - 0.1);
    S.w = g.add('whisk', -2 + window.R() * 0.6, -0.4);
    // Standing on its handle.
    const p = S.w.parts[0].body;
    p.setRotation(0, true);
    p.setTranslation({ x: p.translation().x, y: -0.02 }, true);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    const mid = await p.at(() => window.kcl.game.localToWorld(S.w.parts[0], { x: 0, y: -0.62 }));
    // Its middle where it puts the handle's end at the spot.
    await p.drag(mid, { x: 0.6, y: -3.7 - 0.62 });
    await p.expect('whisk waits in the air', () => S.w.parts[0].body.translation().y < -3);
    // The tack on the handle, somewhere near its end.
    await p.pin(await p.at(() => window.kcl.game.localToWorld(S.w.parts[0], { x: 0, y: -0.15 })));
    await p.expect('whisk tacked', () => window.kcl.game.pins.some((q) => q.part === S.w.parts[0]));
    await p.play();
    await p.wait(300);
    await p.at(() => { S.y0 = S.pu.parts[1].body.translation().y; S.top = S.y0; const g = window.kcl.game, step = g.step.bind(g); g.step = () => { step(); S.top = Math.min(S.top, S.marble.parts[0].body.translation().y); }; });
    await p.wait(5000);
    await p.log('basket, marble', () => [+S.y0.toFixed(2), +S.pu.parts[1].body.translation().y.toFixed(2), +S.top.toFixed(2)]);
  },
  // The marble went up with the basket (or flew out of it at the top).
  goal: () => S.top < S.y0 - 0.8,
};
