export default {
  name: 'teacup-balloon',
  idea: 'lift the teacup up beside a balloon and drop it: it shatters and a shard pops the balloon',
  setup: () => {
    const g = window.kcl.game;
    S.balloon = g.add('balloon', 0.5, -0.6);
    S.cup = g.add('teacup', 2.8, -0.22);
  },
  async play(p) {
    await p.wait(1500);
    const b = await p.at(() => S.balloon.parts[0].body.translation());
    await p.drag(await p.at(() => S.cup.parts[0].body.translation()), { x: b.x - 0.8, y: -2.6 });
    await p.wait(400);
    await p.expect('cup shattered', () => S.cup.removed);
    await p.wait(1500);
  },
  goal: () => !!S.balloon.removed,
};
