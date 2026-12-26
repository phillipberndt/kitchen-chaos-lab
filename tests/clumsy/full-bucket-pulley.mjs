export default {
  name: 'full-bucket-pulley',
  idea: 'build mode: hang the bucket on the pulley\'s hook by its bail and tap it to fill it, play: the full bucket outweighs the book in the basket and lifts it (empty, it would not)',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.pulley = g.add('pulley', -0.4, -5.2);
    g.addPin({ x: -0.4, y: -5.2 });
    const b = g.localToWorld(S.pulley.parts[1], { x: 0, y: 0 });
    S.book = g.add('book', b.x, b.y - 0.2);
    S.bucket = g.add('bucket', 2.4, -0.43);
  },
  async play(p) {
    await p.sleep(300);
    const hook = await p.at(() => window.kcl.game.localToWorld(S.pulley.parts[2], { x: 0.026, y: 0.182 }));
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0, y: -0.1 })), { x: hook.x, y: hook.y + 0.52 }, { dropErr: 0.15 });
    await p.expect('bucket on the hook', () => S.pulley.state.hung?.e === S.bucket.id);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.bucket.parts[0], { x: 0, y: 0.1 })));
    await p.expect('bucket full', () => S.bucket.state.full);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.y0 = S.book.parts[0].body.translation().y; S.top = S.y0; g.step = () => { st(); S.top = Math.min(S.top, S.book.parts[0].body.translation().y); }; });
    await p.play();
    await p.wait(3000);
  },
  goal: () => S.top < S.y0 - 0.7,
};
