export default {
  name: 'tap-bridge-marble',
  idea: 'build mode: hang the kitchen tap over a loose cardboard bridge with a marble on it and play: the cardboard soaks through, goes soggy and tears under the marble, which drops to the floor',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.0, y: -2.0 }, { x: -1.6, y: -2.0 }]);
    makeStroke(g, [{ x: 0.4, y: -2.0 }, { x: 0.8, y: -2.0 }]);
    // Ends well past the ledges, so they rest on them without welding on.
    S.bridge = makeStroke(g, [{ x: -2.4, y: -2.14 }, { x: 1.2, y: -2.14 }], true);
    S.marble = g.add('marble', -0.6, -2.41);
    S.tap = g.add('tap', 2.6, -3.6);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.tap.parts[0].body.translation()), { x: -1.2 - 0.28, y: -4.2 });
    await p.expect('tap over the bridge', () => { const t = S.tap.parts[0].body.translation(); return t.x + 0.275 > -2 && t.x + 0.275 < 0.4 && t.y < -2.8; });
    await p.play();
    await p.wait(400);
    await p.expect('bridge holds while dry', () => !S.bridge.removed);
    await p.wait(3600);
  },
  goal: () => S.bridge.removed && S.marble.parts[0].body.translation().y > -1,
};
