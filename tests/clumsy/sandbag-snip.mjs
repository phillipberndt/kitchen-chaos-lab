export default {
  name: 'sandbag-snip',
  idea: 'a sandbag holds the seesaw down under a raised book: lay the scissors on the bag and snip, the sand runs out and the book tips it',
  setup: () => {
    const g = window.kcl.game;
    S.seesaw = g.add('seesaw', -0.5, -0.25, { side: 1 });
    const plank = S.seesaw.parts[1], at = (x, y) => g.localToWorld(plank, { x, y });
    S.bag = g.add('sandbag', at(0.55, -0.34).x, at(0.55, -0.34).y); S.bag.parts[0].body.setRotation(plank.body.rotation(), true);
    S.book = g.add('book', at(-0.5, -0.23).x, at(-0.5, -0.23).y); S.book.parts[0].body.setRotation(plank.body.rotation(), true);
    S.scissors = g.add('scissors', 2.4, -0.25);
  },
  async play(p) {
    await p.wait(1500);
    await p.expect('book held up', () => S.seesaw.parts[1].body.rotation() > 0.35);
    const top = await p.at(() => { const t = S.bag.parts[0].body.translation(); return { x: t.x, y: t.y - 0.6 }; });
    await p.drag(await p.at(() => S.scissors.parts[0].body.translation()), top);
    await p.wait(800);
    await p.expect('scissors on the bag', () => { let on = false; window.kcl.game.touching(S.bag.parts[0], ({ entity }) => { if (entity === S.scissors) on = true; }); return on; });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.scissors.parts[0], { x: -0.3, y: 0 })));
    await p.wait(400);
    await p.expect('bag slit', () => !!S.bag.state.hole);
    await p.wait(8000);
  },
  goal: () => S.seesaw.parts[1].body.rotation() < -0.1,
};
