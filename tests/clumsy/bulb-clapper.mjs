export default {
  name: 'bulb-clapper',
  idea: 'drop the book on the light bulb: it shatters with a pop, and the clapper hears it and switches the fan on',
  setup: () => {
    const g = window.kcl.game;
    S.bulb = g.add('bulb', 0, -0.2);
    S.clapper = g.add('clapper', 2, -0.25);
    S.fan = g.add('fan', 3.4, -0.35, { on: false });
    S.book = g.add('book', -2.6, -0.15);
  },
  async play(p) {
    await p.wait(600);
    const b = await p.at(() => S.bulb.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: b.x, y: b.y - 2 });
    await p.wait(1200);
    await p.expect('bulb shattered', () => !!S.bulb.removed);
  },
  goal: () => S.fan.state.on,
};
