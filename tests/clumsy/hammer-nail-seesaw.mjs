export default {
  name: 'hammer-nail-seesaw',
  idea: 'build mode: stand a nail on a cardboard plank balanced on a domino, hold the hammer over it, play: the hammer drives the nail and the plank turns on it like a seesaw when a book is dropped on its end',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    S.domino = g.add('domino', 0, -0.4);
    S.plank = makeStroke(g, [{ x: -1.5, y: -0.87 }, { x: 1.5, y: -0.87 }], true);
    S.nail = g.add('nail', 1.8, -0.1); S.nail.parts[0].body.setRotation(Math.PI / 2, true);
    S.hammer = g.add('hammer', 2.5, -0.3); S.hammer.parts[0].body.setRotation(Math.PI / 2, true);
    S.book = g.add('book', -2.5, -0.15);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.nail.parts[0].body.translation()), { x: 0, y: -1.25 }, { dropErr: 0.2 });
    await p.expect('nail standing in the plank', () => S.nail.state.set?.other === S.plank.id);
    const head = await p.at(() => window.kcl.game.localToWorld(S.nail.parts[0], { x: 0, y: -0.25 }));
    await p.drag(await p.at(() => S.hammer.parts[0].body.translation()), { x: head.x, y: head.y - 2 });
    await p.expect('hammer waiting over the nail', () => Math.abs(Math.cos(S.hammer.parts[0].body.rotation()) + 1) < 0.01);
    await p.play();
    await p.wait(1200);
    await p.expect('nail driven into the plank', () => S.nail.state.driven?.other === S.plank.id);
    // The book goes on the end that is up (the hammer may have tipped the plank), or with the plank
    // level on the side away from the domino, which would hold that side up; a little inside the end,
    // so a sloppy drop doesn't slide off. A plank tipped already may stay down under the hammer, or
    // the book may turn it back level, so how far it turned is watched, not only where it ends.
    const end = await p.at(() => {
      const a = S.plank.parts[0].body.rotation(), x = (e) => e.parts[0].body.translation().x;
      const side = a < -0.1 ? 1 : a > 0.1 ? -1 : x(S.nail) >= x(S.domino) ? 1 : -1;
      S.turned = Math.abs(a);
      return window.kcl.game.localToWorld(S.plank.parts[0], { x: 0.9 * side, y: 0 });
    });
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: end.x, y: end.y - 1.2 }, { dropErr: 0.2 });
    for (let i = 0; i < 15; i++) {
      await p.wait(100);
      await p.at(() => { S.turned = Math.max(S.turned, Math.abs(S.plank.parts[0].body.rotation())); });
    }
  },
  goal: () => S.nail.state.driven?.other === S.plank.id && S.turned > 0.2,
};
