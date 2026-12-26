export default {
  name: 'broom-dominoes',
  idea: 'build mode: stand the broom up against the wall just left of a domino row, play, tap the broom\'s left side: it falls onto the row, which topples over domino by domino instead of being shoved along',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.broom = g.add('broom', 2.7, -1.0);
    S.broom.state.lean = 0;
    S.dominoes = [0.7, 1.2, 1.7, 2.2].map((x) => g.add('domino', x, -0.4));
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.broom.parts[0], { x: 0, y: -0.2 })), { x: -0.3, y: -1.2 }, { dropErr: 0.15 });
    await p.expect('broom leaning left of the row', () => { const b = S.broom.parts[0].body, x = b.translation().x; return S.broom.state.lean !== null && x > -0.65 && x < 0.05; });
    await p.play();
    await p.wait(500);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.broom.parts[0], { x: -0.12, y: 0.75 })));
    await p.wait(1500);
    await p.log('broom', () => [S.broom.state.lean, S.broom.parts[0].body.rotation().toFixed(2), S.broom.parts[0].body.translation().x.toFixed(2), window.kcl.game.building]);
    await p.expect('broom down', () => Math.abs(Math.sin(S.broom.parts[0].body.rotation())) > 0.5);
    await p.wait(1500);
    await p.log('dominoes', () => S.dominoes.map((d) => +Math.sin(d.parts[0].body.rotation()).toFixed(2) + '@' + d.parts[0].body.translation().x.toFixed(2)));
  },
  // All down, each about where it stood (toppled, not shoved off along the floor).
  goal: () => S.dominoes.every((d, i) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.6 && Math.abs(d.parts[0].body.translation().x - (0.7 + 0.5 * i)) < 0.75),
};
