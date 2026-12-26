export default {
  name: 'clips-magnet-seesaw',
  idea: 'build mode: chain paper clips on a shelf (a second one let go at the end of the first, a third from the floor at the end of the second), play: the chain jumps to the magnet at the end of the shelf; carry it off the shelf with the chain and drop it on the raised end of the seesaw, which tips over and tosses the marble on its other end',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: -2, y: -2 }, { x: 0.4, y: -2 }]);
    S.clips = [[-1.6, -2.1], [-0.8, -2.1], [-0.6, -0.1]].map(([x, y]) => g.add('paperclip', x, y));
    for (const e of S.clips) window.kcl.buildRelease(g, [e], e, e.parts[0]);
    S.seesaw = g.add('seesaw', 1.6, -0.25);
    const low = g.localToWorld(S.seesaw.parts[1], { x: -0.6, y: -0.2 });
    S.marble = g.add('marble', low.x, low.y);
    window.kcl.buildRelease(g, [S.marble], S.marble, S.marble.parts[0]);
    S.magnet = g.add('magnet', -0.1, -2.5);
    window.kcl.buildRelease(g, [S.magnet], S.magnet, S.magnet.parts[0]);
  },
  async play(p) {
    await p.sleep(300);
    for (const i of [1, 2]) {
      const end = await p.at(`window.kcl.game.localToWorld(S.clips[${i - 1}].parts[0], { x: 0.17, y: 0 })`);
      await p.drag(await p.at(`S.clips[${i}].parts[0].body.translation()`), { x: end.x + 0.2, y: end.y - 0.05 }, { dropErr: 0.1 });
    }
    await p.expect('chained', () => S.clips[1].state.link?.e === S.clips[0].id && S.clips[2].state.link?.e === S.clips[1].id);
    await p.play();
    await p.wait(500);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.y0 = S.marble.parts[0].body.translation().y; S.a0 = S.seesaw.parts[1].body.rotation(); S.top = S.y0; g.step = () => { st(); S.top = Math.min(S.top, S.marble.parts[0].body.translation().y); if (S.seesaw.parts[1].body.rotation() * S.a0 < 0) S.tipped = true; }; });
    await p.wait(1000);
    await p.expect('chain on the magnet', () => S.magnet.state.stuck.length > 0);
    const high = await p.at(() => window.kcl.game.localToWorld(S.seesaw.parts[1], { x: 0.6, y: 0 }));
    await p.drag(await p.at(() => S.magnet.parts[0].body.translation()), { x: high.x + 0.25, y: high.y - 2.2 }, { dropErr: 0.15 });
    await p.wait(2500);
    await p.log('end', () => [+(S.y0 - S.top).toFixed(2), +S.seesaw.parts[1].body.rotation().toFixed(2), S.magnet.state.stuck.length, ...S.clips.map((c) => +c.parts[0].body.translation().y.toFixed(2))]);
  },
  goal: () => (!!S.tipped || S.top < S.y0 - 0.6) && S.clips.every((c) => c.parts[0].body.translation().x > 0.5),
};
