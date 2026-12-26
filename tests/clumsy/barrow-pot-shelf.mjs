export default {
  name: 'barrow-pot-shelf',
  idea: 'build mode: lift the wheelbarrow onto a shelf, its front at the end, and set the flower pot down in its tray; play, tap the barrow: it tips forward and dumps the pot off the shelf, which smashes on the floor',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -3.2, y: -1.8 }, { x: 0, y: -1.8 }]);
    S.barrow = g.add('wheelbarrow', 1.8, -0.6);
    S.pot = g.add('flowerpot', 3, -0.62);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.barrow.parts[0].body.translation()), { x: -0.8, y: -2.8 }, { dropErr: 0.15 });
    await p.expect('barrow on the shelf', () => { const t = S.barrow.parts[0].body.translation(); return t.y < -2.2 && t.x > -1.2 && t.x < -0.4; });
    await p.drag(await p.at(() => S.pot.parts[0].body.translation()), await p.at(() => ({ x: S.barrow.parts[0].body.translation().x, y: -3.3 })));
    await p.expect('pot in the tray', () => { const m = S.pot.parts[0].body.translation(), t = S.barrow.parts[0].body.translation(); return Math.abs(m.x - t.x) < 0.5 && Math.abs(m.y - t.y) < 0.6; });
    await p.play();
    await p.wait(300);
    await p.tap(await p.at(() => S.barrow.parts[0].body.translation()));
    await p.wait(2500);
  },
  goal: () => !!S.pot.removed,
};
