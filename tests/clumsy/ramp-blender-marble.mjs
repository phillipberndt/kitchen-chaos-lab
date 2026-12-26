export default {
  name: 'ramp-blender-marble',
  idea: 'build mode: draw a ramp, put a marble at its top; it runs down to just above and before the running blender\'s jar; play: the marble rolls off the ramp\'s end, drifts into the jar instead of flying past it, and is shot out again',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.blender = g.add('blender', 1.4, -0.7);
    S.marble = g.add('marble', -0.3, -0.2);
    S.strokes = () => [...g.entities.values()].filter((e) => e.def.kind === 'stroke');
  },
  async play(p) {
    await p.sleep(300);
    await p.draw([{ x: -1.3, y: -3.2 }, { x: -0.2, y: -2.7 }, { x: 0.95, y: -2.15 }]);
    await p.log('kinds', () => [...window.kcl.game.entities.values()].map((e) => e.def.kind));
    await p.expect('a ramp', () => S.strokes().length === 1);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: -1.1, y: -3.6 }, { dropErr: 0.15 });
    await p.expect('marble on the ramp', () => S.marble.parts[0].body.translation().y < -2.8);
    await p.play();
    await p.at(() => { S.caught = false; window.__iv = setInterval(() => { if (S.blender.rt.whirl.has(S.marble.parts[0])) S.caught = true; }, 20); });
    await p.wait(3500);
    await p.log('marble', () => { const t = S.marble.parts[0].body.translation(); return [t.x.toFixed(2), t.y.toFixed(2)]; });
  },
  goal: () => S.caught,
};
