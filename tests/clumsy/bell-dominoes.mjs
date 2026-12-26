export default {
  name: 'bell-dominoes',
  idea: 'take the desk bell off a shelf, set it down in the gap between two domino rows and tap it: its ding knocks both rows over',
  setup: () => {
    const g = window.kcl.game;
    S.left = [-2.5, -1.95, -1.4, -0.85].map((x) => g.add('domino', x, -0.4));
    S.right = [0.85, 1.4, 1.95, 2.5].map((x) => g.add('domino', x, -0.4));
    window.kcl.makeStroke(g, [{ x: -3, y: -2.2 }, { x: -1.6, y: -2.2 }]);
    g.addPin({ x: -2.9, y: -2.2 }); g.addPin({ x: -1.7, y: -2.2 });
    S.bell = g.add('bell', -2.3, -2.6);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.bell.parts[0].body.translation()), { x: 0, y: -0.9 });
    await p.wait(1200);
    await p.expect('bell in the gap', () => Math.abs(S.bell.parts[0].body.translation().x) < 0.45);
    await p.tap(await p.at(() => { const t = S.bell.parts[0].body.translation(); return { x: t.x, y: t.y - 0.1 }; }));
    await p.wait(300);
    await p.expect('bell rang', () => S.bell.state.ring > 0);
    await p.wait(4000);
  },
  goal: () => [S.left[0], S.right[3]].every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.25),
};
