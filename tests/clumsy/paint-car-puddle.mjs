export default {
  name: 'paint-car-puddle',
  idea: 'tap the paint can on its left: it tips over to the right and pours a puddle; tap the toy car on the right: it drives left into the puddle and stops there, painted blue',
  setup: () => {
    const g = window.kcl.game;
    S.can = g.add('paintcan', -0.3, -0.3);
    S.car = g.add('toycar', 2.5, -0.2, { dir: -1 });
    S.puddles = () => [...g.entities.values()].filter((e) => e.def.kind === 'paintblob' && e.state.puddle);
  },
  async play(p) {
    await p.wait(400);
    await p.tap(await p.at(() => { const t = S.can.parts[0].body.translation(); return { x: t.x - 0.17, y: t.y - 0.1 }; }));
    await p.wait(3000);
    await p.expect('paint poured to the right', () => { const xs = S.puddles().map((e) => e.parts[0].body.translation().x); return xs.length >= 4 && Math.min(...xs) > S.can.parts[0].body.translation().x; });
    await p.tap(await p.at(() => S.car.parts[0].body.translation()));
    await p.wait(4000);
    await p.log('car, can, puddle at', () => [S.car, S.can, ...S.puddles()].map((e) => +e.parts[0].body.translation().x.toFixed(2)));
  },
  goal: () => {
    const b = S.car.parts[0].body, v = b.linvel();
    return !!S.car.state.painted && Math.hypot(v.x, v.y) < 0.2 && b.translation().x > S.can.parts[0].body.translation().x + 0.5;
  },
};
