export default {
  name: 'domino-marble-holepunch',
  idea: 'build mode: set the hole punch on a sheet of paper under a shelf\'s end; play: a leaning domino falls and pushes a marble off the shelf onto the punch\'s arm, which punches the paper',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.6, y: -1.8 }, { x: -0.45, y: -1.8 }]);
    S.dom = g.add('domino', -1.7, -2.2);
    S.dom.parts[0].body.setRotation(0.3, true);
    S.marble = g.add('marble', -0.8, -2.0);
    S.paper = g.add('paper', -0.1, -0.05);
    S.punch = g.add('holepunch', 2.2, -0.07);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.punch.parts[0].body.translation()), { x: 0, y: -0.4 });
    await p.expect('punch on the paper, die over it', () => { const d = window.kcl.game.localToWorld(S.punch.parts[0], { x: -0.29, y: 0 }); return Math.abs(d.x - S.paper.parts[0].body.translation().x) < 0.4 && S.punch.parts[0].body.translation().y > -0.3; });
    await p.play();
    await p.wait(2000);
    await p.expect('marble came down', () => S.marble.parts[0].body.translation().y > -1);
  },
  goal: () => S.paper.parts[0].view.children.filter((c) => c.decal === 'punch_hole').length >= 1,
};
