export default {
  name: 'blocks-tower',
  idea: 'stack three loose cubes from the floor onto a cube into a tower, letting each go roughly above the top',
  setup: () => {
    const g = window.kcl.game;
    S.base = g.add('block', -1, -0.2, { shape: 'cube', color: 'red' });
    S.cubes = [1.2, 1.9, 2.6].map((x, i) => g.add('block', x, -0.2, { shape: 'cube', color: ['blue', 'yellow', 'red'][i] }));
  },
  async play(p) {
    await p.wait(600);
    for (let i = 0; i < 3; i++) {
      const top = await p.at(() => Math.min(...[S.base, ...S.cubes].filter((b) => Math.abs(b.parts[0].body.translation().x - S.base.parts[0].body.translation().x) < 0.3).map((b) => b.parts[0].body.translation().y)));
      const x = await p.at(() => S.base.parts[0].body.translation().x);
      await p.drag(await p.at(`S.cubes[${i}].parts[0].body.translation()`), { x, y: top - 0.9 });
      await p.wait(900);
      await p.expect(`cube ${i + 1} on the tower`, `Math.abs(S.cubes[${i}].parts[0].body.translation().x - S.base.parts[0].body.translation().x) < 0.1`);
    }
    await p.wait(2000);
  },
  goal: () => S.cubes.every((b) => Math.abs(b.parts[0].body.translation().x - S.base.parts[0].body.translation().x) < 0.1) && Math.min(...S.cubes.map((b) => b.parts[0].body.translation().y)) < -1.3,
};
