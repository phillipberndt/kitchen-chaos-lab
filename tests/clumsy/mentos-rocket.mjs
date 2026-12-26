export default {
  name: 'mentos-rocket',
  idea: 'drop a Mentos into a soda bottle lying on the floor: it rockets off',
  setup: () => {
    const g = window.kcl.game;
    S.soda = g.add('soda', -0.8, -0.25);
    S.soda.parts[0].body.setRotation(Math.PI / 2, true); // neck to the right
    S.mentos = g.add('mentos', 2.4, -0.13);
  },
  async play(p) {
    await p.wait(800);
    const b = await p.at(() => S.soda.parts[0].body.translation());
    await p.drag(await p.at(() => S.mentos.parts[0].body.translation()), { x: b.x, y: b.y - 0.9 });
    await p.wait(300);
    await p.expect('mentos in', () => !!S.mentos.removed);
    await p.wait(3000);
  },
  goal: () => !!S.mentos.removed && S.soda.parts[0].body.translation().x < -5,
};
