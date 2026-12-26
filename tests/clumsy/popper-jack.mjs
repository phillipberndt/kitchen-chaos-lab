export default {
  name: 'popper-jack',
  idea: 'tie the party popper ring to the jack-in-the-box lid, then tap the box until it pops: the lid yanks the string',
  setup: () => {
    const g = window.kcl.game;
    S.jb = g.add('jackbox', -1.2, -0.42);
    S.pop = g.add('popper', 1.1 + window.R() * 0.4, -0.2);
  },
  async play(p) {
    await p.wait(800);
    const end = await p.at(() => window.kcl.game.localToWorld(S.jb.parts[2], { x: 0.8, y: -0.1 }));
    await p.drag(await p.at(() => S.pop.parts[8].body.translation()), end, { dropErr: 0.15 });
    await p.wait(500);
    await p.expect('ring tied to the box', () => S.pop.state.tie?.e === S.jb.id);
    await p.expect('not fired yet', () => !S.pop.state.spent);
    for (let i = 0; i < 4 && !(await p.at(() => S.jb.state.open)); i++) {
      await p.tap(await p.at(() => window.kcl.game.localToWorld(S.jb.parts[0], { x: -0.1, y: 0.1 })));
      await p.wait(700);
    }
    await p.expect('popped', () => S.jb.state.open);
    await p.wait(800);
  },
  goal: () => S.pop.state.spent,
};
