export default {
  name: 'broom-domino-bulb',
  idea: 'build mode: stand the broom up against the wall beside a domino, play, tap the domino: it knocks the broom over, whose fall sweeps the marble on the floor into the light bulb, which flashes',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.domino = g.add('domino', -1.6, -0.4);
    S.broom = g.add('broom', 1.6, -1.0);
    S.broom.state.lean = 0;
    S.marble = g.add('marble', 0.6, -0.2);
    S.bulb = g.add('bulb', 2.6, -0.3);
    S.flashed = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bulb.state.glow > 0.3) S.flashed = true; };
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.broom.parts[0], { x: 0, y: -0.2 })), { x: -1.0, y: -1.3 }, { dropErr: 0.15 });
    await p.expect('broom leaning by the domino', () => { const b = S.broom.parts[0].body, x = b.translation().x; return S.broom.state.lean !== null && Math.abs(Math.sin(b.rotation())) < 0.3 && x > -1.45 && x < -0.5; });
    await p.play();
    await p.wait(500);
    await p.expect('still leaning', () => S.broom.state.lean !== null);
    const d = await p.at(() => S.domino.parts[0].body.translation());
    await p.tap({ x: d.x - 0.25, y: d.y - 0.3 });
    await p.wait(1500);
    await p.expect('broom down', () => Math.abs(Math.cos(S.broom.parts[0].body.rotation())) < 0.4);
    await p.wait(1000);
  },
  goal: () => S.flashed,
};
