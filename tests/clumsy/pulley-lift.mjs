export default {
  name: 'pulley-lift',
  idea: 'lift a pulley off the floor and tack its wheel up high, hang a book on its hook, then drop a sandbag into the basket: the book goes up',
  setup: () => {
    const g = window.kcl.game;
    S.p = g.add('pulley', -0.3 + window.R() * 0.4, -1.4);
    S.book = g.add('book', 2.2, -0.3);
    S.bag = g.add('sandbag', -2.4, -0.3);
  },
  async play(p) {
    await p.wait(1500);
    await p.drag(await p.at(() => S.p.parts[0].body.translation()), { x: 0, y: -4.6 });
    await p.pin(await p.at(() => S.p.parts[0].body.translation()));
    await p.wait(1200);
    await p.expect('wheel tacked through its centre', () => { const q = window.kcl.game.pins.find((q) => q.part === S.p.parts[0]); return q && Math.hypot(q.local.x, q.local.y) < 0.02; });
    const hook = await p.at(() => S.p.parts[2].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: hook.x + 0.1, y: hook.y + 0.4 });
    await p.wait(800);
    await p.expect('book on the hook', () => S.p.state.hung?.e === S.book.id);
    await p.at(() => { S.y0 = S.book.parts[0].body.translation().y; });
    const basket = await p.at(() => S.p.parts[1].body.translation());
    await p.drag(await p.at(() => S.bag.parts[0].body.translation()), { x: basket.x, y: basket.y - 1.0 });
    await p.wait(2500);
    await p.log('book y', () => [S.y0, +S.book.parts[0].body.translation().y.toFixed(2)]);
  },
  goal: () => S.book.parts[0].body.translation().y < S.y0 - 1,
};
