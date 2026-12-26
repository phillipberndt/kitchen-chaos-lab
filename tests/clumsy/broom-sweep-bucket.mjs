export default {
  name: 'broom-sweep-bucket',
  idea: 'build mode: tap the bucket on its right twice (full, then laid down empty) to lay it down, mouth to the left, stand the broom up against the wall beside a domino, play, tap the domino: it knocks the broom over, whose fall sweeps the marble on the floor into the bucket lying on its side',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.domino = g.add('domino', -1.6, -0.4);
    S.broom = g.add('broom', 1.0, -1.0);
    S.broom.state.lean = 0;
    S.marble = g.add('marble', 0.6, -0.2);
    S.bucket = g.add('bucket', 2.6, -0.43);
    // In it at some point (lying, its sides slope out to the rim, so the marble rolls back out slowly).
    S.went = false;
    const step = g.step.bind(g);
    g.step = () => { step(); const l = g.worldToLocal(S.bucket.parts[0], S.marble.parts[0].body.translation()); if (Math.abs(l.x) < 0.36 && l.y > -0.2 && l.y < 0.35) S.went = true; };
  },
  async play(p) {
    await p.sleep(300);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0.3, y: 0 })));
    await p.expect('bucket full', () => S.bucket.state.full);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0.3, y: 0 })));
    await p.expect('bucket lying, mouth left', () => { const b = S.bucket.parts[0].body; return Math.sin(b.rotation()) < -0.95 && b.translation().y > -0.6; });
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.broom.parts[0], { x: 0, y: -0.2 })), { x: -1.0, y: -1.3 }, { dropErr: 0.15 });
    await p.expect('broom leaning by the domino', () => { const b = S.broom.parts[0].body, x = b.translation().x; return S.broom.state.lean !== null && Math.abs(Math.sin(b.rotation())) < 0.3 && x > -1.45 && x < -0.5; });
    await p.play();
    await p.wait(500);
    const d = await p.at(() => S.domino.parts[0].body.translation());
    await p.tap({ x: d.x - 0.25, y: d.y - 0.3 });
    await p.wait(1500);
    await p.expect('broom down', () => Math.abs(Math.cos(S.broom.parts[0].body.rotation())) < 0.4);
    await p.wait(1500);
  },
  goal: () => S.went,
};
