export default {
  name: 'domino-salt-ice',
  idea: 'build mode: set the salt shaker on a shelf\'s end, after a domino row; play: the row knocks it over, it sprinkles salt off the end onto an ice cube bridging a gap below, which melts and drops the domino standing on it',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.8, y: -2.6 }, { x: 0.05, y: -2.6 }]);
    S.row = [-1.85, -1.3].map((x) => g.add('domino', x, -3.0));
    S.row[0].parts[0].body.setRotation(0.3, true);
    // A gap at the bottom of a V below, bridged by the ice cube (the V keeps it there); a domino stands on its left half.
    makeStroke(g, [{ x: -0.5, y: -1.25 }, { x: 0.13, y: -1.0 }]);
    makeStroke(g, [{ x: 0.47, y: -1.0 }, { x: 1.1, y: -1.25 }]);
    S.ice = g.add('ice', 0.3, -1.27);
    S.dom = g.add('domino', 0.19, -1.92);
    S.salt = g.add('saltshaker', 2.4, -0.37);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.salt.parts[0].body.translation()), { x: -0.65, y: -3.1 }, { dropErr: 0.15 });
    await p.expect('shaker set on the shelf after the row', () => { const t = S.salt.parts[0].body.translation(); return t.x > -1.0 && t.x < -0.2 && t.y < -2.6 && Math.abs(S.salt.parts[0].body.rotation()) < 0.2; });
    await p.play();
    await p.wait(1500);
    await p.expect('shaker knocked over', () => Math.abs(Math.sin(S.salt.parts[0].body.rotation())) > 0.8);
    await p.wait(1500);
    await p.expect('salt on the ice', () => S.ice.removed || S.ice.state.size < 0.95);
    await p.wait(6000);
    await p.log('ice, domino', () => [S.ice.removed ? 'gone' : +S.ice.state.size.toFixed(2), +S.dom.parts[0].body.translation().y.toFixed(2)]);
  },
  // The salt melted the ice, and the domino that stood on it went down.
  goal: () => (S.ice.removed || S.ice.state.size < 0.8) && S.dom.parts[0].body.translation().y > -0.8,
};
