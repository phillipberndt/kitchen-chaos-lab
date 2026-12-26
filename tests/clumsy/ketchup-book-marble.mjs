export default {
  name: 'ketchup-book-marble',
  idea: 'drop a book on a ketchup bottle lying on its side: it squirts a blob along the floor; then a marble rolled down a ramp sticks in the puddle',
  setup: () => {
    const g = window.kcl.game;
    S.bottle = g.add('ketchup', -2.4, -0.22);
    S.bottle.parts[0].body.setRotation(Math.PI / 2, true); // nozzle to the right
    window.kcl.makeStroke(g, [{ x: -1.2, y: -1.5 }, { x: 0.2, y: -1.5 }]);
    S.book = g.add('book', -0.5, -1.72);
    window.kcl.makeStroke(g, [{ x: 2.9, y: -1.1 }, { x: 1.9, y: -0.07 }]);
    window.kcl.makeStroke(g, [{ x: 2.3, y: -2.2 }, { x: 3.1, y: -2.2 }]);
    S.marble = g.add('marble', 2.7, -2.47);
    S.puddles = () => [...g.entities.values()].filter((e) => e.def.kind === 'ketchupblob' && e.state.puddle);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: -2.5, y: -1.8 });
    await p.wait(1500);
    await p.log('bottle', () => [+S.bottle.parts[0].body.translation().x.toFixed(2), +S.bottle.parts[0].body.rotation().toFixed(2), S.bottle.state.left, ...[...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob').map((e) => +e.parts[0].body.translation().x.toFixed(2))]);
    await p.expect('squirted a puddle', () => S.puddles().length > 0);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: 2.3, y: -1.2 });
    await p.wait(3500);
  },
  goal: () => S.puddles().some((e) => e.state.glue.some((g) => g.other === S.marble.id)),
};
