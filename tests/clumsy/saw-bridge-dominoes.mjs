export default {
  name: 'saw-bridge-dominoes',
  idea: 'build mode: hold the saw high over a loose cardboard bridge and let go, play: it drops and cuts the bridge in two, both pieces fall, and the marble on it rolls down the ramp below into a domino row',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.0, y: -2.0 }, { x: -1.6, y: -2.0 }]);
    makeStroke(g, [{ x: 0.4, y: -2.0 }, { x: 0.8, y: -2.0 }]);
    // Ends well past the ledges, so they rest on them without welding on.
    S.bridge = makeStroke(g, [{ x: -2.4, y: -2.14 }, { x: 2.2, y: -2.14 }], true);
    S.marble = g.add('marble', 1.1, -2.41);
    // A ramp under it down to the domino row.
    makeStroke(g, [{ x: -1.6, y: -1.3 }, { x: 1.6, y: -0.45 }]);
    S.d = [2.1, 2.5, 2.9, 3.3, 3.7].map((x) => g.add('domino', x, -0.4));
    S.saw = g.add('saw', -0.2 + window.R() * 0.4, -0.04);
    S.saw.parts[0].body.setRotation(0.4, true);
  },
  async play(p) {
    await p.sleep(300);
    const grip = await p.at(() => window.kcl.game.localToWorld(S.saw.parts[0], { x: 0.2, y: -0.15 }));
    await p.drag(grip, { x: -0.8 + 0.2, y: -3.4 }, { dropErr: 0.25 });
    await p.expect('saw waits over the bridge', () => S.saw.parts[0].body.translation().y < -2.8 && !S.bridge.removed);
    await p.play();
    await p.wait(800);
    await p.expect('bridge cut', () => S.bridge.removed);
    await p.wait(3500);
  },
  goal: () => S.d.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5).length >= 3,
};
